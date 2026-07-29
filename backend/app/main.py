import os
import io
import json
import uuid
import PyPDF2
import google.generativeai as genai
from typing import Optional

from fastapi import FastAPI, File, Form, UploadFile, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.routers import chat, document, sessions
from app.database import engine, get_db
from app import models

# Buat tabel otomatis
models.Base.metadata.create_all(bind=engine)

# Inisialisasi cukup satu kali saja
app = FastAPI(
    title="Smart Learning Companion API",
    description="Backend Server untuk RAG dengan FastAPI, ChromaDB, dan Gemini API",
    version="1.0.0"
)

# Menentukan alamat frontend
origins = [
    "https://app.belpin.my.id",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

# Memasang middleware CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(document.router)
app.include_router(chat.router)

@app.get("/")
def read_root():
    return {"message": "Welcome to Smart Learning Companion API", "docs_url": "/docs"}


# --- SKEMA REQUEST PYDANTIC ---

class SessionCreate(BaseModel):
    title: str

class SessionUpdate(BaseModel):
    learning_goal: Optional[str] = None
    progress: Optional[int] = None
    current_roadmap: Optional[str] = None

class QuizResultCreate(BaseModel):
    topic: str
    score: int


# --- ENDPOINT MANAJEMEN SESI ---

@app.post("/sessions")
async def create_session(session: SessionCreate, db: Session = Depends(get_db)):
    new_session = models.ChatSession(title=session.title)
    db.add(new_session)
    db.commit()
    db.refresh(new_session)
    return {"id": new_session.id, "title": new_session.title}

@app.get("/sessions")
async def get_sessions(db: Session = Depends(get_db)):
    return db.query(models.ChatSession).order_by(models.ChatSession.created_at.desc()).all()

@app.delete("/sessions/{session_id}")
async def delete_session(session_id: str, db: Session = Depends(get_db)):
    session_to_delete = db.query(models.ChatSession).filter(models.ChatSession.id == session_id).first()
    if session_to_delete:
        db.delete(session_to_delete)
        db.commit()
        return {"message": f"Sesi {session_id} berhasil dihapus"}
    return {"error": "Sesi tidak ditemukan"}

# Endpoint Baru: Memperbarui Data Sesi (Progress, Roadmap, Goal)
@app.patch("/sessions/{session_id}")
async def update_session_data(session_id: str, data: SessionUpdate, db: Session = Depends(get_db)):
    session = db.query(models.ChatSession).filter(models.ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Sesi tidak ditemukan")
    
    if data.learning_goal is not None:
        session.learning_goal = data.learning_goal
    if data.progress is not None:
        session.progress = data.progress
    if data.current_roadmap is not None:
        session.current_roadmap = data.current_roadmap
        
    db.commit()
    return {"message": "Data sesi berhasil diperbarui"}


# --- ENDPOINT LOG AGENT TIMELINE ---

@app.get("/sessions/{session_id}/logs")
async def get_agent_logs(session_id: str, db: Session = Depends(get_db)):
    logs = db.query(models.AgentActivity).filter(
        models.AgentActivity.session_id == session_id
    ).order_by(models.AgentActivity.created_at.asc()).all()
    
    formatted_logs = []
    for log in logs:
        formatted_logs.append({
            "agent_name": log.agent_name,
            "action_detail": log.workflow_history,
            "timestamp": log.created_at.strftime("%H:%M:%S") if log.created_at else "N/A"
        })
    return formatted_logs


# --- ENDPOINT RIWAYAT CHAT PER SESI ---

@app.get("/sessions/{session_id}/history")
async def get_session_history(session_id: str, db: Session = Depends(get_db)):
    messages = db.query(models.ChatMessage).filter(
        models.ChatMessage.session_id == session_id
    ).order_by(models.ChatMessage.created_at.asc()).all()
    return messages


# --- ENDPOINT KUIS DAN EVALUASI ---

@app.post("/sessions/{session_id}/quiz")
async def save_quiz_result(session_id: str, result: QuizResultCreate, db: Session = Depends(get_db)):
    # Simpan jejak skor ke GuestProfile/QuizHistory yang terikat dengan sesi, logika ini dengan ID user/guest yang sedang aktif jika sudah diimplementasikan).
    new_quiz = models.QuizHistory(
        guest_id=session_id,
        topic=result.topic,
        score=result.score
    )
    db.add(new_quiz)
    db.commit()
    return {"message": "Hasil kuis berhasil dicatat"}

@app.get("/sessions/{session_id}/quiz")
async def get_quiz_history(session_id: str, db: Session = Depends(get_db)):
    history = db.query(models.QuizHistory).filter(models.QuizHistory.guest_id == session_id).all()
    return history


# --- ENDPOINT DOKUMEN DAN GLOSARIUM ---

@app.post("/documents/auto-glossary")
async def extract_glossary(
    file: UploadFile = File(...), 
    session_id: str = Form(...),
    db: Session = Depends(get_db)
):
    try:
        content = await file.read()
        file_ext = os.path.splitext(file.filename)[1].lower()
        
        extracted_text = ""
        if file_ext == '.pdf':
            pdf_reader = PyPDF2.PdfReader(io.BytesIO(content))
            for page in pdf_reader.pages:
                text = page.extract_text()
                if text:
                    extracted_text += text + "\n"
        elif file_ext == '.txt':
            extracted_text = content.decode('utf-8', errors='ignore')
        else:
            raise HTTPException(status_code=400, detail="Format tidak didukung untuk ekstraksi")

        sample_text = extracted_text[:15000]

        prompt = f"""
        Berdasarkan teks materi berikut, ekstrak 5-10 istilah penting (jargon/konsep teknis) beserta definisinya.
        Kembalikan HANYA dalam format JSON dengan struktur seperti ini:
        {{
            "glossary": [
                {{"term": "Istilah 1", "definition": "Definisi istilah 1."}}
            ]
        }}
        Jangan tambahkan teks markdown seperti ```json di luar struktur.

        Teks:
        {sample_text}
        """

        model = genai.GenerativeModel('gemini-2.5-flash')
        response = model.generate_content(prompt)
        
        try:
            clean_json = response.text.replace("```json", "").replace("```", "").strip()
            glossary_data = json.loads(clean_json)
            
            session = db.query(models.ChatSession).filter(models.ChatSession.id == session_id).first()
            if session:
                session.glossary_data = json.dumps(glossary_data.get("glossary", []))
                db.commit()
            
            return glossary_data
        except json.JSONDecodeError:
             return {"glossary": []}

    except Exception as e:
        print(f"Error extracting glossary: {e}")
        return {"glossary": []}