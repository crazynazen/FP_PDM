import React, { useState, useEffect } from 'react';

function DashboardPage({ setCurrentView, setActiveSessionId }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

  useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/sessions`);
      if (response.ok) {
        const data = await response.json();
        setSessions(data);
      }
    } catch (error) {
      console.error("Gagal mengambil data sesi:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSession = async () => {
    const title = prompt("Masukkan nama sesi belajar baru:");
    if (!title || !title.trim()) return;

    try {
      const response = await fetch(`${API_BASE_URL}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() })
      });
      
      if (response.ok) {
        const newSession = await response.json();
        openSession(newSession.id);
      } else {
        alert("Gagal membuat sesi di server.");
      }
    } catch (error) {
      alert("Gagal terhubung ke server.");
    }
  };

  const openSession = (sessionId) => {
    setActiveSessionId(sessionId);
    setCurrentView('chatbot');
  };

  const deleteSession = async (sessionId, e) => {
    e.stopPropagation();
    if (!window.confirm("Apakah Anda yakin ingin menghapus sesi ini?")) return;
    
    try {
      const response = await fetch(`${API_BASE_URL}/sessions/${sessionId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        fetchSessions();
      }
    } catch (error) {
      console.error("Gagal menghapus sesi:", error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 p-10 font-sans">
      <div className="max-w-6xl mx-auto">
        
        {/* Header Dashboard */}
        <div className="flex justify-between items-center mb-10 border-b border-gray-800 pb-6">
          <div>
            <h1 className="text-3xl font-bold text-emerald-400 mb-2">Dashboard Ruang Belajar</h1>
            <p className="text-gray-400 text-sm">Pilih sesi untuk melanjutkan belajar atau buat sesi baru.</p>
          </div>
          <button
            onClick={handleCreateSession}
            className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-emerald-900/20 transition-all flex items-center"
          >
            <span className="mr-2 text-lg">+</span> Buat Sesi Baru
          </button>
        </div>

        {/* Area Daftar Sesi */}
        {loading ? (
          <div className="flex justify-center items-center h-40">
            <p className="text-emerald-500 animate-pulse">Memuat daftar sesi...</p>
          </div>
        ) : sessions.length === 0 ? (
          <div className="bg-gray-850 p-12 rounded-2xl border border-gray-800 text-center shadow-inner">
            <div className="text-4xl mb-4">📚</div>
            <p className="text-gray-300 font-semibold mb-2">Belum ada sesi belajar yang dibuat.</p>
            <p className="text-gray-500 text-sm">Klik tombol "Buat Sesi Baru" di atas untuk memulai.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sessions.map((session) => (
              <div
                key={session.id}
                onClick={() => openSession(session.id)}
                className="bg-gray-850 border border-gray-800 hover:border-emerald-500/50 p-6 rounded-2xl cursor-pointer transition-all hover:shadow-[0_0_20px_rgba(16,185,129,0.15)] group relative flex flex-col h-full"
              >
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-gray-200 mb-3 pr-6 truncate" title={session.title}>
                    {session.title}
                  </h3>
                  <p className="text-xs text-gray-500 mb-4">ID: {session.id}</p>
                </div>
                
                <div className="mt-auto">
                  <div className="w-full bg-gray-900 rounded-full h-2 mb-2 overflow-hidden border border-gray-800">
                    <div 
                      className="bg-emerald-500 h-2 rounded-full transition-all duration-1000" 
                      style={{ width: `${session.progress || 0}%` }}
                    ></div>
                  </div>
                  <p className="text-xs text-emerald-500 font-semibold text-right">
                    {session.progress || 0}% Tuntas
                  </p>
                </div>
                
                {/* Tombol Hapus (Muncul saat di-hover) */}
                <button 
                  onClick={(e) => deleteSession(session.id, e)}
                  className="absolute top-4 right-4 text-gray-600 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity bg-gray-900 hover:bg-red-500/10 w-8 h-8 rounded-full flex items-center justify-center"
                  title="Hapus Sesi"
                >
                  ✖
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default DashboardPage;