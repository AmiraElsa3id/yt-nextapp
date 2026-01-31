from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import yt_dlp
import os
import re
from urllib.parse import parse_qs, urlparse
import threading
import time
from pathlib import Path

app = Flask(__name__)
CORS(app)

# Configure download directory
DOWNLOAD_DIR = "downloads"
if not os.path.exists(DOWNLOAD_DIR):
    os.makedirs(DOWNLOAD_DIR)

def validate_and_create_directory(path):
    """Validate and create download directory if it doesn't exist"""
    try:
        # Convert to Path object for better handling
        download_path = Path(path)
        
        # Check if path is absolute
        if not download_path.is_absolute():
            return False, "Path must be absolute"
        
        # Check if parent directory exists
        if not download_path.parent.exists():
            return False, f"Parent directory does not exist: {download_path.parent}"
        
        # Try to create the directory
        download_path.mkdir(parents=True, exist_ok=True)
        
        # Check if directory is writable
        if not os.access(download_path, os.W_OK):
            return False, f"Directory is not writable: {download_path}"
        
        return True, str(download_path)
    except Exception as e:
        return False, f"Error creating directory: {str(e)}"

def extract_playlist_id(url):
    """Extract playlist ID from YouTube URL"""
    patterns = [
        r'[?&]list=([^&]+)',
        r'playlist\?list=([^&]+)'
    ]
    
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    return None

def format_filesize(bytes):
    """Format file size in human readable format"""
    if not bytes:
        return "Unknown size"
    
    for unit in ['B', 'KB', 'MB', 'GB']:
        if bytes < 1024.0:
            return f"{bytes:.1f} {unit}"
        bytes /= 1024.0
    return f"{bytes:.1f} TB"

def estimate_file_size(duration_seconds, height, width=None):
    """Estimate file size based on video dimensions and duration"""
    if not duration_seconds or not height:
        return None
    
    # Base bitrate estimates (in bits per second) for different resolutions
    bitrate_estimates = {
        360: 500000,    # 0.5 Mbps
        480: 1000000,   # 1 Mbps
        720: 2500000,   # 2.5 Mbps
        1080: 5000000,  # 5 Mbps
        1440: 8000000,  # 8 Mbps
        2160: 15000000  # 15 Mbps
    }
    
    # Get closest bitrate estimate
    closest_height = min(bitrate_estimates.keys(), key=lambda x: abs(x - height))
    bitrate = bitrate_estimates[closest_height]
    
    # Calculate estimated file size in bytes
    estimated_bytes = (bitrate * duration_seconds) / 8
    
    return estimated_bytes

def get_video_info(url, get_detailed_info=True):
    """Get single video information using yt-dlp"""
    ydl_opts = {
        'quiet': True,
        'no_warnings': True,
    }
    
    if get_detailed_info:
        ydl_opts['listformats'] = True
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            result = ydl.extract_info(url, download=False)
            
            if result.get('_type') != 'playlist':
                video_info = {
                    'id': result.get('id'),
                    'title': result.get('title'),
                    'duration': result.get('duration', 0),
                    'thumbnail': result.get('thumbnails', [{}])[-1].get('url', '') if result.get('thumbnails') else '',
                    'uploader': result.get('uploader', 'Unknown'),
                }
                
                # Convert duration to readable format
                if video_info['duration']:
                    minutes = video_info['duration'] // 60
                    seconds = video_info['duration'] % 60
                    video_info['duration'] = f"{minutes}:{seconds:02d}"
                else:
                    video_info['duration'] = "Unknown"
                
                # Get detailed format information if requested
                if get_detailed_info:
                    formats = []
                    for fmt in result.get('formats', []):
                        if fmt.get('vcodec') != 'none' and fmt.get('height'):
                            format_info = {
                                'format_id': fmt.get('format_id'),
                                'quality': f"{fmt.get('height', 'unknown')}p",
                                'resolution': f"{fmt.get('height', 'unknown')}x{fmt.get('width', 'unknown')}",
                                'fps': fmt.get('fps', 0),
                                'ext': fmt.get('ext', 'unknown'),
                                'filesize': fmt.get('filesize'),
                                'filesize_approx': fmt.get('filesize_approx')
                            }
                            formats.append(format_info)
                    
                    # Sort formats by quality (height)
                    formats.sort(key=lambda x: int(x['quality'].replace('p', '')) if x['quality'].replace('p', '').isdigit() else 0, reverse=True)
                    
                    # Create quality size estimates
                    duration = result.get('duration', 0)
                    quality_sizes = {}
                    
                    # Get size information for each quality
                    for quality in ['best', '1080p', '720p', '480p', '360p']:
                        if quality == 'best':
                            # Use the highest quality format available
                            if formats:
                                best_format = formats[0]
                                size = best_format.get('filesize') or best_format.get('filesize_approx')
                                if not size and duration:
                                    height = int(best_format['quality'].replace('p', '')) if best_format['quality'].replace('p', '').isdigit() else 1080
                                    size = estimate_file_size(duration, height)
                        else:
                            # Find format for this quality or estimate
                            height = int(quality.replace('p', ''))
                            matching_format = next((f for f in formats if f['quality'] == quality), None)
                            if matching_format:
                                size = matching_format.get('filesize') or matching_format.get('filesize_approx')
                                if not size and duration:
                                    size = estimate_file_size(duration, height)
                            else:
                                # Estimate size for this quality
                                if duration:
                                    size = estimate_file_size(duration, height)
                                else:
                                    size = None
                        
                        quality_sizes[quality] = format_filesize(size) if size else "Unknown size"
                    
                    video_info['formats'] = formats[:10]  # Limit to top 10 formats
                    video_info['quality_sizes'] = quality_sizes
                
                return video_info
            else:
                return None
    except Exception as e:
        print(f"Error getting video info: {e}")
        return None

def get_playlist_info(url):
    """Get playlist information using yt-dlp"""
    ydl_opts = {
        'quiet': True,
        'no_warnings': True,
        'extract_flat': True,
    }
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            result = ydl.extract_info(url, download=False)
            
            if result.get('_type') == 'playlist':
                playlist_info = {
                    'id': result.get('id'),
                    'title': result.get('title'),
                    'videoCount': result.get('playlist_count', 0),
                    'channelTitle': result.get('uploader', 'Unknown'),
                    'thumbnail': result.get('thumbnails', [{}])[-1].get('url', '') if result.get('thumbnails') else ''
                }
                
                videos = []
                for entry in result.get('entries', []):
                    # Get detailed info for each video to fetch quality sizes
                    video_url = f"https://www.youtube.com/watch?v={entry.get('id')}"
                    video_info = get_video_info(video_url)
                    
                    video = {
                        'id': entry.get('id'),
                        'title': entry.get('title', 'Unknown'),
                        'duration': entry.get('duration', 0),
                        'thumbnail': entry.get('thumbnails', [{}])[-1].get('url', '') if entry.get('thumbnails') else '',
                        'quality_sizes': video_info.get('quality_sizes', {}) if video_info else {}
                    }
                    # Convert duration to readable format
                    if video['duration']:
                        minutes = video['duration'] // 60
                        seconds = video['duration'] % 60
                        video['duration'] = f"{minutes}:{seconds:02d}"
                    else:
                        video['duration'] = "Unknown"
                    videos.append(video)
                
                return {
                    'playlist': playlist_info,
                    'videos': videos
                }
            else:
                return None
    except Exception as e:
        print(f"Error getting playlist info: {e}")
        return None

def download_video(video_url, output_path, quality='best'):
    """Download a single video with specified quality"""
    # Format selector based on quality
    if quality == 'best':
        format_selector = 'best[ext=mp4]/best'
    elif quality == '1080p':
        format_selector = 'best[height<=1080][ext=mp4]/best[height<=1080]'
    elif quality == '720p':
        format_selector = 'best[height<=720][ext=mp4]/best[height<=720]'
    elif quality == '480p':
        format_selector = 'best[height<=480][ext=mp4]/best[height<=480]'
    elif quality == '360p':
        format_selector = 'best[height<=360][ext=mp4]/best[height<=360]'
    else:
        format_selector = 'best[ext=mp4]/best'
    
    ydl_opts = {
        'outtmpl': os.path.join(output_path, '%(title)s.%(ext)s'),
        'format': format_selector,
        'quiet': True,
        'no_warnings': True,
        'no_check_certificate': True,
        'user_agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'extractor_args': {
            'youtube': {
                'player_client': ['android', 'web'],
                'player_skip': ['configs', 'webpage'],
            }
        }
    }
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([video_url])
        return True
    except Exception as e:
        print(f"Error downloading {video_url}: {e}")
        return False

@app.route('/api/video/info', methods=['POST'])
def get_video():
    """Get single video information"""
    data = request.get_json()
    url = data.get('url')
    
    if not url:
        return jsonify({'error': 'URL is required'}), 400
    
    video_info = get_video_info(url)
    if video_info:
        return jsonify(video_info)
    else:
        return jsonify({'error': 'Failed to fetch video information'}), 400

@app.route('/api/download/video', methods=['POST'])
def download_single_video():
    """Download a single video"""
    data = request.get_json()
    url = data.get('url')
    quality = data.get('quality', 'best')
    custom_path = data.get('customPath')
    
    if not url:
        return jsonify({'error': 'URL is required'}), 400
    
    # Determine download directory
    if custom_path:
        success, result = validate_and_create_directory(custom_path)
        if not success:
            return jsonify({'error': result}), 400
        download_dir = result
    else:
        # Create single videos directory
        single_videos_dir = os.path.join(DOWNLOAD_DIR, "single_videos")
        if not os.path.exists(single_videos_dir):
            os.makedirs(single_videos_dir)
        download_dir = single_videos_dir
    
    # Download video with specified quality
    success = download_video(url, download_dir, quality)
    
    if success:
        return jsonify({
            'success': True,
            'downloadPath': download_dir
        })
    else:
        return jsonify({
            'success': False,
            'error': 'Failed to download video'
        }), 400

@app.route('/api/playlist/info', methods=['POST'])
def get_playlist():
    """Get playlist information"""
    data = request.get_json()
    url = data.get('url')
    
    if not url:
        return jsonify({'error': 'URL is required'}), 400
    
    playlist_info = get_playlist_info(url)
    if playlist_info:
        return jsonify(playlist_info)
    else:
        return jsonify({'error': 'Failed to fetch playlist information'}), 400

@app.route('/api/download/playlist', methods=['POST'])
def download_playlist():
    """Download entire playlist"""
    data = request.get_json()
    url = data.get('url')
    video_ids = data.get('videos', [])
    quality = data.get('quality', 'best')
    custom_path = data.get('customPath')
    
    if not url or not video_ids:
        return jsonify({'error': 'URL and video list are required'}), 400
    
    # Determine download directory
    if custom_path:
        success, result = validate_and_create_directory(custom_path)
        if not success:
            return jsonify({'error': result}), 400
        playlist_dir = result
    else:
        # Create playlist-specific directory
        playlist_id = extract_playlist_id(url)
        if not playlist_id:
            return jsonify({'error': 'Invalid playlist URL'}), 400
        
        playlist_dir = os.path.join(DOWNLOAD_DIR, playlist_id)
        if not os.path.exists(playlist_dir):
            os.makedirs(playlist_dir)
    
    completed = []
    failed = []
    
    # Download videos in background
    def download_worker():
        for video_id in video_ids:
            video_url = f"https://www.youtube.com/watch?v={video_id}"
            if download_video(video_url, playlist_dir, quality):
                completed.append(video_id)
            else:
                failed.append(video_id)
    
    # Start download in background thread
    thread = threading.Thread(target=download_worker)
    thread.start()
    
    # Wait for completion (for demo purposes - in production, use WebSocket or polling)
    thread.join()
    
    return jsonify({
        'completed': completed,
        'failed': failed,
        'downloadPath': playlist_dir
    })

@app.route('/api/download/status/<playlist_id>', methods=['GET'])
def download_status(playlist_id):
    """Check download status"""
    playlist_dir = os.path.join(DOWNLOAD_DIR, playlist_id)
    
    if not os.path.exists(playlist_dir):
        return jsonify({'status': 'not_found'})
    
    files = os.listdir(playlist_dir)
    video_files = [f for f in files if f.endswith(('.mp4', '.webm', '.mkv'))]
    
    return jsonify({
        'status': 'completed',
        'downloaded': len(video_files),
        'files': video_files
    })

@app.route('/api/download/file/<playlist_id>/<filename>', methods=['GET'])
def download_file(playlist_id, filename):
    """Download a specific file"""
    file_path = os.path.join(DOWNLOAD_DIR, playlist_id, filename)
    
    if os.path.exists(file_path):
        return send_file(file_path, as_attachment=True)
    else:
        return jsonify({'error': 'File not found'}), 404

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001)
