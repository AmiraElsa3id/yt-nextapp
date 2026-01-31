import React, { useState } from 'react';
import { Download, Play, CheckCircle, AlertCircle, Loader2, Video, List, FolderOpen } from 'lucide-react';
import axios from 'axios';

interface VideoFormat {
  format_id: string;
  quality: string;
  resolution: string;
  fps: number;
  ext: string;
  filesize?: number;
}

interface SingleVideo {
  id: string;
  title: string;
  duration: string;
  thumbnail: string;
  uploader: string;
  formats?: VideoFormat[];
  quality_sizes?: { [key: string]: string };
}

interface Video {
  id: string;
  title: string;
  duration: string;
  thumbnail: string;
  status: 'pending' | 'downloading' | 'completed' | 'error';
  formats?: VideoFormat[];
  quality_sizes?: { [key: string]: string };
}

interface Playlist {
  id: string;
  title: string;
  videoCount: number;
  channelTitle: string;
  thumbnail: string;
}

function Home() {
  const [downloadMode, setDownloadMode] = useState<'single' | 'playlist'>('playlist');
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [singleVideo, setSingleVideo] = useState<SingleVideo | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<string>('best');
  const [customDownloadPath, setCustomDownloadPath] = useState<string>('');
  const [useCustomPath, setUseCustomPath] = useState<boolean>(false);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const fetchPlaylist = async () => {
    if (!playlistUrl) return;
    
    setLoading(true);
    try {
      if (downloadMode === 'playlist') {
        const response = await axios.post('/api/playlist/info', { url: playlistUrl });
        setPlaylist(response.data.playlist);
        setVideos(response.data.videos.map((video: any) => ({
          ...video,
          status: 'pending' as const
        })));
      } else {
        const response = await axios.post('/api/video/info', { url: playlistUrl });
        setSingleVideo(response.data);
      }
    } catch (error) {
      console.error('Error fetching:', error);
    } finally {
      setLoading(false);
    }
  };

  const getDownloadSize = () => {
    if (downloadMode === 'single' && singleVideo?.quality_sizes) {
      return singleVideo.quality_sizes[selectedQuality] || 'Unknown size';
    } else if (downloadMode === 'playlist' && videos.length > 0) {
      // For playlists, we'll estimate based on the first video's quality sizes
      const firstVideo = videos[0];
      if (firstVideo.quality_sizes) {
        const singleVideoSize = firstVideo.quality_sizes[selectedQuality] || 'Unknown size';
        if (singleVideoSize !== 'Unknown size') {
          // Parse the size and multiply by number of videos
          const sizeInMB = parseFloat(singleVideoSize.replace(' MB', '').replace(' GB', '').replace(' KB', ''));
          const unit = singleVideoSize.includes('GB') ? 'GB' : singleVideoSize.includes('MB') ? 'MB' : 'KB';
          let totalSize = sizeInMB * videos.length;
          
          // Convert to appropriate unit
          if (unit === 'MB' && totalSize > 1024) {
            return `${(totalSize / 1024).toFixed(1)} GB`;
          } else if (unit === 'KB' && totalSize > 1024) {
            return `${(totalSize / 1024).toFixed(1)} MB`;
          }
          return `${totalSize.toFixed(1)} ${unit}`;
        }
      }
      return 'Unknown size';
    }
    return 'Unknown size';
  };

  const downloadContent = async () => {
    setDownloading(true);
    try {
      const downloadData: any = {
        url: playlistUrl,
        quality: selectedQuality
      };

      if (downloadMode === 'playlist') {
        downloadData.videos = videos.map(v => v.id);
      }

      if (useCustomPath && customDownloadPath) {
        downloadData.customPath = customDownloadPath;
      }

      const endpoint = downloadMode === 'playlist' 
        ? '/api/download/playlist' 
        : '/api/download/video';
      
      const response = await axios.post(endpoint, downloadData);
      
      if (downloadMode === 'playlist') {
        setVideos(prev => prev.map(video => ({
          ...video,
          status: response.data.completed.includes(video.id) ? 'completed' : 'error'
        })));
      } else {
        if (response.data.success) {
          setSingleVideo(prev => prev ? { ...prev } : null);
        }
      }
    } catch (error) {
      console.error('Error downloading:', error);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8 text-center">
          YouTube Downloader
        </h1>
        
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex gap-4 mb-4">
            <button
              onClick={() => {
                setDownloadMode('single');
                setPlaylist(null);
                setVideos([]);
                setSingleVideo(null);
              }}
              className={`flex-1 py-2 px-4 rounded-lg font-medium transition-colors ${
                downloadMode === 'single'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              <Video className="w-4 h-4 inline mr-2" />
              Single Video
            </button>
            <button
              onClick={() => {
                setDownloadMode('playlist');
                setPlaylist(null);
                setVideos([]);
                setSingleVideo(null);
              }}
              className={`flex-1 py-2 px-4 rounded-lg font-medium transition-colors ${
                downloadMode === 'playlist'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              <List className="w-4 h-4 inline mr-2" />
              Playlist
            </button>
          </div>
          
          {(singleVideo || videos.length > 0) && (
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Video Quality
              </label>
              <select
                value={selectedQuality}
                onChange={(e) => setSelectedQuality(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="best">Best Quality (Recommended)</option>
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
                <option value="480p">480p</option>
                <option value="360p">360p</option>
              </select>
              <div className="mt-2 text-sm text-gray-600">
                <span className="font-medium">Estimated download size: </span>
                {getDownloadSize()}
                {downloadMode === 'playlist' && videos.length > 1 && (
                  <span className="block text-xs text-gray-500 mt-1">
                    ({videos.length} videos total)
                  </span>
                )}
              </div>
            </div>
          )}
          
          {(singleVideo || videos.length > 0) && (
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="checkbox"
                  id="customPath"
                  checked={useCustomPath}
                  onChange={(e) => setUseCustomPath(e.target.checked)}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <label htmlFor="customPath" className="text-sm font-medium text-gray-700">
                  Choose custom download location
                </label>
              </div>
              {useCustomPath && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customDownloadPath}
                    onChange={(e) => setCustomDownloadPath(e.target.value)}
                    placeholder="Enter custom download path (e.g., /Users/YourName/Downloads/MyVideos)"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={() => {
                      // In a real browser app, you'd use the File System Access API
                      // For now, we'll show a dialog placeholder
                      const path = prompt('Enter download path:', customDownloadPath || '/Users/amera/Downloads');
                      if (path) {
                        setCustomDownloadPath(path);
                      }
                    }}
                    className="px-3 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 flex items-center gap-2"
                  >
                    <FolderOpen className="w-4 h-4" />
                    Browse
                  </button>
                </div>
              )}
              {useCustomPath && customDownloadPath && (
                <div className="mt-2 text-xs text-gray-500">
                  Files will be saved to: {customDownloadPath}
                </div>
              )}
            </div>
          )}
          
          <div className="flex gap-4">
            <input
              type="text"
              value={playlistUrl}
              onChange={(e) => setPlaylistUrl(e.target.value)}
              placeholder={`Enter YouTube ${downloadMode === 'single' ? 'video' : 'playlist'} URL...`}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={fetchPlaylist}
              disabled={loading || !playlistUrl}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 flex items-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {downloadMode === 'single' ? 'Get Video Info' : 'Fetch Playlist'}
            </button>
          </div>
        </div>

        {playlist && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <div className="flex items-center gap-4 mb-4">
              <img src={playlist.thumbnail} alt={playlist.title} className="w-20 h-20 rounded-lg object-cover" />
              <div className="flex-1">
                <h2 className="text-xl font-semibold text-gray-900">{playlist.title}</h2>
                <p className="text-gray-600">{playlist.channelTitle}</p>
                <p className="text-sm text-gray-500">{playlist.videoCount} videos</p>
              </div>
              <button
                onClick={downloadContent}
                disabled={downloading || videos.length === 0}
                className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 flex items-center gap-2"
              >
                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download All
              </button>
            </div>
          </div>
        )}

        {singleVideo && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <div className="flex items-center gap-4 mb-4">
              <img src={singleVideo.thumbnail} alt={singleVideo.title} className="w-20 h-20 rounded-lg object-cover" />
              <div className="flex-1">
                <h2 className="text-xl font-semibold text-gray-900">{singleVideo.title}</h2>
                <p className="text-gray-600">{singleVideo.uploader}</p>
                <p className="text-sm text-gray-500">{singleVideo.duration}</p>
                {singleVideo.quality_sizes && singleVideo.quality_sizes[selectedQuality] && (
                  <p className="text-xs text-gray-400">
                    Estimated size: {singleVideo.quality_sizes[selectedQuality]}
                  </p>
                )}
              </div>
              <button
                onClick={downloadContent}
                disabled={downloading}
                className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 flex items-center gap-2"
              >
                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download Video
              </button>
            </div>
          </div>
        )}

        {videos.length > 0 && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Videos</h3>
            <div className="space-y-3">
              {videos.map((video) => (
                <div key={video.id} className="flex items-center gap-4 p-3 border border-gray-200 rounded-lg">
                  <img src={video.thumbnail} alt={video.title} className="w-16 h-16 rounded object-cover" />
                  <div className="flex-1">
                    <h4 className="font-medium text-gray-900 truncate">{video.title}</h4>
                    <p className="text-sm text-gray-500">{video.duration}</p>
                    {video.quality_sizes && video.quality_sizes[selectedQuality] && (
                      <p className="text-xs text-gray-400">
                        Size: {video.quality_sizes[selectedQuality]}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {video.status === 'pending' && <div className="w-4 h-4 bg-gray-300 rounded-full" />}
                    {video.status === 'downloading' && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
                    {video.status === 'completed' && <CheckCircle className="w-4 h-4 text-green-600" />}
                    {video.status === 'error' && <AlertCircle className="w-4 h-4 text-red-600" />}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Home;
