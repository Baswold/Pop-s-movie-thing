const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const axios = require('axios');

export class DatabaseService {
  constructor() {
    this.db = null;
    this.tmdbApiKey = 'your-tmdb-api-key-here'; // You'll need to get this from TMDB
    this.baseImageUrl = 'https://image.tmdb.org/t/p/w500';
  }

  async initialize() {
    try {
      const appDataPath = await window.electronAPI.getAppDataPath();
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

    // Search history for learning user preferences
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS search_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        query TEXT NOT NULL,
        results_count INTEGER,
        clicked_movie_id INTEGER,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (clicked_movie_id) REFERENCES movies (id)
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

    // Enable full-text search
    this.db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS movies_fts USING fts5(
        title, 
        genres, 
        overview, 
        original_filename,
        content='movies',
        content_rowid='id'
      );
    `);
  }

  // Parse movie title and year from filename
  parseMovieFromFilename(filename) {
    // Remove file extension
    const nameWithoutExt = filename.replace(/\.[^/.]+$/, '');
    
    // Common patterns for movie files
    const patterns = [
      // Movie.Name.2021.1080p.BluRay.x264
      /^(.+?)[\.\s]+(\d{4})[\.\s]/,
      // Movie Name (2021)
      /^(.+?)\s*\((\d{4})\)/,
      // Movie.Name.2021
      /^(.+?)[\.\s]+(\d{4})$/,
      // Just movie name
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

    // Fallback: just clean up the filename
    return {
      title: nameWithoutExt.replace(/[\.\s]+/g, ' ').trim(),
      year: null
    };
  }

  // Get movie quality from filename/path
  getQualityFromFilename(filename) {
    const lower = filename.toLowerCase();
    if (lower.includes('4k') || lower.includes('2160p')) return '4K';
    if (lower.includes('1080p')) return '1080p';
    if (lower.includes('720p')) return '720p';
    if (lower.includes('480p')) return '480p';
    return null;
  }

  // Search TMDB for movie metadata
  async searchTMDB(title, year = null) {
    if (!this.tmdbApiKey || this.tmdbApiKey === 'your-tmdb-api-key-here') {
      console.warn('TMDB API key not configured, skipping metadata lookup');
      return null;
    }

    try {
      const yearParam = year ? `&year=${year}` : '';
      const response = await axios.get(
        `https://api.themoviedb.org/3/search/movie?api_key=${this.tmdbApiKey}&query=${encodeURIComponent(title)}${yearParam}`
      );

      const results = response.data.results;
      if (results && results.length > 0) {
        const movie = results[0]; // Take the first/best match
        return {
          tmdb_id: movie.id,
          title: movie.title,
          year: movie.release_date ? new Date(movie.release_date).getFullYear() : null,
          rating: movie.vote_average,
          overview: movie.overview,
          poster_path: movie.poster_path ? `${this.baseImageUrl}${movie.poster_path}` : null,
          backdrop_path: movie.backdrop_path ? `${this.baseImageUrl}${movie.backdrop_path}` : null,
          genres: movie.genre_ids ? movie.genre_ids.join(',') : null // We'd need to map genre IDs to names
        };
      }
    } catch (error) {
      console.error('TMDB search error:', error.message);
    }

    return null;
  }

  // Add or update a movie in the database
  async addMovie(fileInfo, driveName) {
    try {
      const { title, year } = this.parseMovieFromFilename(fileInfo.filename);
      const quality = this.getQualityFromFilename(fileInfo.filename);
      
      // Try to get metadata from TMDB
      const tmdbData = await this.searchTMDB(title, year);
      
      const movieData = {
        title: tmdbData?.title || title,
        original_filename: fileInfo.filename,
        file_path: fileInfo.path,
        file_size: fileInfo.size,
        drive_name: driveName,
        year: tmdbData?.year || year,
        rating: tmdbData?.rating,
        overview: tmdbData?.overview,
        poster_path: tmdbData?.poster_path,
        backdrop_path: tmdbData?.backdrop_path,
        genres: tmdbData?.genres,
        tmdb_id: tmdbData?.tmdb_id,
        quality: quality,
        date_modified: new Date(fileInfo.modified).toISOString(),
        is_available: true
      };

      // Insert or update movie
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO movies (
          title, original_filename, file_path, file_size, drive_name, 
          tmdb_id, year, rating, runtime, genres, overview, 
          poster_path, backdrop_path, quality, date_modified, is_available
        ) VALUES (
          @title, @original_filename, @file_path, @file_size, @drive_name,
          @tmdb_id, @year, @rating, @runtime, @genres, @overview,
          @poster_path, @backdrop_path, @quality, @date_modified, @is_available
        )
      `);

      const result = stmt.run(movieData);
      
      // Update FTS index
      this.updateFTSIndex(result.lastInsertRowid || this.getMovieIdByPath(fileInfo.path), movieData);
      
      return result.lastInsertRowid;
    } catch (error) {
      console.error('Error adding movie:', error);
      throw error;
    }
  }

  // Update FTS index for search
  updateFTSIndex(movieId, movieData) {
    try {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO movies_fts (rowid, title, genres, overview, original_filename)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      stmt.run(
        movieId,
        movieData.title || '',
        movieData.genres || '',
        movieData.overview || '',
        movieData.original_filename || ''
      );
    } catch (error) {
      console.error('Error updating FTS index:', error);
    }
  }

  // Get movie ID by file path
  getMovieIdByPath(filePath) {
    const stmt = this.db.prepare('SELECT id FROM movies WHERE file_path = ?');
    const result = stmt.get(filePath);
    return result?.id;
  }

  // Search movies with filters
  async searchMovies(query = '', filters = {}) {
    try {
      let sql = `
        SELECT m.*, d.last_seen as drive_last_seen
        FROM movies m
        LEFT JOIN drives d ON m.drive_name = d.name
      `;
      
      const params = [];
      const conditions = [];

      // Text search using FTS if query provided
      if (query.trim()) {
        sql = `
          SELECT m.*, d.last_seen as drive_last_seen, fts.rank
          FROM movies_fts fts
          JOIN movies m ON m.id = fts.rowid
          LEFT JOIN drives d ON m.drive_name = d.name
        `;
        conditions.push('movies_fts MATCH ?');
        params.push(query.trim());
      }

      // Apply filters
      if (filters.available === 'available') {
        conditions.push('m.is_available = 1');
      } else if (filters.available === 'offline') {
        conditions.push('m.is_available = 0');
      }

      if (filters.genre && filters.genre !== 'all') {
        conditions.push('m.genres LIKE ?');
        params.push(`%${filters.genre}%`);
      }

      if (filters.year && filters.year !== 'all') {
        if (filters.year.includes('-')) {
          const [startYear, endYear] = filters.year.split('-').map(Number);
          conditions.push('m.year BETWEEN ? AND ?');
          params.push(startYear, endYear);
        } else {
          conditions.push('m.year = ?');
          params.push(parseInt(filters.year));
        }
      }

      if (conditions.length > 0) {
        sql += ' WHERE ' + conditions.join(' AND ');
      }

      // Order by relevance for search, otherwise by title
      if (query.trim()) {
        sql += ' ORDER BY fts.rank, m.title';
      } else {
        sql += ' ORDER BY m.title';
      }

      sql += ' LIMIT 200'; // Reasonable limit for UI performance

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
  async updateMovieAvailability(connectedVolumes) {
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

  // Mark movie as favorite
  toggleFavorite(movieId) {
    try {
      const stmt = this.db.prepare(`
        UPDATE movies 
        SET is_favorite = NOT is_favorite 
        WHERE id = ?
      `);
      return stmt.run(movieId);
    } catch (error) {
      console.error('Error toggling favorite:', error);
      throw error;
    }
  }

  // Record movie play
  recordPlay(movieId) {
    try {
      const stmt = this.db.prepare(`
        UPDATE movies 
        SET play_count = play_count + 1, last_watched = CURRENT_TIMESTAMP 
        WHERE id = ?
      `);
      return stmt.run(movieId);
    } catch (error) {
      console.error('Error recording play:', error);
      throw error;
    }
  }

  // Get recently watched movies
  getRecentlyWatched(limit = 10) {
    try {
      return this.db.prepare(`
        SELECT * FROM movies 
        WHERE last_watched IS NOT NULL 
        ORDER BY last_watched DESC 
        LIMIT ?
      `).all(limit);
    } catch (error) {
      console.error('Error getting recently watched:', error);
      return [];
    }
  }

  // Get favorite movies
  getFavorites() {
    try {
      return this.db.prepare(`
        SELECT * FROM movies 
        WHERE is_favorite = 1 
        ORDER BY title
      `).all();
    } catch (error) {
      console.error('Error getting favorites:', error);
      return [];
    }
  }

  // Get movie statistics
  getStats() {
    try {
      const totalMovies = this.db.prepare('SELECT COUNT(*) as count FROM movies').get();
      const availableMovies = this.db.prepare('SELECT COUNT(*) as count FROM movies WHERE is_available = 1').get();
      const totalSize = this.db.prepare('SELECT SUM(file_size) as size FROM movies').get();
      const favoriteCount = this.db.prepare('SELECT COUNT(*) as count FROM movies WHERE is_favorite = 1').get();
      
      return {
        total: totalMovies.count,
        available: availableMovies.count,
        offline: totalMovies.count - availableMovies.count,
        totalSizeGB: Math.round((totalSize.size || 0) / (1024 * 1024 * 1024)),
        favorites: favoriteCount.count
      };
    } catch (error) {
      console.error('Error getting stats:', error);
      return { total: 0, available: 0, offline: 0, totalSizeGB: 0, favorites: 0 };
    }
  }

  // Clear all data
  clearDatabase() {
    try {
      this.db.exec('DELETE FROM movies');
      this.db.exec('DELETE FROM drives');
      this.db.exec('DELETE FROM search_history');
      this.db.exec('DELETE FROM movies_fts');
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