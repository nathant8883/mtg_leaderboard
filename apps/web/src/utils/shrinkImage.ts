/**
 * A picture the player chose, made small enough to send: at most `max` pixels on its longer
 * side, as WebP where the browser can write it (JPEG where it can't). Profile photos and pod
 * pictures are shown at most a few dozen pixels across, so a phone photo of several megabytes
 * becomes a few dozen kilobytes. Null when the browser can't read the file.
 */
export async function shrinkImage(file: Blob, max = 512): Promise<string | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return null;
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const webp = canvas.toDataURL('image/webp', 0.85);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
}
