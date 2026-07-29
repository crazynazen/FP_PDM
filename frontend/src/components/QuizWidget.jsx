import React, { useState } from 'react';

export default function QuizWidget({ quizData, sessionId, onComplete }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

  const handleAnswer = (selectedOption, isCorrect) => {
    const currentScore = isCorrect ? score + 1 : score;
    if (isCorrect) setScore(currentScore);
    
    if (currentIndex < quizData.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      setShowResult(true);
      submitQuizResult(currentScore);
    }
  };

  const submitQuizResult = async (finalScore) => {
    setIsSubmitting(true);
    const finalPercentage = Math.round((finalScore / quizData.length) * 100);
    
    try {
      // 1. Catat nilai ke tabel QuizHistory
      await fetch(`${API_BASE_URL}/sessions/${sessionId}/quiz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: "Evaluasi Topik Sesi", score: finalPercentage })
      });

      // 2. Tambah persentase progress sesi (simulasi +20% jika tuntas)
      const progressRes = await fetch(`${API_BASE_URL}/sessions`);
      if (progressRes.ok) {
        const sessions = await progressRes.json();
        const currentSession = sessions.find(s => s.id === sessionId);
        const newProgress = Math.min((currentSession?.progress || 0) + 20, 100);

        await fetch(`${API_BASE_URL}/sessions/${sessionId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ progress: newProgress })
        });
      }
      
      if (onComplete) onComplete(finalPercentage);
    } catch (error) {
      console.error("Gagal menyimpan hasil kuis", error);
    }
    setIsSubmitting(false);
  };

  if (showResult) {
    return (
      <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 text-center mt-3">
        <h3 className="text-xl font-bold text-emerald-400 mb-2">Evaluasi Selesai!</h3>
        <p className="text-gray-300 mb-4 text-sm">Akurasi Jawaban Anda: <span className="font-bold text-white">{Math.round((score / quizData.length) * 100)}%</span></p>
        {isSubmitting ? (
          <p className="text-xs text-emerald-500 animate-pulse">Menyinkronkan memori adaptif AI...</p>
        ) : (
          <p className="text-xs text-gray-400">Hasil tersimpan. Peta belajar Anda telah diperbarui.</p>
        )}
      </div>
    );
  }

  const currentQuestion = quizData[currentIndex];

  return (
    <div className="bg-gray-850 p-5 rounded-xl border border-gray-750 shadow-lg mt-3 w-full max-w-lg">
      <div className="flex justify-between items-center mb-4 text-xs font-bold text-emerald-500 border-b border-gray-750 pb-2">
        <span>Soal {currentIndex + 1} dari {quizData.length}</span>
        <span>Benar: {score}</span>
      </div>
      <h4 className="text-sm text-gray-200 mb-4 leading-relaxed">{currentQuestion.question}</h4>
      <div className="space-y-2.5">
        {currentQuestion.options.map((opt, i) => (
          <button
            key={i}
            onClick={() => handleAnswer(opt, opt === currentQuestion.correct_answer)}
            className="w-full text-left p-3 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 hover:border-emerald-500 text-sm text-gray-300 transition-colors"
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}