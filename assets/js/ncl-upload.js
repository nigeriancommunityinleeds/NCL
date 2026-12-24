// Photo uploads for the website editor and the admin area. Photos are shrunk in the browser
// (longest side 1600px, WebP where the browser can make it) and stored in the public site-media bucket.
export async function uploadPhoto(db, fileObj, folder = '') {
  if (!fileObj?.type?.startsWith('image/')) throw new Error('Choose a photo file.');
  const bitmap = await createImageBitmap(fileObj);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  let ext = 'webp';
  if (!blob || blob.type !== 'image/webp') { blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85)); ext = 'jpg'; }
  if (blob.size > fileObj.size && /jpe?g|webp/.test(fileObj.type)) { blob = fileObj; ext = fileObj.type.split('/')[1].replace('jpeg', 'jpg'); }
  const name = `${folder ? `${folder}/` : ''}${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from('site-media').upload(name, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw error;
  return db.storage.from('site-media').getPublicUrl(name).data.publicUrl;
}
