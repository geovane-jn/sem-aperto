import { isDeepStrictEqual } from 'node:util';

// Reads use a single PostgreSQL snapshot. The objects are assembled for the existing
// domain model and API from typed columns and are never stored as documents.
const read = `
WITH sources AS (
  SELECT transaction_id,
    max(external_id) FILTER (WHERE is_primary) AS primary_id,
    json_agg(source || '|' || external_id ORDER BY sort_order) FILTER (WHERE NOT is_primary) AS aliases
  FROM transaction_sources GROUP BY transaction_id
), payments AS (
  SELECT bill_id, json_agg(to_char(month, 'YYYY-MM') ORDER BY sort_order) AS months
  FROM bill_payments GROUP BY bill_id
), rules_by_owner AS (
  SELECT owner_id, json_object_agg(pattern, category) AS rules FROM category_rules GROUP BY owner_id
)
SELECT
  coalesce((SELECT json_agg(json_build_object('id', p.user_id, 'name', p.name, 'email', a.email,
    'household', p.household_id, 'onboarding', p.onboarding) ORDER BY p.sort_order)
    FROM profiles p JOIN accounts a ON a.id = p.user_id), '[]'::json) AS people,
  (SELECT json_strip_nulls(json_build_object('id', id, 'owner', owner_id, 'mode', mode,
    'pendingMode', pending_mode, 'invite', invite, 'inviteUntil', invite_until))
    FROM households) AS household,
  coalesce((SELECT json_agg(json_strip_nulls(json_build_object('id', t.id, 'owner', t.owner_id,
    'connectionId', t.bank_connection_id, 'title', t.title, 'amount', t.amount, 'date', t.occurred_on,
    'category', t.category, 'shared', t.shared, 'source', t.source, 'sourceId', s.primary_id,
    'aliases', s.aliases, 'installment', CASE WHEN t.installment_current IS NOT NULL
      THEN json_build_object('current', t.installment_current, 'total', t.installment_total) END)) ORDER BY t.sort_order DESC)
    FROM transactions t LEFT JOIN sources s ON s.transaction_id = t.id), '[]'::json) AS tx,
  coalesce((SELECT json_agg(json_build_object('id', b.id, 'owner', b.owner_id, 'assigned', coalesce(b.assigned_to, ''),
    'title', b.title, 'amount', b.amount, 'due', b.due_on, 'recurring', b.recurring, 'shared', b.shared,
    'paidMonths', coalesce(p.months, '[]'::json)) ORDER BY b.sort_order DESC)
    FROM bills b LEFT JOIN payments p ON p.bill_id = b.id), '[]'::json) AS bills,
  coalesce((SELECT json_agg(json_build_object('id', id, 'owner', owner_id, 'title', title, 'shared', shared,
    'target', target, 'saved', saved, 'deadline', deadline, 'icon', icon) ORDER BY sort_order DESC)
    FROM goals), '[]'::json) AS goals,
  coalesce((SELECT json_agg(json_build_object('id', id, 'owner', owner_id, 'category', category,
    'amount', amount, 'shared', shared) ORDER BY sort_order)
    FROM spending_limits), '[]'::json) AS limits,
  coalesce((SELECT json_agg(json_strip_nulls(json_build_object('id', id, 'owner', owner_id, 'handle', handle,
    'title', title, 'secret', secret, 'lastSync', to_char(last_sync AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) ORDER BY sort_order)
    FROM bank_connections), '[]'::json) AS connections,
  coalesce((SELECT json_object_agg(owner_id, rules) FROM rules_by_owner), '{}'::json) AS rules
`;

export async function readFinancialState(client) {
  const { rows: [state] } = await client.query(read);
  return state;
}

// All identifiers in this list are internal. Values are sent as a parameter,
// including imports, so an imported statement requires a single batch per table.
const tables = [
  ['households', ['id'], ['owner_id', 'mode', 'pending_mode', 'invite', 'invite_until']],
  ['profiles', ['user_id'], ['household_id', 'name', 'onboarding']],
  ['bank_connections', ['id'], ['owner_id', 'handle', 'title', 'secret', 'last_sync']],
  ['transactions', ['id'], ['owner_id', 'bank_connection_id', 'title', 'amount', 'occurred_on', 'category', 'shared', 'source', 'installment_current', 'installment_total']],
  ['bills', ['id'], ['owner_id', 'assigned_to', 'title', 'amount', 'due_on', 'recurring', 'shared']],
  ['goals', ['id'], ['owner_id', 'title', 'shared', 'target', 'saved', 'deadline', 'icon']],
  ['spending_limits', ['id'], ['owner_id', 'category', 'amount', 'shared']],
  ['category_rules', ['owner_id', 'pattern'], ['category']],
  ['bill_payments', ['bill_id', 'month'], []],
  ['transaction_sources', ['owner_id', 'source', 'external_id'], ['transaction_id', 'is_primary']],
];

function sourceKeys(row) {
  const references = new Map();
  if (row.sourceId) references.set(`${row.source}|${row.sourceId}`, true);
  for (const alias of row.aliases || []) if (!references.has(alias)) references.set(alias, false);
  return Array.from(references, ([reference, is_primary]) => {
    const separator = reference.indexOf('|');
    return {
      owner_id: row.owner,
      source: reference.slice(0, separator),
      external_id: reference.slice(separator + 1),
      transaction_id: row.id,
      is_primary,
    };
  });
}

function tableRows(state) {
  const household = state.household;
  return {
    households: household ? [{
      id: household.id, owner_id: household.owner, mode: household.mode, pending_mode: household.pendingMode ?? null,
      invite: household.invite ?? null, invite_until: household.inviteUntil ?? null,
    }] : [],
    profiles: state.people.map(person => ({
      user_id: person.id, household_id: person.household ?? null, name: person.name, onboarding: Boolean(person.onboarding),
    })),
    bank_connections: state.connections.map(row => ({
      id: row.id, owner_id: row.owner, handle: row.handle, title: row.title, secret: row.secret, last_sync: row.lastSync ?? null,
    })),
    // These three collections are prepended by the domain model and read newest first.
    transactions: state.tx.map(row => ({
      id: row.id, owner_id: row.owner, bank_connection_id: row.connectionId ?? null, title: row.title,
      amount: row.amount, occurred_on: row.date, category: row.category, shared: row.shared, source: row.source,
      installment_current: row.installment?.current ?? null, installment_total: row.installment?.total ?? null,
    })).reverse(),
    bills: state.bills.map(row => ({
      id: row.id, owner_id: row.owner, assigned_to: row.assigned || null, title: row.title, amount: row.amount,
      due_on: row.due, recurring: row.recurring, shared: row.shared,
    })).reverse(),
    goals: state.goals.map(row => ({
      id: row.id, owner_id: row.owner, title: row.title, shared: row.shared, target: row.target, saved: row.saved,
      deadline: row.deadline, icon: row.icon,
    })).reverse(),
    spending_limits: state.limits.map(row => ({
      id: row.id, owner_id: row.owner, category: row.category, amount: row.amount, shared: row.shared,
    })),
    category_rules: Object.entries(state.rules).flatMap(([owner_id, rules]) =>
      Object.entries(rules).map(([pattern, category]) => ({ owner_id, pattern, category }))),
    bill_payments: state.bills.flatMap(row =>
      Array.from(new Set(row.paidMonths), month => ({ bill_id: row.id, month: `${month}-01` }))),
    transaction_sources: state.tx.flatMap(sourceKeys),
  };
}

export async function writeFinancialChanges(client, before, after) {
  const previous = tableRows(before);
  const next = tableRows(after);
  const changes = tables.map(([table, keys, mutable]) => {
    function indexByKey(rows) {
      const index = new Map(rows.map(row => [JSON.stringify(keys.map(key => row[key])), row]));
      if (index.size !== rows.length) throw new Error(`Registros duplicados em ${table}.`);
      return index;
    }
    const old = indexByKey(previous[table]);
    const current = indexByKey(next[table]);
    return {
      table, keys, mutable,
      removed: Array.from(old, ([key, row]) => current.has(key) ? null : row).filter(Boolean),
      updated: Array.from(current, ([key, row]) => isDeepStrictEqual(old.get(key), row) ? null : row).filter(Boolean),
    };
  });

  // Foreign keys require removing dependent rows first and adding parents first.
  for (const { table, keys, removed } of changes.toReversed()) {
    if (!removed.length) continue;
    const match = keys.map(key => `target.${key} = gone.${key}`).join(' AND ');
    await client.query(`DELETE FROM ${table} target USING json_populate_recordset(NULL::${table}, $1::json) gone WHERE ${match}`, [JSON.stringify(removed)]);
  }
  for (const { table, keys, mutable, updated } of changes) {
    if (!updated.length) continue;
    const columns = [...keys, ...mutable];
    const onConflict = mutable.length
      ? 'DO UPDATE SET ' + mutable.map(column => `${column} = EXCLUDED.${column}`).join(', ')
      : 'DO NOTHING';
    await client.query(`INSERT INTO ${table} (${columns.join(', ')})
      SELECT ${columns.map(column => `incoming.${column}`).join(', ')}
      FROM json_array_elements($1::json) WITH ORDINALITY AS batch(item, ordinal)
      CROSS JOIN LATERAL json_populate_record(NULL::${table}, batch.item) incoming
      ORDER BY batch.ordinal
      ON CONFLICT (${keys.join(', ')}) ${onConflict}`, [JSON.stringify(updated)]);
  }
}
