import React, { useState } from 'react';

export default function GlossaryPanel({ data, isLoading }) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredGlossary = data?.filter(item =>
    item.term.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  return (
    <div className="w-full h-full bg-gray-900 flex flex-col border-l border-gray-800 text-white">
      <div className="p-6 border-b border-gray-800">
        <div className="flex items-center space-x-3 mb-4">
          <span className="text-2xl">📖</span>
          <div>
            <h2 className="text-lg font-bold text-emerald-400">Auto Glossary</h2>
            <p className="text-xs text-gray-400">Jargon terdeteksi otomatis</p>
          </div>
        </div>
        
        <div className="relative">
          <input
            type="text"
            placeholder="Cari istilah..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 transition-colors"
            disabled={isLoading}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar relative">
        {isLoading ? (
          <div className="absolute inset-0 bg-gray-900/80 z-10 flex flex-col items-center justify-center">
            <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
            <p className="text-sm text-emerald-400 animate-pulse">Mengekstrak istilah...</p>
          </div>
        ) : filteredGlossary.length > 0 ? (
          filteredGlossary.map((item, index) => (
            <div key={index} className="p-4 rounded-xl bg-gray-800/40 border border-gray-800 hover:border-emerald-500/30 transition-all">
              <h3 className="text-sm font-bold text-emerald-300 mb-1">{item.term}</h3>
              <p className="text-xs text-gray-400 leading-relaxed">{item.definition}</p>
            </div>
          ))
        ) : (
          <div className="text-center py-8 text-gray-500 text-sm">
            Belum ada data glosarium.
          </div>
        )}
      </div>
    </div>
  );
}