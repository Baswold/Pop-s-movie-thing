#!/bin/bash

# MovieVault Build and Package Script
# This creates a single .app file that's easy to distribute

echo "🎬 Building MovieVault for macOS..."

# Clean previous builds
echo "🧹 Cleaning previous builds..."
rm -rf build/
rm -rf dist/
rm -rf node_modules/.cache/

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm install
fi

# Build the React app
echo "⚛️  Building React frontend..."
npm run build

# Build the Electron main process
echo "⚡ Building Electron app..."
npm run build-main

# Create the .app bundle
echo "📱 Creating .app bundle..."
npm run pack

# Create the .dmg installer
echo "💽 Creating .dmg installer..."
npm run dist

echo ""
echo "✅ Build complete!"
echo ""
echo "📁 Files created:"
echo "   • dist/MovieVault-1.0.0.dmg - Drag-and-drop installer"
echo "   • dist/mac/MovieVault.app - Application bundle"
echo ""
echo "📤 To distribute:"
echo "   1. Send the .dmg file to your grandad"
echo "   2. He just needs to:"
echo "      - Open the .dmg file"
echo "      - Drag MovieVault.app to Applications"
echo "      - Double-click to run!"
echo ""
echo "🎉 MovieVault is ready to make movie searching super easy!"