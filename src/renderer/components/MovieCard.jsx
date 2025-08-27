import React, { useState } from 'react';

const MovieCard = ({ movie, volumes, onPlayMovie, onOpenLocation }) => {
  const [imageError, setImageError] = useState(false);
  
  // Check if movie is available based on connected volumes
  const isAvailable = volumes.some(volume => 
    movie.file_path && movie.file_path.startsWith(volume.path)
  );

  const handlePlayClick = () => {
    if (isAvailable && movie.file_path) {
      onPlayMovie(movie.file_path);
    }
  };

  const handleLocationClick = () => {
    if (movie.file_path) {
      onOpenLocation(movie.file_path);
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '';
    const gb = bytes / (1024 * 1024 * 1024);
    return gb >= 1 ? `${gb.toFixed(1)} GB` : `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  };

  const formatYear = (year) => {
    return year ? `(${year})` : '';
  };

  const getQualityBadge = (quality) => {
    const qualities = {
      '4K': { color: '#4CAF50', label: '4K' },
      '1080p': { color: '#2196F3', label: 'HD' },
      '720p': { color: '#FF9800', label: 'HD' },
      '480p': { color: '#9E9E9E', label: 'SD' },
    };
    
    return qualities[quality] || { color: '#9E9E9E', label: 'SD' };
  };

  return (
    <div className={`movie-card ${isAvailable ? 'available' : 'offline'}`} tabIndex={0}>
      <div className="movie-poster-container">
        {movie.poster_path && !imageError ? (
          <img
            src={movie.poster_path}
            alt={`${movie.title} poster`}
            className="movie-poster"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="movie-poster movie-poster-placeholder">
            🎬
          </div>
        )}
        
        {movie.quality && (
          <div 
            className="quality-badge"
            style={{ 
              backgroundColor: getQualityBadge(movie.quality).color,
              position: 'absolute',
              top: '8px',
              right: '8px',
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '0.8rem',
              fontWeight: 'bold'
            }}
          >
            {getQualityBadge(movie.quality).label}
          </div>
        )}
        
        <div className="availability-indicator">
          {isAvailable ? (
            <span className="status-available">✅ Ready to watch</span>
          ) : (
            <span className="status-offline">💾 Connect drive</span>
          )}
        </div>
      </div>

      <div className="movie-info">
        <h3 className="movie-title">
          {movie.title} {formatYear(movie.year)}
        </h3>
        
        <div className="movie-details">
          {movie.genres && (
            <p className="movie-genres">{movie.genres}</p>
          )}
          
          <div className="movie-meta">
            {movie.runtime && (
              <span className="movie-runtime">{movie.runtime} min</span>
            )}
            {movie.file_size && (
              <span className="movie-size">{formatFileSize(movie.file_size)}</span>
            )}
            {movie.rating && (
              <span className="movie-rating">⭐ {movie.rating}/10</span>
            )}
          </div>
          
          {movie.drive_name && (
            <p className="movie-location">
              📁 {movie.drive_name}
            </p>
          )}
        </div>

        <div className="movie-actions">
          <button
            className={`btn ${isAvailable ? 'btn-primary' : 'btn-secondary'}`}
            onClick={handlePlayClick}
            disabled={!isAvailable}
            title={isAvailable ? 'Play movie' : 'Connect drive to play'}
          >
            {isAvailable ? '▶️ Play Now' : '💾 Need Drive'}
          </button>
          
          <button
            className="btn btn-secondary"
            onClick={handleLocationClick}
            title="Show file location"
          >
            📁 Show File
          </button>
          
          {movie.tmdb_id && (
            <button
              className="btn btn-secondary"
              onClick={() => {
                // Open TMDB page for more info
                window.open(`https://www.themoviedb.org/movie/${movie.tmdb_id}`, '_blank');
              }}
              title="View on TMDB"
            >
              ℹ️ Info
            </button>
          )}
        </div>

        {movie.overview && (
          <div className="movie-overview">
            <p className="movie-plot">
              {movie.overview.length > 150 
                ? `${movie.overview.substring(0, 150)}...` 
                : movie.overview
              }
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default MovieCard;