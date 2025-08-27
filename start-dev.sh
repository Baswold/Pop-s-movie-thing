#!/bin/bash

# Quick development start script

echo "🎬 Starting MovieVault in development mode..."

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js not found. Please install Node.js first:"
    echo "   https://nodejs.org/"
    exit 1
fi

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm install
fi

echo "🚀 Starting development server..."
echo ""
echo "   The app will open automatically"
echo "   Use Cmd+Shift+I to open developer tools"
echo "   Press Ctrl+C to stop"
echo ""

npm run dev