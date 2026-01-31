import { NextApiRequest, NextApiResponse } from 'next';
import { getPlaylistInfo } from '../../../utils/youtube';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    const playlistInfo = await getPlaylistInfo(url);
    
    if (playlistInfo) {
      return res.status(200).json(playlistInfo);
    } else {
      return res.status(400).json({ error: 'Failed to fetch playlist information' });
    }
  } catch (error) {
    console.error('Error in playlist info API:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
