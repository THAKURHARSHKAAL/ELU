import { DEMO, SERVER, post } from './api.js';

const local = new Map(); // the demo has no web server, so its photos come from here
export const keepPhoto = (id, url) => local.set(id, url);
export const photoUrl = (id) => (DEMO ? local.get(id) : `${SERVER}/api/img/${id}`);

/** Lets someone pick a picture, crops it square, shrinks it and uploads it. Re-drawing it also drops the location data phones add. */
export async function uploadPhoto(file) {
  let pic;
  try { pic = await createImageBitmap(file); } catch { throw new Error('This file isn’t a photo ELU can open'); }
  const side = Math.min(pic.width, pic.height), c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
  c.getContext('2d').drawImage(pic, (pic.width - side) / 2, (pic.height - side) / 2, side, side, 0, 0, 512, 512);
  const url = c.toDataURL('image/jpeg', 0.82);
  const { id } = await post('/photos', { data: url.split(',')[1] });
  if (DEMO) local.set(id, url);
  return id;
}
