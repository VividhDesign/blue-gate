/** Shrinks a phone photo to what a walking visitor needs: about 100 KB, upright, with the camera's location data left behind. */
export async function shrink(file: Blob, long = 1200, quality = 0.74): Promise<string> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!img) throw new Error('This file is not a photo this browser can read. Try a JPG or a PNG.');
  const k = Math.min(1, long / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); img.close();
  return c.toDataURL('image/jpeg', quality);
}
