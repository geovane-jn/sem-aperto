import React, { useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import * as WebBrowser from 'expo-web-browser';
import { ArrowLeft, ArrowRight, CalendarDays, Check, CircleHelp, FileUp, Landmark, LockKeyhole, Plus, RefreshCw, Sparkles, Target, User, Users, X } from 'lucide-react-native';
import { addDays, amountFrom, categorize, categories, expenseCategories, findSlipDetails, goalProjection, isDate, longDate, money, monthLabel, monthShift, parseStatement, possibleDuplicate, today } from './finance.js';
import { Badge, Button, Chips, Field, IconButton, Message, Progress, T, Tile, Toggle, useUi } from './ui.jsx';
import { Enter } from './motion.jsx';

WebBrowser.maybeCompleteAuthSession();

const form = StyleSheet.create({ body: { gap: 13 }, option: { padding: 13, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 11 } });
export function Sheet({ title, detail, close, children, narrow }) {
  const { C, l } = useUi();
  return <Modal visible transparent animationType="none" onRequestClose={close}>
    <View style={{ flex: 1, justifyContent: narrow ? 'flex-end' : 'center', padding: narrow ? 0 : 22, alignItems: 'center' }}>
      <Pressable accessibilityLabel="Fechar janela" accessibilityRole="button" style={[StyleSheet.absoluteFill, { backgroundColor: C.dialogOverlay }]} onPress={close} />
      <Enter distance={narrow ? 22 : 10} duration={255} accessibilityViewIsModal style={{ backgroundColor: C.surface, borderRadius: 22, borderBottomLeftRadius: narrow ? 0 : 22, borderBottomRightRadius: narrow ? 0 : 22, width: '100%', maxWidth: 510, maxHeight: narrow ? '94%' : '91%', overflow: 'hidden' }}>
        <View style={[l.between, { paddingHorizontal: 21, paddingVertical: 15, gap: 8, borderBottomWidth: 1, borderColor: C.line }]}><View style={[l.flex, { gap: 4 }]}><T size={22} font="display" style={{ letterSpacing: -.65 }} accessibilityRole="header">{title}</T>{detail && <T size={13} color={C.muted}>{detail}</T>}</View><IconButton icon={X} title="Fechar" onPress={close} /></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 21, gap: 13 }} style={{ flexGrow: 0 }}>{children}</ScrollView>
      </Enter>
    </View>
  </Modal>;
}

function useOperation() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(fn) {
    setBusy(true); setMessage('');
    try { return await fn(); }
    catch (error) { setMessage(error.message || 'Algo deu errado. Tente novamente.'); }
    finally { setBusy(false); }
  }
  return { message, setMessage, busy, run };
}
const ensure = (value, message) => { if (!value) throw new Error(message); };
const parseNumber = (value, message) => { const number = amountFrom(value); ensure(Number.isFinite(number) && number > 0, message || 'Informe um valor maior que zero.'); return number; };
const iso = date => { ensure(isDate(date), 'Informe uma data válida no formato AAAA-MM-DD.'); return date; };

export function Auth({ config, accept, api, initialMode = 'login', linkToken, initialMessage }) {
  const { l } = useUi();
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [sent, setSent] = useState(false);
  const action = useOperation();
  const registering = mode === 'register';
  const requesting = mode === 'request';
  const confirming = mode === 'confirm' || mode === 'reset';
  const needsEmail = registering || requesting;
  function switchMode(next) {
    setMode(next); setSent(false); setPassword(''); setRepeat(''); action.setMessage('');
  }
  async function google() {
    if (Platform.OS === 'web') {
      globalThis.location.assign('/api/google/start');
      return;
    }
    const url = process.env.EXPO_PUBLIC_API_URL;
    ensure(url, 'O endereço do servidor precisa ser configurado.');
    const base64url = value => value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const verifier = base64url(btoa(String.fromCharCode(...await Crypto.getRandomBytesAsync(32))));
    const challenge = base64url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
    const result = await WebBrowser.openAuthSessionAsync(`${url.replace(/\/$/, '')}/api/google/start?challenge=${challenge}`, 'semaperto://auth');
    if (result.type === 'success') {
      const ticket = new URL(result.url).searchParams.get('ticket');
      const response = await api('/api/google/ticket', { ticket, verifier });
      await accept(response, response.creating);
    }
  }
  function submit() {
    return action.run(async () => {
      if (needsEmail) {
        await api(registering ? '/api/register' : '/api/password/request', { name, email });
        setSent(true);
      } else if (confirming) {
        ensure(password === repeat, 'As senhas precisam ser iguais.');
        await accept(await api(mode === 'confirm' ? '/api/register/confirm' : '/api/password/reset', { token: linkToken, password }), mode === 'confirm');
      } else await accept(await api('/api/login', { email, password }), false);
    });
  }
  if (sent) return <View style={form.body}>
    <Message text="Se o e-mail estiver habilitado para esta solicitação, você receberá um link válido por 30 minutos." />
    <Button title="Voltar para entrar" kind="secondary" onPress={() => switchMode('login')} />
  </View>;
  return <View style={form.body}>
    {config.google && !confirming && !requesting && <Button title="Continuar com Google" kind="secondary" onPress={() => action.run(google)} disabled={action.busy} />}
    {needsEmail && !config.email && <Message text="O envio de links por e-mail aguarda configuração." />}
    {registering && <Field label="Seu nome" value={name} onChangeText={setName} autoComplete="name" />}
    {!confirming && <Field label="E-mail" placeholder="voce@exemplo.com" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />}
    {!needsEmail && <Field label={confirming ? 'Nova senha' : 'Senha'} placeholder="Pelo menos 8 caracteres" value={password} onChangeText={setPassword} secureTextEntry autoComplete={confirming ? 'new-password' : 'current-password'} />}
    {confirming && <Field label="Repita a senha" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" />}
    <Message text={action.message || initialMessage} error />
    <Button title={confirming ? 'Salvar senha' : needsEmail ? 'Enviar link por e-mail' : 'Entrar'} disabled={action.busy || (needsEmail && !config.email)} onPress={submit} />
    {!confirming && <View style={l.wrap}>
      <Button small title={mode === 'login' ? 'Criar uma conta' : 'Já tenho uma conta'} kind="ghost" onPress={() => switchMode(mode === 'login' ? 'register' : 'login')} />
      {mode === 'login' && config.email && <Button small title="Esqueci a senha" kind="ghost" onPress={() => switchMode('request')} />}
    </View>}
  </View>;
}

function Option({ icon, title, detail, onPress }) {
  const { C, l } = useUi();
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ hovered }) => [form.option, { borderColor: C.line, backgroundColor: hovered ? C.hover : C.surface }]}><Tile icon={icon} /><View style={[l.flex, { gap: 3 }]}><T font="bold">{title}</T><T size={12} color={C.muted}>{detail}</T></View><ArrowRight color={C.muted} size={17} /></Pressable>;
}
export function Setup({ view, perform, finish }) {
  const { C } = useUi();
  const [stage, setStage] = useState(view.household ? 'couple' : 'start');
  const [code, setCode] = useState('');
  const [acceptShared, setAcceptShared] = useState(false);
  const operation = useOperation();
  const setup = mode => operation.run(async () => { await perform({ type: 'setup', mode }, { quiet: true, fail: true }); finish(mode); });
  return <View style={form.body}>
    {stage === 'start' && <>
      <Option icon={User} title="Individualmente" detail="Entradas, gastos e metas pessoais." onPress={() => setup('personal')} />
      <Option icon={Users} title="Em casal" detail="Um orçamento conjunto, com login para cada pessoa." onPress={() => setStage('couple')} />
      <Button title="Já tenho um código de convite" kind="ghost" onPress={() => setStage('join')} />
    </>}
    {stage === 'couple' && <>
      <T color={C.muted} size={13}>Como vocês organizam os pagamentos?</T>
      <Option icon={Users} title="Pagamos tudo em conjunto" detail="Os dois veem os lançamentos detalhados no espaço do casal." onPress={() => setup('shared')} />
      <Option icon={LockKeyhole} title="Cada pessoa cuida de algumas contas" detail="Os detalhes pessoais ficam com o titular. Contas da casa ficam visíveis para os dois." onPress={() => setup('split')} />
      {!view.household && <Button title="Voltar" icon={ArrowLeft} kind="ghost" onPress={() => setStage('start')} />}
    </>}
    {stage === 'join' && <><Field label="Código de convite" value={code} onChangeText={setCode} autoCapitalize="characters" /><Toggle label="Concordo com o compartilhamento total" detail="Se o casal usa esse modo, ambos poderão ver os lançamentos, inclusive os anteriores." value={acceptShared} set={setAcceptShared} /><Button title="Entrar no espaço do casal" disabled={operation.busy} onPress={() => operation.run(async () => { await perform({ type: 'join', code, acceptShared }, { quiet: true, fail: true }); finish('join'); })} /></>}
    <Message text={operation.message} error />
  </View>;
}

export function TxForm({ view, scope, draft, commit, close }) {
  const { l } = useUi();
  const [title, setTitle] = useState(draft?.title || '');
  const [value, setValue] = useState(draft ? String(Math.abs(draft.amount)).replace('.', ',') : '');
  const [type, setType] = useState(draft?.amount > 0 ? 'Entrada' : 'Saída');
  const [date, setDate] = useState(draft?.date || today());
  const [category, setCategory] = useState(draft?.category || '');
  const [shared, setShared] = useState(scope === 'joint');
  const [parcel, setParcel] = useState(false);
  const [first, setFirst] = useState('1');
  const [total, setTotal] = useState('');
  const [duplicate, setDuplicate] = useState(null);
  const operation = useOperation();
  function submit() {
    return operation.run(async () => {
      ensure(title.trim(), 'Informe a descrição da movimentação.');
      const amount = parseNumber(value) * (type === 'Entrada' ? 1 : -1);
      const installment = parcel && type === 'Saída' ? { current: Number(first), total: Number(total) } : undefined;
      if (installment) ensure(Number.isInteger(installment.current) && Number.isInteger(installment.total) && installment.total >= 2 && installment.total <= 60 && installment.current >= 1 && installment.current <= installment.total, 'Confira a parcela atual e o total de parcelas.');
      const row = { type: 'tx', title, amount, date: iso(date), category: type === 'Entrada' ? 'Renda' : category || categorize(title, amount, view.rules), shared, installment };
      const suggestion = possibleDuplicate(view.tx, { ...row, owner: view.me.id, source: 'manual' });
      if (suggestion && duplicate !== suggestion.id) {
        setDuplicate(suggestion.id);
        return operation.setMessage('Há uma movimentação semelhante no extrato. Se for outro gasto, toque em Salvar mesmo assim.');
      }
      await commit(row); close();
    });
  }
  return <View style={form.body}>
    <Chips options={['Saída', 'Entrada']} value={type} set={setType} />
    <Field label="Descrição" value={title} onChangeText={setTitle} placeholder="Ex.: Pedido no iFood" />
    <View style={[l.row, { gap: 9 }]}><View style={l.flex}><Field label="Valor (R$)" value={value} onChangeText={setValue} placeholder="0,00" keyboardType="decimal-pad" /></View><View style={l.flex}><Field label="Data" value={date} onChangeText={setDate} placeholder="AAAA-MM-DD" /></View></View>
    {type === 'Saída' && <><T font="bold" size={13}>Categoria</T><Chips options={[{ value: '', label: 'Automática' }, ...expenseCategories]} value={category} set={setCategory} small />
      <Toggle label="Compra parcelada" value={parcel} set={setParcel} />{parcel && <View style={[l.row, { gap: 9 }]}><View style={l.flex}><Field label="Parcela atual" value={first} onChangeText={setFirst} keyboardType="number-pad" /></View><View style={l.flex}><Field label="Total de parcelas" value={total} onChangeText={setTotal} keyboardType="number-pad" /></View></View>}
    </>}
    {view.household?.mode === 'split' && <Toggle label="Incluir nas despesas da casa" value={shared} set={setShared} />}
    <Message text={operation.message} error={!duplicate} /><Button title={duplicate ? 'Salvar mesmo assim' : 'Salvar lançamento'} icon={Check} disabled={operation.busy} onPress={submit} />
  </View>;
}

export function ImportForm({ view, scope, commit, close }) {
  const { C, l } = useUi();
  const [filename, setFilename] = useState('');
  const [raw, setRaw] = useState('');
  const [rows, setRows] = useState([]);
  const [shared, setShared] = useState(scope === 'joint');
  const [card, setCard] = useState(false);
  const operation = useOperation();
  function read(data, name, isCard = card) {
    const entries = parseStatement(data, name, view.rules, isCard);
    setRaw(data); setFilename(name); setRows(entries);
  }
  async function choose() {
    const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (result.canceled) return;
    const file = result.assets[0];
    ensure(/\.(ofx|csv)$/i.test(file.name), 'Escolha um arquivo OFX ou CSV.');
    ensure(!file.size || file.size <= 3 * 1024 * 1024, 'Escolha um arquivo de até 3 MB.');
    const raw = file.file ? await file.file.text() : await (await fetch(file.uri)).text();
    read(raw, file.name);
  }
  return <View style={form.body}>
    <Button title={filename || 'Selecionar arquivo OFX ou CSV'} icon={FileUp} kind="secondary" disabled={operation.busy} onPress={() => operation.run(choose)} />
    <Toggle label="Arquivo de compras do cartão" detail="Ative se o arquivo registrar as compras como valores positivos." value={card} set={value => { setCard(value); if (raw) operation.run(() => read(raw, filename, value)); }} />
    {view.household?.mode === 'split' && <Toggle label="Incluir nas despesas da casa" value={shared} set={setShared} />}
    {rows.length > 0 && <Enter style={{ gap: 8, padding: 12, borderRadius: 10, backgroundColor: C.hover }}><T font="bold">{rows.length} movimentações encontradas</T>{rows.slice(0, 5).map(row => <View key={row.id} style={[l.between, { gap: 7 }]}><T style={l.flex} numberOfLines={1} size={12}>{row.title} · {row.category}</T><T size={12} font="bold">{money(row.amount)}</T></View>)}</Enter>}
    <Message text={operation.message} error />
    <Button title="Confirmar importação" disabled={!rows.length || operation.busy} onPress={() => operation.run(async () => { await commit({ type: 'import', rows, shared }); close(); })} />
  </View>;
}

export function BillForm({ view, scope, commit, close, api, draft }) {
  const { C, l } = useUi();
  const original = draft?.id && view.bills.find(row => row.id === draft.id);
  const [title, setTitle] = useState(draft?.title || '');
  const [value, setValue] = useState(draft?.amount ? String(draft.amount).replace('.', ',') : '');
  const [due, setDue] = useState(original?.due || draft?.due || addDays(today(), 7));
  const [assigned, setAssigned] = useState(draft?.assigned || '');
  const [recurring, setRecurring] = useState(Boolean(draft?.recurring));
  const [shared, setShared] = useState(draft?.shared ?? (scope === 'joint'));
  const [slip, setSlip] = useState(Boolean(draft?.slip));
  const [line, setLine] = useState('');
  const operation = useOperation();
  function fill(details) {
    ensure(details.title || details.amount || details.due, 'Não encontrei dados no boleto. Complete os campos manualmente.');
    if (details.title) setTitle(details.title);
    if (details.amount) setValue(String(details.amount).replace('.', ','));
    if (details.due) setDue(details.due);
    setSlip(false);
  }
  function readFile() {
    return operation.run(async () => {
      const picked = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/png', 'image/jpeg'], copyToCacheDirectory: true });
      if (picked.canceled) return;
      const file = picked.assets[0];
      ensure(!file.size || file.size <= 2700000, 'Escolha um PDF ou foto de até 2,7 MB.');
      const array = file.file ? await file.file.arrayBuffer() : await (await fetch(file.uri)).arrayBuffer();
      const bytes = new Uint8Array(array);
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
      fill(await api('/api/bill/read', { data: btoa(binary) }));
    });
  }
  return <View style={form.body}>
    {!original && <Button title={slip ? 'Fechar importação' : 'Importar dados de um boleto'} icon={FileUp} kind="secondary" onPress={() => setSlip(!slip)} />}
    {slip && <Enter style={{ padding: 11, borderRadius: 10, backgroundColor: C.hover, gap: 8 }}><Field label="Linha digitável ou texto do boleto" value={line} onChangeText={setLine} />
      <Button title="Preencher com o texto" small kind="soft" disabled={!line.trim()} onPress={() => operation.run(() => fill(findSlipDetails(line)))} />
      <Button title="Selecionar PDF ou foto" small kind="ghost" disabled={operation.busy} onPress={readFile} />
    </Enter>}
    <Field label="Nome da conta" placeholder="Ex.: Aluguel" value={title} onChangeText={setTitle} />
    <View style={[l.row, { gap: 9 }]}><View style={l.flex}><Field label="Valor (R$)" value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="0,00" /></View><View style={l.flex}><Field label="Vencimento" value={due} onChangeText={setDue} placeholder="AAAA-MM-DD" /></View></View>
    {view.household && <Toggle label="Conta da casa" value={shared} set={setShared} />}
    {shared && view.household && <><T font="bold" size={13}>Responsável pelo pagamento</T><Chips options={[{ value: '', label: 'A definir' }, ...view.people.map(person => ({ value: person.id, label: person.name }))]} value={assigned} set={setAssigned} /></>}
    <Toggle label="Repetir todo mês" value={recurring} set={setRecurring} />
    <T color={C.muted} size={12}>O lembrete aparece apenas para o responsável, até três dias antes do vencimento.</T>
    <Message text={operation.message} error /><Button title="Salvar conta" disabled={operation.busy} onPress={() => operation.run(async () => { ensure(title.trim(), 'Informe o nome da conta.'); await commit({ type: original ? 'bill-update' : 'bill', id: original?.id, title, amount: parseNumber(value), due: iso(due), assigned: shared ? assigned : view.me.id, recurring, shared }); close(); })} />
  </View>;
}

export function GoalForm({ view, scope, commit, close }) {
  const { l } = useUi();
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [deadline, setDeadline] = useState(addDays(today(), 180));
  const [icon, setIcon] = useState('sparkles');
  const [shared, setShared] = useState(scope === 'joint');
  const operation = useOperation();
  return <View style={form.body}>
    <Field label="Nome da meta" placeholder="Ex.: Viagem em família" value={title} onChangeText={setTitle} />
    <View style={[l.row, { gap: 9 }]}><View style={l.flex}><Field label="Valor da meta (R$)" value={target} onChangeText={setTarget} placeholder="0,00" keyboardType="decimal-pad" /></View><View style={l.flex}><Field label="Já guardado (R$)" value={saved} onChangeText={setSaved} placeholder="0,00" keyboardType="decimal-pad" /></View></View>
    <Field label="Data da meta" value={deadline} onChangeText={setDeadline} placeholder="AAAA-MM-DD" />
    <Chips options={[{ label: 'Projeto', value: 'sparkles' }, { label: 'Viagem', value: 'plane' }, { label: 'Reserva', value: 'shield' }]} value={icon} set={setIcon} />
    {view.household && <Toggle label="Meta do casal" value={shared} set={setShared} />}
    <Message text={operation.message} error /><Button title="Criar meta" disabled={operation.busy} onPress={() => operation.run(async () => { ensure(title.trim(), 'Informe um nome para a meta.'); await commit({ type: 'goal', title, target: parseNumber(target), saved: amountFrom(saved) || 0, deadline: iso(deadline), shared, icon }); close(); })} />
  </View>;
}

export function GoalDetail({ row, fresh, commit }) {
  const { C, l } = useUi();
  const goal = fresh || row;
  const { remainder, contribution, progress } = goalProjection(goal);
  const [deposit, setDeposit] = useState('');
  const [estimate, setEstimate] = useState('');
  const operation = useOperation();
  const monthly = amountFrom(estimate);
  const months = monthly > 0 ? Math.ceil(remainder / monthly) : null;
  return <View style={form.body}>
    <View style={[l.between, { gap: 8 }]}><View><T size={23} font="display">{money(goal.saved)}</T><T size={12} color={C.muted}>Meta de {money(goal.target)}</T></View><Badge>{Math.round(progress * 100)}%</Badge></View>
    <Progress label={`Progresso da meta ${goal.title}`} ratio={progress} /><T color={C.muted} size={13}>{remainder ? `Faltam ${money(remainder)}. Guarde ${money(contribution)} por mês até ${monthLabel(goal.deadline.slice(0, 7)).toLowerCase()}.` : 'Meta atingida!'}</T>
    <View style={l.divider} />
    <Field label="Simular aporte mensal (R$)" value={estimate} onChangeText={setEstimate} keyboardType="decimal-pad" placeholder="Ex.: 250,00" />
    {months !== null && <Message text={months === 0 ? 'Meta atingida.' : months > 600 ? 'Esse aporte levaria mais de 50 anos.' : `Nesse ritmo, a meta pode ser alcançada em ${months} ${months === 1 ? 'mês' : 'meses'}, em ${monthLabel(monthShift(today().slice(0,7), months)).toLowerCase()}.`} />}
    <Field label="Registrar valor guardado (R$)" value={deposit} onChangeText={setDeposit} keyboardType="decimal-pad" placeholder="0,00" />
    <Message text={operation.message} error /><Button title="Registrar aporte" disabled={!deposit || operation.busy} onPress={() => operation.run(async () => { await commit({ type: 'goal-deposit', id: row.id, amount: parseNumber(deposit) }); setDeposit(''); })} />
  </View>;
}

export function LimitForm({ view, scope, commit, close }) {
  const [category, setCategory] = useState('Delivery');
  const [value, setValue] = useState('');
  const [shared, setShared] = useState(scope === 'joint');
  const operation = useOperation();
  return <View style={form.body}>
    <Chips options={expenseCategories} value={category} set={setCategory} />
    <Field label="Teto mensal (R$)" placeholder="600,00" value={value} onChangeText={setValue} keyboardType="decimal-pad" />
    {view.household && <Toggle label="Limite do casal" value={shared} set={setShared} />}
    <Message text={operation.message} error /><Button title="Salvar limite" disabled={operation.busy} onPress={() => operation.run(async () => { await commit({ type: 'limit', category, amount: parseNumber(value), shared }); close(); })} />
  </View>;
}

export function TxDetail({ row, view, commit, close }) {
  const { C } = useUi();
  const [category, setCategory] = useState(row.category);
  const [shared, setShared] = useState(row.shared);
  const operation = useOperation();
  const owned = row.owner === view.me.id;
  const duplicate = owned ? possibleDuplicate(view.tx, row) : null;
  return <View style={form.body}>
    <T size={29} font="display" color={row.amount < 0 ? C.ink : C.accent}>{money(row.amount)}</T>
    <T size={13} color={C.muted}>{longDate(row.date)} · {row.source === 'bank' ? 'Open Finance' : row.source === 'file' ? 'Arquivo importado' : 'Lançamento manual'} · {view.people.find(person => person.id === row.owner)?.name}</T>
    <T font="bold" size={13}>Categoria</T>
    {owned ? <Chips options={Object.keys(categories)} value={category} set={setCategory} small /> : <Badge>{row.category}</Badge>}
    {owned && view.household?.mode === 'split' && <Toggle label="Incluir nas despesas da casa" value={shared} set={setShared} />}
    {duplicate && <View style={{ gap: 7 }}><Message text="Há um lançamento de outra origem com a mesma descrição, valor e data." /><Button kind="secondary" title="Conciliar os dois registros" onPress={() => operation.run(async () => { await commit({ type: 'tx-merge', id: row.id, other: duplicate.id }); close(); })} disabled={operation.busy} /></View>}
    <Message text={operation.message} error />{owned && <Button title="Salvar alterações" onPress={() => operation.run(async () => { await commit({ type: 'tx-update', id: row.id, category, shared }); close(); })} disabled={operation.busy} />}
  </View>;
}

export function BankForm({ view, scope, row, config, sync, close }) {
  const { C } = useUi();
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [itemId, setItemId] = useState('');
  const [title, setTitle] = useState('');
  const [shared, setShared] = useState(scope === 'joint');
  const operation = useOperation();
  if (!config.openFinance) return <View style={form.body}><Message text="A leitura de contas reais aguarda a ativação da integração no servidor." /><T size={13} color={C.muted}>A guia de conexão explica como autorizar o banco pelo Meu Pluggy e localizar as credenciais de cada titular.</T><Button title="Abrir guia do Meu Pluggy" icon={ArrowRight} kind="secondary" onPress={() => Linking.openURL('https://www.pluggy.ai/meu-pluggy')} /></View>;
  if (row) return <View style={form.body}><T font="bold">{row.title}</T><T color={C.muted} size={13}>{row.lastSync ? `Última sincronização em ${new Date(row.lastSync).toLocaleString('pt-BR')}` : 'Conexão pronta para sincronizar'}</T><Message error text={operation.message} /><Button title="Sincronizar agora" icon={RefreshCw} disabled={operation.busy} onPress={() => operation.run(async () => { await sync({ id: row.id }); close(); })} /><T color={C.muted} size={12}>Desconectar interrompe novas sincronizações. Os lançamentos já importados permanecem no histórico.</T><Button title="Desconectar banco" kind="secondary" disabled={operation.busy} onPress={() => operation.run(async () => { await sync({ remove: row.id }); close(); })} /></View>;
  return <View style={form.body}>
    <T color={C.muted} size={13}>Autorize seu banco no Meu Pluggy. Informe as credenciais da sua aplicação e o ID da conexão. Sua senha bancária é usada somente no ambiente do banco.</T>
    <Button title="Abrir guia do Meu Pluggy" icon={ArrowRight} kind="ghost" onPress={() => Linking.openURL('https://www.pluggy.ai/meu-pluggy')} />
    <Field label="Nome da conexão" placeholder="Ex.: Conta principal" value={title} onChangeText={setTitle} />
    <Field label="Client ID" autoCapitalize="none" value={clientId} onChangeText={setClientId} />
    <Field label="Client Secret" autoCapitalize="none" secureTextEntry value={clientSecret} onChangeText={setClientSecret} />
    <Field label="Item ID" autoCapitalize="none" value={itemId} onChangeText={setItemId} />
    {view.household?.mode === 'split' && <Toggle label="Incluir nas despesas da casa" value={shared} set={setShared} />}
    <Message error text={operation.message} /><Button title="Conectar e sincronizar" icon={Landmark} disabled={operation.busy || !clientId || !clientSecret || !itemId} onPress={() => operation.run(async () => { await sync({ clientId, clientSecret, itemId, title, shared }); close(); })} />
  </View>;
}
