const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

class DatabaseService {
  constructor() {
    this.db = null;
    this.baseImageUrl = 'https://image.tmdb.org/t/p/w500';
  }

  async initialize() {
    try {
      const appDataPath = app.getPath('userData');
      const dbPath = path.join(appDataPath, 'movievault.db');
      
      this.db = new Database(dbPath);
      this.createTables();
      
      console.log('Database initialized at:', dbPath);
      return true;
    } catch (error) {
      console.error('Failed to initialize database:', error);
      throw error;
    }
  }

  createTables() {
    // Movies table with all metadata
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS movies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        original_filename TEXT NOT NULL,
        file_path TEXT UNIQUE NOT NULL,
        file_size INTEGER,
        drive_name TEXT,
        tmdb_id INTEGER,
        year INTEGER,
        rating REAL,
        runtime INTEGER,
        genres TEXT,
        overview TEXT,
        poster_path TEXT,
        backdrop_path TEXT,
        quality TEXT,
        video_codec TEXT,
        audio_codec TEXT,
        resolution TEXT,
        is_favorite BOOLEAN DEFAULT FALSE,
        last_watched DATETIME,
        play_count INTEGER DEFAULT 0,
        date_added DATETIME DEFAULT CURRENT_TIMESTAMP,
        date_modified DATETIME,
        is_available BOOLEAN DEFAULT TRUE
      )
    `);

    // Drives table to track external drives
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS drives (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        path TEXT UNIQUE NOT NULL,
        last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
        movie_count INTEGER DEFAULT 0,
        total_size INTEGER DEFAULT 0
      )
    `);

    // Create indexes for fast searching
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_movies_title ON movies(title);
      CREATE INDEX IF NOT EXISTS idx_movies_year ON movies(year);
      CREATE INDEX IF NOT EXISTS idx_movies_genres ON movies(genres);
      CREATE INDEX IF NOT EXISTS idx_movies_available ON movies(is_available);
      CREATE INDEX IF NOT EXISTS idx_movies_favorite ON movies(is_favorite);
    `);
  }

  // Parse movie title and year from filename
  parseMovieFromFilename(filename) {
    const nameWithoutExt = filename.replace(/\.[^/.]+$/, '');
    
    const patterns = [
      /^(.+?)[\.\s]+(\d{4})[\.\s]/,
      /^(.+?)\s*\((\d{4})\)/,
      /^(.+?)[\.\s]+(\d{4})$/,
      /^(.+?)(?:[\.\s]+(?:1080p|720p|4K|BluRay|WEB|HDRip|DVDRip))/i,
    ];

    for (const pattern of patterns) {
      const match = nameWithoutExt.match(pattern);
      if (match) {
        const title = match[1].replace(/[\.\s]+/g, ' ').trim();
        const year = match[2] ? parseInt(match[2]) : null;
        return { title, year };
      }
    }

    return {
      title: nameWithoutExt.replace(/[\.\s]+/g, ' ').trim(),
      year: null
    };
  }

  // Get movie quality from filename
  getQualityFromFilename(filename) {
    const lower = filename.toLowerCase();
    if (lower.includes('4k') || lower.includes('2160p')) return '4K';
    if (lower.includes('1080p')) return '1080p';
    if (lower.includes('720p')) return '720p';
    if (lower.includes('480p')) return '480p';
    return null;
  }

  // Add or update a movie in the database
  addMovie(fileInfo, driveName) {
    try {
      const { title, year } = this.parseMovieFromFilename(fileInfo.filename);
      const quality = this.getQualityFromFilename(fileInfo.filename);
      
      const movieData = {
        title: title,
        original_filename: fileInfo.filename,
        file_path: fileInfo.path,
        file_size: fileInfo.size,
        drive_name: driveName,
        year: year,
        quality: quality,
        date_modified: new Date(fileInfo.modified).toISOString(),
        is_available: true
      };

      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO movies (
          title, original_filename, file_path, file_size, drive_name, 
          year, quality, date_modified, is_available
        ) VALUES (
          @title, @original_filename, @file_path, @file_size, @drive_name,
          @year, @quality, @date_modified, @is_available
        )
      `);

      const result = stmt.run(movieData);
      return result.lastInsertRowid;
    } catch (error) {
      console.error('Error adding movie:', error);
      throw error;
    }
  }

  // Search movies with filters
  searchMovies(query = '', filters = {}) {
    try {
      let sql = `SELECT * FROM movies`;
      const params = [];
      const conditions = [];

      // Text search
      if (query.trim()) {
        conditions.push('(title LIKE ? OR original_filename LIKE ?)');
        const searchTerm = `%${query.trim()}%`;
        params.push(searchTerm, searchTerm);
      }

      // Apply filters
      if (filters.available === 'available') {
        conditions.push('is_available = 1');
      } else if (filters.available === 'offline') {
        conditions.push('is_available = 0');
      }

      if (conditions.length > 0) {
        sql += ' WHERE ' + conditions.join(' AND ');
      }

      sql += ' ORDER BY title LIMIT 200';

      const stmt = this.db.prepare(sql);
      const movies = stmt.all(...params);

      return movies.map(movie => ({
        ...movie,
        is_available: this.checkMovieAvailability(movie.file_path)
      }));
    } catch (error) {
      console.error('Error searching movies:', error);
      return [];
    }
  }

  // Check if movie file is available
  checkMovieAvailability(filePath) {
    try {
      return fs.existsSync(filePath);
    } catch {
      return false;
    }
  }

  // Update movie availability based on connected drives
  updateMovieAvailability(connectedVolumes) {
    try {
      const connectedPaths = connectedVolumes.map(v => v.path);
      
      // Mark all movies as unavailable first
      this.db.prepare('UPDATE movies SET is_available = 0').run();
      
      // Mark movies as available if their drive is connected
      for (const volumePath of connectedPaths) {
        this.db.prepare(`
          UPDATE movies 
          SET is_available = 1 
          WHERE file_path LIKE ?
        `).run(`${volumePath}%`);
      }
      
      return true;
    } catch (error) {
      console.error('Error updating movie availability:', error);
      return false;
    }
  }

  // Add or update drive
  addDrive(driveName, drivePath) {
    try {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO drives (name, path, last_seen)
        VALUES (?, ?, CURRENT_TIMESTAMP)
      `);
      return stmt.run(driveName, drivePath);
    } catch (error) {
      console.error('Error adding drive:', error);
      throw error;
    }
  }

  // Get all drives
  getAllDrives() {
    try {
      return this.db.prepare('SELECT * FROM drives ORDER BY name').all();
    } catch (error) {
      console.error('Error getting drives:', error);
      return [];
    }
  }

  // Get movie statistics
  getStats() {
    try {
      const totalMovies = this.db.prepare('SELECT COUNT(*) as count FROM movies').get();
      const availableMovies = this.db.prepare('SELECT COUNT(*) as count FROM movies WHERE is_available = 1').get();
      const totalSize = this.db.prepare('SELECT SUM(file_size) as size FROM movies').get();
      
      return {
        total: totalMovies.count,
        available: availableMovies.count,
        offline: totalMovies.count - availableMovies.count,
        totalSizeGB: Math.round((totalSize.size || 0) / (1024 * 1024 * 1024))
      };
    } catch (error) {
      console.error('Error getting stats:', error);
      return { total: 0, available: 0, offline: 0, totalSizeGB: 0 };
    }
  }

  // Clear all data
  clearDatabase() {
    try {
      this.db.exec('DELETE FROM movies');
      this.db.exec('DELETE FROM drives');
      return true;
    } catch (error) {
      console.error('Error clearing database:', error);
      return false;
    }
  }

  // Close database connection
  close() {
    if (this.db) {
      this.db.close();
    }
  }
}

module.exports = { DatabaseService };