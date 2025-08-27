// Frontend wrapper for database operations through Electron IPC
export class DatabaseService {
  constructor() {
    this.initialized = false;
  }

  async initialize() {
    // Frontend doesn't need to initialize database - it's done in main process
    this.initialized = true;
    return true;
  }

  async searchMovies(query = '', filters = {}) {
    try {
      return await window.electronAPI.searchMovies(query, filters);
    } catch (error) {
      console.error('Error searching movies:', error);
      return [];
    }
  }

  async addMovie(fileInfo, driveName) {
    try {
      return await window.electronAPI.addMovie(fileInfo, driveName);
    } catch (error) {
      console.error('Error adding movie:', error);
      return null;
    }
  }

  async addDrive(driveName, drivePath) {
    try {
      return await window.electronAPI.addDrive(driveName, drivePath);
    } catch (error) {
      console.error('Error adding drive:', error);
      return null;
    }
  }

  async getAllDrives() {
    try {
      return await window.electronAPI.getAllDrives();
    } catch (error) {
      console.error('Error getting drives:', error);
      return [];
    }
  }

  async getStats() {
    try {
      return await window.electronAPI.getStats();
    } catch (error) {
      console.error('Error getting stats:', error);
      return { total: 0, available: 0, offline: 0, totalSizeGB: 0 };
    }
  }

  async clearDatabase() {
    try {
      return await window.electronAPI.clearDatabase();
    } catch (error) {
      console.error('Error clearing database:', error);
      return false;
    }
  }

  async updateMovieAvailability(connectedVolumes) {
    try {
      return await window.electronAPI.updateMovieAvailability(connectedVolumes);
    } catch (error) {
      console.error('Error updating movie availability:', error);
      return false;
    }
  }
}