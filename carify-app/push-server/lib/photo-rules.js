// Regole comuni per le foto (sincronizzazione e trasloco).
// l'app salva le foto in JPEG con il lato lungo di 1200 px (~300 KB): 900.000 caratteri di data URL (~650 KB) bastano
const MAX = 900_000;
export const MAX_ACCOUNT_PHOTOS = 60;
export const MAX_TRANSFER_PHOTOS = 30;
/** Dimensione massima di un trasloco (dati + foto), per non riempire il database */
export const MAX_TRANSFER_BYTES = 20 * 1024 * 1024;
export const validPhotoName = (n) => typeof n === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(n);
export const validPhotoData = (d) => typeof d === 'string' && d.startsWith('data:image/') && d.length <= MAX;
