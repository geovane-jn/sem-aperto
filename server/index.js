import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { applyAction, reminders, snapshot } from '../src/model.js';
import { readBill } from './documents.js';
import { askAssistant, assistantModel } from './assistant.js';
import { assertFinancialSchema, db, initializeFinancialSchema, loadState, updateState, withLease } from './database.js';
import { authenticate, emailAuth, emailEnabled, googleEnabled, logout, oauth, requestToken } from './auth.js';
import { syncConnection, syncDueConnections, syncEnabled } from './bank.js';
import { addPush, deliverPush, pushEnabled, pushKey, removePush } from './push.js';
import { body, limit, matchesSecret, requireValue, sameOrigin, secureCookie, send } from './http.js';

const port = Number(process.env.PORT || 3000);
const root = await realpath(resolve(process.env.WEB_ROOT || 'dist'));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const publicRoutes = {
  '/api/health': 'GET', '/api/config': 'GET', '/api/jobs/run': 'POST',
  '/api/login': 'POST', '/api/register': 'POST', '/api/register/confirm': 'POST',
  '/api/password/request': 'POST', '/api/password/reset': 'POST',
  '/api/google/start': 'GET', '/api/google/callback': 'GET', '/api/google/ticket': 'POST',
};
const privateRoutes = {
  '/api/state': 'GET', '/api/logout': 'POST', '/api/action': 'POST', '/api/push/key': 'GET',
  '/api/push/subscribe': 'POST', '/api/bill/read': 'POST', '/api/chat': 'POST', '/api/connections': 'POST', '/api/reminders': 'GET',
};

if (process.env.RUN_MIGRATIONS === '1') await initializeFinancialSchema();
await assertFinancialSchema();

async function backgroundJobs() {
  return withLease('maintenance', 300, async () => {
    await deliverPush();
    await syncDueConnections();
    for (const table of ['oauth_flows', 'oauth_tickets', 'email_tokens', 'sessions', 'request_limits', 'job_leases']) {
      await db.query(`DELETE FROM ${table} WHERE until < now() - interval '1 day'`);
    }
    await db.query("DELETE FROM sent_push WHERE sent_at < now() - interval '95 days'");
  });
}
const schedule = () => backgroundJobs().catch(error => console.error('Tarefa pendente.', error.code || error.name));
if (process.env.ENABLE_BACKGROUND_JOBS === '1') {
  schedule();
  setInterval(schedule, 15 * 60000).unref();
}

function headers(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(self), payment=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob:; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if (secureCookie) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

async function serve(req, res, path) {
  requireValue(req.method === 'GET' || req.method === 'HEAD', 'Método indisponível.', 405);
  let decoded;
  try { decoded = decodeURIComponent(path); } catch { requireValue(false, 'Endereço inválido.'); }
  const requested = resolve(root, `.${decoded}`);
  requireValue(requested === root || requested.startsWith(root + sep), 'Página indisponível.', 404);
  const actual = await realpath(requested).catch(() => null);
  const file = actual && actual.startsWith(root + sep) && (await stat(actual).catch(() => null))?.isFile() ? actual : path === '/' ? resolve(root, 'index.html') : null;
  requireValue(file, 'Página indisponível.', 404);
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': path.startsWith('/_expo/') || path.startsWith('/assets/') ? 'public, max-age=604800, immutable' : 'no-cache' });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

const server = createServer({ requestTimeout: 25000, headersTimeout: 10000, maxHeaderSize: 16384 }, async (req, res) => {
  headers(res);
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    if (!path.startsWith('/api/')) return await serve(req, res, path);
    const method = publicRoutes[path] || privateRoutes[path];
    requireValue(method, 'Página indisponível.', 404);
    if (req.method !== method) return send(res, 405, { error: 'Método indisponível.' }, { Allow: method });
    if (req.method === 'POST' && path !== '/api/jobs/run') sameOrigin(req);
    if (path === '/api/health') {
      await db.query('SELECT 1');
      return send(res, 200, { ok: true });
    }
    if (path === '/api/config') return send(res, 200, { google: googleEnabled, email: emailEnabled, openFinance: syncEnabled, assistantAI: Boolean(assistantModel), push: pushEnabled });
    if (path === '/api/jobs/run') {
      requireValue(matchesSecret(req.headers.authorization, process.env.SCHEDULE_SECRET && `Bearer ${process.env.SCHEDULE_SECRET}`) && process.env.SCHEDULE_SECRET.length >= 32, 'Não autorizado.', 401);
      const result = await backgroundJobs();
      return send(res, 200, { ok: true, busy: Boolean(result.busy) });
    }
    if (path.startsWith('/api/google/')) return await oauth(req, res, url);
    if (Object.hasOwn(publicRoutes, path)) return await emailAuth(req, res, path);

    const raw = requestToken(req);
    const user = await authenticate(raw);
    if (path === '/api/state' && !user) return send(res, 200, { view: null });
    requireValue(user, 'Entre na sua conta para continuar.', 401);
    if (path === '/api/state') return send(res, 200, { view: snapshot(await loadState(), user) });
    if (path === '/api/logout') {
      const { endpoint } = await body(req);
      if (typeof endpoint === 'string' && endpoint.length <= 1000) await removePush(user, endpoint);
      return send(res, 200, {}, { 'Set-Cookie': await logout(raw) });
    }
    if (path === '/api/action') {
      await limit(`action:${user}`, 120, 60);
      const values = await body(req, 4 * 1024 * 1024);
      if (values.type === 'join') await limit(`invite:${user}`, 8);
      const result = await updateState(state => {
        const detail = applyAction(state, user, ['setup', 'renew-invite'].includes(values.type) ? { ...values, invite: randomBytes(6).toString('hex').toUpperCase(), requestedAt: Date.now() } : { ...values, requestedAt: Date.now() });
        return { view: snapshot(state, user), detail };
      });
      deliverPush().catch(() => {});
      return send(res, 200, result);
    }
    if (path === '/api/push/key') {
      requireValue(pushEnabled, 'Notificações ainda não configuradas.', 503);
      return send(res, 200, { key: pushKey });
    }
    if (path === '/api/push/subscribe') {
      requireValue(pushEnabled, 'Notificações ainda não configuradas.', 503);
      await limit(`push:${user}`, 10);
      requireValue(await addPush(user, await body(req)), 'A inscrição de notificações do navegador é inválida.');
      deliverPush().catch(() => {});
      return send(res, 200, {});
    }
    if (path === '/api/bill/read') {
      await limit(`ocr:${user}`, 8);
      const payload = await body(req, 4 * 1024 * 1024);
      const result = await withLease('ocr', 30, () => readBill(payload));
      requireValue(!result.busy, 'Já há um documento em leitura. Tente novamente.', 409);
      return send(res, 200, result.value);
    }
    if (path === '/api/chat') {
      requireValue(assistantModel, 'O modelo generativo está indisponível.', 503);
      await limit(`assistant:${user}`, 20);
      const payload = await body(req);
      const view = snapshot(await loadState(), user);
      const result = await withLease('assistant', 22, () => askAssistant(payload, view));
      requireValue(!result.busy, 'O assistente está ocupado. Tente novamente em instantes.', 409);
      return send(res, 200, { text: result.value });
    }
    if (path === '/api/connections') {
      requireValue(syncEnabled, 'A conexão bancária ainda não foi habilitada.', 403);
      await limit(`bank-action:${user}`, 8);
      const result = await body(req);
      if (result.remove) {
        const view = await updateState(state => {
          requireValue(state.connections.some(row => row.id === result.remove && row.owner === user), 'Conexão indisponível.', 404);
          state.connections = state.connections.filter(row => row.id !== result.remove || row.owner !== user);
          for (const row of state.tx) if (row.owner === user && row.connectionId === result.remove) delete row.connectionId;
          return snapshot(state, user);
        });
        return send(res, 200, { view });
      }
      if (result.id) return send(res, 200, await syncConnection(user, result.id));
      const { clientId, clientSecret, itemId } = result;
      requireValue([clientId, clientSecret, itemId].every(value => typeof value === 'string' && value.trim().length >= 8 && value.length <= 600), 'Informe Client ID, Client Secret e Item ID do Meu Pluggy.');
      return send(res, 200, await syncConnection(user, null, { clientId: clientId.trim(), clientSecret: clientSecret.trim(), itemId: itemId.trim(), title: String(result.title || '').trim().slice(0, 60), shared: result.shared === true }));
    }
    return send(res, 200, reminders(snapshot(await loadState(), user)));
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500 && !error.status) console.error(error.name, error.code || '');
    if (!res.headersSent) return send(res, status, { error: status === 500 ? 'Ocorreu um problema. Tente novamente.' : error.message });
    res.end();
  }
});

server.listen(port, '0.0.0.0', () => console.log(`Sem Aperto ativo na porta ${server.address().port}.`));
function stop() {
  server.close(() => db.end().finally(() => process.exit(0)));
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
