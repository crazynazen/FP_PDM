import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import GlossaryPanel from './GlossaryPanel';
import AgentTimeline from './AgentTimeline';
import QuizWidget from './QuizWidget';

function ChatbotPage({ setCurrentView, activeSessionId, setActiveSessionId }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const [uploadStatus, setUploadStatus] = useState("");
  const [documents, setDocuments] = useState([]);
  const [sessionTitle, setSessionTitle] = useState("Ruang Belajar");
  const [sessionProgress, setSessionProgress] = useState(0);
  const [agentLogs, setAgentLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [glossaryData, setGlossaryData] = useState([]);
  const [isExtractingGlossary, setIsExtractingGlossary] = useState(false);
  const messagesEndRef = useRef(null);
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

  useEffect(() => {
    if (activeSessionId) {
      loadSessionData(activeSessionId);
    }
  }, [activeSessionId]);

  useEffect(() => {
    let interval;
    if (loading) {
      const agentSteps = [
        "⏳ Planner Agent menganalisis instruksi...",
        "🔍 Knowledge Agent menelusuri RAG...",
        "🧠 Learning Agent mengevaluasi konteks...",
        "🧭 Roadmap Agent memperbarui memori...",
        "✨ Reflection Agent menyusun jawaban..."
      ];
      let step = 0;
      setLoadingText(agentSteps[0]);

      interval = setInterval(() => {
        step++;
        if (step < agentSteps.length) {
          setLoadingText(agentSteps[step]);
        } else {
          setLoadingText(agentSteps[agentSteps.length - 1]);
        }
      }, 2000);
    } else {
      setLoadingText("");
    }
    return () => clearInterval(interval);
  }, [loading]);

  const loadSessionData = async (sessionId) => {
    setMessages([]); setDocuments([]); setUploadStatus(""); setGlossaryData([]); setIsExtractingGlossary(false);
    try {
      const chatRes = await fetch(`${API_BASE_URL}/sessions/${sessionId}/history`);
      if (chatRes.ok) {
        const historyData = await chatRes.json();
        const formattedHistory = historyData.map(msg => ({ text: msg.content, isAi: msg.role === 'ai' }));
        setMessages(formattedHistory.length > 0 ? formattedHistory : [{ text: "Halo! Ruang belajar siap. Silakan unggah dokumen atau mulai diskusi.", isAi: true }]);
      }
      const docRes = await fetch(`${API_BASE_URL}/documents?session_id=${sessionId}`);
      if (docRes.ok) {
        const docData = await docRes.json();
        setDocuments(docData.filenames || []);
      }
      const sessionsRes = await fetch(`${API_BASE_URL}/sessions`);
      if (sessionsRes.ok) {
        const allSessions = await sessionsRes.json();
        const currentSession = allSessions.find(s => s.id === sessionId);
        if (currentSession) {
          setSessionTitle(currentSession.title);
          setSessionProgress(currentSession.progress || 0);
          if (currentSession.glossary_data) {
             try { setGlossaryData(JSON.parse(currentSession.glossary_data)); } catch(e) {}
          }
        }
      }
      fetchAgentLogs();
    } catch (error) { console.error("Gagal mengambil data sesi:", error); }
  };

  const extractQuizData = (text) => {
    if (!text || typeof text !== 'string') return null;
    
    try {
        const parsed = JSON.parse(text);
        if (parsed.quiz_questions) return parsed.quiz_questions;
    } catch(e) {}

    const markdownMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (markdownMatch) {
        try {
            const parsed = JSON.parse(markdownMatch[1].trim());
            if (parsed.quiz_questions) return parsed.quiz_questions;
        } catch(e) {}
    }

    const braceMatch = text.match(/\{[\s\S]*"quiz_questions"[\s\S]*\}/i);
    if (braceMatch) {
        try {
            const parsed = JSON.parse(braceMatch[0]);
            if (parsed.quiz_questions) return parsed.quiz_questions;
        } catch(e) {}
    }

    return null;
  };

  const handleSendMessage = async (e, customPrompt = null) => {
    if (e) e.preventDefault();
    const userMessage = customPrompt || input;
    if (!userMessage.trim() || loading || !activeSessionId) return;

    const displayMessage = customPrompt ? `🤖 [Sistem Aksi] Menjalankan perintah otomatis...` : userMessage;
    setMessages(prev => [...prev, { text: displayMessage, isAi: false }, { text: "", isAi: true }]);
    if (!customPrompt) setInput("");
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage, session_id: activeSessionId }),
      });
      
      if (!response.ok) throw new Error("Gagal merespons dari server");
      const contentType = response.headers.get("content-type");

      if (contentType && contentType.includes("application/json")) {
        const data = await response.json();
        
        let aiReply = "";
        if (typeof data === 'string') aiReply = data;
        else {
          aiReply = data.content || data.answer || data.response || data.reply || data.output || data.text;
          if (!aiReply && data.message) aiReply = typeof data.message === 'string' ? data.message : data.message.content;
          if (!aiReply || typeof aiReply !== 'string') aiReply = JSON.stringify(data, null, 2);
        }

        // Terapkan Pengekstrak Pintar
        const extractedQuiz = (data.quiz_questions ? data.quiz_questions : null) || extractQuizData(aiReply);

        if (extractedQuiz && Array.isArray(extractedQuiz)) {
          setMessages(prev => {
            const newMessages = [...prev];
            newMessages[newMessages.length - 1] = {
              text: "Silakan kerjakan evaluasi pemahaman berikut:",
              isAi: true, isQuiz: true, quizData: extractedQuiz
            };
            return newMessages;
          });
          setLoading(false);
          return;
        }
        
        setMessages(prev => {
          const newMessages = [...prev];
          newMessages[newMessages.length - 1].text = String(aiReply);
          return newMessages;
        });
      
      } else {
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let aiFullText = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          aiFullText += decoder.decode(value, { stream: true });
          
          setMessages(prev => {
            const newMessages = [...prev];
            newMessages[newMessages.length - 1].text = aiFullText; 
            return newMessages;
          });
        }

        const extractedQuiz = extractQuizData(aiFullText);
        if (extractedQuiz && Array.isArray(extractedQuiz)) {
            setMessages(prev => {
                const newMessages = [...prev];
                newMessages[newMessages.length - 1] = {
                    text: "Silakan kerjakan evaluasi pemahaman berikut:",
                    isAi: true, isQuiz: true, quizData: extractedQuiz 
                };
                return newMessages;
            });
        }
      }
    } catch (error) {
      setMessages(prev => {
        const newMessages = [...prev];
        newMessages[newMessages.length - 1].text = "Maaf, terjadi kesalahan saat merender balasan server.";
        return newMessages;
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUploadDocument = async (e) => {
    e.preventDefault();
    if (!file || !activeSessionId) return setUploadStatus("Silahkan pilih file terlebih dahulu.");
    setUploadStatus("Memproses RAG...");
    
    const formData = new FormData();
    formData.append("file", file);
    formData.append("session_id", activeSessionId);

    try {
      const response = await fetch(`${API_BASE_URL}/documents/upload`, { method: 'POST', body: formData });
      const data = await response.json();
      
      if (response.ok) {
        setUploadStatus(`Sukses. Ekstraksi glosarium...`);
        setIsExtractingGlossary(true);
        const glossaryFormData = new FormData();
        glossaryFormData.append("file", file);
        glossaryFormData.append("session_id", activeSessionId);

        try {
          const glossaryRes = await fetch(`${API_BASE_URL}/documents/auto-glossary`, { method: 'POST', body: glossaryFormData });
          if (glossaryRes.ok) {
            const glossaryJson = await glossaryRes.json();
            if (glossaryJson.glossary) setGlossaryData(glossaryJson.glossary);
          }
        } catch (error) {} finally { setIsExtractingGlossary(false); }

        setFile(null); e.target.reset(); setUploadStatus("Siap.");
        
        const docRes = await fetch(`${API_BASE_URL}/documents?session_id=${activeSessionId}`);
        if (docRes.ok) {
          const docData = await docRes.json();
          setDocuments(docData.filenames || []);
        }
        setMessages(prev => [...prev, { text: `[Sistem] Dokumen "${data.filename}" berhasil diunggah. Database vektor siap.`, isAi: true }]);
      } else {
        setUploadStatus(`Gagal: ${data.detail || "Terjadi kesalahan"}`);
      }
    } catch (error) { setUploadStatus("Gagal terhubung."); }
  };

  const handleDeleteDocument = async (filename) => {
    if (!window.confirm(`Hapus "${filename}"?`)) return;
    try {
      const response = await fetch(`${API_BASE_URL}/documents/${encodeURIComponent(filename)}?session_id=${activeSessionId}`, { method: 'DELETE' });
      if (response.ok) {
        setMessages(prev => [...prev, { text: `[Sistem] Dokumen "${filename}" dihapus.`, isAi: true }]);
        const docRes = await fetch(`${API_BASE_URL}/documents?session_id=${activeSessionId}`);
        if (docRes.ok) {
          const docData = await docRes.json();
          setDocuments(docData.filenames || []);
        }
      }
    } catch (error) {}
  };

  const fetchAgentLogs = async () => {
    if (!activeSessionId) return;
    setLoadingLogs(true);
    try {
      const response = await fetch(`${API_BASE_URL}/sessions/${activeSessionId}/logs`);
      if (response.ok) {
        const data = await response.json();
        setAgentLogs(data);
      }
    } catch (error) {}
    setLoadingLogs(false);
  };

  useEffect(() => {
    if (!loading && messages.length > 0) fetchAgentLogs();
  }, [loading, activeSessionId]);

  return (
    <div className="flex h-screen bg-gray-900 text-gray-100 font-sans overflow-hidden">
      
      <div className="w-80 bg-gray-850 flex flex-col border-r border-gray-700 h-full shadow-2xl z-10 flex-shrink-0">
        <div className="p-5 border-b border-gray-750">
          <button 
            onClick={() => {
              if (setActiveSessionId) setActiveSessionId(null);
              setCurrentView('dashboard');
            }} 
            className="flex items-center text-xs font-bold text-white bg-gray-800 hover:bg-gray-700 border border-gray-700 p-2.5 rounded-lg transition-colors mb-4 w-full justify-center"
          >
            ← Kembali ke Dashboard
          </button>
          <div className="bg-emerald-600/10 border border-emerald-500/30 p-4 rounded-xl">
            <h2 className="text-emerald-400 font-bold text-sm mb-1">Repositori Sesi</h2>
            <div className="w-full bg-gray-900 rounded-full h-1.5 mt-2">
              <div className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500" style={{ width: `${sessionProgress}%` }}></div>
            </div>
            <p className="text-[10px] text-emerald-500/70 mt-1 text-right">{sessionProgress}% Tuntas</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {documents.length === 0 ? (
            <div className="text-center text-xs text-gray-500 mt-10">Belum ada dokumen yang diunggah.</div>
          ) : (
            documents.map((doc, idx) => (
              <div key={idx} className="bg-gray-800 border border-gray-750 rounded-lg p-3 flex justify-between items-center group">
                <div className="flex items-center overflow-hidden">
                  <span className="text-gray-400 mr-2">📄</span>
                  <span className="text-xs text-gray-300 truncate" title={doc}>{doc}</span>
                </div>
                <button onClick={() => handleDeleteDocument(doc)} className="opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-400 ml-2" title="Hapus Dokumen">✖</button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col bg-gray-800 min-w-[400px]">
        <div className="p-4 bg-gray-900 border-b border-gray-750 flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-3 h-3 rounded-full bg-emerald-500 mr-3 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.6)]"></div>
            <span className="text-sm font-semibold text-gray-200">{sessionTitle}</span>
          </div>
        </div>

        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          {messages.map((msg, index) => (
            <div key={index} className={`flex ${msg.isAi ? 'justify-start' : 'justify-end'}`}>
              <div className={`max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed shadow-sm ${
                  msg.isAi ? 'bg-gray-850 text-gray-200 rounded-tl-none border border-gray-750 prose prose-invert prose-sm' : 'bg-emerald-700 text-white rounded-tr-none shadow-emerald-900/20'
                }`}>
                {msg.isQuiz ? (
                  <div className="flex flex-col">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{String(msg.text)}</ReactMarkdown>
                    <QuizWidget 
                      quizData={msg.quizData} 
                      sessionId={activeSessionId}
                      onComplete={() => loadSessionData(activeSessionId)} 
                    />
                  </div>
                ) : msg.isAi ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{String(msg.text)}</ReactMarkdown>
                ) : (
                  String(msg.text)
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-gray-850 text-emerald-400 p-4 rounded-2xl rounded-tl-none border border-emerald-900/50 text-sm flex items-center space-x-3 shadow-md shadow-emerald-900/10">
                <div className="flex space-x-1.5">
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce"></span>
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce [animation-delay:0.2s]"></span>
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce [animation-delay:0.4s]"></span>
                </div>
                <span className="animate-pulse font-medium tracking-wide">{loadingText}</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 bg-gray-900 border-t border-gray-800 flex flex-col space-y-4 shadow-[0_-10px_30px_rgba(0,0,0,0.3)] z-10 relative">
          <div className="flex space-x-3 items-center">
            <form onSubmit={handleUploadDocument} className="flex flex-1 items-center bg-gray-850 p-1.5 rounded-xl border border-gray-750 max-w-xs">
              <input type="file" accept=".pdf,.txt" onChange={(e) => setFile(e.target.files[0])} className="w-full text-xs text-gray-400 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gray-750 file:text-gray-300 hover:file:bg-gray-700 cursor-pointer"/>
              <button type="submit" className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs font-bold text-white transition disabled:opacity-50" disabled={!file || loading}>Unggah</button>
            </form>

            <div className="flex flex-1 space-x-2 justify-end">
              <button type="button" disabled={loading || documents.length === 0} onClick={() => handleSendMessage(null, "Berdasarkan materi di sesi ini, buatkan daftar pertanyaan penting (Flashcards) dalam bentuk TABEL MARKDOWN (No, Pertanyaan, Kunci Jawaban).")} className="py-2 px-3 bg-purple-900/30 hover:bg-purple-800/40 border border-purple-500/30 text-purple-300 rounded-xl text-xs font-semibold transition disabled:opacity-30">✨ Flashcard</button>
              <button type="button" disabled={loading || documents.length === 0} onClick={() => handleSendMessage(null, "Buatkan Peta Belajar (Roadmap) terstruktur berdasarkan materi di sesi ini.")} className="py-2 px-3 bg-blue-900/30 hover:bg-blue-800/40 border border-blue-500/30 text-blue-300 rounded-xl text-xs font-semibold transition disabled:opacity-30">🗺️ Peta Belajar</button>
              <button type="button" disabled={loading || documents.length === 0} onClick={() => handleSendMessage(null, "Analisis riwayat obrolan dan pemahaman saya di sesi ini. Jika saya sudah cukup paham, buatkan 3 pertanyaan kuis studi kasus TINGKAT LANJUT (Sulit). Jika saya masih awal belajar, buatkan 3 soal dasar. Format WAJIB JSON: {\"quiz_questions\": [{\"question\": \"...\", \"options\": [\"A\", \"B\", \"C\", \"D\"], \"correct_answer\": \"Jawaban Tepat Sesuai Teks Array\"}]}")} className="py-2 px-3 bg-rose-900/30 hover:bg-rose-800/40 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-semibold transition disabled:opacity-30">📝 Evaluasi Kuis</button>
            </div>
          </div>
          
          <form onSubmit={handleSendMessage} className="flex space-x-3">
            <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tanyakan materi, ringkasan, atau rumus..." className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-5 py-3.5 text-sm focus:outline-none focus:border-emerald-500 text-gray-100 placeholder-gray-500 shadow-inner"/>
            <button type="submit" disabled={loading} className="px-8 bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-700 rounded-xl text-sm font-bold transition text-white shadow-lg shadow-emerald-900/30">Kirim</button>
          </form>

          {uploadStatus && <p className="text-xs text-center text-emerald-400 absolute -top-6 left-0 right-0">{uploadStatus}</p>}
        </div>
      </div>

      <div className="w-96 bg-gray-900 flex flex-col border-l border-gray-800 h-full flex-shrink-0 relative">
        <div className="flex-1 overflow-hidden relative">
          <GlossaryPanel data={glossaryData} isLoading={isExtractingGlossary} />
        </div>
        <div className="flex-1 overflow-hidden relative border-t-4 border-gray-950 shadow-inner">
          <AgentTimeline logs={agentLogs} isLoading={loadingLogs} />
        </div>
      </div>

    </div>
  );
}

export default ChatbotPage;