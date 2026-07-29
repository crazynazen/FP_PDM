from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from langchain_core.messages import HumanMessage
from app.database import get_db, SessionLocal
from app import models
from app.agents.graph import app_graph

router = APIRouter(prefix="/chat", tags=["Chat"])

class ChatRequest(BaseModel):
    message: str
    session_id: str = "default_user" 

@router.post("")
async def chat_with_ai(request: ChatRequest, db: Session = Depends(get_db)):
    session_id = request.session_id
    user_message = request.message

    print(f"\n📩 USER MESSAGES: '{user_message}'")

    # Menarik riwayat percakapan lama dari SQLite
    recent_history = db.query(models.ChatMessage).filter(
        models.ChatMessage.session_id == session_id
    ).order_by(models.ChatMessage.created_at.desc()).limit(6).all()
    
    recent_history.reverse()
    history_context = ""
    if recent_history:
        history_context = "\n".join([
            f"{'User' if msg.role == 'user' else 'AI'}: {msg.content}"
            for msg in recent_history
        ])

    # Menyimpan pesan baru pengguna ke SQLite
    new_user_msg = models.ChatMessage(session_id=session_id, role="user", content=user_message)
    db.add(new_user_msg)
    db.commit()

    # Menyiapkan Data Awal (State) untuk Workflow Agentic
    initial_state = {
        "messages": [HumanMessage(content=user_message)],
        "session_id": session_id,
        "user_message": user_message,
        "history_context": history_context
    }

    # Eksekusi 5 Agent melalui LangGraph
    print("🤖 Mengeksekusi Agentic Workflow (Planner -> Knowledge -> Learning -> Roadmap -> Reflection)...")
    try:
        result_state = app_graph.invoke(initial_state)
        final_answer = result_state["final_response"]
    except Exception as e:
        error_msg = f"[Error Sistem]: Gagal mengeksekusi workflow agen. Detail: {str(e)}"
        final_answer = error_msg

    # Menyimpan jawaban akhir AI ke SQLite
    ai_msg = models.ChatMessage(session_id=session_id, role="ai", content=final_answer)
    db.add(ai_msg)
    db.commit()
    print(f"✅ WORKFLOW SELESAI & TERSIMPAN. Total Panjang: {len(final_answer)} karakter.\n")

    # Mengembalikan response (Catatan: Streaming dilepas sementara demi stabilitas Graph State)
    return {"response": final_answer}

@router.post("/reset")
def reset_chat(request: dict, db: Session = Depends(get_db)):
    """Menghapus riwayat chat hanya untuk sesi yang dipilih dari database."""
    session_id = request.get("session_id", "default_user")
    
    db.query(models.ChatMessage).filter(models.ChatMessage.session_id == session_id).delete()
    db.commit()
    
    return {"status": "success", "message": f"Riwayat chat untuk {session_id} berhasil dihapus dari database."}