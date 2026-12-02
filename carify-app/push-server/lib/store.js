// Archivio dei dispositivi iscritti alle notifiche: un file JSON privato per dispositivo nel Blob store di Vercel.
// { subscription, jobs: [{ key, when, title, body, url }], sent: [key], updatedAt }
// Il token di accesso (BLOB_READ_WRITE_TOKEN) lo imposta Vercel quando il Blob store è collegato al progetto.
import { createHash } from 'node:crypto';
import { del, get, list, put } from '@vercel/blob';

const PREFIX = 'devices/';
const ACCESS = { access: 'private' };

export const deviceId = (endpoint) => createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
const pathOf = (id) => `${PREFIX}${id}.json`;

export async function readDevice(id) {
  try {
    const res = await get(pathOf(id), { ...ACCESS, useCache: false });
    if (!res || res.statusCode !== 200) return null;
    return JSON.parse(await new Response(res.stream).text());
  } catch {
    return null;
  }
}

export async function writeDevice(id, data) {
  await put(pathOf(id), JSON.stringify(data), {
    ...ACCESS,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
  });
}

export async function deleteDevice(id) {
  try {
    await del(pathOf(id));
  } catch {
    // già eliminato
  }
}

/** Tutti gli id dei dispositivi iscritti. */
export async function listDevices() {
  const ids = [];
  let cursor;
  do {
    const page = await list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const b of page.blobs) ids.push(b.pathname.slice(PREFIX.length, -'.json'.length));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return ids;
}

// ---------- calendari sincronizzati (file .ics) ----------

const CAL_PREFIX = 'calendars/';
/** Il percorso usa l'impronta dell'id: chi vede l'archivio non può ricavare l'indirizzo del calendario. */
const calPath = (id) => `${CAL_PREFIX}${createHash('sha256').update(`carify-cal:${id}`).digest('hex').slice(0, 40)}.ics`;

export async function readCalendar(id) {
  try {
    const res = await get(calPath(id), { ...ACCESS, useCache: false });
    if (!res || res.statusCode !== 200) return null;
    return await new Response(res.stream).text();
  } catch {
    return null;
  }
}

export async function writeCalendar(id, ics) {
  await put(calPath(id), ics, { ...ACCESS, addRandomSuffix: false, allowOverwrite: true, contentType: 'text/calendar; charset=utf-8', cacheControlMaxAge: 60 });
}

export async function deleteCalendar(id) {
  try {
    await del(calPath(id));
  } catch {
    // già eliminato
  }
}
