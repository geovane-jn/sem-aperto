import { amountFrom, billOccurrence, installmentPlans, money, monthLabel, monthShift, normalized, round, sum, today } from './finance.js';
import { scopeRows } from './model.js';

export const MAX_PURCHASE = 1000000;
export const MAX_INSTALLMENTS = 12;
const GREEN_FLOOR = .85;

function median(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const index = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[index] : round((ordered[index - 1] + ordered[index]) / 2);
}

function settlement(bill, entry) {
  return entry.amount === -bill.amount && normalized(entry.title) === normalized(bill.title)
    && (bill.assigned || bill.owner) === entry.owner;
}

function contributionFor(goal, startMonth, month) {
  const deadline = goal.deadline.slice(0, 7);
  if (month > (deadline > startMonth ? deadline : startMonth)) return 0;
  const [year, number] = startMonth.split('-').map(Number);
  const [endYear, endNumber] = deadline.split('-').map(Number);
  const months = Math.max(1, (endYear - year) * 12 + endNumber - number + 1);
  return Math.ceil(Math.max(0, goal.target - goal.saved) * 100 / months) / 100;
}

export function simulatePurchase(view, scope, amount, installments, date = today()) {
  if (!Number.isFinite(amount) || amount < 1 || amount > MAX_PURCHASE || !Number.isInteger(installments) || installments < 1 || installments > MAX_INSTALLMENTS) {
    return { status: 'invalid', rows: [] };
  }
  const total = Math.round(amount * 100);
  const basePayment = Math.floor(total / installments);
  const remainder = total % installments;
  const firstPayment = (basePayment + (remainder ? 1 : 0)) / 100;
  const startMonth = date.slice(0, 7);
  const periods = Array.from({ length: 3 }, (_, index) => monthShift(startMonth, -index - 1));
  const chosen = scope === 'joint' && view.household ? 'joint' : 'own';
  const totalsFor = month => view.totalsByMonth[month]?.[chosen];
  const ready = totals => totals?.income > 0 && totals.expenses > 0;
  const history = periods.filter(month => ready(totalsFor(month)));
  const current = totalsFor(startMonth);
  const source = history.length ? 'history' : 'current';
  const months = history.length ? history : ready(current) ? [startMonth] : [];
  if (!months.length) return { status: 'insufficient', rows: [], firstPayment };

  const entries = scopeRows(view, 'tx', chosen).filter(row => row.date <= date);
  const bills = scopeRows(view, 'bills', chosen);
  const goals = scopeRows(view, 'goals', chosen);
  const existingPlans = installmentPlans(entries);
  const income = median(months.map(month => totalsFor(month).income));
  const typicalExpenses = median(months.map(month => {
    const counted = entries.filter(entry => entry.amount < 0 && entry.date.startsWith(month) && (entry.installment || bills.some(bill => bill.recurring && settlement(bill, entry))));
    return Math.max(0, round(totalsFor(month).expenses - sum(counted.map(entry => -entry.amount))));
  }));

  const rows = Array.from({ length: Math.max(3, installments) }, (_, index) => {
    const month = monthShift(startMonth, index);
    const scheduled = bills.map(bill => billOccurrence(bill, month)).filter(Boolean);
    const paidThisMonth = index === 0 ? entries.filter(entry => entry.date.startsWith(month)) : [];
    const pending = scheduled.filter(bill => !bill.paid && !paidThisMonth.some(entry => settlement(bill, entry)));
    const accounts = sum(scheduled.filter(bill => bill.recurring || pending.includes(bill)).map(bill => bill.amount));
    const priorInstallments = sum(existingPlans.filter(item => item.date.slice(0, 7) <= month && item.ends >= month).map(item => -item.amount));
    const savings = sum(goals.map(goal => contributionFor(goal, startMonth, month)));
    const floor = index === 0 ? (current?.expenses || 0) + sum(pending.map(bill => bill.amount)) : 0;
    const expenses = Math.max(round(typicalExpenses + accounts + priorInstallments), round(floor));
    const before = round(income - expenses - savings);
    const payment = index < installments ? (basePayment + (index < remainder ? 1 : 0)) / 100 : 0;
    return { month, before, after: round(before - payment), income, expenses, savings, payment, accounts, priorInstallments };
  });

  const charged = rows.slice(0, installments);
  const fraction = row => row.before > 0 ? row.after / row.before : -Infinity;
  const largestDeficit = charged.reduce((worst, row) => row.after < worst.after ? row : worst, charged[0]);
  const overBudget = largestDeficit.after < 0;
  const tightest = overBudget ? largestDeficit : charged.reduce((worst, row) => fraction(row) < fraction(worst) ? row : worst, charged[0]);
  const remaining = fraction(tightest);
  // A running month or a single past month is useful for guidance, with the source shown beside the result.
  const status = overBudget ? 'red' : remaining < GREEN_FLOOR ? 'yellow' : 'green';
  const percent = Number.isFinite(remaining) ? Math.round(Math.max(0, remaining) * 100) : 0;
  const comfortablePayment = Math.max(0, Math.floor(Math.min(...charged.map(row => row.before)) * (1 - GREEN_FLOOR) * 100) / 100);
  return { status, source, samples: months.length, firstPayment, percent, tightest, comfortablePayment, rows };
}

export const purchaseLabels = {
  green: 'Cabe com folga', yellow: 'No limite · Atenção', red: 'Estoura o orçamento',
  insufficient: 'Faltam dados', invalid: 'Informe o valor da compra',
};

export function purchaseSummary(result) {
  if (result.status === 'invalid') return 'Informe um valor entre R$ 1 e R$ 1.000.000 para ver a projeção.';
  if (result.status === 'insufficient') return 'Registre entradas e gastos ou importe um extrato para estimar a folga do orçamento.';
  const { tightest, comfortablePayment, status } = result;
  const period = monthLabel(tightest.month).toLowerCase();
  if (status === 'red') return `Em ${period}, faltariam ${money(-tightest.after)} depois das despesas e dos aportes às metas.`;
  if (status === 'yellow') return `O mês mais apertado é ${period}, com ${money(tightest.after)} de folga. Compare com uma parcela de até ${money(comfortablePayment)}.`;
  return `No mês mais apertado, ainda sobrariam ${money(tightest.after)} depois das despesas e dos aportes planejados.`;
}

export function parsePurchaseQuestion(question) {
  const input = normalized(question);
  if (!/\b(posso comprar|essa compra|cabe no orcamento|compra de)\b/.test(input)) return null;
  const value = input.match(/r\$\s*(\d+(?:\.\d{3})*(?:,\d{1,2})?)|\b(\d+(?:\.\d{3})*(?:,\d{1,2})?)\s*reais\b/);
  if (!value) return null;
  const number = value[1] || value[2];
  const amount = amountFrom(number.includes(',') ? number : number.replaceAll('.', ''));
  const installments = Number(input.match(/\b(\d+)\s*(?:x\b|parcelas?\b|vezes\b)/)?.[1] || 1);
  return { amount, installments };
}
