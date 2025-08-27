import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import SearchPage from './components/SearchPage';
import SettingsPage from './components/SettingsPage';
import { DatabaseService } from './services/FrontendDatabaseService';

function App() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [currentPage, setCurrentPage] = useState('search');
  const [dbService, setDbService] = useState(null);

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      // Initialize database service
      const db = new DatabaseService();
      await db.initialize();
      setDbService(db);
      
      setIsInitialized(true);
    } catch (error) {
      console.error('Failed to initialize app:', error);
    }
  };

  if (!isInitialized) {
    return (
      <div className="loading-screen">
        <div className="loading-title">🎬 MovieVault</div>
        <div className="loading-subtitle">Setting up your movie collection...</div>
        <div className="loading-spinner"></div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <h1 className="app-title">🎬 MovieVault</h1>
          <nav className="header-nav">
            <button
              className={`btn ${currentPage === 'search' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setCurrentPage('search')}
            >
              🔍 Find Movies
            </button>
            <button
              className={`btn ${currentPage === 'settings' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setCurrentPage('settings')}
            >
              ⚙️ Settings
            </button>
          </nav>
        </div>
      </header>

      <main className="app-main">
        {currentPage === 'search' && <SearchPage dbService={dbService} />}
        {currentPage === 'settings' && <SettingsPage dbService={dbService} />}
      </main>
    </div>
  );
}

export default App;