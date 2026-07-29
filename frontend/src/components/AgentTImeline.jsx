import React from 'react';

export default function AgentTimeline({ logs, isLoading }) {
  return (
    <div className="w-full h-full bg-gray-900 flex flex-col border-l border-gray-800 text-white">
      <div className="p-6 border-b border-gray-800">
        <div className="flex items-center space-x-3 mb-2">
          <span className="text-2xl">⏱️</span>
          <div>
            <h2 className="text-lg font-bold text-emerald-400">Agent Timeline</h2>
            <p className="text-xs text-gray-400">Log pemikiran sistem AI</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 custom-scrollbar relative">
        {isLoading ? (
          <div className="flex justify-center items-center h-full">
            <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : !logs || logs.length === 0 ? (
          <div className="text-center py-8 text-gray-500 text-sm">
            Belum ada aktivitas agen pada sesi ini.
          </div>
        ) : (
          <div className="relative border-l border-gray-700 ml-3 space-y-6">
            {logs.map((log, index) => (
              <div key={index} className="pl-6 relative">
                <div className="absolute w-3 h-3 bg-emerald-500 rounded-full -left-[6.5px] top-1.5 ring-4 ring-gray-900"></div>
                
                <div className="text-xs text-emerald-500/70 mb-1 font-mono">
                  {log.timestamp || new Date().toLocaleTimeString()}
                </div>
                
                <div className="font-bold text-gray-200 text-sm flex items-center space-x-2">
                  <span>{log.agent_name}</span>
                </div>
                
                <div className="text-gray-400 text-xs mt-2 bg-gray-800/50 border border-gray-700 p-3 rounded-lg leading-relaxed">
                  {log.action_detail}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}