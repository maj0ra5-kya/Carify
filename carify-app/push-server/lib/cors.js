// Solo l'app Carify (e le sue copie locali per le prove) può inviare dati al server.
const ORIGINS = new Set([
  'https://carify-app-7k3m.web.app',
  'https://carify-app-7k3m.firebaseapp.com',
  'http://localhost:8081',
  'http://localhost:8090',
  'http://localhost:8095',
]);

/** Imposta le intestazioni CORS; ritorna true se la richiesta era un preflight già gestito. */
export function cors(req, res, methods) {
  const origin = req.headers.origin;
  if (origin && ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', `${methods}, OPTIONS`);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export function jsonBody(req) {
  if (typeof req.body !== 'string') return req.body;
  try {
    return JSON.parse(req.body);
  } catch {
    return null;
  }
}
