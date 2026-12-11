import * as webpush from 'web-push';
import { db, loadState, transaction, withLease } from './database.js';
import { currentMonth, makeTotals } from '../src/finance.js';
import { reminders, scopeRows, snapshot } from '../src/model.js';

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
const contact = process.env.PUSH_CONTACT;
export const pushEnabled = Boolean(publicKey && privateKey && contact);
if (pushEnabled) webpush.setVapidDetails(contact, publicKey, privateKey);

export async function addPush(user, payload) {
  const { endpoint, keys } = payload;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !/^[\w-]{87}$/.test(keys?.p256dh || '') || !/^[\w-]{22}$/.test(keys?.auth || '')) return false;
  let url;
  try { url = new URL(endpoint); } catch { return false; }
  const supported = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'notify.windows.com'];
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || !supported.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) return false;
  return transaction(async client => {
    await client.query('SELECT id FROM accounts WHERE id = $1 FOR UPDATE', [user]);
    const { rows: [current] } = await client.query('SELECT count(*)::int AS count FROM push_subscriptions WHERE user_id = $1 AND endpoint <> $2', [user, endpoint]);
    if (current.count >= 6) return false;
    const { rowCount } = await client.query(`INSERT INTO push_subscriptions VALUES ($1, $2, $3)
      ON CONFLICT (endpoint) DO UPDATE SET subscription = EXCLUDED.subscription WHERE push_subscriptions.user_id = EXCLUDED.user_id`, [endpoint, user, JSON.stringify({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } })]);
    return rowCount === 1;
  });
}
export const removePush = (user, endpoint) => db.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [endpoint, user]);
export const pushKey = publicKey;

export async function deliverPush() {
  if (!pushEnabled) return;
  await withLease('push', 300, async () => {
    const state = await loadState();
    const subscriptions = (await db.query('SELECT * FROM push_subscriptions')).rows;
    const month = currentMonth();
    for (const device of subscriptions) {
      const view = snapshot(state, device.user_id);
      if (!view.me) continue;
      const queue = reminders(view).map(bill => ({ tag: `bill-${bill.id}-${bill.occurrence}`, body: 'Uma conta sob sua responsabilidade vence em breve.' }));
      for (const scope of view.household ? ['own', 'joint'] : ['own']) {
        const totals = view.totalsByMonth[month]?.[scope] || makeTotals([]);
        for (const limit of scopeRows(view, 'limits', scope)) {
          if ((totals.byCategory[limit.category] || 0) > limit.amount) queue.push({ tag: `limit-${limit.id}-${month}`, body: 'Um limite de gastos foi ultrapassado. Confira no Sem Aperto.' });
        }
      }
      for (const message of queue) {
        const existing = await db.query('SELECT 1 FROM sent_push WHERE endpoint = $1 AND tag = $2', [device.endpoint, message.tag]);
        if (existing.rowCount) continue;
        try {
          await webpush.sendNotification(device.subscription, JSON.stringify(message), { TTL: 86400, timeout: 8000 });
          await db.query('INSERT INTO sent_push (endpoint, tag) VALUES ($1, $2) ON CONFLICT DO NOTHING', [device.endpoint, message.tag]);
        } catch (error) {
          if ([404, 410].includes(error.statusCode)) await removePush(device.user_id, device.endpoint);
        }
      }
    }
  });
}
