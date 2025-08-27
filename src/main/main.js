const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { SimpleDatabase } = require('./SimpleDatabase');

const isDev = process.env.NODE_ENV === 'development';

let mainWindow;
let dbService;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, 'preload.js')
    },
    titleBarStyle: 'hiddenInset',
    show: false
  });

  if (isDev) {
    // Wait for Vite dev server to be ready
    const loadDevServer = async () => {
      try {
        await mainWindow.loadURL('http://localhost:3000');
      } catch (err) {
        console.log('Dev server not ready, retrying...');
        setTimeout(loadDevServer, 1000);
      }
    };
    loadDevServer();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../build/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  // Initialize database
  dbService = new SimpleDatabase();
  
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC handlers for movie operations
ipcMain.handle('get-volumes', async () => {
  try {
    const volumes = [];
    
    if (process.platform === 'darwin') {
      const volumesPath = '/Volumes';
      if (fs.existsSync(volumesPath)) {
        const dirs = fs.readdirSync(volumesPath);
        for (const dir of dirs) {
          const fullPath = path.join(volumesPath, dir);
          try {
            const stats = fs.statSync(fullPath);
            if (stats.isDirectory()) {
              volumes.push({
                name: dir,
                path: fullPath,
                connected: true
              });
            }
          } catch (err) {
            // Skip inaccessible volumes
          }
        }
      }
    }
    
    return volumes;
  } catch (error) {
    console.error('Error getting volumes:', error);
    return [];
  }
});

ipcMain.handle('open-file-location', async (event, filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return true;
    } else {
      return false;
    }
  } catch (error) {
    console.error('Error opening file location:', error);
    return false;
  }
});

ipcMain.handle('play-movie', async (event, filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      await shell.openPath(filePath);
      return true;
    } else {
      return false;
    }
  } catch (error) {
    console.error('Error playing movie:', error);
    return false;
  }
});

ipcMain.handle('scan-directory', async (event, directoryPath) => {
  try {
    const movies = [];
    const videoExtensions = ['.mp4', '.mkv', '.avi', '.mov', '.m4v', '.wmv', '.flv', '.webm'];
    
    function scanDir(dir) {
      try {
        const files = fs.readdirSync(dir);
        
        for (const file of files) {
          const fullPath = path.join(dir, file);
          try {
            const stats = fs.statSync(fullPath);
            
            if (stats.isDirectory()) {
              scanDir(fullPath);
            } else if (stats.isFile()) {
              const ext = path.extname(file).toLowerCase();
              if (videoExtensions.includes(ext)) {
                movies.push({
                  filename: file,
                  path: fullPath,
                  size: stats.size,
                  modified: stats.mtime,
                  extension: ext
                });
              }
            }
          } catch (err) {
            // Skip files that can't be accessed
          }
        }
      } catch (err) {
        console.error('Error scanning directory:', dir, err.message);
      }
    }
    
    if (fs.existsSync(directoryPath)) {
      scanDir(directoryPath);
    }
    
    return movies;
  } catch (error) {
    console.error('Error scanning directory:', error);
    return [];
  }
});

ipcMain.handle('get-app-data-path', () => {
  return app.getPath('userData');
});

ipcMain.handle('select-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Select Movie Directory'
  });
  
  return result.canceled ? null : result.filePaths[0];
});

// Database operations
ipcMain.handle('search-movies', async (event, query, filters) => {
  try {
    if (!dbService) return [];
    return dbService.searchMovies(query, filters);
  } catch (error) {
    console.error('Error searching movies:', error);
    return [];
  }
});

ipcMain.handle('add-movie', async (event, fileInfo, driveName) => {
  try {
    if (!dbService) return null;
    return dbService.addMovie(fileInfo, driveName);
  } catch (error) {
    console.error('Error adding movie:', error);
    return null;
  }
});

ipcMain.handle('add-drive', async (event, driveName, drivePath) => {
  try {
    if (!dbService) return null;
    return dbService.addDrive(driveName, drivePath);
  } catch (error) {
    console.error('Error adding drive:', error);
    return null;
  }
});

ipcMain.handle('get-all-drives', async () => {
  try {
    if (!dbService) return [];
    return dbService.getAllDrives();
  } catch (error) {
    console.error('Error getting drives:', error);
    return [];
  }
});

ipcMain.handle('get-stats', async () => {
  try {
    if (!dbService) return { total: 0, available: 0, offline: 0, totalSizeGB: 0 };
    return dbService.getStats();
  } catch (error) {
    console.error('Error getting stats:', error);
    return { total: 0, available: 0, offline: 0, totalSizeGB: 0 };
  }
});

ipcMain.handle('clear-database', async () => {
  try {
    if (!dbService) return false;
    return dbService.clearDatabase();
  } catch (error) {
    console.error('Error clearing database:', error);
    return false;
  }
});

ipcMain.handle('update-movie-availability', async (event, connectedVolumes) => {
  try {
    if (!dbService) return false;
    return dbService.updateMovieAvailability(connectedVolumes);
  } catch (error) {
    console.error('Error updating movie availability:', error);
    return false;
  }
});