const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Volume and file system operations
  getVolumes: () => ipcRenderer.invoke('get-volumes'),
  scanDirectory: (path) => ipcRenderer.invoke('scan-directory', path),
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  
  // File operations
  openFileLocation: (filePath) => ipcRenderer.invoke('open-file-location', filePath),
  playMovie: (filePath) => ipcRenderer.invoke('play-movie', filePath),
  
  // App data
  getAppDataPath: () => ipcRenderer.invoke('get-app-data-path'),
  
  // Database operations
  searchMovies: (query, filters) => ipcRenderer.invoke('search-movies', query, filters),
  addMovie: (fileInfo, driveName) => ipcRenderer.invoke('add-movie', fileInfo, driveName),
  addDrive: (driveName, drivePath) => ipcRenderer.invoke('add-drive', driveName, drivePath),
  getAllDrives: () => ipcRenderer.invoke('get-all-drives'),
  getStats: () => ipcRenderer.invoke('get-stats'),
  clearDatabase: () => ipcRenderer.invoke('clear-database'),
  updateMovieAvailability: (connectedVolumes) => ipcRenderer.invoke('update-movie-availability', connectedVolumes),
  
  // Window controls
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  maximizeWindow: () => ipcRenderer.invoke('maximize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window')
});