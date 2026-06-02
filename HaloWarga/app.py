from flask import Flask, render_template, request, jsonify, redirect, session
from flask_cors import CORS
import sqlite3
import csv
import os
import google.generativeai as genai
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

app = Flask(__name__)
CORS(app)
app.secret_key = "halowarga_secret_key_2024"

# Di Vercel, filesystem bersifat read-only kecuali folder /tmp
if os.environ.get("VERCEL"):
    DB = "/tmp/database.db"
else:
    DB = os.path.join(os.path.dirname(__file__), "database.db")
    
CSV_PATH = os.path.join(os.path.dirname(__file__), "dataset", "faq.csv")

# Global NLP Engine (akan diisi setelah DB siap)
nlp_engine = None

# Konfigurasi Gemini
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "AIzaSyDDHfpOkXDFGdNjcgFssGELCASvL5ScHtk")
genai.configure(api_key=GEMINI_API_KEY)

def get_gemini_model():
    """Mencoba mencari model Gemini yang tersedia"""
    try:
        # Cetak model yang tersedia untuk debug
        print("[DEBUG] Mengecek model Gemini yang tersedia...")
        available_models = [m.name for m in genai.list_models() if 'generateContent' in m.supported_generation_methods]
        print(f"[DEBUG] Model tersedia: {available_models}")
        
        # Urutan prioritas model
        priority = [
            'models/gemini-1.5-flash',
            'models/gemini-1.5-flash-latest',
            'models/gemini-pro',
            'models/gemini-1.0-pro'
        ]
        
        for p in priority:
            if p in available_models:
                print(f"[INFO] Menggunakan model: {p}")
                return genai.GenerativeModel(p)
        
        # Jika tidak ada yang pas di list, ambil yang pertama tersedia
        if available_models:
            print(f"[WARNING] Menggunakan model cadangan: {available_models[0]}")
            return genai.GenerativeModel(available_models[0])
            
    except Exception as e:
        print(f"[ERROR] Gagal list models: {e}")
    
    # Fallback default
    return genai.GenerativeModel('gemini-pro')

model = get_gemini_model()


# =========================
# DATABASE INITIALIZATION
# =========================
def init_db():
    conn = sqlite3.connect(DB)
    c = conn.cursor()

    c.execute("""
    CREATE TABLE IF NOT EXISTS admin(
        id INTEGER PRIMARY KEY,
        username TEXT UNIQUE,
        password TEXT
    )
    """)

    c.execute("""
    CREATE TABLE IF NOT EXISTS faq(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        question TEXT,
        answer TEXT
    )
    """)

    c.execute("""
    CREATE TABLE IF NOT EXISTS chat(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_message TEXT,
        bot_reply TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    """)

    c.execute("INSERT OR IGNORE INTO admin(id,username,password) VALUES(1,'admin','12345')")
    conn.commit()
    conn.close()

    # Load CSV ke database
    load_csv_to_db()


def load_csv_to_db():
    """Load FAQ dari CSV ke SQLite"""
    if not os.path.exists(CSV_PATH):
        print(f"[WARNING] File {CSV_PATH} tidak ditemukan!")
        return

    conn = sqlite3.connect(DB)
    c = conn.cursor()

    # Cek apakah FAQ sudah ada isinya
    c.execute("SELECT COUNT(*) FROM faq")
    count = c.fetchone()[0]

    if count == 0:
        print("[INFO] Memuat data FAQ dari CSV...")
        loaded = 0
        try:
            with open(CSV_PATH, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    q = row.get('question', '').strip()
                    a = row.get('answer', '').strip()
                    if q and a:
                        c.execute("INSERT INTO faq(question,answer) VALUES(?,?)", (q, a))
                        loaded += 1
            conn.commit()
            print(f"[INFO] Berhasil memuat {loaded} data FAQ dari CSV.")
        except Exception as e:
            print(f"[ERROR] Gagal memuat CSV: {e}")
    else:
        print(f"[INFO] Database FAQ sudah berisi {count} data.")

    conn.close()


# =========================
# NLP ENGINE
# =========================
class NLPEngine:
    def __init__(self):
        self.ready = False
        self.faq_context = ""
        self.faq_questions = []
        self.faq_answers = []
        self.vectorizer = TfidfVectorizer(lowercase=True)
        self.tfidf_matrix = None
        self.reload()

    def reload(self):
        """Ambil data dari DB untuk dijadikan context Gemini dan TF-IDF"""
        try:
            conn = sqlite3.connect(DB)
            c = conn.cursor()
            c.execute("SELECT question, answer FROM faq")
            rows = c.fetchall()
            conn.close()

            context_parts = ["Berikut adalah data layanan dan informasi desa kami:"]
            self.faq_questions = []
            self.faq_answers = []
            
            for q, a in rows:
                context_parts.append(f"Pertanyaan: {q}\nJawaban: {a}")
                self.faq_questions.append(q)
                self.faq_answers.append(a)
            
            self.faq_context = "\n\n".join(context_parts)
            
            # TF-IDF Vectorization
            if self.faq_questions:
                self.tfidf_matrix = self.vectorizer.fit_transform(self.faq_questions)
                
            self.ready = True
            print(f"[INFO] NLP Engine siap dengan {len(rows)} data FAQ.")
        except Exception as e:
            print(f"[ERROR] Gagal reload FAQ: {e}")
            self.ready = False

    def get_answer(self, user_input):
        if not self.ready:
            return "Maaf, sistem chatbot sedang dipersiapkan. Silakan coba lagi nanti."

        try:
            # === PENERAPAN KONSEP TF-IDF & COSINE SIMILARITY UNTUK GEMINI (RAG) ===
            # 1. Ubah input user jadi vektor
            user_vec = self.vectorizer.transform([user_input])
            
            # 2. Hitung jarak kemiripan (Cosine Similarity) dengan semua FAQ
            similarities = cosine_similarity(user_vec, self.tfidf_matrix)[0]
            
            # 3. Ambil Top 3 FAQ yang paling relevan (sistem "belajar" fokus pada yang mirip)
            top_indices = similarities.argsort()[-3:][::-1]
            
            relevant_context = "Data FAQ yang paling relevan dengan pertanyaan:\n"
            for idx in top_indices:
                if similarities[idx] > 0.05: # Ambil jika ada kemiripan
                    relevant_context += f"- Pertanyaan Terkait: {self.faq_questions[idx]}\n  Jawaban Resmi: {self.faq_answers[idx]}\n\n"
                    
            if "- Pertanyaan Terkait:" not in relevant_context:
                # Jika tidak ada yang mirip, fallback ke pengetahuan umum / seluruh data dasar
                relevant_context = "Tidak ada FAQ spesifik yang persis. Gunakan pengetahuan umum desa."
            # ======================================================================

            prompt = f"""
Anda adalah 'HaloWarga', chatbot asisten pelayanan desa yang ramah dan membantu. 
Gunakan informasi spesifik berikut (hasil penyaringan Cosine Similarity) sebagai referensi UTAMA untuk menjawab pertanyaan warga. 
Sintesis dan rangkum jawabannya agar terdengar alami. Jika pertanyaan sama sekali di luar referensi, jawablah dengan sopan.

INFORMASI DESA (REFERENSI):
{relevant_context}

PERTANYAAN WARGA:
{user_input}

Jawaban HaloWarga:"""
            
            response = model.generate_content(
                prompt,
                safety_settings={
                    'HATE': 'BLOCK_NONE',
                    'HARASSMENT': 'BLOCK_NONE',
                    'SEXUAL': 'BLOCK_NONE',
                    'DANGEROUS': 'BLOCK_NONE'
                }
            )
            
            if response.text:
                return response.text.strip()
            else:
                return "Maaf, saya tidak bisa menjawab pertanyaan itu demi alasan keamanan."
        except Exception as e:
            print(f"[ERROR] Gemini Error: {e}")
            return self.get_fallback_answer(user_input)

    def get_accuracy(self, user_input):
        """Menghitung nilai akurasi menggunakan Cosine Similarity"""
        if not self.ready or not self.faq_questions:
            return 0.0
            
        try:
            # Transform user input to vector
            user_vec = self.vectorizer.transform([user_input])
            # Hitung cosine similarity
            similarities = cosine_similarity(user_vec, self.tfidf_matrix)
            return float(similarities[0].max())
        except Exception:
            return 0.0

    def get_fallback_answer(self, user_input):
        """Cari jawaban di database menggunakan TF-IDF & Cosine Similarity"""
        if not self.ready or not self.faq_questions:
            return "Maaf, chatbot sedang gangguan teknis dan tidak ada data fallback."
            
        try:
            user_vec = self.vectorizer.transform([user_input])
            similarities = cosine_similarity(user_vec, self.tfidf_matrix)
            
            best_idx = similarities[0].argmax()
            max_sim = similarities[0][best_idx]
            
            # Threshold kemiripan 20%
            if max_sim > 0.2:
                return self.faq_answers[best_idx]
            else:
                return "Maaf, saya belum menemukan jawaban yang tepat. Bisa tanyakan hal lain atau hubungi kantor desa?"
        except Exception:
            return "Maaf, chatbot sedang gangguan teknis."


# =========================
# ROUTES - USER
# =========================
@app.route('/')
def home():
    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("SELECT COUNT(*) FROM faq")
        faq_count = c.fetchone()[0]
        c.execute("SELECT COUNT(*) FROM chat")
        chat_count = c.fetchone()[0]
        conn.close()
    except:
        faq_count = 0
        chat_count = 0

    return render_template("index.html", faq_count=faq_count, chat_count=chat_count)


@app.route('/chat', methods=['POST'])
def chat():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"reply": "Data tidak valid.", "accuracy": 0})

        msg = data.get('message', '').strip()
        if not msg:
            return jsonify({"reply": "Silakan ketik pertanyaan Anda.", "accuracy": 0})

        reply = nlp_engine.get_answer(msg)
        accuracy = nlp_engine.get_accuracy(msg)

        # Simpan ke database
        try:
            conn = sqlite3.connect(DB)
            c = conn.cursor()
            c.execute("INSERT INTO chat(user_message, bot_reply) VALUES(?,?)", (msg, reply))
            conn.commit()
            conn.close()
        except Exception as e:
            print(f"[ERROR] Gagal simpan chat: {e}")

        return jsonify({
            "reply": reply,
            "accuracy": round(accuracy * 100, 1)
        })

    except Exception as e:
        print(f"[ERROR] Route /chat error: {e}")
        return jsonify({"reply": "Terjadi kesalahan server.", "accuracy": 0})


# =========================
# ROUTES - ADMIN
# =========================
@app.route('/login', methods=['GET', 'POST'])
def login():
    error = None
    if request.method == 'POST':
        u = request.form.get('username', '')
        p = request.form.get('password', '')

        try:
            conn = sqlite3.connect(DB)
            c = conn.cursor()
            c.execute("SELECT * FROM admin WHERE username=? AND password=?", (u, p))
            user = c.fetchone()
            conn.close()

            if user:
                session['login'] = True
                session['username'] = u
                return redirect('/admin')
            else:
                error = "Username atau password salah!"
        except Exception as e:
            print(f"[ERROR] Login error: {e}")
            error = "Terjadi kesalahan sistem."

    return render_template("login.html", error=error)


@app.route('/admin')
def admin():
    if not session.get('login'):
        return redirect('/login')

    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()

        c.execute("SELECT * FROM faq ORDER BY id")
        faq_list = c.fetchall()

        c.execute("SELECT COUNT(*) FROM faq")
        faq_count = c.fetchone()[0]

        c.execute("SELECT COUNT(*) FROM chat")
        chat_count = c.fetchone()[0]

        c.execute("SELECT COUNT(DISTINCT user_message) FROM chat")
        unique_queries = c.fetchone()[0]

        conn.close()
    except Exception as e:
        print(f"[ERROR] Admin page error: {e}")
        faq_list = []
        faq_count = 0
        chat_count = 0
        unique_queries = 0

    return render_template("admin.html",
                           faq_list=faq_list,
                           faq_count=faq_count,
                           chat_count=chat_count,
                           unique_queries=unique_queries,
                           username=session.get('username', 'Admin'))


@app.route('/faq/add', methods=['POST'])
def add_faq():
    if not session.get('login'):
        return redirect('/login')

    q = request.form.get('question', '').strip()
    a = request.form.get('answer', '').strip()

    if q and a:
        try:
            conn = sqlite3.connect(DB)
            c = conn.cursor()
            c.execute("INSERT INTO faq(question,answer) VALUES(?,?)", (q, a))
            conn.commit()
            conn.close()
            nlp_engine.reload()
        except Exception as e:
            print(f"[ERROR] Add FAQ error: {e}")

    return redirect('/admin')


@app.route('/faq/edit/<int:id>', methods=['POST'])
def edit_faq(id):
    if not session.get('login'):
        return redirect('/login')

    q = request.form.get('question', '').strip()
    a = request.form.get('answer', '').strip()

    if q and a:
        try:
            conn = sqlite3.connect(DB)
            c = conn.cursor()
            c.execute("UPDATE faq SET question=?, answer=? WHERE id=?", (q, a, id))
            conn.commit()
            conn.close()
            nlp_engine.reload()
        except Exception as e:
            print(f"[ERROR] Edit FAQ error: {e}")

    return redirect('/admin')


@app.route('/faq/delete/<int:id>')
def delete_faq(id):
    if not session.get('login'):
        return redirect('/login')

    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("DELETE FROM faq WHERE id=?", (id,))
        conn.commit()
        conn.close()
        nlp_engine.reload()
    except Exception as e:
        print(f"[ERROR] Delete FAQ error: {e}")

    return redirect('/admin')


@app.route('/history')
def history():
    if not session.get('login'):
        return redirect('/login')

    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("SELECT * FROM chat ORDER BY id DESC LIMIT 200")
        data = c.fetchall()
        conn.close()
    except:
        data = []

    return render_template("history.html", data=data)


@app.route('/history/clear')
def clear_history():
    if not session.get('login'):
        return redirect('/login')

    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("DELETE FROM chat")
        conn.commit()
        conn.close()
    except:
        pass

    return redirect('/history')


@app.route('/logout')
def logout():
    session.clear()
    return redirect('/login')


# =========================
# API ROUTES FOR MOBILE APP
# =========================

@app.route('/api/login', methods=['POST'])
def api_login():
    data = request.get_json()
    if not data:
        return jsonify({"success": False, "message": "Data tidak valid"}), 400
    
    u = data.get('username', '')
    p = data.get('password', '')
    
    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("SELECT * FROM admin WHERE username=? AND password=?", (u, p))
        user = c.fetchone()
        conn.close()
        
        if user:
            return jsonify({"success": True, "message": "Login berhasil"})
        else:
            return jsonify({"success": False, "message": "Username atau password salah"}), 401
    except Exception as e:
        return jsonify({"success": False, "message": "Terjadi kesalahan sistem"}), 500

@app.route('/api/faq', methods=['GET'])
def api_get_faq():
    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("SELECT * FROM faq ORDER BY id")
        faq_list = [{"id": row[0], "question": row[1], "answer": row[2]} for row in c.fetchall()]
        conn.close()
        return jsonify({"success": True, "data": faq_list})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500

@app.route('/api/faq/add', methods=['POST'])
def api_add_faq():
    data = request.get_json()
    q = data.get('question', '').strip()
    a = data.get('answer', '').strip()
    if not q or not a:
        return jsonify({"success": False, "message": "Pertanyaan dan jawaban harus diisi"}), 400
    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("INSERT INTO faq(question,answer) VALUES(?,?)", (q, a))
        conn.commit()
        conn.close()
        nlp_engine.reload()
        return jsonify({"success": True, "message": "FAQ berhasil ditambahkan"})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500

@app.route('/api/faq/edit/<int:id>', methods=['PUT'])
def api_edit_faq(id):
    data = request.get_json()
    q = data.get('question', '').strip()
    a = data.get('answer', '').strip()
    if not q or not a:
        return jsonify({"success": False, "message": "Pertanyaan dan jawaban harus diisi"}), 400
    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("UPDATE faq SET question=?, answer=? WHERE id=?", (q, a, id))
        conn.commit()
        conn.close()
        nlp_engine.reload()
        return jsonify({"success": True, "message": "FAQ berhasil diubah"})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500

@app.route('/api/faq/delete/<int:id>', methods=['DELETE'])
def api_delete_faq(id):
    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("DELETE FROM faq WHERE id=?", (id,))
        conn.commit()
        conn.close()
        nlp_engine.reload()
        return jsonify({"success": True, "message": "FAQ berhasil dihapus"})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500

@app.route('/api/history', methods=['GET'])
def api_get_history():
    try:
        conn = sqlite3.connect(DB)
        c = conn.cursor()
        c.execute("SELECT id, user_message, bot_reply, timestamp FROM chat ORDER BY id DESC LIMIT 200")
        history_list = [{"id": row[0], "user_message": row[1], "bot_reply": row[2], "timestamp": row[3]} for row in c.fetchall()]
        conn.close()
        return jsonify({"success": True, "data": history_list})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


# =========================
# MAIN
# =========================

# Inisialisasi otomatis untuk mode WSGI (Vercel, Gunicorn, dll)
print("[INFO] Menginisialisasi database...")
init_db()
print("[INFO] Memuat NLP Engine (Gemini)...")
nlp_engine = NLPEngine()

if __name__ == "__main__":
    print("=" * 50)
    print("  HaloWarga - Chatbot Pelayanan Desa")
    print("=" * 50)
    print("  Chatbot : http://127.0.0.1:5000")
    print("  Admin   : http://127.0.0.1:5000/login")
    print("  Login   : admin / 12345")
    app.run(host='0.0.0.0', port=5000, debug=True)
