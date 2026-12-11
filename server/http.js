import { timingSafeEqual } from 'node:crypto';
import { db } from './database.js';

export const production = process.env.NODE_ENV === 'production';
const publicUrl = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL;
const site = publicUrl && new URL(publicUrl);
if (site && (site.username || site.password || site.pathname !== '/' || site.search || site.hash || !['https:', 'http:'].includes(site.protocol))) {
  throw new Error('PUBLIC_URL deve conter apenas a origem do app.');
}
if (production && site?.protocol !== 'https:') throw new Error('Configure PUBLIC_URL com a origem HTTPS do app.');
export const origin = site?.origin || '';
export const secureCookie = site?.protocol === 'https:';

export function requireValue(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function send(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}

export async function body(req, maximum = 16384) {
  requireValue(req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'application/json', 'Formato de envio inválido.', 415);
  requireValue(Number(req.headers['content-length'] || 0) <= maximum, 'Envio grande demais.', 413);
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    requireValue(size <= maximum, 'Envio grande demais.', 413);
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* A mensagem abaixo também trata JSON malformado. */ }
  requireValue(value && typeof value === 'object' && !Array.isArray(value), 'Dados de envio inválidos.');
  return value;
}

export function sameOrigin(req) {
  const received = req.headers.origin;
  const expected = origin || `http://${req.headers.host}`;
  requireValue((!received || received === expected) && req.headers['sec-fetch-site'] !== 'cross-site', 'Origem da solicitação inválida.', 403);
}

export async function limit(name, maximum, seconds = 900) {
  const { rows: [row] } = await db.query(`INSERT INTO request_limits (name, count, until) VALUES ($1, 1, now() + $2 * interval '1 second')
    ON CONFLICT (name) DO UPDATE SET count = CASE WHEN request_limits.until <= now() THEN 1 ELSE request_limits.count + 1 END,
    until = CASE WHEN request_limits.until <= now() THEN EXCLUDED.until ELSE request_limits.until END RETURNING count`, [name, seconds]);
  requireValue(row.count <= maximum, 'Muitas tentativas. Tente novamente em alguns minutos.', 429);
}

export function matchesSecret(input, expected) {
  if (typeof input !== 'string' || typeof expected !== 'string' || !expected) return false;
  const left = Buffer.from(input);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}
