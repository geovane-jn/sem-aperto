import { currentMonth, makeTotals, money } from '../src/finance.js';
import { scopeRows } from '../src/model.js';
import { parsePurchaseQuestion, purchaseLabels, purchaseSummary, simulatePurchase } from '../src/purchase.js';

const localModel = process.env.LOCAL_AI_MODEL?.trim();
export const assistantModel = localModel || process.env.OLLAMA_MODEL?.trim();

async function complete(messages, { schema, limit = 130 } = {}) {
  const endpoint = localModel ? `${process.env.LOCAL_AI_URL || 'http://127.0.0.1:11435'}/v1/chat/completions` : `${process.env.OLLAMA_URL || 'http://127.0.0.1:11434'}/api/chat`;
  const common = { model: assistantModel, messages, stream: false };
  const payload = localModel
    ? { ...common, max_tokens: limit, temperature: .15, ...(schema && { response_format: { type: 'json_schema', json_schema: { name: 'ajuste', schema } } }) }
    : { ...common, options: { num_predict: limit, temperature: .15 }, ...(schema && { format: schema }) };
  const response = await fetch(endpoint, {
    method: 'POST', signal: AbortSignal.timeout(18000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error('O modelo local não respondeu.');
  const result = await response.json();
  const text = (result.message || result.choices?.[0]?.message)?.content?.trim();
  if (!text) throw new Error('O modelo local não respondeu.');
  return text.slice(0, 2200);
}

async function chooseAdjustment(result, purchase) {
  const ceiling = Math.floor(result.comfortablePayment * purchase.installments * 100) / 100;
  const choices = result.status === 'green' ? {
    manter_metas: 'Mantenha os aportes previstos às metas ao decidir. A projeção já separa esses valores da folga disponível.',
    comparar_custos: `Compare o valor total de ${money(purchase.amount)} com o preço à vista e confirme o custo antes de decidir.`,
  } : {
    ...(ceiling > 0 && { reduzir_valor: `Simule um valor total de até ${money(ceiling)} com o mesmo número de parcelas para preservar mais folga.` }),
    ...(result.tightest.priorInstallments > 0 && { esperar_parcela: 'Confira em qual mês terminam as parcelas atuais. Simular a compra depois disso pode dar mais espaço no orçamento.' }),
    ...(result.status === 'yellow' && { comparar_prazos: 'Compare outros prazos no simulador e confira o valor total com juros antes de decidir.' }),
    rever_compromissos: 'Revise os compromissos do mês mais apertado antes de adicionar uma nova compra.',
  };
  const options = Object.keys(choices);
  const schema = { type: 'object', properties: { escolha: { enum: options } }, required: ['escolha'], additionalProperties: false };
  const messages = [
    { role: 'system', content: 'Escolha exatamente um identificador disponível. Aponte um próximo passo prático para um simulador de orçamento doméstico. Preserve a classificação calculada. Dê preferência a reduzir o valor ou rever compromissos se a folga for baixa. Responda somente no formato JSON {"escolha":"identificador"}.' },
    { role: 'user', content: JSON.stringify({ classificacao: purchaseLabels[result.status], percentualDeFolga: result.percent, folgaEmReais: result.tightest.after, parcela: result.firstPayment, aportes: result.tightest.savings, meses: purchase.installments, alternativas: choices }) },
  ];
  const { escolha } = JSON.parse(await complete(messages, { schema, limit: 60 }));
  if (!Object.hasOwn(choices, escolha)) throw new Error('A análise do modelo não pôde ser validada.');
  return choices[escolha];
}

export async function askAssistant({ question, scope, month, purchase }, view) {
  const input = String(question || '').trim();
  if (!input || input.length > 600) throw Object.assign(new Error('Envie uma pergunta de até 600 caracteres ao assistente.'), { status: 400 });
  const chosen = view.household && scope === 'joint' ? 'joint' : 'own';
  const requested = purchase || parsePurchaseQuestion(input);
  if (requested) {
    const result = simulatePurchase(view, chosen, requested.amount, requested.installments);
    const summary = purchaseSummary(result);
    if (!result.rows.length) return `${purchaseLabels[result.status]}. ${summary}`;
    const text = await chooseAdjustment(result, requested);
    return purchase ? text : `${purchaseLabels[result.status]}. ${summary} ${text}`;
  }
  const period = /^\d{4}-\d{2}$/.test(month) ? month : currentMonth();
  const totals = view.totalsByMonth[period]?.[chosen] || makeTotals([]);
  const record = {
    periodo: period, visao: chosen === 'joint' ? 'casal' : 'pessoal', entradas: totals.income, saidas: totals.expenses, saldo: totals.balance,
    gastosPorCategoria: totals.byCategory,
    limites: scopeRows(view, 'limits', chosen).map(({ category, amount }) => ({ categoria: category, valor: amount })),
    metas: scopeRows(view, 'goals', chosen).map(({ title, target, saved, deadline }) => ({ nome: title, total: target, guardado: saved, prazo: deadline })),
  };
  return complete([
    { role: 'system', content: 'Você é o assistente de orçamento doméstico do Sem Aperto. Responda de modo breve em português brasileiro. Use apenas o contexto autorizado, em reais. Baseie sugestões nos dados disponíveis. Não invente valores, prazos, cálculos ou transações. Você não altera o orçamento. Contexto: ' + JSON.stringify(record) },
    { role: 'user', content: input },
  ]);
}
