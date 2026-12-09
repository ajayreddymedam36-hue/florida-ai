import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Uploads a validated image buffer to Supabase Storage (free tier friendly, never stored inside DB rows).
 */
export async function uploadItemImageToStorage({ file, userId, reportType, reportId }) {
  if (!file) {
    return { imageUrl: '', storagePath: '' };
  }

  const supabase = getSupabaseAdmin();
  const bucketName = env.supabase.storageBucket || 'item-images';
  const ext = MIME_TO_EXT[file.mimetype] || 'jpg';
  const storagePath = `items/${userId}/${reportType}/${reportId}.${ext}`;

  const { error } = await supabase.storage
    .from(bucketName)
    .upload(storagePath, file.buffer, {
      contentType: file.mimetype,
      upsert: true,
    });

  if (error) {
    throw new Error(`Image upload to Supabase Storage failed: ${error.message}`);
  }

  const { data: publicUrlData } = supabase.storage.from(bucketName).getPublicUrl(storagePath);

  return {
    imageUrl: publicUrlData?.publicUrl || '',
    storagePath,
  };
}
