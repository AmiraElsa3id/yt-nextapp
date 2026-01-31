import { NextApiRequest, NextApiResponse } from 'next';
import { getVideoInfo } from '../../../utils/youtube';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    const videoInfo = await getVideoInfo(url, true);
    
    if (videoInfo) {
      return res.status(200).json(videoInfo);
    } else {
      return res.status(400).json({ error: 'Failed to fetch video information' });
    }
  } catch (error) {
    console.error('Error in video info API:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
