# YouTube Downloader - Next.js

A modern web application for downloading YouTube videos and playlists using Next.js frontend and Node.js backend.

## Features

- **Download Modes**: Choose between single video or playlist downloads
- **Quality Selection**: Select video quality (360p to 1080p+) with size estimation
- **Custom Save Location**: Choose where to save downloaded files
- **Real-time Size Display**: See estimated download sizes before downloading
- **Modern UI**: Clean interface with Tailwind CSS and Lucide icons
- **Vercel Ready**: Fully configured for Vercel deployment

## Setup Instructions

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn

### Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

### Running the Application

1. **Start the development server:**
   ```bash
   npm run dev
   ```
   This will start the Next.js app on `http://localhost:3000`

### Building for Production

1. **Build the application:**
   ```bash
   npm run build
   ```

2. **Start production server:**
   ```bash
   npm start
   ```

## Deployment on Vercel

1. **Install Vercel CLI:**
   ```bash
   npm i -g vercel
   ```

2. **Deploy to Vercel:**
   ```bash
   vercel
   ```

   Or connect your GitHub repository to Vercel for automatic deployments.

## Usage

1. Open the application in your browser
2. Choose between "Single Video" or "Playlist" mode
3. Paste a YouTube URL in the input field
4. Select video quality and optionally custom download location
5. Click fetch to load information
6. Click download to start downloading

## API Endpoints

- `POST /api/video/info` - Get single video information
- `POST /api/video/download` - Download single video
- `POST /api/playlist/info` - Get playlist information
- `POST /api/playlist/download` - Download playlist

## Technologies Used

### Frontend
- Next.js 14
- React 18
- TypeScript
- Tailwind CSS
- Lucide React (icons)
- Axios (HTTP client)

### Backend
- Next.js API Routes
- ytdl-core (YouTube downloader)
- Node.js file system

## Project Structure

```
├── pages/
│   ├── api/
│   │   ├── video/
│   │   │   ├── info.ts
│   │   │   └── download.ts
│   │   └── playlist/
│   │       ├── info.ts
│   │       └── download.ts
│   ├── index.tsx
│   └── _app.tsx
├── utils/
│   └── youtube.ts
├── src/
│   └── index.css
├── package.json
├── next.config.js
├── vercel.json
└── tsconfig.json
```

## Educational Purpose

This project is intended for educational purposes to demonstrate:
- Next.js full-stack development
- API route creation
- File handling and downloads
- Modern UI/UX practices
- Vercel deployment

## Disclaimer

Please respect copyright laws and YouTube's Terms of Service when using this application. Only download content that you have the right to access and download.
