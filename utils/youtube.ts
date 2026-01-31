import ytdl from 'ytdl-core';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

const writeFile = promisify(fs.writeFile);
const mkdir = promisify(fs.mkdir);
const access = promisify(fs.access);

export interface VideoFormat {
  format_id: string;
  quality: string;
  resolution: string;
  fps: number;
  ext: string;
  filesize?: number;
}

export interface VideoInfo {
  id: string;
  title: string;
  duration: number;
  thumbnail: string;
  uploader: string;
  formats?: VideoFormat[];
  quality_sizes?: { [key: string]: string };
}

export interface PlaylistInfo {
  id: string;
  title: string;
  videoCount: number;
  channelTitle: string;
  thumbnail: string;
}

export function formatFileSize(bytes: number | null): string {
  if (!bytes) return "Unknown size";
  
  for (const unit of ['B', 'KB', 'MB', 'GB']) {
    if (bytes < 1024.0) {
      return `${bytes.toFixed(1)} ${unit}`;
    }
    bytes /= 1024.0;
  }
  return `${bytes.toFixed(1)} TB`;
}

export function estimateFileSize(durationSeconds: number, height: number): number {
  if (!durationSeconds || !height) return 0;
  
  const bitrateEstimates = {
    360: 500000,    // 0.5 Mbps
    480: 1000000,   // 1 Mbps
    720: 2500000,   // 2.5 Mbps
    1080: 5000000,  // 5 Mbps
    1440: 8000000,  // 8 Mbps
    2160: 15000000  // 15 Mbps
  };
  
  const closestHeight = Object.keys(bitrateEstimates)
    .map(Number)
    .reduce((prev, curr) => Math.abs(curr - height) < Math.abs(prev - height) ? curr : prev);
  
  const bitrate = bitrateEstimates[closestHeight as keyof typeof bitrateEstimates];
  
  return (bitrate * durationSeconds) / 8;
}

export async function getVideoInfo(url: string, getDetailedInfo = true): Promise<VideoInfo | null> {
  try {
    const info = await ytdl.getInfo(url);
    
    if (info.videoDetails.isLiveContent) {
      return null;
    }

    const videoInfo: VideoInfo = {
      id: info.videoDetails.videoId,
      title: info.videoDetails.title,
      duration: parseInt(info.videoDetails.lengthSeconds || '0'),
      thumbnail: info.videoDetails.thumbnails[info.videoDetails.thumbnails.length - 1]?.url || '',
      uploader: info.videoDetails.author.name,
    };

    if (getDetailedInfo) {
      const formats: VideoFormat[] = [];
      
      info.formats.forEach((fmt) => {
        if (fmt.hasVideo && fmt.height) {
          const formatInfo: VideoFormat = {
            format_id: fmt.itag.toString(),
            quality: `${fmt.height}p`,
            resolution: `${fmt.height}x${fmt.width || 'unknown'}`,
            fps: fmt.fps || 0,
            ext: fmt.container || 'unknown',
            filesize: fmt.contentLength ? parseInt(fmt.contentLength) : undefined
          };
          formats.push(formatInfo);
        }
      });

      formats.sort((a, b) => {
        const aHeight = parseInt(a.quality.replace('p', ''));
        const bHeight = parseInt(b.quality.replace('p', ''));
        return bHeight - aHeight;
      });

      const qualitySizes: { [key: string]: string } = {};
      
      for (const quality of ['best', '1080p', '720p', '480p', '360p']) {
        let size: number | null = null;
        
        if (quality === 'best') {
          if (formats.length > 0) {
            size = formats[0].filesize || null;
            if (!size && videoInfo.duration) {
              const height = parseInt(formats[0].quality.replace('p', ''));
              size = estimateFileSize(videoInfo.duration, height);
            }
          }
        } else {
          const height = parseInt(quality.replace('p', ''));
          const matchingFormat = formats.find(f => f.quality === quality);
          
          if (matchingFormat) {
            size = matchingFormat.filesize || null;
            if (!size && videoInfo.duration) {
              size = estimateFileSize(videoInfo.duration, height);
            }
          } else if (videoInfo.duration) {
            size = estimateFileSize(videoInfo.duration, height);
          }
        }
        
        qualitySizes[quality] = formatFileSize(size);
      }

      videoInfo.formats = formats.slice(0, 10);
      videoInfo.quality_sizes = qualitySizes;
    }

    return videoInfo;
  } catch (error) {
    console.error('Error getting video info:', error);
    return null;
  }
}

export async function getPlaylistInfo(url: string): Promise<{ playlist: PlaylistInfo; videos: VideoInfo[] } | null> {
  try {
    const playlist = await ytdl.getPlaylist(url);
    
    const playlistInfo: PlaylistInfo = {
      id: playlist.id,
      title: playlist.title,
      videoCount: playlist.videos.length,
      channelTitle: playlist.author.name,
      thumbnail: playlist.thumbnails[playlist.thumbnails.length - 1]?.url || ''
    };

    const videos: VideoInfo[] = [];
    
    for (const video of playlist.videos) {
      const videoInfo = await getVideoInfo(video.shortUrl, false);
      if (videoInfo) {
        // Get detailed info for quality sizes
        const detailedInfo = await getVideoInfo(video.shortUrl, true);
        videoInfo.quality_sizes = detailedInfo?.quality_sizes;
        videos.push(videoInfo);
      }
    }

    return { playlist: playlistInfo, videos };
  } catch (error) {
    console.error('Error getting playlist info:', error);
    return null;
  }
}

export async function validateAndCreateDirectory(dirPath: string): Promise<{ success: boolean; path?: string; error?: string }> {
  try {
    if (!path.isAbsolute(dirPath)) {
      return { success: false, error: "Path must be absolute" };
    }

    const parentDir = path.dirname(dirPath);
    
    try {
      await access(parentDir, fs.constants.W_OK);
    } catch {
      return { success: false, error: `Parent directory is not writable: ${parentDir}` };
    }

    await mkdir(dirPath, { recursive: true });
    
    try {
      await access(dirPath, fs.constants.W_OK);
    } catch {
      return { success: false, error: `Directory is not writable: ${dirPath}` };
    }

    return { success: true, path: dirPath };
  } catch (error) {
    return { success: false, error: `Error creating directory: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

export function getFormatSelector(quality: string): string {
  switch (quality) {
    case 'best':
      return 'best[ext=mp4]/best';
    case '1080p':
      return `best[height<=1080][ext=mp4]/best[height<=1080]`;
    case '720p':
      return `best[height<=720][ext=mp4]/best[height<=720]`;
    case '480p':
      return `best[height<=480][ext=mp4]/best[height<=480]`;
    case '360p':
      return `best[height<=360][ext=mp4]/best[height<=360]`;
    default:
      return 'best[ext=mp4]/best';
  }
}
