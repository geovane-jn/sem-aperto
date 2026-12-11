import { createHash, randomBytes, scrypt as derive } from 'node:crypto';
import { promisify } from 'node:util';
import { db, loadState, updateState } from './database.js';
import { body, limit, matchesSecret, origin, production, requireValue, secureCookie, send } from './http.js';
import { snapshot } from '../src/model.js';

const scrypt = promisify(derive);
const allowed = new Set((process.env.ALLOWED_EMAILS || '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean));
if (production && (!allowed.size || allowed.size > 2)) throw new Error('Configure ALLOWED_EMAILS com os e-mails dos titulares.');
export const googleEnabled = Boolean(origin && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const emailEnabled = Boolean(origin && process.env.RESEND_API_KEY && process.env.AUTH_FROM_EMAIL);

export const randomToken = () => randomBytes(32).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('hex');
const proof = value => createHash('sha256').update(value).digest('base64url');
const admit = email => !allowed.size || allowed.has(email);
const cookieName = secureCookie ? '__Host-sa_session' : 'sa_session';
const flowCookie = secureCookie ? '__Host-sa_google' : 'sa_google';
const cookieValue = (req, name) => req.headers.cookie?.split(';').map(pair => pair.trim()).find(pair => pair.startsWith(`${name}=`))?.slice(name.length + 1) || '';
const buildCookie = (name, value, age) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secureCookie ? '; Secure' : ''}`;
const tokenFormat = /^[A-Za-z0-9_-]{43}$/;
const accountId = () => randomBytes(16).toString('hex');

function normalizeEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  requireValue(email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Informe um e-mail válido.');
  return email;
}
function passwordFrom(value) {
  requireValue(typeof value === 'string' && value.length >= 8 && value.length <= 128, 'A senha precisa ter entre 8 e 128 caracteres.');
  return value;
}
async function encodePassword(password) {
  const salt = randomToken();
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}
async function checkPassword(password, hash) {
  const [salt, expected] = hash?.split(':') || ['no-account', '0'.repeat(128)];
  return matchesSecret((await scrypt(password, salt, 64)).toString('hex'), expected) && Boolean(hash);
}
export function requestToken(req) {
  const value = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1] || cookieValue(req, cookieName);
  return tokenFormat.test(value) ? value : '';
}
export async function authenticate(value) {
  if (!value) return null;
  const { rows: [account] } = await db.query('SELECT accounts.id, accounts.email FROM sessions JOIN accounts ON accounts.id = sessions.user_id WHERE digest = $1 AND until > now()', [digest(value)]);
  return account && admit(account.email) ? account.id : null;
}
export async function logout(value) {
  await db.query('DELETE FROM sessions WHERE digest = $1', [digest(value)]);
  return buildCookie(cookieName, '', 0);
}

async function createSession(user) {
  const value = randomToken();
  await db.query("INSERT INTO sessions (digest, user_id, until) VALUES ($1, $2, now() + interval '30 days')", [digest(value), user]);
  return value;
}
async function finish(req, res, user, creating = false) {
  const view = snapshot(await loadState(), user);
  const value = await createSession(user);
  if (req.headers['x-sem-aperto-native'] === '1') return send(res, 200, { view, creating, token: value });
  return send(res, 200, { view, creating }, { 'Set-Cookie': buildCookie(cookieName, value, 2592000) });
}
async function insertAccount(client, workspace, { email, name, password, google }) {
  const user = accountId();
  const { rowCount } = await client.query('INSERT INTO accounts (id, email, password, google) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [user, email, password || null, google || null]);
  requireValue(rowCount === 1, 'Já existe uma conta para este e-mail. Entre com o método cadastrado.', 409);
  workspace.people.push({ id: user, name, email, household: null, onboarding: true });
  return user;
}
async function issueEmail(email, purpose, name) {
  const value = randomToken();
  const key = digest(value);
  await db.query("INSERT INTO email_tokens (digest, email, purpose, name, until) VALUES ($1, $2, $3, $4, now() + interval '30 minutes')", [key, email, purpose, name || null]);
  const link = `${origin}/#${purpose === 'register' ? 'confirmar' : 'redefinir'}=${value}`;
  const subject = purpose === 'register' ? 'Confirme sua conta no Sem Aperto' : 'Redefina sua senha do Sem Aperto';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.AUTH_FROM_EMAIL, to: [email], subject, text: `${subject}\n\n${link}\n\nO link expira em 30 minutos. Se não solicitou, ignore esta mensagem.` }),
    });
    requireValue(response.ok, 'O serviço de e-mail está indisponível. Tente novamente em instantes.', 502);
  } catch (error) {
    await db.query('DELETE FROM email_tokens WHERE digest = $1', [key]).catch(() => {});
    if (error.status) throw error;
    requireValue(false, 'O serviço de e-mail está indisponível. Tente novamente em instantes.', 502);
  }
}
export async function emailAuth(req, res, pathname) {
  if (pathname === '/api/login') {
    await limit('login:global', 65);
    const fields = await body(req);
    const email = normalizeEmail(fields.email);
    await limit(`login:${digest(email)}`, 10);
    const password = passwordFrom(fields.password);
    const { rows: [account] } = await db.query('SELECT id, password FROM accounts WHERE email = $1', [email]);
    const valid = await checkPassword(password, account?.password);
    requireValue(valid && admit(email), 'E-mail ou senha incorretos.', 401);
    return finish(req, res, account.id);
  }
  requireValue(emailEnabled, 'O envio de e-mail aguarda configuração.', 503);
  if (pathname === '/api/register' || pathname === '/api/password/request') {
    await limit('mail:global', 24);
    const fields = await body(req);
    const email = normalizeEmail(fields.email);
    await limit(`mail:${digest(email)}`, 4);
    if (admit(email)) {
      const { rows: [account] } = await db.query('SELECT id, password FROM accounts WHERE email = $1', [email]);
      if (pathname === '/api/register') {
        const name = typeof fields.name === 'string' ? fields.name.trim().slice(0, 60) : '';
        requireValue(name, 'Informe seu nome.');
        if (!account) await issueEmail(email, 'register', name);
      } else if (account?.password) await issueEmail(email, 'reset');
    }
    return send(res, 202, { sent: true });
  }
  await limit('mail-confirm:global', 35);
  const { token, password } = await body(req);
  requireValue(typeof token === 'string' && tokenFormat.test(token), 'O link expirou ou já foi usado.', 401);
  const hash = await encodePassword(passwordFrom(password));
  const purpose = pathname === '/api/register/confirm' ? 'register' : 'reset';
  const user = await updateState(async (workspace, client) => {
    const { rows: [pending] } = await client.query('DELETE FROM email_tokens WHERE digest = $1 AND purpose = $2 AND until > now() RETURNING email, name', [digest(token), purpose]);
    requireValue(pending && admit(pending.email), 'O link expirou ou já foi usado.', 401);
    let id;
    if (purpose === 'register') id = await insertAccount(client, workspace, { ...pending, password: hash });
    else {
      const { rows: [account] } = await client.query('UPDATE accounts SET password = $1 WHERE email = $2 AND password IS NOT NULL RETURNING id', [hash, pending.email]);
      requireValue(account, 'O link expirou ou já foi usado.', 401);
      id = account.id;
      await client.query('DELETE FROM sessions WHERE user_id = $1', [id]);
    }
    await client.query('DELETE FROM email_tokens WHERE email = $1 AND purpose = $2', [pending.email, purpose]);
    return id;
  });
  return finish(req, res, user, purpose === 'register');
}

export async function oauth(req, res, url) {
  requireValue(googleEnabled, 'O login Google aguarda configuração.', 503);
  if (url.pathname === '/api/google/start') {
    await limit('google:start', 60);
    const challenge = url.searchParams.get('challenge');
    requireValue(challenge === null || tokenFormat.test(challenge), 'Não foi possível iniciar a entrada com Google.');
    const state = randomToken();
    const verifier = randomToken();
    await db.query("INSERT INTO oauth_flows VALUES ($1, $2, $3, now() + interval '10 minutes')", [digest(state), verifier, challenge]);
    const query = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: `${origin}/api/google/callback`, response_type: 'code',
      scope: 'openid email profile', state, prompt: 'select_account', code_challenge: proof(verifier), code_challenge_method: 'S256',
    });
    res.writeHead(302, { 'Cache-Control': 'no-store', Location: `https://accounts.google.com/o/oauth2/v2/auth?${query}`, 'Set-Cookie': buildCookie(flowCookie, state, 600) });
    return res.end();
  }
  if (url.pathname === '/api/google/ticket') {
    await limit('google:ticket', 45);
    const { ticket, verifier } = await body(req);
    requireValue(typeof ticket === 'string' && typeof verifier === 'string' && tokenFormat.test(ticket) && tokenFormat.test(verifier) && req.headers['x-sem-aperto-native'] === '1', 'A autorização expirou.', 401);
    const { rows: [result] } = await db.query('DELETE FROM oauth_tickets WHERE digest = $1 AND challenge = $2 AND until > now() RETURNING user_id, creating', [digest(ticket), proof(verifier)]);
    requireValue(result, 'A autorização expirou.', 401);
    return finish(req, res, result.user_id, result.creating);
  }

  try {
    await limit('google:callback', 65);
    const state = url.searchParams.get('state') || '';
    const code = url.searchParams.get('code') || '';
    requireValue(tokenFormat.test(state) && matchesSecret(cookieValue(req, flowCookie), state) && code && code.length < 2048, 'A autorização Google expirou ou foi cancelada.');
    const { rows: [pending] } = await db.query('DELETE FROM oauth_flows WHERE digest = $1 AND until > now() RETURNING verifier, native_challenge', [digest(state)]);
    requireValue(pending, 'A autorização Google expirou.', 401);
    const exchange = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: pending.verifier, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: `${origin}/api/google/callback` }),
    });
    requireValue(exchange.ok, 'O Google não validou a autorização.', 502);
    const { access_token: access } = await exchange.json();
    requireValue(typeof access === 'string' && access, 'O Google não validou a autorização.', 502);
    const identity = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${access}` } });
    requireValue(identity.ok, 'Não foi possível acessar seu perfil Google.', 502);
    const profile = await identity.json();
    const email = normalizeEmail(profile.email);
    requireValue(profile.email_verified === true && typeof profile.sub === 'string' && profile.sub && admit(email), 'Esta conta Google não está autorizada.', 403);
    const { user, creating } = await updateState(async (workspace, client) => {
      const { rows: [account] } = await client.query('SELECT id, email, google FROM accounts WHERE google = $1 OR email = $2 ORDER BY (google = $1) DESC NULLS LAST LIMIT 1', [profile.sub, email]);
      if (account) {
        requireValue(account.google === profile.sub && account.email === email, 'Entre com o método de acesso já cadastrado para este e-mail.', 409);
        return { user: account.id, creating: false };
      }
      const name = (String(profile.given_name || profile.name || email.split('@')[0]).trim() || 'Titular').slice(0, 60);
      return { user: await insertAccount(client, workspace, { email, name, google: profile.sub }), creating: true };
    });
    const clear = buildCookie(flowCookie, '', 0);
    if (pending.native_challenge) {
      const ticket = randomToken();
      await db.query("INSERT INTO oauth_tickets VALUES ($1, $2, $3, $4, now() + interval '2 minutes')", [digest(ticket), user, pending.native_challenge, creating]);
      res.writeHead(302, { 'Cache-Control': 'no-store', Location: `semaperto://auth?ticket=${ticket}`, 'Set-Cookie': clear });
    } else {
      const value = await createSession(user);
      res.writeHead(302, { 'Cache-Control': 'no-store', Location: '/', 'Set-Cookie': [clear, buildCookie(cookieName, value, 2592000)] });
    }
    res.end();
  } catch (error) {
    const reason = error.status === 409 ? 'metodo' : error.status === 403 ? 'acesso' : 'google';
    res.writeHead(302, { 'Cache-Control': 'no-store', Location: `/?entrada=${reason}`, 'Set-Cookie': buildCookie(flowCookie, '', 0) });
    res.end();
  }
}
