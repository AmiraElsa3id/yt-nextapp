import { NextApiRequest, NextApiResponse } from 'next';
import { getVideoInfo, validateAndCreateDirectory, getFormatSelector } from '../../../utils/youtube';
import ytdl from 'ytdl-core';
import fs from 'fs';
import path from 'path';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { url, quality = 'best', customPath } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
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
      // Create single videos directory
      const singleVideosDir = path.join(process.cwd(), 'downloads', 'single_videos');
      if (!fs.existsSync(singleVideosDir)) {
        fs.mkdirSync(singleVideosDir, { recursive: true });
      }
      downloadDir = singleVideosDir;
    }

    // Get video info for filename
    const videoInfo = await getVideoInfo(url, false);
    if (!videoInfo) {
      return res.status(400).json({ error: 'Failed to get video information' });
    }

    const formatSelector = getFormatSelector(quality);
    const sanitizedTitle = videoInfo.title.replace(/[^\w\s-]/g, '').trim();
    const outputPath = path.join(downloadDir, `${sanitizedTitle}.mp4`);

    // Start download
    const stream = ytdl(url, { format: formatSelector });
    const writeStream = fs.createWriteStream(outputPath);

    stream.pipe(writeStream);

    return new Promise((resolve) => {
      writeStream.on('finish', () => {
        res.status(200).json({
          success: true,
          downloadPath: downloadDir,
          filename: `${sanitizedTitle}.mp4`
        });
        resolve(null);
      });

      writeStream.on('error', (error) => {
        console.error('Download error:', error);
        res.status(500).json({
          success: false,
          error: 'Failed to download video'
        });
        resolve(null);
      });
    });
  } catch (error) {
    console.error('Error in video download API:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
