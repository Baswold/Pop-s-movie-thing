import React, { useState, useEffect, useRef } from 'react';

const SearchBar = ({ onSearch, searchQuery, placeholder = "Search movies..." }) => {
  const [query, setQuery] = useState(searchQuery || '');
  const inputRef = useRef(null);

  useEffect(() => {
    setQuery(searchQuery || '');
  }, [searchQuery]);

  useEffect(() => {
    // Auto-focus search bar on component mount
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSearch(query.trim());
  };

  const handleInputChange = (e) => {
    const newQuery = e.target.value;
    setQuery(newQuery);
    
    // Debounced search - search as user types but with delay
    clearTimeout(handleInputChange.timeoutId);
    handleInputChange.timeoutId = setTimeout(() => {
      onSearch(newQuery.trim());
    }, 300);
  };

  const clearSearch = () => {
    setQuery('');
    onSearch('');
    inputRef.current?.focus();
  };

  return (
    <div className="search-bar-container">
      <form onSubmit={handleSubmit} className="search-form">
        <div className="search-input-wrapper">
          <span className="search-icon">🔍</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={handleInputChange}
            placeholder={placeholder}
            className="search-input"
            autoComplete="off"
            spellCheck="false"
          />
          {query && (
            <button
              type="button"
              onClick={clearSearch}
              className="search-clear"
              title="Clear search"
            >
              ✕
            </button>
          )}
        </div>
        
        <button type="submit" className="search-submit btn btn-primary">
          Search
        </button>
      </form>
      
      <div className="search-suggestions">
        <p className="search-hint">
          Try: "action movies", "Tom Cruise", "movies from 1990s", or just type a movie title
        </p>
      </div>
    </div>
  );
};

export default SearchBar;