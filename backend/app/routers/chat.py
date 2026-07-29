from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app import models
from app.agents.graph import app_graph
from langchain_core.messages import HumanMessage

router = APIRouter(prefix="/chat", tags=["Chat"])

class ChatRequest(BaseModel):
    message: str
    session_id: str = "default_user" 

@router.post("")
async def chat_with_ai(request: ChatRequest, db: Session = Depends(get_db)):
    session_id = request.session_id
    user_message = request.message

    print(f"\n📩 USER MESSAGES: '{user_message}'")

    # Menarik riwayat percakapan lama dari SQLite (6 pesan terakhir)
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

    # Menyimpan pesan user ke SQLite
    new_user_msg = models.ChatMessage(session_id=session_id, role="user", content=user_message)
    db.add(new_user_msg)
    db.commit()

    # Menyiapkan State Awal untuk LangGraph
    initial_state = {
        "messages": [HumanMessage(content=user_message)],
        "session_id": session_id,
        "user_message": user_message,
        "history_context": history_context
    }

    # Eksekusi Workflow 5 Agen LangGraph
    print("Mengeksekusi Agentic Workflow (Planner -> Knowledge -> Learning -> Roadmap -> Reflection)...")
    try:
        result_state = app_graph.invoke(initial_state)
        final_answer = result_state.get("final_response", "Maaf, terjadi kesalahan saat memproses jawaban.")
        
        # PENCATATAN LOG AKTIVITAS AGEN KE SQLITE
        planner_log = models.AgentActivity(
            session_id=session_id, 
            agent_name="Planner Agent", 
            workflow_history=f"Membuat rencana: {result_state.get('plan', 'Tidak ada rencana')}"
        )
        db.add(planner_log)

        knowledge_context = result_state.get('knowledge_context', '')
        knowledge_log = models.AgentActivity(
            session_id=session_id, 
            agent_name="Knowledge Agent", 
            workflow_history=f"Berhasil menarik {len(knowledge_context)} karakter teks dari ChromaDB."
        )
        db.add(knowledge_log)
        
        db.commit()
        print("📝 Log Aktivitas Agen berhasil dicatat di SQLite.")
        
    except Exception as e:
        error_msg = f"[Error Sistem]: Gagal mengeksekusi workflow agen. Detail: {str(e)}"
        final_answer = error_msg

    # Menyimpan jawaban AI ke SQLite
    ai_msg = models.ChatMessage(session_id=session_id, role="ai", content=final_answer)
    db.add(ai_msg)
    db.commit()
    print(f"WORKFLOW SELESAI & TERSIMPAN. Total Panjang: {len(final_answer)} karakter.\n")

    return {"response": final_answer}

@router.post("/reset")
def reset_chat(request: dict, db: Session = Depends(get_db)):
    """Menghapus riwayat chat hanya untuk sesi yang dipilih dari database."""
    session_id = request.get("session_id", "default_user")
    
    db.query(models.ChatMessage).filter(models.ChatMessage.session_id == session_id).delete()
    db.commit()
    
    return {"status": "success", "message": f"Riwayat chat untuk {session_id} berhasil dihapus dari database."}

@router.get("/logs/{session_id}")
def get_agent_activity_logs(session_id: str, db: Session = Depends(get_db)):
    """Mengambil riwayat aktivitas agen untuk ditampilkan di frontend."""
    logs = db.query(models.AgentActivity).filter(
        models.AgentActivity.session_id == session_id
    ).order_by(models.AgentActivity.created_at.asc()).all()
    
    return {"session_id": session_id, "logs": logs}


@router.get("/profile/{session_id}")
def get_adaptive_profile(session_id: str, db: Session = Depends(get_db)):
    """Mengambil Learning Profile dan Roadmap pengguna untuk halaman Dashboard."""
    
    # Tarik data dari SQLite
    profile = db.query(models.GuestProfile).filter(models.GuestProfile.id == session_id).first()
    roadmap = db.query(models.Roadmap).filter(models.Roadmap.guest_id == session_id).first()
    
    if not profile:
        return {"status": "empty", "message": "Belum ada profil belajar untuk sesi ini."}
        
    return {
        "session_id": session_id,
        "progress_percentage": profile.progress,
        "learning_goal": profile.goal,
        "current_roadmap": roadmap.current_roadmap if roadmap else "Belum ada peta belajar.",
        "weak_topic": profile.weak_topic or "Belum terdeteksi"
    }