import React, { useState } from 'react';
import DashboardPage from './components/DashboardPage.jsx';
import ChatbotPage from './components/ChatbotPage.jsx';

function App() {
  const [currentView, setCurrentView] = useState('dashboard'); 
  const [activeSessionId, setActiveSessionId] = useState(null);

  if (currentView === 'dashboard') {
    return (
      <DashboardPage 
        setCurrentView={setCurrentView} 
        setActiveSessionId={setActiveSessionId} 
      />
    );
  }

  return (
    <ChatbotPage 
      setCurrentView={setCurrentView} 
      activeSessionId={activeSessionId} 
      setActiveSessionId={setActiveSessionId} 
    />
  );
}

export default App;