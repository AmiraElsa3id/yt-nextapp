import { NextApiRequest, NextApiResponse } from 'next';
import { validateAndCreateDirectory, getFormatSelector } from '../../../utils/youtube';
import ytdl from 'ytdl-core';
import fs from 'fs';
import path from 'path';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { url, videos = [], quality = 'best', customPath } = req.body;

  if (!url || !videos.length) {
    return res.status(400).json({ error: 'URL and video list are required' });
  }

  try {
    let downloadDir: string;

    if (customPath) {
      const validation = await validateAndCreateDirectory(customPath);
      if (!validation.success) {
        return res.status(400).json({ error: validation.error });
      }
      downloadDir = validation.path!;
    } else {
      // Extract playlist ID for directory name
      const playlistMatch = url.match(/[?&]list=([^&]+)/);
      const playlistId = playlistMatch ? playlistMatch[1] : 'playlist';
      
      const playlistDir = path.join(process.cwd(), 'downloads', playlistId);
      if (!fs.existsSync(playlistDir)) {
        fs.mkdirSync(playlistDir, { recursive: true });
      }
      downloadDir = playlistDir;
    }

    const completed: string[] = [];
    const failed: string[] = [];

    // Download videos sequentially (in production, you might want to use a queue system)
    for (const videoId of videos) {
      try {
        const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
        const formatSelector = getFormatSelector(quality);
        
        // Get video info for filename
        const info = await ytdl.getInfo(videoUrl);
        const sanitizedTitle = info.videoDetails.title.replace(/[^\w\s-]/g, '').trim();
        const outputPath = path.join(downloadDir, `${sanitizedTitle}.mp4`);

        // Download video
        await new Promise<void>((resolve, reject) => {
          const stream = ytdl(videoUrl, { format: formatSelector });
          const writeStream = fs.createWriteStream(outputPath);

          stream.pipe(writeStream);

          writeStream.on('finish', () => {
            completed.push(videoId);
            resolve();
          });

          writeStream.on('error', (error) => {
            console.error(`Error downloading ${videoId}:`, error);
            reject(error);
          });
        });
      } catch (error) {
        console.error(`Error downloading ${videoId}:`, error);
        failed.push(videoId);
      }
    }

    return res.status(200).json({
      completed,
      failed,
      downloadPath: downloadDir
    });
  } catch (error) {
    console.error('Error in playlist download API:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
