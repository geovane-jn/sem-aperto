import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { digest } from './auth.js';
import { loadState, updateState, withLease } from './database.js';
import { requireValue } from './http.js';
import { addTransactions, snapshot } from '../src/model.js';
import { categorize, installmentFrom, isDate, possibleDuplicate, today } from '../src/finance.js';

export const syncEnabled = process.env.ENABLE_OPEN_FINANCE === '1';
const key = Buffer.from(process.env.OPEN_FINANCE_KEY || '', 'base64');
if (syncEnabled && key.length !== 32) throw new Error('Configure OPEN_FINANCE_KEY com uma chave de 32 bytes em Base64.');

function encrypt(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map(buffer => buffer.toString('base64')).join('.');
}
function decrypt(value) {
  const [iv, tag, data] = value.split('.').map(part => Buffer.from(part, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString());
}
async function pluggy(path, { authorization, payload, signal }) {
  let response;
  try {
    response = await fetch(`https://api.pluggy.ai${path}`, {
      method: payload ? 'POST' : 'GET', redirect: 'error',
      headers: { ...(payload && { 'Content-Type': 'application/json' }), ...(authorization && { 'X-API-KEY': authorization }) },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
  } catch { requireValue(false, 'O Meu Pluggy não respondeu. Tente novamente.', 502); }
  requireValue(response.ok, [401, 403].includes(response.status) ? 'O Meu Pluggy recusou a autorização. Confira as credenciais do titular.' : 'O Meu Pluggy recusou a consulta. Confira a conexão.', 502);
  try { return await response.json(); } catch { requireValue(false, 'O Meu Pluggy enviou uma resposta inválida.', 502); }
}

async function getBankRows(settings, rules, since) {
  const signal = AbortSignal.timeout(75000);
  const { apiKey } = await pluggy('/auth', { payload: { clientId: settings.clientId, clientSecret: settings.clientSecret }, signal });
  requireValue(typeof apiKey === 'string' && apiKey, 'O Meu Pluggy não autorizou a consulta.', 502);
  const auth = { authorization: apiKey, signal };
  const { results: accounts } = await pluggy(`/accounts?itemId=${encodeURIComponent(settings.itemId)}`, auth);
  requireValue(Array.isArray(accounts) && accounts.length > 0 && accounts.length <= 30, 'A conexão não retornou contas disponíveis para sincronizar.', 502);
  const rows = [];
  for (const account of accounts) {
    if (!account?.id) continue;
        let next = `?${new URLSearchParams({ accountId: account.id, dateFrom: since })}`;
    for (let page = 1; next; page++) {
      requireValue(page <= 40, 'A consulta retornou um volume acima do limite ou dados inválidos.', 502);
      const pageData = await pluggy(`/v2/transactions${next}`, auth);
      requireValue(Array.isArray(pageData.results), 'A consulta retornou um volume acima do limite ou dados inválidos.', 502);
      next = typeof pageData.next === 'string' && pageData.next.startsWith('?') ? pageData.next : null;

      for (const entry of pageData.results) {
        const date = typeof entry.date === 'string' ? entry.date.slice(0, 10) : '';
        const amount = Number(entry.amount) * (account.type === 'CREDIT' ? -1 : 1);
        const title = String(entry.description || entry.descriptionRaw || 'Movimentação bancária').slice(0, 150);
        const card = entry.creditCardMetadata;
        if (!isDate(date) || !Number.isFinite(amount) || Math.abs(amount) < .005 || Math.abs(amount) > 1e9 || !entry.id || (account.type === 'CREDIT' && /^(payment of|pagamento (?:da |de )?fatura|pagamento recebido)/i.test(title))) continue;
        const installment = card?.installmentNumber && card?.totalInstallments ? { current: card.installmentNumber, total: card.totalInstallments } : installmentFrom(title);
        rows.push({ title, date, amount, category: categorize(title, amount, rules), installment, source: 'bank', sourceId: entry.id });
        requireValue(rows.length <= 7000, 'A sincronização excedeu o volume permitido.', 502);
      }
    }
  }
  return rows;
}

export async function syncConnection(user, existing, draft) {
  requireValue(syncEnabled, 'A conexão bancária ainda não foi habilitada.', 403);
  const result = await withLease(`bank:${user}`, 100, async () => {
    const state = await loadState();
    const connection = existing && state.connections.find(row => row.id === existing && row.owner === user);
    requireValue(!existing || connection, 'Conexão indisponível.', 404);
    const credentials = draft || (connection && decrypt(connection.secret));
    requireValue(credentials, 'Conexão indisponível.', 404);
    const handle = digest(credentials.itemId);
    const preexisting = state.connections.find(row => row.handle === handle);
    requireValue(!preexisting || preexisting.owner === user, 'Esta conexão não está disponível para esta conta.', 409);
    const from = new Date(`${today()}T12:00:00Z`);
    from.setUTCDate(from.getUTCDate() - ((connection || preexisting)?.lastSync ? 45 : 365));
    const rows = await getBankRows(credentials, state.rules[user], from.toISOString().slice(0, 10));
    return updateState(current => {
      const same = current.connections.find(row => row.handle === handle);
      requireValue(!same || same.owner === user, 'Esta conexão não está disponível para esta conta.', 409);
      requireValue(!(connection || preexisting) || same?.id === (connection || preexisting).id, 'A conexão foi removida durante a consulta.', 409);
      requireValue(current.people.some(person => person.id === user), 'A conta está indisponível.', 401);
      const possible = rows.filter(row => possibleDuplicate(current.tx, { ...row, owner: user })).length;
      const link = same || { id: randomBytes(12).toString('hex'), owner: user, handle };
      const added = addTransactions(current, user, rows, Boolean(credentials.shared && current.people.find(person => person.id === user)?.household), link.id);
      Object.assign(link, { title: credentials.title || 'Meu Pluggy', secret: encrypt(credentials), lastSync: new Date().toISOString() });
      if (!same) current.connections.push(link);
      return { view: snapshot(current, user), added, possible };
    });
  });
  requireValue(!result.busy, 'Já existe uma sincronização em andamento.', 409);
  return result.value;
}

export async function syncDueConnections() {
  if (!syncEnabled) return;
  const state = await loadState();
  for (const row of state.connections) {
    if (!row.secret || (row.lastSync && Date.now() - Date.parse(row.lastSync) < 86400000)) continue;
    try { await syncConnection(row.owner, row.id); }
    catch (error) { if (error.status !== 409 && error.status !== 404) console.error('Sincronização bancária pendente.', error.status || error.code || error.name); }
  }
}
