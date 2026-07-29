from typing import TypedDict, Annotated, Dict
from langgraph.graph.message import add_messages
from langchain_core.messages import BaseMessage

class AgentState(TypedDict):
    # Menyimpan riwayat percakapan untuk kompatibilitas LangGraph
    messages: Annotated[list[BaseMessage], add_messages]
    
    # Metadata Sesi
    session_id: str
    user_message: str
    history_context: str
    
    # Memori yang diisi oleh masing-masing agen
    plan: str
    knowledge_context: str
    learning_materials: Dict[str, str]
    roadmap_status: str
    reflection_notes: str
    
    # Hasil akhir
    final_response: str