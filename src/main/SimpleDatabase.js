const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class SimpleDatabase {
  constructor() {
    this.dataPath = path.join(app.getPath('userData'), 'movievault-data.json');
    this.data = {
      movies: [],
      drives: [],
      lastModified: new Date().toISOString()
    };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.dataPath)) {
        const fileContent = fs.readFileSync(this.dataPath, 'utf8');
        this.data = JSON.parse(fileContent);
        console.log(`Loaded ${this.data.movies.length} movies from database`);
      }
    } catch (error) {
      console.error('Error loading database:', error);
      this.data = {
        movies: [],
        drives: [],
        lastModified: new Date().toISOString()
      };
    }
  }

  save() {
    try {
      this.data.lastModified = new Date().toISOString();
      fs.writeFileSync(this.dataPath, JSON.stringify(this.data, null, 2));
    } catch (error) {
      console.error('Error saving database:', error);
    }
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

  // Add or update a movie
  addMovie(fileInfo, driveName) {
    try {
      const { title, year } = this.parseMovieFromFilename(fileInfo.filename);
      const quality = this.getQualityFromFilename(fileInfo.filename);
      
      // Check if movie already exists
      const existingIndex = this.data.movies.findIndex(m => m.file_path === fileInfo.path);
      
      const movieData = {
        id: existingIndex >= 0 ? this.data.movies[existingIndex].id : Date.now(),
        title: title,
        original_filename: fileInfo.filename,
        file_path: fileInfo.path,
        file_size: fileInfo.size,
        drive_name: driveName,
        year: year,
        quality: quality,
        date_modified: new Date(fileInfo.modified).toISOString(),
        is_available: this.checkMovieAvailability(fileInfo.path),
        date_added: existingIndex >= 0 ? this.data.movies[existingIndex].date_added : new Date().toISOString()
      };

      if (existingIndex >= 0) {
        this.data.movies[existingIndex] = movieData;
      } else {
        this.data.movies.push(movieData);
      }

      this.save();
      return movieData.id;
    } catch (error) {
      console.error('Error adding movie:', error);
      throw error;
    }
  }

  // Search movies with filters
  searchMovies(query = '', filters = {}) {
    try {
      let results = [...this.data.movies];

      // Text search
      if (query.trim()) {
        const searchTerm = query.toLowerCase().trim();
        results = results.filter(movie =>
          movie.title.toLowerCase().includes(searchTerm) ||
          movie.original_filename.toLowerCase().includes(searchTerm)
        );
      }

      // Apply filters
      if (filters.available === 'available') {
        results = results.filter(movie => movie.is_available);
      } else if (filters.available === 'offline') {
        results = results.filter(movie => !movie.is_available);
      }

      // Sort by title
      results.sort((a, b) => a.title.localeCompare(b.title));

      // Update availability status for returned movies
      results = results.map(movie => ({
        ...movie,
        is_available: this.checkMovieAvailability(movie.file_path)
      }));

      return results.slice(0, 200); // Limit results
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
      
      this.data.movies = this.data.movies.map(movie => ({
        ...movie,
        is_available: connectedPaths.some(path => movie.file_path.startsWith(path))
      }));
      
      this.save();
      return true;
    } catch (error) {
      console.error('Error updating movie availability:', error);
      return false;
    }
  }

  // Add or update drive
  addDrive(driveName, drivePath) {
    try {
      const existingIndex = this.data.drives.findIndex(d => d.path === drivePath);
      
      const driveData = {
        id: existingIndex >= 0 ? this.data.drives[existingIndex].id : Date.now(),
        name: driveName,
        path: drivePath,
        last_seen: new Date().toISOString(),
        movie_count: this.data.movies.filter(m => m.drive_name === driveName).length
      };

      if (existingIndex >= 0) {
        this.data.drives[existingIndex] = driveData;
      } else {
        this.data.drives.push(driveData);
      }

      this.save();
      return driveData.id;
    } catch (error) {
      console.error('Error adding drive:', error);
      throw error;
    }
  }

  // Get all drives
  getAllDrives() {
    try {
      return this.data.drives.map(drive => ({
        ...drive,
        movie_count: this.data.movies.filter(m => m.drive_name === drive.name).length
      }));
    } catch (error) {
      console.error('Error getting drives:', error);
      return [];
    }
  }

  // Get movie statistics
  getStats() {
    try {
      const total = this.data.movies.length;
      const available = this.data.movies.filter(m => this.checkMovieAvailability(m.file_path)).length;
      const totalSize = this.data.movies.reduce((sum, movie) => sum + (movie.file_size || 0), 0);
      
      return {
        total: total,
        available: available,
        offline: total - available,
        totalSizeGB: Math.round(totalSize / (1024 * 1024 * 1024))
      };
    } catch (error) {
      console.error('Error getting stats:', error);
      return { total: 0, available: 0, offline: 0, totalSizeGB: 0 };
    }
  }

  // Clear all data
  clearDatabase() {
    try {
      this.data = {
        movies: [],
        drives: [],
        lastModified: new Date().toISOString()
      };
      this.save();
      return true;
    } catch (error) {
      console.error('Error clearing database:', error);
      return false;
    }
  }
}

module.exports = { SimpleDatabase };