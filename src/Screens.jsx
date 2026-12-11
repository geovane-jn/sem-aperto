import React, { useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { ArrowDownUp, ArrowUp, CalendarDays, ChevronLeft, ChevronRight, CreditCard, FileUp, Landmark, List, Mic, Plus, Search, SlidersHorizontal, Target, Utensils, Wallet } from 'lucide-react-native';
import { billOccurrence, expenseCategories, goalProjection, installmentPlans, makeTotals, money, monthLabel, monthShift, normalized, parseAssistant, sum } from './finance.js';
import { recurringCandidates, scopeRows } from './model.js';
import { parsePurchaseQuestion, purchaseLabels, purchaseSummary, simulatePurchase } from './purchase.js';
import { Enter } from './motion.jsx';
import { BillRow, BudgetCard, GoalCard, cardPad } from './Dashboard.jsx';
import TransactionCalendar from './TransactionCalendar.jsx';
import { Badge, Button, Chips, Empty, F, IconButton, Message, Progress, SectionTitle, T, Tile, TransactionRow, useUi } from './ui.jsx';

function PageTitle({ title, description, children }) {
  const { C, l } = useUi();
  return <View style={[l.between, { flexWrap: 'wrap', gap: 12, marginBottom: 3 }]}>
    <View style={{ gap: 5 }}><T size={31} font="display" style={{ letterSpacing: -1.2 }}>{title}</T><T size={14} color={C.muted}>{description}</T></View>
    {children && <View style={[l.wrap, { gap: 8 }]}>{children}</View>}
  </View>;
}

export function Transactions({ view, scope, month, changeMonth, open, narrow, layout }) {
  const { C, l } = useUi();
  const [display, setDisplay] = useState('list');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Todas');
  const [category, setCategory] = useState('Todas');
  const [expanded, setExpanded] = useState(false);
  const [selectedDate, selectDate] = useState(null);
  const calendar = display === 'calendar';
  const hasExtraFilters = Boolean(search.trim()) || category !== 'Todas';
  const rows = scopeRows(view, 'tx', scope).filter(row => row.date.startsWith(month))
    .filter(row => filter === 'Todas' || (filter === 'Entradas' ? row.amount > 0 : row.amount < 0))
    .filter(row => category === 'Todas' || row.category === category)
    .filter(row => normalized(`${row.title} ${row.category}`).includes(normalized(search)))
    .sort((a, b) => b.date.localeCompare(a.date));
  return <View style={{ gap: 17 }}>
    <PageTitle title="Movimentações" description="Entradas, gastos e compras do período.">
      <Button title="Importar extrato" icon={FileUp} kind="secondary" onPress={() => open('import')} />
    </PageTitle>
    <View style={{ gap: 11 }}>
      <View style={[l.between, { flexWrap: 'wrap', gap: 8 }]}>
        <View style={[l.row, { gap: 4 }]}>
          <IconButton title="Mês anterior" icon={ChevronLeft} onPress={() => changeMonth(monthShift(month, -1))} style={{ width: narrow ? 28 : 34 }} />
          <T testID="transactions-month" size={14} font="bold">{monthLabel(month)}</T>
          <IconButton title="Próximo mês" icon={ChevronRight} onPress={() => changeMonth(monthShift(month, 1))} style={{ width: narrow ? 28 : 34 }} />
        </View>
        <View style={[l.row, { backgroundColor: C.input, borderColor: C.line, borderWidth: 1, borderRadius: 14, padding: 3, gap: 2 }]}>
          {[{ key: 'list', label: 'Lista', Icon: List }, { key: 'calendar', label: 'Calendário', Icon: CalendarDays }].map(({ key, label, Icon }) => {
            const active = display === key;
            return <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} aria-pressed={Platform.OS === 'web' ? active : undefined} onPress={() => setDisplay(key)} style={({ hovered }) => [l.row, { minHeight: 34, paddingHorizontal: narrow ? 7 : 9, borderRadius: 10, gap: 5, backgroundColor: active ? C.dock.highlight : hovered ? C.hover : 'transparent' }]}>
              <Icon size={15} color={active ? C.dock.active : C.muted} /><T size={12} font={active ? 'bold' : 'medium'} color={active ? C.dock.active : C.muted}>{label}</T>
            </Pressable>;
          })}
        </View>
      </View>
      <View style={[l.between, { flexWrap: 'wrap', gap: 7 }]}>
        <Chips options={[{ value: 'Todas', label: 'Tudo' }, 'Entradas', 'Saídas']} value={filter} set={setFilter} small />
        {calendar && <Button small kind={hasExtraFilters ? 'soft' : 'secondary'} title={hasExtraFilters ? 'Filtros ativos' : 'Filtros'} icon={SlidersHorizontal} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} />}
      </View>
      {(!calendar || expanded) && <View style={{ gap: 10 }}>
        <View style={[l.row, { gap: 8, borderRadius: 10, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, backgroundColor: C.input, minHeight: 44 }]}>
          <Search color={C.muted} size={17} /><TextInput accessibilityLabel="Buscar movimentações" placeholder="Buscar por estabelecimento ou categoria" placeholderTextColor={C.faint} style={{ flex: 1, fontFamily: F.body, fontSize: 14, color: C.ink, paddingVertical: 10 }} value={search} onChangeText={setSearch}/>
        </View>
        <Chips options={['Todas', ...expenseCategories]} value={category} set={setCategory} small />
      </View>}
    </View>
    {calendar ? <TransactionCalendar rows={rows} month={month} selectedDate={selectedDate} selectDate={selectDate} people={view.people} narrow={narrow} wide={layout.twoColumns} open={open} /> :
      <View style={[l.card, cardPad]}>{rows.length ? rows.map(row => <TransactionRow key={row.id} row={row} people={view.people} compact={narrow} onPress={() => open('detail', row)} />) : <Empty icon={ArrowDownUp} title="Nenhuma movimentação encontrada" text="Revise a busca ou importe um extrato para este período." />}</View>}
  </View>;
}

export function Bills({ view, scope, month, open, perform }) {
  const { l } = useUi();
  const bills = scopeRows(view, 'bills', scope).map(bill => billOccurrence(bill, month)).filter(Boolean).sort((a, b) => a.paid - b.paid || a.due.localeCompare(b.due));
  const pending = bills.filter(bill => !bill.paid);
  const recurring = recurringCandidates(view, scope, month);
  return <View style={{ gap: 17 }}>
    <PageTitle title="Contas a pagar" description="Veja o que vence e quem cuida de cada conta."><Button title="Nova conta" icon={Plus} onPress={() => open('bill')} /></PageTitle>
    <View style={[l.card, cardPad, { gap: 9 }]}>
      <SectionTitle title={monthLabel(month)} description={`${pending.length} ${pending.length === 1 ? 'conta pendente' : 'contas pendentes'} · ${money(sum(pending.map(row => row.amount)))}`} />
      {bills.length ? bills.map(bill => <BillRow key={bill.id} bill={bill} people={view.people} user={view.me.id} open={() => open('billDetail', bill)} onToggle={() => perform({ type: 'bill-paid', id: bill.id, month: bill.occurrence, paid: !bill.paid })}/>) : <Empty icon={CalendarDays} title="Nenhuma conta neste mês" text="Cadastre uma conta e ative a repetição para acompanhar os próximos vencimentos." />}
    </View>
    {recurring.length > 0 && <View style={[l.card, cardPad, { gap: 12 }]}><SectionTitle title="Possíveis contas recorrentes" description="Confirme se quer acompanhar estes vencimentos." />{recurring.map(row => <View key={row.title} style={[l.between, { gap: 8 }]}><T font="bold" style={l.flex}>{row.title} · {money(row.amount)}</T><Button kind="soft" small title="Acompanhar" onPress={() => open('bill', row)} /></View>)}</View>}
  </View>;
}

export function Plans({ view, scope, month, open, layout }) {
  const { C, l } = useUi();
  const goals = scopeRows(view, 'goals', scope);
  const limits = scopeRows(view, 'limits', scope);
  const total = view.totalsByMonth[month]?.[scope === 'joint' ? 'joint' : 'own'] || makeTotals([]);
  const installments = installmentPlans(scopeRows(view, 'tx', scope).filter(row => row.date.slice(0, 7) <= month && row.amount < 0));
  const outstanding = installments.filter(row => row.ends > month);
  return <View style={{ gap: 17 }}>
    <PageTitle title="Planejamento" description="Acompanhe metas, limites por categoria e parcelas."><Button title="Nova meta" icon={Plus} onPress={() => open('goal')} /></PageTitle>
    <View style={{ flexDirection: layout.twoColumns ? 'row' : 'column', gap: 15, alignItems: 'stretch' }}>
      <View style={[l.card, cardPad, { flex: 1, gap: 13 }]}><SectionTitle title="Metas" description="Quanto já foi guardado e quanto falta." />
        {goals.length ? goals.map(goal => <GoalCard key={goal.id} goal={goal} onPress={() => open('goalDetail', goal)} />) : <Empty icon={Target} title="Qual é o próximo plano?" text="Crie uma meta para ver quanto guardar por mês." />}
      </View>
      <View style={[l.card, cardPad, { flex: 1, gap: 15 }]}><SectionTitle title="Limites" action="Definir limite" onAction={() => open('limit')} description={`Consumo em ${monthLabel(month).toLowerCase()}`} />
        {limits.length ? limits.map(limit => <BudgetCard key={limit.id} limit={limit} total={total} />) : <Empty icon={Utensils} title="Defina seu primeiro limite" text="Delivery e mercado são bons pontos de partida." />}
      </View>
    </View>
    <View style={[l.card, cardPad, { gap: 13 }]}><SectionTitle title="Parcelamentos" description="Compromissos dos próximos meses e data de término." />
      {outstanding.length ? outstanding.map(row => {
        const months = row.remaining - Math.max(0, (Number(month.slice(0, 4)) - Number(row.date.slice(0, 4))) * 12 + Number(month.slice(5)) - Number(row.date.slice(5, 7)));
        return <View key={row.id} style={[l.between, { borderTopWidth: 1, borderColor: C.line, paddingTop: 12, gap: 8 }]}><Tile icon={CreditCard} color={C.purple} background={C.purpleSoft} /><View style={l.flex}><T font="bold">{row.title}</T><T size={12} color={C.muted}>{months} {months === 1 ? 'parcela restante' : 'parcelas restantes'} · termina em {monthLabel(row.ends).toLowerCase()}</T></View><View><T font="bold" style={{ textAlign: 'right' }}>{money(-row.amount)}/mês</T><T size={11} color={C.muted} style={{ textAlign: 'right' }}>{money(-row.amount * months)} a pagar</T></View></View>;
      }) : <Empty icon={CreditCard} title="Nenhum parcelamento pendente" text="As compras com parcelas identificadas aparecem aqui." />}
    </View>
  </View>;
}

export function Sources({ view, open, config }) {
  const { C, l } = useUi();
  return <View style={{ gap: 17 }}>
    <PageTitle title="Contas e conexões" description="Reúna extratos, movimentações e lançamentos avulsos." />
    <View style={[l.card, cardPad, { gap: 14 }]}>
      <View style={[l.row, { gap: 11 }]}><Tile icon={Landmark} /><View style={l.flex}><T size={17} font="display">Open Finance</T><T size={13} color={C.muted}>Atualize contas e cartões por meio do Meu Pluggy.</T></View></View>
      {!!view.connections.length && <View>{view.connections.map(link => <Pressable key={link.id} accessibilityRole="button" onPress={() => open('bank', link)} style={[l.between, { paddingVertical: 12, gap: 8, borderTopWidth: 1, borderColor: C.line }]}><View style={l.flex}><T font="bold">{link.title}</T><T size={12} color={C.muted}>{link.lastSync ? `Sincronizada em ${new Date(link.lastSync).toLocaleDateString('pt-BR')}` : 'Aguardando sincronização'}</T></View><ChevronRight size={17} color={C.muted} /></Pressable>)}</View>}
      <View style={l.wrap}><Button title={config.openFinance ? 'Conectar Meu Pluggy' : 'Sobre o Open Finance'} icon={Landmark} onPress={() => open('bank')} /></View>
    </View>
    <View style={[l.card, cardPad, { gap: 13 }]}>
      <View style={[l.row, { gap: 11 }]}><Tile icon={FileUp} color={C.purple} background={C.purpleSoft} /><View style={l.flex}><T size={17} font="display">Importação de extratos</T><T size={13} color={C.muted}>Envie um arquivo OFX ou CSV do banco para atualizar as movimentações.</T></View></View>
      <View style={[l.wrap, { gap: 8 }]}><Button title="Importar OFX ou CSV" icon={FileUp} kind="secondary" onPress={() => open('import')} />
      </View>
    </View>
    <View style={[l.card, cardPad, { gap: 13 }]}>
      <View style={[l.row, { gap: 11 }]}><Tile icon={Wallet} /><View style={l.flex}><T size={17} font="display">Lançamento avulso</T><T size={13} color={C.muted}>Adicione um valor em dinheiro, uma renda extra ou uma compra parcelada.</T></View></View>
      <View style={l.wrap}><Button title="Inserir manualmente" icon={Plus} kind="secondary" onPress={() => open('tx')} /></View>
    </View>
  </View>;
}

function advice(input, view, scope, month) {
  const purchase = parsePurchaseQuestion(input);
  if (purchase) {
    const result = simulatePurchase(view, scope, purchase.amount, purchase.installments);
    return `${purchaseLabels[result.status]}. ${purchaseSummary(result)}`;
  }
  const clean = normalized(input);
  const total = view.totalsByMonth[month]?.[scope === 'joint' ? 'joint' : 'own'] || makeTotals([]);
  const delivery = total.byCategory.Delivery || 0;
  const limit = scopeRows(view, 'limits', scope).find(row => row.category === 'Delivery');
  const goals = scopeRows(view, 'goals', scope);
  if (/delivery|ifood/.test(clean)) {
    if (!limit) return `Delivery soma ${money(delivery)} neste mês. Em Planejamento, defina um teto para acompanhar a diferença.`;
    const difference = limit.amount - delivery;
    return difference >= 0 ? `Delivery soma ${money(delivery)} e ainda há ${money(difference)} no teto de ${money(limit.amount)}. Você pode separar parte dessa diferença para uma meta, se as próximas contas estiverem cobertas.` : `Delivery soma ${money(delivery)}, ${money(-difference)} acima do teto de ${money(limit.amount)}. Use o total deste mês como referência para planejar quantos pedidos cabem no próximo.`;
  }
  if (/parcel|cartao/.test(clean)) {
    const plans = installmentPlans(scopeRows(view, 'tx', scope)).filter(item => item.remaining > 0);
    return plans.length ? `${plans.length} ${plans.length === 1 ? 'compra tem' : 'compras têm'} parcelas em aberto. Os valores mensais conhecidos somam ${money(sum(plans.map(row => -row.amount)))}. Em Planejamento, veja a data de término de cada compra.` : 'Ainda não encontrei parcelamentos em aberto nesta visão. Você pode informar a parcela atual e o total no lançamento.';
  }
  if (/meta|guard|economiz|poupar|conselho|planej/.test(clean)) {
    const goal = goals.find(row => clean.includes(normalized(row.title))) || goals[0];
    if (!goal) return 'Crie uma meta em Planejamento com um valor e um prazo. Vou calcular quanto precisa reservar por mês.';
    const result = goalProjection(goal);
    return `Para “${goal.title}”, faltam ${money(result.remainder)}. Reservar ${money(result.contribution)} por mês até ${monthLabel(goal.deadline.slice(0, 7)).toLowerCase()} mantém a meta no prazo planejado. Abra a meta para testar outro aporte.`;
  }
  if (/quanto|saldo|gasto|entrada|saida/.test(clean)) return `Em ${monthLabel(month).toLowerCase()}, as entradas foram de ${money(total.income)} e as saídas de ${money(total.expenses)}. A diferença é ${money(total.balance)}.`;
  return 'Posso registrar um gasto ou uma entrada e consultar delivery, saldo, parcelas e metas. Experimente “Paguei R$ 80 na feira ontem” ou “Quanto preciso guardar para a meta?”.';
}

export function Assistant({ view, scope, month, open, messages, setMessages, requestAdvice }) {
  const { C, l } = useUi();
  const [input, setInput] = useState('');
  const [micStatus, setMicStatus] = useState('');
  const [listening, setListening] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const field = useRef(null);
  const conversation = messages || [];
  async function submit(question = input) {
    const text = question.trim();
    if (!text || waiting) return;
    const draft = parseAssistant(text, view.rules);
    const key = Date.now();
    const next = [...conversation, { key: `${key}-user`, text, author: 'user' }];
    const boiler = /\b(unir|cadastrar|adicionar|lancar|importar|ler)\b.*\bboleto\b/.test(normalized(text));
    let reply = draft ? `Preparei “${draft.title}” no valor de ${money(Math.abs(draft.amount))}. Confira os dados antes de salvar.` : boiler ? 'Você pode enviar o PDF ou a foto, ou colar a linha digitável. Vou preparar a conta para você conferir.' : advice(text, view, scope, month);
    setInput('');
    if (!draft && !boiler && requestAdvice) {
      setWaiting(true);
      setMessages(next);
      try { reply = (await requestAdvice(text)).text || reply; } catch { /* Budget calculations remain available. */ }
      finally { setWaiting(false); }
    }
    setMessages([...next, { key: `${key}-assistant`, author: 'assistant', text: reply, draft, boiler }]);
    if (draft) open('tx', draft);
    if (boiler) open('bill', { slip: true });
  }
  function dictate() {
    const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
    if (Platform.OS !== 'web' || !Recognition) {
      field.current?.focus();
      setMicStatus('Use o microfone do teclado do celular para ditar a mensagem.');
      return;
    }
    try {
      const recognition = new Recognition();
      recognition.lang = 'pt-BR';
      recognition.onstart = () => { setListening(true); setMicStatus('Ouvindo…'); };
      recognition.onend = () => { setListening(false); setMicStatus(''); };
      recognition.onerror = () => { setListening(false); setMicStatus('O microfone do navegador não está disponível. Use o teclado para continuar.'); };
      recognition.onresult = event => setInput(event.results[0][0].transcript);
      recognition.start();
    } catch { setMicStatus('O microfone do navegador não está disponível.'); }
  }
  return <View style={{ gap: 17 }}>
    <PageTitle title="Assistente" description={scope === 'joint' ? 'Orçamento do casal' : 'Orçamento pessoal'} />
    <View style={[l.card, cardPad, { gap: 15 }]}>
      <View style={{ gap: 12 }}>
        {conversation.length === 0 && <T size={14} color={C.muted}>Registre uma movimentação ou faça uma pergunta sobre os seus números.</T>}
        {conversation.map(message => <Enter key={message.key} delay={message.author === 'assistant' ? 45 : 0} distance={5} style={{ maxWidth: '92%', alignSelf: message.author === 'user' ? 'flex-end' : 'flex-start', padding: 13, borderRadius: 15, backgroundColor: message.author === 'user' ? C.inset : C.input, borderColor: C.line, borderWidth: 1, gap: 8 }}><T size={14} style={{ lineHeight: 21 }}>{message.text}</T>{message.draft && <Button title="Conferir lançamento" small kind="secondary" onPress={() => open('tx', message.draft)} />}{message.boiler && <Button title="Enviar boleto" small kind="secondary" onPress={() => open('bill', { slip: true })} />}</Enter>)}
        {waiting && <T color={C.muted} size={13}>Analisando os dados da sua pergunta…</T>}
      </View>
      {conversation.length === 0 && <View style={[l.wrap, { gap: 7 }]}>{['Quanto gastamos com delivery?', 'Quanto preciso guardar para a meta?', 'Quais parcelas ainda faltam?'].map(example => <Button key={example} title={example} small kind="secondary" onPress={() => submit(example)} />)}</View>}
      <View style={[l.row, { gap: 6, borderRadius: 24, borderWidth: 1, borderColor: C.border, backgroundColor: C.input, padding: 5 }]}>
        <TextInput ref={field} accessibilityLabel="Mensagem para o assistente" value={input} onChangeText={setInput} onSubmitEditing={() => submit()} placeholder="Ex.: Paguei R$ 80 na feira ontem" placeholderTextColor={C.faint} style={{ flex: 1, fontFamily: F.body, fontSize: 14, color: C.ink, paddingHorizontal: 8, paddingVertical: 9 }} />
        <IconButton icon={Mic} title="Ditar mensagem" active={listening} onPress={dictate}/><IconButton title="Enviar" icon={ArrowUp} filled disabled={!input.trim() || waiting} onPress={() => submit()}/>
      </View>
      {micStatus && <Message text={micStatus} dismiss={() => setMicStatus('')} />}
    </View>
  </View>;
}
