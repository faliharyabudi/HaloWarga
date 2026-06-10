# pyright: basic
# ruff: noqa
import os
import re
import csv
import time
import sqlite3
import secrets
import shutil
from contextlib import contextmanager
from collections import defaultdict
from functools import wraps
from typing import Any, Generator, List, Optional

from flask import Flask, render_template, request, jsonify, redirect, session  # type: ignore[import-untyped]
from sklearn.feature_extraction.text import TfidfVectorizer  # type: ignore[import-untyped]
from sklearn.metrics.pairwise import cosine_similarity  # type: ignore[import-untyped]

# =========================
# APP CONFIGURATION
# =========================
app: Any = Flask(__name__)
app.secret_key = os.environ.get("HALOWARGA_SECRET", secrets.token_hex(32))

if os.environ.get("VERCEL"):
    DB: str = "/tmp/database.db"
    original_db = os.path.join(os.path.dirname(os.path.abspath(__file__)), "database.db")
    if not os.path.exists(DB) and os.path.exists(original_db):
        try:
            shutil.copy2(original_db, DB)
        except Exception as e:
            print(f"Failed to copy DB: {e}")
else:
    DB: str = os.path.join(os.path.dirname(os.path.abspath(__file__)), "database.db")

CSV_PATH: str = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dataset", "faq.csv")

MAX_MSG_LENGTH: int = 500
MAX_FAQ_QUESTION: int = 500
MAX_FAQ_ANSWER: int = 2000

RATE_LIMIT_COUNT: int = 20
RATE_LIMIT_WINDOW: int = 60  # detik

_rate_store: dict[str, List[float]] = defaultdict(list)

# Global NLP Engine — diisi setelah DB siap
nlp_engine: Optional["NLPEngine"] = None


# =========================
# HELPERS
# =========================
@contextmanager
def get_db() -> Generator[sqlite3.Connection, None, None]:
    """Context manager DB: auto-commit, rollback on error, always close."""
    conn = sqlite3.connect(DB)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def sanitize(text: Any, max_len: int = MAX_MSG_LENGTH) -> str:
    """Hapus karakter kontrol dan batasi panjang string."""
    if not isinstance(text, str):
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    return cleaned.strip()[:max_len]


def is_rate_limited(ip: str) -> bool:
    """True jika IP mengirim terlalu banyak pesan dalam 1 menit."""
    now = time.time()
    _rate_store[ip] = [t for t in _rate_store[ip] if now - t < RATE_LIMIT_WINDOW]
    if len(_rate_store[ip]) >= RATE_LIMIT_COUNT:
        return True
    _rate_store[ip].append(now)
    return False


def login_required(fn: Any) -> Any:
    """Decorator: redirect ke /login jika belum login."""
    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        if not session.get("login"):
            return redirect("/login")
        return fn(*args, **kwargs)
    return wrapper


def api_login_required(fn: Any) -> Any:
    """Decorator untuk API endpoint: kembalikan JSON 401 jika belum login (bukan redirect)."""
    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        if not session.get("login"):
            return jsonify({"error": "Unauthorized"}), 401  # type: ignore[return-value]
        return fn(*args, **kwargs)
    return wrapper


# =========================
# DATABASE INITIALIZATION
# =========================
def init_db() -> None:
    """Buat tabel jika belum ada dan insert admin default."""
    with get_db() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS admin(
                id       INTEGER PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS faq(
                id       INTEGER PRIMARY KEY AUTOINCREMENT,
                question TEXT NOT NULL,
                answer   TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS chat(
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                user_message TEXT,
                bot_reply    TEXT,
                ip_address   TEXT DEFAULT '',
                timestamp    DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
        # Migrasi manual jika kolom ip_address belum ada
        try:
            conn.execute("ALTER TABLE chat ADD COLUMN ip_address TEXT DEFAULT ''")
        except sqlite3.OperationalError:
            pass # Kolom sudah ada
        
        conn.execute(
            "INSERT OR IGNORE INTO admin(id, username, password) VALUES(1, 'admin', '12345')"
        )
    load_csv_to_db()


def load_csv_to_db() -> None:
    """Muat FAQ dari CSV ke SQLite — hanya jika tabel faq masih kosong."""
    if not os.path.exists(CSV_PATH):
        print(f"[WARNING] File {CSV_PATH} tidak ditemukan!")
        return

    with get_db() as conn:
        row = conn.execute("SELECT COUNT(*) FROM faq").fetchone()
        count: int = row[0] if row else 0
        if count > 0:
            print(f"[INFO] Database FAQ sudah berisi {count} data, skip import CSV.")
            return

        print("[INFO] Memuat data FAQ dari CSV...")
        loaded = 0
        try:
            with open(CSV_PATH, "r", encoding="utf-8") as f:
                for csv_row in csv.DictReader(f):
                    q = str(csv_row.get("question", "")).strip()
                    a = str(csv_row.get("answer", "")).strip()
                    if q and a:
                        conn.execute(
                            "INSERT INTO faq(question, answer) VALUES(?, ?)", (q, a)
                        )
                        loaded += 1
            print(f"[INFO] Berhasil memuat {loaded} data FAQ dari CSV.")
        except Exception as exc:
            print(f"[ERROR] Gagal memuat CSV: {exc}")
            raise


# =========================
# NLP ENGINE
# =========================
class NLPEngine:
    """
    Chatbot berbasis TF-IDF + Cosine Similarity dengan 3 lapis filter:
      L1 – Blacklist  : tolak jika mengandung kata jelas bukan topik desa.
      L2 – Whitelist  : loloskan hanya jika ada kata kunci layanan desa.
      L3 – Score+Gap  : similarity >= 0.4 DAN jauh di atas rata-rata (gap >= 0.1).
    """

    # --- L1: kata yang JELAS bukan topik desa ---
    BLACKLIST: frozenset[str] = frozenset({
        # Tempat komersial
        "warung", "toko", "restoran", "rumah makan", "kedai", "kafe",
        "supermarket", "minimarket", "alfamart", "indomaret", "pasar", "mall",
        # Transaksi umum / barang
        "harga", "beli", "jual", "dagang", "jualan", "belanja",
        "sembako", "sayur", "buah", "daging", "ikan", "bahan pokok",
        # Pertanyaan personal / keluarga
        "nama bapak", "nama ibu", "nama suami", "nama istri",
        "nama anak", "nama saya", "nama kamu", "nama kita",
        "orang tua saya", "keluarga saya", "pacar saya",
        # Cuaca
        "cuaca", "prakiraan cuaca", "hujan", "macet",
        # Hiburan
        "film", "lagu", "musik", "artis", "selebritis", "drama", "serial",
        "konser", "youtube", "tiktok", "instagram",
        # Olahraga
        "sepak bola", "bola basket", "pertandingan", "liga",
        # Masakan / resep
        "resep", "masakan", "cara masak", "bumbu",
        # Teknologi umum
        "laptop", "komputer", "smartphone", "android", "iphone",
        "game", "download", "install",
        # Pengetahuan umum
        "matematika", "fisika", "kimia", "biologi",
        "ibukota", "presiden", "menteri", "gubernur",
        # Keuangan umum
        "saham", "crypto", "bitcoin", "investasi", "atm",
    })

    # --- L2: frasa yang SPESIFIK topik layanan desa ---
    WHITELIST: frozenset[str] = frozenset({
        "desa", "kelurahan", "kecamatan", "kantor desa", "kantor kelurahan",
        "pelayanan desa", "layanan desa", "administrasi desa",
        "surat keterangan", "surat pengantar", "surat domisili", "surat pindah",
        "surat kelahiran", "surat kematian", "surat rekomendasi",
        "ktp", "e-ktp", "kk", "kartu keluarga",
        "akta kelahiran", "akta kematian", "akte kelahiran", "akte kematian",
        "izin usaha", "domisili",
        "pindah domisili", "pindah penduduk", "pernikahan", "nikah", "kematian",
        "kelahiran", "penduduk", "warga desa",
        "rt", "rw", "lurah", "kepala desa", "camat",
        "sekretaris", "sekretaris desa", "bendahara", "kaur", "kasi",
        "perangkat desa", "staff desa", "pegawai desa", "aparatur desa",
        "bpjs", "bansos", "bantuan sosial", "pkl desa", "umkm desa",
        "pajak desa", "pajak bumi", "retribusi desa",
        "lapor warga", "pengaduan warga", "posyandu", "puskesmas", "halowarga",
        "antrian desa", "nomor antrian", "syarat surat", "prosedur desa",
        "pelayanan publik", "program desa", "musyawarah desa",
        "jam buka", "jam pelayanan", "jam kantor", "buka jam", "tutup jam",
        "nomor telepon", "nomor hp", "kontak desa", "alamat kantor",
    })

    OFF_TOPIC = (
        "Maaf, saya hanya dapat menjawab pertanyaan seputar layanan dan "
        "informasi desa/kelurahan. Pertanyaan Anda sepertinya di luar topik tersebut. "
        "Silakan hubungi kantor desa di 08123456789 untuk pertanyaan lainnya. \U0001f64f"
    )
    NOT_FOUND = (
        "Maaf, saya belum dapat menemukan jawaban yang sesuai. "
        "Silakan coba dengan kata lain, atau hubungi kantor desa di 08123456789. \U0001f64f"
    )
    NOT_READY = "Maaf, sistem sedang memuat data. Silakan coba lagi dalam beberapa saat."

    def __init__(self) -> None:
        self.vectorizer: Any = TfidfVectorizer(
            lowercase=True, ngram_range=(1, 2), max_features=5000
        )
        self.questions: List[str] = []
        self.answers: List[str] = []
        self.tfidf_matrix: Any = None
        self.ready: bool = False

    # ------------------------------------------------------------------
    def load_data(self) -> None:
        """Ambil FAQ dari DB dan bangun model TF-IDF."""
        try:
            with get_db() as conn:
                rows = conn.execute("SELECT question, answer FROM faq").fetchall()

            if rows:
                self.questions = [str(r[0]) for r in rows]
                self.answers = [str(r[1]) for r in rows]
                self.tfidf_matrix = self.vectorizer.fit_transform(self.questions)
                self.ready = True
                print(f"[INFO] NLP Engine siap — {len(self.questions)} FAQ dimuat.")
            else:
                self.ready = False
                print("[WARNING] FAQ kosong, NLP Engine tidak aktif.")
        except Exception as exc:
            self.ready = False
            print(f"[ERROR] NLP load_data: {exc}")

    def reload(self) -> None:
        """Panggil ulang load_data setelah admin ubah FAQ."""
        self.load_data()

    # ------------------------------------------------------------------
    def _blacklisted(self, text: str) -> bool:
        return any(kw in text for kw in self.BLACKLIST)

    def _on_topic(self, text: str) -> bool:
        return any(kw in text for kw in self.WHITELIST)

    # ------------------------------------------------------------------
    def get_answer(self, user_input: str) -> str:
        """Kembalikan jawaban dengan filter 3 lapis."""
        if not self.ready:
            return self.NOT_READY

        lowered = user_input.lower()

        # L1 – Blacklist
        if self._blacklisted(lowered):
            print(f"[L1-BLOCK] '{user_input}'")
            return self.OFF_TOPIC

        # L2 – Whitelist
        if not self._on_topic(lowered):
            print(f"[L2-BLOCK] '{user_input}'")
            return self.OFF_TOPIC

        # L3 – TF-IDF similarity
        try:
            user_vec = self.vectorizer.transform([user_input])
            sims = cosine_similarity(user_vec, self.tfidf_matrix)[0]
            best_idx = int(sims.argmax())
            best: float = float(sims[best_idx])
            mean: float = float(sims.mean())
            gap: float = best - mean

            print(
                f"[L3-SCORE] best={best:.4f} mean={mean:.4f} gap={gap:.4f} "
                f"q='{self.questions[best_idx]}'"
            )

            if best < 0.4 or gap < 0.1:
                return self.NOT_FOUND

            return self.answers[best_idx]

        except Exception as exc:
            print(f"[ERROR] NLP get_answer: {exc}")
            return "Maaf, terjadi kesalahan sistem. Silakan coba lagi."

    def get_accuracy(self, user_input: str) -> float:
        """Skor similarity tertinggi (untuk display %)."""
        if not self.ready:
            return 0.0
        try:
            user_vec = self.vectorizer.transform([user_input])
            sims = cosine_similarity(user_vec, self.tfidf_matrix)[0]
            return float(sims.max())
        except Exception:
            return 0.0


# =========================
# ROUTES — USER
# =========================
@app.route("/")
def home() -> Any:
    faq_count = chat_count = 0
    try:
        with get_db() as conn:
            r = conn.execute("SELECT COUNT(*) FROM faq").fetchone()
            faq_count = int(r[0]) if r else 0
            r = conn.execute("SELECT COUNT(*) FROM chat").fetchone()
            chat_count = int(r[0]) if r else 0
    except Exception as exc:
        print(f"[ERROR] home: {exc}")
    return render_template("index.html", faq_count=faq_count, chat_count=chat_count)


@app.route("/chat", methods=["POST"])
def chat() -> Any:
    if nlp_engine is None:
        return jsonify({"reply": "Sistem belum siap. Coba lagi.", "accuracy": 0}), 503  # type: ignore[return-value]

    client_ip: str = str(
        request.headers.get("X-Forwarded-For", request.remote_addr) or "unknown"
    )
    if is_rate_limited(client_ip):
        return jsonify({  # type: ignore[return-value]
            "reply": "Terlalu banyak pesan. Silakan tunggu sebentar. \U0001f64f",
            "accuracy": 0,
        }), 429

    try:
        data = request.get_json(silent=True)
        if not data or not isinstance(data, dict):
            return jsonify({"reply": "Format data tidak valid.", "accuracy": 0}), 400  # type: ignore[return-value]

        msg = sanitize(data.get("message", ""))
        if not msg:
            return jsonify({"reply": "Silakan ketik pertanyaan Anda.", "accuracy": 0}), 400  # type: ignore[return-value]

        reply = nlp_engine.get_answer(msg)
        accuracy = nlp_engine.get_accuracy(msg)

        try:
            with get_db() as conn:
                conn.execute(
                    "INSERT INTO chat(user_message, bot_reply, ip_address) VALUES(?, ?, ?)",
                    (msg, reply, client_ip),
                )
        except Exception as exc:
            print(f"[ERROR] simpan chat: {exc}")

        return jsonify({"reply": reply, "accuracy": round(accuracy * 100, 1)})  # type: ignore[return-value]

    except Exception as exc:
        print(f"[ERROR] /chat: {exc}")
        return jsonify({"reply": "Terjadi kesalahan server.", "accuracy": 0}), 500  # type: ignore[return-value]


# =========================
# ROUTES — ADMIN
# =========================
@app.route("/login", methods=["GET", "POST"])
def login() -> Any:
    if session.get("login"):
        return redirect("/admin")

    error: Optional[str] = None
    if request.method == "POST":
        u = sanitize(request.form.get("username", ""), max_len=100)
        p = sanitize(request.form.get("password", ""), max_len=100)
        try:
            with get_db() as conn:
                row = conn.execute(
                    "SELECT id FROM admin WHERE username = ? AND password = ?", (u, p)
                ).fetchone()
            if row:
                session.clear()
                session["login"] = True
                session["username"] = u
                return redirect("/admin")
            error = "Username atau password salah!"
        except Exception as exc:
            print(f"[ERROR] login: {exc}")
            error = "Terjadi kesalahan sistem."

    return render_template("login.html", error=error)


@app.route("/admin")
@login_required
def admin() -> Any:
    faq_list: list[Any] = []
    faq_count = chat_count = unique_queries = 0
    try:
        with get_db() as conn:
            faq_list = conn.execute("SELECT * FROM faq ORDER BY id").fetchall()
            r = conn.execute("SELECT COUNT(*) FROM faq").fetchone()
            faq_count = int(r[0]) if r else 0
            r = conn.execute("SELECT COUNT(*) FROM chat").fetchone()
            chat_count = int(r[0]) if r else 0
            r = conn.execute(
                "SELECT COUNT(DISTINCT user_message) FROM chat"
            ).fetchone()
            unique_queries = int(r[0]) if r else 0
    except Exception as exc:
        print(f"[ERROR] admin: {exc}")

    return render_template(
        "admin.html",
        faq_list=faq_list,
        faq_count=faq_count,
        chat_count=chat_count,
        unique_queries=unique_queries,
        username=session.get("username", "Admin"),
    )


@app.route("/faq/add", methods=["POST"])
@login_required
def add_faq() -> Any:
    q = sanitize(request.form.get("question", ""), max_len=MAX_FAQ_QUESTION)
    a = sanitize(request.form.get("answer", ""), max_len=MAX_FAQ_ANSWER)
    if q and a:
        try:
            with get_db() as conn:
                conn.execute("INSERT INTO faq(question, answer) VALUES(?, ?)", (q, a))
            if nlp_engine is not None:
                nlp_engine.reload()
        except Exception as exc:
            print(f"[ERROR] add_faq: {exc}")
    return redirect("/admin")


@app.route("/faq/edit/<int:faq_id>", methods=["POST"])
@login_required
def edit_faq(faq_id: int) -> Any:
    q = sanitize(request.form.get("question", ""), max_len=MAX_FAQ_QUESTION)
    a = sanitize(request.form.get("answer", ""), max_len=MAX_FAQ_ANSWER)
    if q and a:
        try:
            with get_db() as conn:
                conn.execute(
                    "UPDATE faq SET question = ?, answer = ? WHERE id = ?",
                    (q, a, faq_id),
                )
            if nlp_engine is not None:
                nlp_engine.reload()
        except Exception as exc:
            print(f"[ERROR] edit_faq: {exc}")
    return redirect("/admin")


@app.route("/faq/delete/<int:faq_id>")
@login_required
def delete_faq(faq_id: int) -> Any:
    try:
        with get_db() as conn:
            conn.execute("DELETE FROM faq WHERE id = ?", (faq_id,))
        if nlp_engine is not None:
            nlp_engine.reload()
    except Exception as exc:
        print(f"[ERROR] delete_faq: {exc}")
    return redirect("/admin")


@app.route("/history")
@login_required
def history() -> Any:
    data: list[Any] = []
    try:
        with get_db() as conn:
            data = conn.execute(
                "SELECT id, user_message, bot_reply, ip_address, datetime(timestamp, 'localtime') "
                "FROM chat ORDER BY id DESC LIMIT 200"
            ).fetchall()
    except Exception as exc:
        print(f"[ERROR] history: {exc}")
    return render_template("history.html", data=data)


@app.route("/history/clear")
@login_required
def clear_history() -> Any:
    try:
        with get_db() as conn:
            conn.execute("DELETE FROM chat")
    except Exception as exc:
        print(f"[ERROR] clear_history: {exc}")
    return redirect("/history")


@app.route("/api/stats")
@api_login_required
def api_stats() -> Any:
    """Kembalikan statistik terkini untuk polling real-time."""
    try:
        with get_db() as conn:
            r = conn.execute("SELECT COUNT(*) FROM chat").fetchone()
            chat_count = int(r[0]) if r else 0
            r = conn.execute("SELECT COUNT(DISTINCT user_message) FROM chat").fetchone()
            unique_queries = int(r[0]) if r else 0
            r = conn.execute("SELECT COUNT(*) FROM faq").fetchone()
            faq_count = int(r[0]) if r else 0
        return jsonify({  # type: ignore[return-value]
            "chat_count": chat_count,
            "unique_queries": unique_queries,
            "faq_count": faq_count,
        })
    except Exception as exc:
        print(f"[ERROR] api_stats: {exc}")
        return jsonify({"error": str(exc)}), 500  # type: ignore[return-value]


@app.route("/api/recent-chats")
@api_login_required
def api_recent_chats() -> Any:
    """Kembalikan 10 chat terbaru untuk live feed di dashboard."""
    try:
        with get_db() as conn:
            rows = conn.execute(
                "SELECT id, user_message, bot_reply, ip_address, datetime(timestamp, 'localtime') "
                "FROM chat ORDER BY id DESC LIMIT 10"
            ).fetchall()
        data = [
            {
                "id": r[0],
                "user_message": r[1],
                "bot_reply": r[2],
                "ip_address": r[3],
                "timestamp": r[4],
            }
            for r in rows
        ]
        return jsonify(data)  # type: ignore[return-value]
    except Exception as exc:
        print(f"[ERROR] api_recent_chats: {exc}")
        return jsonify([]), 500  # type: ignore[return-value]


@app.route("/api/unique-queries")
@api_login_required
def api_unique_queries() -> Any:
    """Kembalikan daftar pertanyaan unik beserta jumlah frekuensinya."""
    try:
        with get_db() as conn:
            rows = conn.execute(
                "SELECT user_message, COUNT(*) as count "
                "FROM chat "
                "WHERE user_message != '' "
                "GROUP BY user_message "
                "ORDER BY count DESC, user_message ASC"
            ).fetchall()
        data = [{"query": r[0], "count": r[1]} for r in rows]
        return jsonify(data)  # type: ignore[return-value]
    except Exception as exc:
        print(f"[ERROR] api_unique_queries: {exc}")
        return jsonify([]), 500  # type: ignore[return-value]


@app.route("/logout")
def logout() -> Any:
    session.clear()
    return redirect("/login")


# =========================
# MAIN
# =========================
def setup_app() -> None:
    global nlp_engine
    print("[STEP 1] Menginisialisasi database...")
    init_db()
    if nlp_engine is None:
        print("[STEP 2] Memuat NLP Engine...")
        nlp_engine = NLPEngine()
        nlp_engine.load_data()

# Call setup for Vercel or any WSGI
setup_app()

if __name__ == "__main__":
    print("=" * 50)
    print("  HaloWarga - Chatbot Pelayanan Desa")
    print("=" * 50)

    print("[STEP 3] Menjalankan server...")
    print("-" * 50)
    print("  Chatbot : http://127.0.0.1:5000")
    print("  Admin   : http://127.0.0.1:5000/login")
    print("  Login   : admin / 12345")
    print("=" * 50)
    app.run(debug=True)
