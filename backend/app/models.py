from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
from .database import Base

def generate_uuid():
    return str(uuid.uuid4())

class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(String, primary_key=True, default=generate_uuid, index=True)
    title = Column(String, default="Sesi Analisis Baru")
    created_at = Column(DateTime, default=datetime.utcnow)

    learning_goal = Column(Text, nullable=True)
    progress = Column(Integer, default=0)
    current_roadmap = Column(Text, nullable=True)
    glossary_data = Column(Text, nullable=True)

    messages = relationship("ChatMessage", back_populates="session", cascade="all, delete")

class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, ForeignKey("chat_sessions.id"))
    role = Column(String)
    content = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("ChatSession", back_populates="messages")

class GuestProfile(Base):
    __tablename__ = "guest_profiles"

    id = Column(String, primary_key=True, default=generate_uuid, index=True)
    goal = Column(String, nullable=True)
    preferred_learning_style = Column(String, nullable=True)
    weak_topic = Column(Text, nullable=True)
    progress = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

class Roadmap(Base):
    __tablename__ = "roadmaps"

    id = Column(Integer, primary_key=True, index=True)
    guest_id = Column(String, ForeignKey("guest_profiles.id"))
    current_roadmap = Column(Text, nullable=True) 
    completion = Column(Integer, default=0)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class QuizHistory(Base):
    __tablename__ = "quiz_history"

    id = Column(Integer, primary_key=True, index=True)
    guest_id = Column(String, ForeignKey("guest_profiles.id"))
    topic = Column(String)
    score = Column(Integer)
    taken_at = Column(DateTime, default=datetime.utcnow)

class AgentActivity(Base):
    __tablename__ = "agent_logs"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, ForeignKey("chat_sessions.id"))
    agent_name = Column(String)
    workflow_history = Column(Text) 
    created_at = Column(DateTime, default=datetime.utcnow)