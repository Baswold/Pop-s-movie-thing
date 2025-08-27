import React, { useState, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import MovieCard from './MovieCard';
import SearchBar from './SearchBar';

const SearchPage = ({ dbService }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilters, setSelectedFilters] = useState({
    available: 'all', // 'all', 'available', 'offline'
    genre: 'all',
    year: 'all',
    quality: 'all'
  });

  // Get movies from database
  const { data: movies = [], isLoading, refetch } = useQuery({
    queryKey: ['movies', searchQuery, selectedFilters],
    queryFn: async () => {
      if (!dbService) return [];
      return await window.electronAPI.searchMovies(searchQuery, selectedFilters);
    },
    enabled: !!dbService,
  });

  // Get available volumes for drive status
  const { data: volumes = [] } = useQuery({
    queryKey: ['volumes'],
    queryFn: async () => {
      return await window.electronAPI.getVolumes();
    },
    refetchInterval: 5000, // Check every 5 seconds
  });

  const handleSearch = useCallback((query) => {
    setSearchQuery(query);
  }, []);

  const handleFilterChange = useCallback((filterType, value) => {
    setSelectedFilters(prev => ({
      ...prev,
      [filterType]: value
    }));
  }, []);

  if (isLoading) {
    return (
      <div className="search-loading">
        <div className="loading-spinner"></div>
        <p className="large-text">Searching your movies...</p>
      </div>
    );
  }

  return (
    <div className="search-page">
      <div className="search-header">
        <SearchBar
          onSearch={handleSearch}
          searchQuery={searchQuery}
          placeholder="What movie do you want to watch?"
        />
        
        <div className="quick-filters">
          <button
            className={`btn ${selectedFilters.available === 'available' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => handleFilterChange('available', selectedFilters.available === 'available' ? 'all' : 'available')}
          >
            ✅ Available Now
          </button>
          <button
            className={`btn ${selectedFilters.available === 'offline' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => handleFilterChange('available', selectedFilters.available === 'offline' ? 'all' : 'offline')}
          >
            💾 On Drives
          </button>
        </div>
      </div>

      <div className="search-results">
        {movies.length === 0 ? (
          <div className="no-results">
            <div className="no-results-icon">🎬</div>
            <h2 className="extra-large-text">
              {searchQuery ? `No movies found for "${searchQuery}"` : 'No movies in your collection yet'}
            </h2>
            <p className="large-text">
              {searchQuery 
                ? 'Try a different search term or check your filters' 
                : 'Add some movie directories in Settings to get started!'
              }
            </p>
          </div>
        ) : (
          <>
            <div className="results-header">
              <h2 className="large-text">
                {searchQuery 
                  ? `Found ${movies.length} movies for "${searchQuery}"`
                  : `Your collection (${movies.length} movies)`
                }
              </h2>
            </div>
            
            <div className="movie-grid">
              {movies.map((movie) => (
                <MovieCard
                  key={movie.id}
                  movie={movie}
                  volumes={volumes}
                  onPlayMovie={async (moviePath) => {
                    const success = await window.electronAPI.playMovie(moviePath);
                    if (!success) {
                      alert('Could not play movie. Please check if the file exists and your drives are connected.');
                    }
                  }}
                  onOpenLocation={async (moviePath) => {
                    const success = await window.electronAPI.openFileLocation(moviePath);
                    if (!success) {
                      alert('Could not open file location. Please check if the file exists and your drives are connected.');
                    }
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SearchPage;