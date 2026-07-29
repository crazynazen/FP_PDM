from langgraph.graph import StateGraph, END
from langchain_core.messages import AIMessage
from app.agents.state import AgentState
from app.services.rag_service import rag_service
from app.services.gemini_service import gemini_service
from app.database import SessionLocal
from app import models

# PLANNER AGENT
def planner_node(state: AgentState):
    prompt = f"""Analisis pertanyaan pengguna ini: '{state['user_message']}'. Buat rencana singkat (1-2 kalimat) mengenai apa yang harus dicari oleh sistem dan poin apa saja yang harus dijawab."""
    plan = gemini_service.generate_answer(prompt)
    return {"plan": plan}

# KNOWLEDGE AGENT
def knowledge_node(state: AgentState):
    context = rag_service.query_context(
        query_text=state['user_message'], 
        session_id=state['session_id'],
        n_results=4
    )
    return {"knowledge_context": context}

# LEARNING AGENT
def learning_node(state: AgentState):
    # Lokasi logika AutoGLossary dan Flashcard Generator
    return {"learning_materials": {"status": "Standby"}}

# ROADMAP AGENT
def roadmap_node(state: AgentState):
    """Mengecek progress belajar dan memperbarui Roadmap adaptif di SQLite."""
    db = SessionLocal()
    try:
        session_id = state['session_id']
        
        # Memastikan pengguna memiliki profil (jika tidak, otomatis buat profil baru)
        profile = db.query(models.GuestProfile).filter(models.GuestProfile.id == session_id).first()
        if not profile:
            profile = models.GuestProfile(id=session_id, progress=0, goal="Belum ditentukan")
            db.add(profile)
            db.commit()
            db.refresh(profile)

        # Memastikan pengguna memiliki roadmap
        roadmap = db.query(models.Roadmap).filter(models.Roadmap.guest_id == session_id).first()
        if not roadmap:
            roadmap = models.Roadmap(guest_id=session_id, current_roadmap="Menunggu interaksi awal.", completion=0)
            db.add(roadmap)
            db.commit()

        # Mengevaluasi progress dengan LLM
        prompt_eval = f"""Anda adalah Roadmap Agent. Evaluasi interaksi berikut. 
        Pertanyaan Pengguna: {state['user_message']}
        Rencana Sistem: {state['plan']}
        Berdasarkan pertanyaan tersebut, berikan rekomendasi 1-2 langkah konkret materi apa yang harus dipelajari pengguna selanjutnya!"""
        
        rekomendasi_baru = gemini_service.generate_answer(prompt_eval)

        # Mengupdate logika progress seiring berjalannya pembelajaran
        if len(state.get('knowledge_context', '')) > 50:
            profile.progress = min(100, profile.progress + 5)
            roadmap.completion = profile.progress
            
        roadmap.current_roadmap = rekomendasi_baru
        
        # Menyimpan perubahan secara permanen
        db.commit()
        
        return {"roadmap_status": f"Progress saat ini: {profile.progress}%. Rekomendasi: {rekomendasi_baru}"}
        
    except Exception as e:
        return {"roadmap_status": f"Gagal memuat memory adaptif: {str(e)}"}
    finally:
        db.close()

# REFLECTION AGENT
def reflection_node(state: AgentState):
    # Menggunakan .get() agar aman dan mencegah KeyError
    history = state.get('history_context', '')
    plan = state.get('plan', '')
    knowledge = state.get('knowledge_context', '')
    user_msg = state.get('user_message', '')

    prompt = f"""Anda adalah Tutor Pribadi AI yang cerdas dan interaktif.
Prioritaskan menjawab berdasarkan [KONTEKS MATERI]. Jika informasi tidak ada di konteks, gunakan pengetahuan umum dan beri tanda (*Catatan: Jawaban berdasarkan pengetahuan umum*).

[RENCANA SISTEM]
{plan}

[KONTEKS MATERI]
{knowledge}

[RIWAYAT PERCAKAPAN]
{history if history else "Belum ada percakapan."}

Pertanyaan Pengguna: {user_msg}
Jawaban Anda (efisien dan akurat):"""
    
    final_answer = gemini_service.generate_answer(prompt)
    return {
        "final_response": final_answer, 
        "messages": [AIMessage(content=final_answer)]
    }

# WORKFLOW LANGGRAPH
workflow = StateGraph(AgentState)

workflow.add_node("planner", planner_node)
workflow.add_node("knowledge", knowledge_node)
workflow.add_node("learning", learning_node)
workflow.add_node("roadmap", roadmap_node)
workflow.add_node("reflection", reflection_node)

# Mengatur Sequential Execution
workflow.set_entry_point("planner")
workflow.add_edge("planner", "knowledge")
workflow.add_edge("knowledge", "learning")
workflow.add_edge("learning", "roadmap")
workflow.add_edge("roadmap", "reflection")
workflow.add_edge("reflection", END)

# Compile LangGraph untuk diekspor
app_graph = workflow.compile()