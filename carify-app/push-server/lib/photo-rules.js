// Regole comuni per le foto (sincronizzazione e trasloco).
const MAX = 2 * 1024 * 1024;
export const validPhotoName = (n) => typeof n === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(n);
export const validPhotoData = (d) => typeof d === 'string' && d.startsWith('data:image/') && d.length <= MAX;
