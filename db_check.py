import sqlite3
import os

DB = "database.db"

def check():
    if not os.path.exists(DB):
        print("NO_DB")
        return
    conn = sqlite3.connect(DB)
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
    print("Tables:", [r[0] for r in cursor.fetchall()])
    try:
        cursor.execute("SELECT COUNT(*) FROM chat")
        print("ChatCount:", cursor.fetchone()[0])
        cursor.execute("PRAGMA table_info(chat);")
        cols = [r[1] for r in cursor.fetchall()]
        print("ChatCols:", cols)
    except Exception as e:
        print("Error:", e)
    conn.close()
    
    conn.close()

if __name__ == "__main__":
    check()
