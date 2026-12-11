export const categories = {
  Moradia: '#17a781', Mercado: '#4eaed2', Delivery: '#f553cb', Transporte: '#647fe1',
  Saúde: '#cc79bb', Lazer: '#8d70d7', Compras: '#b29e45', Renda: '#15966e', Outros: '#80928e',
};
export const expenseCategories = Object.keys(categories).filter(name => name !== 'Renda');
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = value => currency.format(value || 0);
export const id = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 11)}`;
export const normalized = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
export const round = value => Math.round(value * 100) / 100;
export const sum = values => round(values.reduce((total, value) => total + value, 0));
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date()).slice(0, 10);
export const currentMonth = () => today().slice(0, 7);
const dateFrom = date => new Date(`${date}T12:00:00Z`);
export const shortDate = date => date ? date.slice(8, 10) + '/' + date.slice(5, 7) : '—';
export function longDate(date) {
  if (!isDate(date)) return '—';
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dateFrom(date));
}
export function monthLabel(month) {
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dateFrom(`${month}-01`));
  return label[0].toUpperCase() + label.slice(1);
}
export function monthShift(month, offset) {
  const date = dateFrom(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
export function addDays(date, offset) {
  const result = dateFrom(date);
  result.setUTCDate(result.getUTCDate() + offset);
  return result.toISOString().slice(0, 10);
}
export function dayInMonth(month, day) {
  const max = dateFrom(addDays(`${monthShift(month, 1)}-01`, -1)).getUTCDate();
  return `${month}-${String(Math.max(1, Math.min(max, day))).padStart(2, '0')}`;
}
export const daysBetween = (from, to) => Math.round((dateFrom(to) - dateFrom(from)) / 86400000);
export const isDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(dateFrom(date).valueOf()) && dateFrom(date).toISOString().slice(0, 10) === date;

export function amountFrom(value) {
  const raw = String(value ?? '').trim().replace(/[^\d,.+\-]/g, '');
  if (!raw) return NaN;
  if (raw.includes(',')) return Number(raw.replace(/\./g, '').replace(',', '.'));
  return Number(raw);
}

export function categorize(title, amount, rules = {}) {
  const key = normalized(title);
  if (Object.hasOwn(categories, rules[key])) return rules[key];
  if (amount > 0) return 'Renda';
  const patterns = [
    ['Delivery', /ifood|delivery|rappi|uber eats|99food/],
    ['Mercado', /mercado|feira|supermercado|hortifruti|atacadao|carrefour|pao de acucar/],
    ['Transporte', /uber|99app|\b99\b|combustivel|posto|metro|estacionamento/],
    ['Saúde', /farmacia|drogasil|drogaria|clinica|medic|consulta|exame/],
    ['Moradia', /aluguel|condominio|energia|luz|agua|internet|imobiliaria/],
    ['Lazer', /restaurante|cafe|cinema|spotify|netflix|livraria|bar |viagem/],
    ['Compras', /amazon|shopee|mercado livre|loja|presente|eletronico/],
  ];
  return patterns.find(([, pattern]) => pattern.test(key))?.[0] || 'Outros';
}

export function installmentFrom(title) {
  const match = String(title).match(/(?:parcel[ae]?\s*|\bparc\.?\s*|\s)(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})(?:\s|$)/i);
  if (!match) return null;
  const current = Number(match[1]);
  const total = Number(match[2]);
  return current >= 1 && current <= total && total > 1 && total <= 60 ? { current, total } : null;
}

export function installmentPlans(transactions) {
  const latest = new Map();
  for (const entry of transactions) {
    if (!entry.installment || entry.amount >= 0) continue;
    const key = [entry.owner, normalized(entry.title).replace(/\bparc(?:ela)?\.?\s*\d+\s*(?:\/|de)\s*\d+|\s\d+\s*(?:\/|de)\s*\d+$/g, '').trim(), entry.amount, entry.installment.total].join('|');
    if (!latest.has(key) || latest.get(key).date < entry.date) latest.set(key, entry);
  }
  return Array.from(latest.values()).map(entry => ({
    ...entry,
    remaining: entry.installment.total - entry.installment.current,
    ends: monthShift(entry.date.slice(0, 7), entry.installment.total - entry.installment.current),
  }));
}

export function makeTotals(entries) {
  const income = sum(entries.filter(row => row.amount > 0).map(row => row.amount));
  const expenses = sum(entries.filter(row => row.amount < 0).map(row => -row.amount));
  const byCategory = {};
  for (const row of entries) {
    if (row.amount < 0) byCategory[row.category] = round((byCategory[row.category] || 0) - row.amount);
  }
  return { income, expenses, balance: round(income - expenses), byCategory };
}

function parsedDate(value) {
  const raw = String(value ?? '').trim();
  const br = raw.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (br) return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  const ofx = raw.match(/^(\d{4})(\d{2})(\d{2})/);
  return ofx ? `${ofx[1]}-${ofx[2]}-${ofx[3]}` : raw.slice(0, 10);
}

function csvRows(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && char === delimiter) {
      row.push(cell.trim()); cell = '';
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && text[index + 1] === '\n') index++;
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
      row = []; cell = '';
    } else cell += char;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function parseStatement(text, filename = '', rules = {}, expenseOnly = false) {
  let entries;
  if (/\.ofx$/i.test(filename) || /<OFX\b/i.test(text)) {
    const html = str => str.replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
    const tag = (block, field) => html(block.match(new RegExp(`<${field}>\\s*([^<\\r\\n]+)`, 'i'))?.[1]?.trim() || '');
    const account = tag(text, 'ACCTID');
    entries = Array.from(text.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>))/gi), ([, block]) => ({
      date: parsedDate(tag(block, 'DTPOSTED')), amount: amountFrom(tag(block, 'TRNAMT')),
      title: tag(block, 'MEMO') || tag(block, 'NAME'), ref: tag(block, 'FITID') ? `${account}:${tag(block, 'FITID')}` : '',
    }));
  } else {
    const first = text.split(/\r?\n/).find(line => line.trim()) || '';
    const delimiter = first.includes(';') ? ';' : first.includes('\t') ? '\t' : ',';
    const [headers = [], ...rows] = csvRows(text.replace(/^\uFEFF/, ''), delimiter);
    const find = names => headers.findIndex(header => names.includes(normalized(header)));
    const date = find(['data', 'date', 'data da compra', 'data de lancamento', 'data lancamento']);
    const title = find(['descricao', 'description', 'title', 'historico', 'estabelecimento', 'lancamento', 'nome']);
    const amount = find(['valor', 'value', 'amount', 'valor (r$)', 'valor em reais', 'valor da transacao']);
    const ref = find(['id', 'identificador', 'fitid', 'transactionid']);
    if ([date, title, amount].includes(-1)) throw new Error('O CSV precisa ter colunas de data, descrição e valor. Você também pode importar um extrato OFX.');
    entries = rows.map(row => ({ date: parsedDate(row[date]), title: row[title], amount: amountFrom(row[amount]), ref: row[ref] }));
  }
  const occurrences = new Map();
  const valid = entries.filter(row => row.title && row.amount && Number.isFinite(row.amount) && isDate(row.date));
  if (!valid.length) throw new Error('Nenhuma movimentação válida apareceu neste arquivo.');
  return valid.map(row => {
    const amount = round(expenseOnly ? -Math.abs(row.amount) : row.amount);
    const fingerprint = [row.date, normalized(row.title), amount].join('|');
    const occurrence = (occurrences.get(fingerprint) || 0) + 1;
    occurrences.set(fingerprint, occurrence);
    return {
      id: id(), date: row.date, title: row.title, amount, category: categorize(row.title, amount, rules),
      installment: installmentFrom(row.title), source: 'file', sourceId: row.ref || `${fingerprint}|${occurrence}`,
    };
  });
}

export function duplicateIndex(existing, entry) {
  if (entry.sourceId) {
    const exact = existing.findIndex(row => row.owner === entry.owner && row.source === entry.source && row.sourceId === entry.sourceId);
    if (exact !== -1) return exact;
  }
  return -1;
}

export function possibleDuplicate(existing, entry) {
  return existing.find(row => row.owner === entry.owner && row.source !== entry.source && row.amount === entry.amount && row.date === entry.date && normalized(row.title) === normalized(entry.title));
}

export function billOccurrence(bill, month) {
  const original = bill.due.slice(0, 7);
  if (original > month || (!bill.recurring && original !== month)) return null;
  const due = original === month ? bill.due : dayInMonth(month, Number(bill.due.slice(8)));
  return { ...bill, due, occurrence: month, paid: Boolean(bill.paidMonths?.includes(month)) };
}

export function goalProjection(goal) {
  const remainder = Math.max(0, goal.target - goal.saved);
  const [year, month] = currentMonth().split('-').map(Number);
  const [endYear, endMonth] = goal.deadline.slice(0, 7).split('-').map(Number);
  const months = Math.max(1, (endYear - year) * 12 + endMonth - month);
  return { remainder, months, contribution: Math.ceil(remainder / months * 100) / 100, progress: Math.min(1, goal.saved / goal.target) };
}

export function parseAssistant(text, rules) {
  const input = String(text ?? '').trim();
  const clean = normalized(input);
  if (!/^(?:eu )?(gastei|paguei|comprei|recebi|ganhei|entrou|saiu|depositaram|lancar|registre)\b/.test(clean)) return null;
  const value = input.match(/R\$\s*(\d+(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:\.\d{1,2})?)|\b(\d+(?:[.,]\d+)?)\s*(?:reais|real)\b/i)
    || input.match(/^(?:eu\s+)?\S+\s+(\d+(?:[.,]\d+)?)/i);
  if (!value) return null;
  const amount = amountFrom(value[1] || value[2]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const incoming = /\b(recebi|ganhei|entrou|depositaram|entrada|renda)\b/.test(clean);
  const date = /\bontem\b/.test(clean) ? addDays(today(), -1) : today();
  const title = input.slice(value.index + value[0].length).replace(/^\s*(em dinheiro|via pix|no cartão|no débito|reais)\b/i, '').replace(/^\s*(com|na|no|de|para|em)\s+/i, '').replace(/\s+(ontem|hoje|em dinheiro|via pix|no cartão)\b.*$/i, '').trim().replace(/[.!?]$/, '');
  const description = title ? title[0].toUpperCase() + title.slice(1) : incoming ? 'Entrada avulsa' : 'Gasto avulso';
  return { title: description, amount: round(incoming ? amount : -amount), date, category: categorize(description, incoming ? amount : -amount, rules) };
}

function slipFieldValid(field) {
  const digits = field.slice(0, -1).split('').reverse().map(Number);
  const total = digits.reduce((result, digit, index) => {
    const value = digit * (index % 2 ? 1 : 2);
    return result + (value > 9 ? value - 9 : value);
  }, 0);
  return (10 - total % 10) % 10 === Number(field.at(-1));
}

export function findSlipDetails(value) {
  const text = String(value ?? '');
  const newline = text.replace(/\r/g, '');
  const candidate = newline.match(/\b\d{5}[. ]?\d{5}[\s-]+\d{5}[. ]?\d{6}[\s-]+\d{5}[. ]?\d{6}[\s-]+\d[\s-]+\d{14}\b/)?.[0] || newline.match(/\b\d{47}\b/)?.[0];
  const line = candidate?.replace(/\D/g, '');
  const sign = line?.length === 47 && [line.slice(0, 10), line.slice(10, 21), line.slice(21, 32)].every(slipFieldValid);
  const explicitDate = newline.match(/vencimento[^\d\n]{0,35}(\d{1,2}\/\d{1,2}\/\d{4})/i)?.[1];
  const parsed = explicitDate && parsedDate(explicitDate);
  const factor = sign ? Number(line.slice(33, 37)) : 0;
  const modern = factor >= 1000 ? addDays('2025-02-22', factor - 1000) : '';
  const explicitAmount = newline.match(/(?:valor (?:do documento|cobrado|total)|total a pagar)[^\d\n]{0,22}([\d.]+,\d{2})/i)?.[1];
  const amount = explicitAmount ? amountFrom(explicitAmount) : sign ? Number(line.slice(37)) / 100 : undefined;
  const title = newline.match(/benefici[áa]rio\s*[:–-]\s*([^\n]{3,90})/i)?.[1]?.trim() || '';
  return { title, due: isDate(parsed) ? parsed : modern, amount: amount > 0 ? amount : undefined };
}
