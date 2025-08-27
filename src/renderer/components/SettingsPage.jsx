import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

const SettingsPage = ({ dbService }) => {
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState({ current: 0, total: 0, currentFile: '' });
  const [selectedDrives, setSelectedDrives] = useState([]);
  const queryClient = useQueryClient();

  // Get current stats
  const { data: stats = {}, refetch: refetchStats } = useQuery({
    queryKey: ['stats'],
    queryFn: async () => {
      return await window.electronAPI.getStats();
    },
  });

  // Get available volumes
  const { data: volumes = [], refetch: refetchVolumes } = useQuery({
    queryKey: ['volumes'],
    queryFn: async () => {
      return await window.electronAPI.getVolumes();
    },
    refetchInterval: 5000,
  });

  // Get saved drives
  const { data: savedDrives = [] } = useQuery({
    queryKey: ['saved-drives'],
    queryFn: async () => {
      return await window.electronAPI.getAllDrives();
    },
  });

  // Scan drives mutation
  const scanMutation = useMutation({
    mutationFn: async (drivePaths) => {
      setIsScanning(true);
      setScanProgress({ current: 0, total: 0, currentFile: 'Starting scan...' });
      
      try {
        let totalMoviesProcessed = 0;
        
        for (const drivePath of drivePaths) {
          const volume = volumes.find(v => v.path === drivePath);
          const driveName = volume?.name || drivePath;
          
          setScanProgress(prev => ({ ...prev, currentFile: `Scanning ${driveName}...` }));
          
          // Add drive to database
          await dbService.addDrive(driveName, drivePath);
          
          // Scan directory for movies
          const movies = await window.electronAPI.scanDirectory(drivePath);
          setScanProgress({ 
            current: 0, 
            total: movies.length, 
            currentFile: `Found ${movies.length} movies in ${driveName}` 
          });
          
          // Add each movie to database
          for (let i = 0; i < movies.length; i++) {
            const movie = movies[i];
            setScanProgress({ 
              current: i + 1, 
              total: movies.length, 
              currentFile: `Adding: ${movie.filename}` 
            });
            
            await dbService.addMovie(movie, driveName);
            totalMoviesProcessed++;
            
            // Small delay to prevent UI freezing
            if (i % 10 === 0) {
              await new Promise(resolve => setTimeout(resolve, 10));
            }
          }
        }
        
        setScanProgress({ 
          current: totalMoviesProcessed, 
          total: totalMoviesProcessed, 
          currentFile: `Scan completed! Added ${totalMoviesProcessed} movies.` 
        });
        
        setTimeout(() => {
          setIsScanning(false);
          setScanProgress({ current: 0, total: 0, currentFile: '' });
        }, 3000);
        
        return true;
      } catch (error) {
        console.error('Scan error:', error);
        setScanProgress({ current: 0, total: 0, currentFile: 'Scan failed. Please try again.' });
        setTimeout(() => {
          setIsScanning(false);
          setScanProgress({ current: 0, total: 0, currentFile: '' });
        }, 3000);
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['movies']);
      queryClient.invalidateQueries(['stats']);
      queryClient.invalidateQueries(['saved-drives']);
      refetchStats();
    },
  });

  // Clear database mutation
  const clearMutation = useMutation({
    mutationFn: async () => {
      return await window.electronAPI.clearDatabase();
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['movies']);
      queryClient.invalidateQueries(['stats']);
      refetchStats();
    },
  });

  const handleScanSelected = () => {
    if (selectedDrives.length === 0) {
      alert('Please select at least one drive to scan');
      return;
    }
    scanMutation.mutate(selectedDrives);
  };

  const handleDriveToggle = (drivePath) => {
    setSelectedDrives(prev => 
      prev.includes(drivePath) 
        ? prev.filter(path => path !== drivePath)
        : [...prev, drivePath]
    );
  };

  const handleClearDatabase = () => {
    if (window.confirm('Are you sure you want to clear all movie data? This cannot be undone.')) {
      clearMutation.mutate();
    }
  };

  const formatSize = (gb) => {
    if (gb >= 1024) {
      return `${(gb / 1024).toFixed(1)} TB`;
    }
    return `${gb} GB`;
  };

  return (
    <div className="settings-page">
      <div className="settings-container">
        <h1 className="huge-text">⚙️ Settings</h1>

        {/* Current Statistics */}
        <div className="settings-section">
          <h2 className="extra-large-text">📊 Your Collection</h2>
          <div className="stats-grid">
            <div className="stat-card card">
              <div className="stat-number huge-text">{stats.total || 0}</div>
              <div className="stat-label large-text">Total Movies</div>
            </div>
            <div className="stat-card card">
              <div className="stat-number huge-text status-available">{stats.available || 0}</div>
              <div className="stat-label large-text">Available Now</div>
            </div>
            <div className="stat-card card">
              <div className="stat-number huge-text status-offline">{stats.offline || 0}</div>
              <div className="stat-label large-text">Need Drive</div>
            </div>
            <div className="stat-card card">
              <div className="stat-number huge-text">{formatSize(stats.totalSizeGB || 0)}</div>
              <div className="stat-label large-text">Total Size</div>
            </div>
          </div>
        </div>

        {/* Drive Management */}
        <div className="settings-section">
          <h2 className="extra-large-text">💾 Movie Drives</h2>
          
          {volumes.length === 0 ? (
            <div className="no-drives card">
              <p className="large-text">No external drives detected</p>
              <p>Connect your movie drives and they'll appear here</p>
            </div>
          ) : (
            <div className="drives-list">
              {volumes.map((volume) => {
                const savedDrive = savedDrives.find(d => d.path === volume.path);
                const isSelected = selectedDrives.includes(volume.path);
                
                return (
                  <div key={volume.path} className={`drive-card card ${isSelected ? 'selected' : ''}`}>
                    <div className="drive-info">
                      <h3 className="large-text">📁 {volume.name}</h3>
                      <p className="drive-path">{volume.path}</p>
                      {savedDrive && (
                        <div className="drive-stats">
                          <span className="status-available">✅ {savedDrive.movie_count || 0} movies indexed</span>
                          <span>Last scanned: {new Date(savedDrive.last_seen).toLocaleDateString()}</span>
                        </div>
                      )}
                    </div>
                    <div className="drive-actions">
                      <label className="drive-checkbox">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleDriveToggle(volume.path)}
                        />
                        <span className="large-text">Select for scanning</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="drive-actions-bar">
            <button
              className="btn btn-primary"
              onClick={handleScanSelected}
              disabled={isScanning || selectedDrives.length === 0}
            >
              {isScanning ? '🔄 Scanning...' : '🔍 Scan Selected Drives'}
            </button>
            
            <button
              className="btn btn-secondary"
              onClick={refetchVolumes}
              disabled={isScanning}
            >
              🔄 Refresh Drives
            </button>
          </div>
        </div>

        {/* Scan Progress */}
        {isScanning && (
          <div className="settings-section">
            <div className="scan-progress card">
              <h3 className="extra-large-text">🔄 Scanning Movies...</h3>
              <div className="progress-info">
                <p className="large-text">{scanProgress.currentFile}</p>
                {scanProgress.total > 0 && (
                  <>
                    <div className="progress-bar">
                      <div 
                        className="progress-fill"
                        style={{ width: `${(scanProgress.current / scanProgress.total) * 100}%` }}
                      />
                    </div>
                    <p className="progress-text">
                      {scanProgress.current} of {scanProgress.total} movies processed
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Advanced Options */}
        <div className="settings-section">
          <h2 className="extra-large-text">🔧 Advanced</h2>
          <div className="advanced-options">
            <button
              className="btn btn-danger"
              onClick={handleClearDatabase}
              disabled={isScanning}
            >
              🗑️ Clear All Data
            </button>
            <p className="warning-text">
              This will remove all movies from your catalog. You'll need to re-scan your drives.
            </p>
          </div>
        </div>

        {/* Help Section */}
        <div className="settings-section">
          <h2 className="extra-large-text">❓ Help</h2>
          <div className="help-content card">
            <h3 className="large-text">How to use MovieVault:</h3>
            <ol className="help-steps">
              <li>Connect your movie drives (external SSDs)</li>
              <li>Select the drives you want to scan</li>
              <li>Click "Scan Selected Drives" and wait</li>
              <li>Go to the search page and find your movies!</li>
            </ol>
            
            <h3 className="large-text">Tips:</h3>
            <ul className="help-tips">
              <li>Green status = movie is ready to watch</li>
              <li>Orange status = you need to connect the drive</li>
              <li>You can search even when drives are disconnected</li>
              <li>MovieVault remembers your entire collection</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;