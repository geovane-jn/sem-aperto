import { addDays, billOccurrence, categorize, categories, currentMonth, dayInMonth, daysBetween, id, isDate, makeTotals, monthShift, normalized, round, sum, today } from './finance.js';

export const emptyState = () => ({ people: [], household: null, tx: [], bills: [], goals: [], limits: [], connections: [], rules: {} });
export function snapshot(state, viewer) {
  const me = state.people.find(person => person.id === viewer);
  const household = me?.household && state.household?.id === me.household ? state.household : null;
  const people = household ? state.people.filter(person => person.household === household.id) : me ? [me] : [];
  const members = new Set(people.map(person => person.id));
  const automatic = household?.mode === 'shared';
  const isHouseholdRow = row => Boolean(household && members.has(row.owner) && (automatic || row.shared));
  const involvesHousehold = row => Boolean(household && members.has(row.owner) && row.shared);
  const entries = state.tx.filter(row => members.has(row.owner));
  const relevantMonths = new Set(entries.map(row => row.date.slice(0, 7)));
  const totalsByMonth = {};
  for (const month of relevantMonths) {
    const rows = entries.filter(row => row.date.startsWith(month));
    const ownRows = rows.filter(row => row.owner === viewer);
    const jointRows = rows.filter(isHouseholdRow);
    const joint = makeTotals(rows);
    totalsByMonth[month] = {
      own: makeTotals(ownRows),
      joint: household ? { ...joint, byCategory: makeTotals(jointRows).byCategory, sharedExpenses: makeTotals(jointRows).expenses } : makeTotals(ownRows),
      members: household ? Object.fromEntries(people.map(person => [person.id, {
        income: sum(rows.filter(row => row.owner === person.id && row.amount > 0).map(row => row.amount)),
        expenses: sum(rows.filter(row => row.owner === person.id && row.amount < 0).map(row => -row.amount)),
      }])) : {},
    };
  }
  return {
    me, household: household && { id: household.id, mode: household.mode, owner: household.owner, pendingMode: household.pendingMode, ...(household.owner === viewer && people.length === 1 && { invite: household.invite, inviteUntil: household.inviteUntil }) }, people: people.map(({ id, name }) => ({ id, name })),
    tx: entries.filter(row => row.owner === viewer || isHouseholdRow(row)).map(({ connectionId, ...row }) => row),
    totalsByMonth,
    bills: state.bills.filter(row => row.owner === viewer || involvesHousehold(row)),
    goals: state.goals.filter(row => row.owner === viewer || involvesHousehold(row)),
    limits: state.limits.filter(row => row.owner === viewer || involvesHousehold(row)),
    connections: state.connections.filter(row => row.owner === viewer).map(({ id, title, lastSync }) => ({ id, title, lastSync })),
    rules: state.rules[viewer] || {},
  };
}

export function scopeRows(view, key, scope) {
  const own = row => row.owner === view.me.id;
  if (scope !== 'joint' || !view.household) return view[key].filter(own);
  if (key === 'tx' && view.household.mode === 'shared') return view[key];
  return view[key].filter(row => row.shared);
}

export function reminders(view, date = today()) {
  const periods = new Set([date.slice(0, 7), addDays(date, 3).slice(0, 7)]);
  const upcoming = Array.from(periods).flatMap(month => view.bills.map(row => billOccurrence(row, month)).filter(Boolean));
  return upcoming.filter(bill => !bill.paid && (bill.assigned || (!bill.shared && bill.owner)) === view.me.id && daysBetween(date, bill.due) >= 0 && daysBetween(date, bill.due) <= 3);
}

const userError = message => { throw Object.assign(new Error(message), { status: 400 }); };
const titleOf = value => String(value ?? '').trim().slice(0, 150);
const positive = amount => {
  if (!Number.isFinite(amount) || amount < .005 || amount > 1e9) userError('Informe um valor válido.');
  return round(amount);
};
const validDate = value => isDate(value) ? value : userError('Informe uma data válida no formato AAAA-MM-DD.');

export function addTransactions(state, user, rows, shared, connectionId) {
  let count = 0;
  if (!Array.isArray(rows) || rows.length > 7000) userError('O arquivo tem movimentações demais para uma importação.');
  const keys = new Set(state.tx.filter(row => row.owner === user).flatMap(row => [
    ...(row.sourceId ? [`${row.source}|${row.sourceId}`] : []), ...(row.aliases || []),
  ]));
  for (const item of rows) {
    if (!item || typeof item.amount !== 'number') userError('Informe um valor válido.');
    const value = positive(Math.abs(item.amount));
    const title = titleOf(item.title);
    if (!title) userError('Informe a descrição da movimentação.');
    const amount = item.amount < 0 ? -value : value;
    const source = ['file', 'bank'].includes(item.source) ? item.source : 'manual';
    const sourceId = item.sourceId ? String(item.sourceId).slice(0, 250) : undefined;
    const number = item.installment;
    const installment = number && Number.isInteger(number.current) && Number.isInteger(number.total) && number.current >= 1 && number.current <= number.total && number.total <= 60 ? { current: number.current, total: number.total } : undefined;
    const entry = {
      id: id(), title, amount, date: validDate(item.date), owner: user, shared: Boolean(shared), source, sourceId,
      category: Object.hasOwn(categories, item.category) ? item.category : categorize(title, amount, state.rules[user]), installment,
      ...(source === 'bank' && connectionId && { connectionId }),
    };
    const key = `${source}|${sourceId}`;
    if (sourceId && keys.has(key)) continue;
    if (sourceId) keys.add(key);
    state.tx.unshift(entry);
    if (entry.amount < 0) {
      const month = entry.date.slice(0, 7);
      const exact = state.bills.filter(bill => {
        if ((bill.assigned || (!bill.shared && bill.owner)) !== user || bill.amount !== -entry.amount || normalized(bill.title) !== normalized(entry.title)) return false;
        const occurrence = billOccurrence(bill, month);
        return occurrence && !occurrence.paid && Math.abs(daysBetween(entry.date, occurrence.due)) <= 3;
      });
      if (exact.length === 1) exact[0].paidMonths.push(month);
    }
    count++;
  }
  return count;
}

export function recurringCandidates(view, scope, month) {
  const owned = scopeRows(view, 'tx', scope).filter(row => row.owner === view.me.id && row.amount < 0 && !row.installment && row.date.startsWith(month));
  const earlier = scopeRows(view, 'tx', scope).filter(row => row.owner === view.me.id && row.amount < 0 && !row.installment && row.date.startsWith(monthShift(month, -1)));
  const registered = new Set(view.bills.map(row => normalized(row.title)));
  const suggestions = [];
  for (const entry of owned) {
    const label = normalized(entry.title);
    if (registered.has(label)) continue;
    const interval = earlier.find(previous => normalized(previous.title) === label && previous.amount === entry.amount && Math.abs(Number(previous.date.slice(8)) - Number(entry.date.slice(8))) <= 4);
    if (!interval) continue;
    registered.add(label);
    suggestions.push({ title: entry.title, amount: -entry.amount, due: dayInMonth(monthShift(month, 1), Number(entry.date.slice(8))), recurring: true });
  }
  return suggestions;
}

export function applyAction(state, user, action) {
  const me = state.people.find(person => person.id === user);
  if (!me) userError('Sessão inválida.');
  const shared = Boolean(action.shared === true && me.household);
  const view = snapshot(state, user);
  switch (action.type) {
    case 'setup': {
      if (action.mode === 'personal' && !me.household) {
        me.onboarding = false;
        return;
      }
      if (!['shared', 'split'].includes(action.mode)) userError('Escolha como vão organizar as contas.');
      if (me.household && state.household?.owner !== user) userError('Somente quem criou o espaço pode alterar o perfil.');
      if (state.household && !me.household) userError('Já existe um espaço neste servidor. Entre com o convite recebido.');
      if (!state.household) state.household = { id: id(), invite: action.invite, inviteUntil: action.requestedAt + 7 * 86400000, owner: user, mode: action.mode };
      const household = state.household;
      if (household.mode === 'split' && action.mode === 'shared' && view.people.length === 2) {
        household.pendingMode = 'shared';
      } else {
        household.mode = action.mode;
        delete household.pendingMode;
      }
      me.household = household.id;
      me.onboarding = false;
      return household.pendingMode ? 'approval-pending' : undefined;
    }
    case 'approve-sharing': {
      if (!view.household?.pendingMode || view.household.owner === user || view.people.length !== 2) userError('Não há uma mudança de compartilhamento para confirmar.');
      state.household.mode = 'shared';
      delete state.household.pendingMode;
      return;
    }
    case 'renew-invite': {
      if (view.household?.owner !== user || view.people.length !== 1) userError('Não há uma vaga de convite para renovar.');
      state.household.invite = action.invite;
      state.household.inviteUntil = action.requestedAt + 7 * 86400000;
      return;
    }
    case 'join': {
      const household = state.household;
      if (!household || !household.invite || household.inviteUntil <= action.requestedAt || String(action.code || '').trim().toUpperCase() !== household.invite) userError('Confira se o código do convite está correto e ainda é válido.');
      if (state.people.filter(person => person.household === household.id).length >= 2) userError('O casal já está completo.');
      if (household.mode === 'shared' && action.acceptShared !== true) userError('Confirme o compartilhamento de lançamentos antes de entrar.');
      me.household = household.id;
      me.onboarding = false;
      delete household.invite;
      delete household.inviteUntil;
      return;
    }
    case 'tx':
      return addTransactions(state, user, [{ ...action, source: 'manual', sourceId: undefined }], shared);
    case 'import': {
      if (!Array.isArray(action.rows)) userError('Selecione um extrato válido.');
      return addTransactions(state, user, action.rows.map(entry => ({ ...entry, source: 'file' })), shared);
    }
    case 'tx-update': {
      const row = state.tx.find(entry => entry.id === action.id && entry.owner === user);
      if (!row) userError('Apenas o titular pode editar esta movimentação.');
      if (!Object.hasOwn(categories, action.category)) userError('Escolha uma categoria.');
      row.category = action.category;
      row.shared = shared;
      state.rules[user] = { ...state.rules[user], [normalized(row.title)]: row.category };
      return;
    }
    case 'tx-merge': {
      const row = state.tx.find(entry => entry.id === action.id && entry.owner === user);
      const other = state.tx.find(entry => entry.id === action.other && entry.owner === user);
      if (!row || !other || row.source === other.source || row.amount !== other.amount || row.date !== other.date || normalized(row.title) !== normalized(other.title)) userError('Não foi possível conciliar essas movimentações.');
      const keep = [row, other].find(entry => entry.source === 'bank') || [row, other].find(entry => entry.source === 'file');
      const remove = keep === row ? other : row;
      keep.shared = row.shared || other.shared;
      keep.category = row.category;
      keep.installment = keep.installment || remove.installment;
      keep.aliases = [...(keep.aliases || []), ...(remove.aliases || []), ...(remove.sourceId ? [`${remove.source}|${remove.sourceId}`] : [])];
      state.tx = state.tx.filter(entry => entry.id !== remove.id);
      return;
    }
    case 'bill':
    case 'bill-update': {
      const title = titleOf(action.title);
      if (!title) userError('Informe o nome da conta.');
      const allowed = shared ? view.people : [me];
      const assigned = allowed.some(person => person.id === action.assigned) ? action.assigned : '';
      const fields = { shared, assigned, title, amount: positive(action.amount), due: validDate(action.due), recurring: Boolean(action.recurring) };
      if (action.type === 'bill') state.bills.unshift({ id: id(), owner: user, paidMonths: [], ...fields });
      else {
        const existing = state.bills.find(row => row.id === action.id && row.owner === user);
        if (!existing) userError('Somente quem cadastrou a conta pode editá-la.');
        Object.assign(existing, fields);
      }
      return;
    }
    case 'bill-paid': {
      const bill = state.bills.find(row => row.id === action.id && (row.owner === user || row.assigned === user));
      if (!bill || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(action.month) || !billOccurrence(bill, action.month)) userError('Esta conta é responsabilidade de outra pessoa.');
      if (typeof action.paid !== 'boolean') userError('Informe se a conta está paga.');
      bill.paidMonths = bill.paidMonths.filter(month => month !== action.month);
      if (action.paid) bill.paidMonths.push(action.month);
      return;
    }
    case 'goal': {
      const title = titleOf(action.title);
      if (!title) userError('Informe um nome para a meta.');
      const target = positive(action.target);
      const saved = action.saved > 0 ? positive(action.saved) : 0;
      state.goals.unshift({ id: id(), owner: user, shared, title, target, saved, deadline: validDate(action.deadline), icon: ['plane', 'shield', 'sparkles'].includes(action.icon) ? action.icon : 'sparkles' });
      return;
    }
    case 'goal-deposit': {
      const goal = view.goals.find(row => row.id === action.id);
      if (!goal) userError('Meta indisponível.');
      goal.saved = round(goal.saved + positive(action.amount));
      return;
    }
    case 'limit': {
      if (action.category === 'Renda' || !Object.hasOwn(categories, action.category)) userError('Escolha uma categoria de gastos.');
      const amount = positive(action.amount);
      const old = view.limits.find(row => row.category === action.category && row.shared === shared && (shared || row.owner === user));
      if (old) old.amount = amount;
      else state.limits.push({ id: id(), owner: user, category: action.category, amount, shared });
      return;
    }
    default:
      userError('Operação indisponível.');
  }
}
