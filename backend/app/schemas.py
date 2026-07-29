from pydantic import BaseModel
from datetime import datetime

class SessionCreate(BaseModel):
    title: str

class MessageResponse(BaseModel):
    role: str
    content: str
    created_at: datetime

    class Config:
        from_attributes = True

class SessionResponse(BaseModel):
    id: str
    title: str
    created_at: datetime

    class Config:
        from_attributes = True

from typing import Optional, List

class ChatRequest(BaseModel):
    session_id: str
    message: str

class GuestProfileResponse(BaseModel):
    id: str
    goal: Optional[str] = None
    preferred_learning_style: Optional[str] = None
    weak_topic: Optional[str] = None
    progress: int
    
    class Config:
        from_attributes = True

class RoadmapResponse(BaseModel):
    id: int
    guest_id: str
    current_roadmap: Optional[str] = None
    completion: int
    
    class Config:
        from_attributes = True

class AgentActivityResponse(BaseModel):
    id: int
    session_id: str
    agent_name: str
    workflow_history: str
    created_at: datetime
    
    class Config:
        from_attributes = True