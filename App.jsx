import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useFonts } from 'expo-font';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { StatusBar } from 'expo-status-bar';
import { ArrowDownUp, Bell, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Ellipsis, House, Landmark, LogOut, Menu, Moon, Plus, Settings2, ShoppingBag, Sparkles, Sun, Target, UserRound, Users } from 'lucide-react-native';
import { reminders, scopeRows } from './src/model.js';
import { currentMonth, longDate, makeTotals, money, monthLabel, monthShift } from './src/finance.js';
import Dashboard from './src/Dashboard.jsx';
import BottomDock from './src/BottomDock.jsx';
import PurchaseScreen from './src/PurchaseScreen.jsx';
import Welcome from './src/Welcome.jsx';
import { Assistant, Bills, Plans, Sources, Transactions } from './src/Screens.jsx';
import { Auth, BankForm, BillForm, GoalDetail, GoalForm, ImportForm, LimitForm, Setup, Sheet, TxDetail, TxForm } from './src/Dialogs.jsx';
import { Avatar, Brand, Button, Chips, Empty, IconButton, Message, T, Tile, useUi } from './src/ui.jsx';
import { AppearanceProvider, useAppearancePreference } from './src/appearance.jsx';
import { Enter } from './src/motion.jsx';

const NAV = [
  { key: 'home', title: 'Visão geral', icon: House },
  { key: 'transactions', title: 'Movimentações', icon: ArrowDownUp },
  { key: 'bills', title: 'Contas a pagar', icon: CalendarDays },
  { key: 'plans', title: 'Planejamento', icon: Target },
  { key: 'purchase', title: 'Posso comprar?', icon: ShoppingBag },
  { key: 'assistant', title: 'Assistente', icon: Sparkles },
];
const AUX = [
  { key: 'sources', title: 'Contas e conexões', icon: Landmark },
  { key: 'settings', title: 'Configurações', icon: Settings2 },
];
const PAGE_ORDER = [...NAV, ...AUX].map(option => option.key);
const BASE = Platform.OS === 'web' ? '' : (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'sem-aperto.session.v2';
const notificationWorker = '/service-worker.js';
const browser = Platform.OS === 'web';

function NavItem({ option, active, onPress }) {
  const { C, reducedMotion } = useUi();
  const Icon = option.icon;
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={option.title} onPress={onPress} style={({ hovered, pressed }) => [styles.navItem, { backgroundColor: active ? C.accentSoft : hovered || pressed ? C.hover : 'transparent' }, pressed && !reducedMotion && { transform: [{ scale: .975 }] }]}>
    {active && <View style={{ position: 'absolute', left: 0, top: 11, bottom: 11, width: 3, borderRadius: 2, backgroundColor: C.accent }} />}
    <Icon size={18} color={active ? C.accent : C.muted} strokeWidth={active ? 2.15 : 1.75} />
    <T size={14} color={active ? C.ink : C.muted} font={active ? 'bold' : 'medium'} numberOfLines={1}>{option.title}</T>
  </Pressable>;
}
function Sidebar({ page, go, view, open }) {
  const { C, l, dark } = useUi();
  const name = view.me.name;
  return <View style={[styles.sidebar, { backgroundColor: dark ? C.bg : C.surface, borderRightColor: C.line }]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Voltar à visão geral" onPress={() => go('home')} style={{ paddingLeft: 8, paddingBottom: 35, alignSelf: 'flex-start' }}><Brand /></Pressable>
    <View style={{ gap: 3 }}>{NAV.map(option => <NavItem key={option.key} option={option} active={page === option.key} onPress={() => go(option.key)} />)}</View>
    <View style={[l.divider, { marginVertical: 17, marginHorizontal: 9 }]} />
    <View style={{ gap: 3 }}>{AUX.map(option => <NavItem key={option.key} option={option} active={page === option.key} onPress={() => go(option.key)} />)}</View>
    <View style={{ flex: 1, minHeight: 14 }} />
    <Pressable accessibilityRole="button" onPress={() => open('profile')} style={({ hovered }) => [l.row, { gap: 8, padding: 7, borderRadius: 12, backgroundColor: hovered ? C.hover : 'transparent' }]}>
      <Avatar name={name} size={34} index={view.people.findIndex(person => person.id === view.me.id)} /><View style={l.flex}><T font="bold" size={13} numberOfLines={1}>{name}</T><T size={11} color={C.muted}>Seu perfil</T></View><Ellipsis size={17} color={C.muted} />
    </Pressable>
  </View>;
}
function ScopeTabs({ scope, set, joint, narrow, dense }) {
  const { C, l } = useUi();
  if (!joint) return <View style={[l.row, { gap: 7 }]}><UserRound size={17} color={C.accent} /><T size={narrow ? 12 : 14} font="bold">Meu financeiro</T></View>;
  return <View style={[styles.tabs, { borderColor: C.line }]}>{[{ key: 'joint', label: 'Nosso financeiro', short: 'Casal', Icon: Users }, { key: 'own', label: 'Meu financeiro', short: 'Pessoal', Icon: UserRound }].map(({ key, label, short, Icon }) => {
    const active = scope === key;
    return <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={() => set(key)} style={({ hovered }) => [l.row, styles.tab, { backgroundColor: active ? C.inset : hovered ? C.hover : 'transparent', paddingHorizontal: narrow ? 9 : 13, gap: narrow ? 4 : 6 }]}><Icon size={narrow ? 13 : 15} strokeWidth={1.8} color={active ? C.ink : C.muted} /><T size={narrow ? 11 : 13} font={active ? 'bold' : 'medium'} color={active ? C.ink : C.muted}>{dense ? short : label}</T></Pressable>;
  })}</View>;
}

export default function App() {
  const [loaded] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold, Manrope_700Bold, Manrope_800ExtraBold });
  const { width } = useWindowDimensions();
  const layout = { desktop: width >= 1030, twoColumns: width >= 800, narrow: width < 600 };
  const [real, setReal] = useState(null);
  const [booting, setBooting] = useState(true);
  const [config, setConfig] = useState({ google: false, email: false, openFinance: false, push: false });
  const [navigation, setNavigation] = useState({ page: 'home', direction: 0, revision: 0 });
  const { page, direction, revision } = navigation;
  const [scope, setScope] = useState('joint');
  const [month, setMonth] = useState(currentMonth);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [chats, setChats] = useState({});
  const token = useRef(null);
  const scroll = useRef(null);
  const timeout = useRef(null);
  const view = real;
  const { appearance, mode, setMode } = useAppearancePreference(view ? `conta:${view.me.id}` : 'publico');
  const { C, l, dark } = useUi(appearance);
  const currentScope = view?.household ? scope : 'own';
  const alerts = view ? reminders(view) : [];
  const activeTotals = view?.totalsByMonth[currentMonth()]?.[currentScope] || makeTotals([]);
  const over = view ? scopeRows(view, 'limits', currentScope).filter(limit => (activeTotals.byCategory[limit.category] || 0) > limit.amount) : [];
  const chatKey = `${view?.me.id}:${currentScope}`;

  const api = useCallback(async (path, payload) => {
    if (!browser && !BASE) throw new Error('O endereço do servidor ainda não foi configurado para este aplicativo.');
    const response = await fetch(`${BASE}${path}`, {
      method: payload === undefined ? 'GET' : 'POST', credentials: 'same-origin',
      headers: { ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token.current ? { Authorization: `Bearer ${token.current}` } : {}), ...(browser ? {} : { 'X-Sem-Aperto-Native': '1' }) },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    let data;
    try { data = await response.json(); } catch { throw new Error('O servidor não respondeu. Tente novamente.'); }
    if (!response.ok) throw Object.assign(new Error(data.error || 'Não foi possível concluir esta ação.'), { status: response.status });
    return data;
  }, []);

  useEffect(() => {
    let alive = true;
    async function start() {
      try {
        if (!browser) token.current = await SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
        const [settings, session] = await Promise.all([api('/api/config'), api('/api/state')]);
        if (!alive) return;
        setConfig(settings);
        setReal(session.view);
        if (session.view?.me.onboarding) setDialog({ kind: 'setup' });
        if (browser) {
          const query = new URLSearchParams(globalThis.location.search);
          const hash = new URLSearchParams(globalThis.location.hash.slice(1));
          const confirm = hash.get('confirmar');
          const reset = hash.get('redefinir');
          const failure = query.get('entrada');
          if (confirm || reset) setDialog({ kind: 'auth', item: { mode: confirm ? 'confirm' : 'reset', token: confirm || reset } });
          else if (failure && !session.view) {
            const messages = { metodo: 'Entre com o método já cadastrado para esse e-mail.', acesso: 'Esta conta Google não tem acesso ao Sem Aperto.', google: 'A autorização Google não foi concluída. Tente novamente.' };
            setDialog({ kind: 'auth', item: { message: messages[failure] || messages.google } });
          } else if (query.has('avisos') && session.view) setDialog({ kind: 'notices' });
          if (confirm || reset || failure || query.has('avisos')) globalThis.history.replaceState({}, '', '/');
        }
      } catch (error) {
        if (alive) setDialog({ kind: 'auth', item: { message: error.message } });
      } finally {
        if (alive) setBooting(false);
      }
    }
    start();
    return () => { alive = false; };
  }, [api]);
  useEffect(() => {
    if (!real) return undefined;
    let alive = true;
    const timer = setInterval(() => {
      api('/api/state').then(result => alive && setReal(result.view)).catch(() => {});
    }, 45000);
    return () => { alive = false; clearInterval(timer); };
  }, [api, Boolean(real)]);
  useEffect(() => () => clearTimeout(timeout.current), []);

  function speak(text, error = false) {
    clearTimeout(timeout.current);
    setNotice({ text, error });
    timeout.current = setTimeout(() => setNotice(null), 4900);
  }
  function nav(next) {
    setNavigation(previous => previous.page === next ? previous : {
      page: next,
      direction: PAGE_ORDER.indexOf(next) > PAGE_ORDER.indexOf(previous.page) ? 1 : -1,
      revision: previous.revision + 1,
    });
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function changeScope(next) {
    if (next === currentScope) return;
    setScope(next);
    setNavigation(previous => ({ ...previous, direction: next === 'own' ? 1 : -1, revision: previous.revision + 1 }));
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function open(kind, item) { setDialog({ kind, item }); }
  function close() { setDialog(null); }
  const labels = { tx: 'Lançamento salvo.', 'tx-update': 'Movimentação atualizada.', 'tx-merge': 'Movimentações conciliadas.', bill: 'Conta salva.', 'bill-update': 'Conta atualizada.', 'bill-paid': 'Agenda atualizada.', goal: 'Meta criada.', 'goal-deposit': 'Aporte registrado.', limit: 'Limite atualizado.' };
  async function perform(action, options = {}) {
    try {
      const { view: nextView, detail: count } = await api('/api/action', action);
      setReal(nextView);
      if (count === 'approval-pending') speak('Mudança solicitada. O outro titular precisa confirmar.');
      if (!options.quiet) {
        const text = action.type === 'import' ? `${count || 0} ${count === 1 ? 'movimentação importada' : 'movimentações importadas'}.` : labels[action.type];
        if (text) speak(text);
      }
      return nextView;
    } catch (error) {
      if (options.fail) throw error;
      speak(error.message, true);
      return null;
    }
  }
  const commit = action => perform(action, { fail: true });
  async function sync(fields) {
    const result = await api('/api/connections', fields);
    setReal(result.view);
    const detail = result.possible ? ` ${result.possible} possíveis duplicidades para revisar.` : '';
    speak(fields.remove ? 'Conexão removida.' : `${result.added || 0} novas movimentações.${detail}`);
  }
  async function accept(result, creating) {
    if (result.token) {
      token.current = result.token;
      await SecureStore.setItemAsync(TOKEN_KEY, result.token);
    }
    setReal(result.view);
    setScope(result.view.household ? 'joint' : 'own');
    nav('home');
    if (creating || result.view.me.onboarding) open('setup'); else close();
  }
  async function leave() {
    try {
      const registration = browser && navigator.serviceWorker && await navigator.serviceWorker.getRegistration(notificationWorker);
      const subscription = await registration?.pushManager?.getSubscription();
      await api('/api/logout', { endpoint: subscription?.endpoint });
      await subscription?.unsubscribe();
    } catch (error) {
      if (error.status !== 401) {
        speak(error.message, true);
        return;
      }
    }
    token.current = null;
    if (!browser) await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    setReal(null); setScope('joint'); setChats({}); setMonth(currentMonth()); close(); nav('home');
  }
  function finish(mode) {
    setScope(mode === 'personal' ? 'own' : 'joint');
    nav('home');
    if (mode === 'personal' || mode === 'join' || view.household) close(); else open('invite');
  }
  async function enableNotifications() {
    try {
      if (!browser || !('serviceWorker' in navigator) || !('PushManager' in globalThis)) throw new Error('Neste aparelho, abra a versão web instalada na tela inicial para ativar notificações.');
      const permit = await Notification.requestPermission();
      if (permit !== 'granted') throw new Error('Permita notificações nos ajustes do navegador.');
      const worker = await navigator.serviceWorker.register(notificationWorker);
      const { key } = await api('/api/push/key');
      const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '=')), char => char.charCodeAt(0));
      const running = worker.active ? worker : await navigator.serviceWorker.ready;
      const previous = await running.pushManager.getSubscription();
      const subscription = previous || await running.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
      await api('/api/push/subscribe', subscription.toJSON());
      speak('Notificações ativadas neste aparelho.');
    } catch (error) { speak(error.message, true); }
  }
  function renderSettings() {
    return <View style={{ gap: 17 }}>
      <View style={{ gap: 5 }}><T size={31} font="display" style={{ letterSpacing: -1 }}>Configurações</T><T size={14} color={C.muted}>Gerencie o espaço do casal, o seu perfil e os seus avisos.</T></View>
      <View style={[l.card, { padding: 20, gap: 12 }]}>
        <View style={[l.row, { gap: 10 }]}><Tile icon={dark ? Moon : Sun} /><View style={l.flex}><T font="display" size={17}>Aparência</T><T color={C.muted} size={13}>Escolha o tema para este perfil neste aparelho.</T></View></View>
        <Chips options={[{ value: 'system', label: 'Sistema' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Noturno' }]} value={mode} set={setMode} />
      </View>
      <View style={[l.card, { padding: 20, gap: 12 }]}><View style={[l.row, { gap: 10 }]}><Tile icon={Users} /><View style={l.flex}><T font="display" size={17}>Organização financeira</T><T color={C.muted} size={13}>{view.household ? view.household.mode === 'shared' ? 'Finanças totalmente compartilhadas' : 'Responsabilidades separadas' : 'Modo individual'}</T></View></View>
        <View style={[l.wrap, { gap: 8 }]}>{(!view.household || view.household.owner === view.me.id) && <Button kind="secondary" title={view.household ? 'Alterar perfil do casal' : 'Organizar em casal'} onPress={() => open('setup')} />}{view.household?.owner === view.me.id && view.people.length === 1 && <Button kind="ghost" title="Código do casal" onPress={() => open('invite')} />}</View></View>
      {!!view.household?.pendingMode && <View style={[l.card, { padding: 20, gap: 10 }]}><T font="display" size={17}>Compartilhamento total</T><T color={C.muted} size={13}>Os dois terão acesso aos detalhes dos lançamentos, inclusive aos anteriores.</T>{view.household.owner === view.me.id ? <T color={C.muted} size={13}>Aguardando confirmação do outro titular.</T> : <Button title="Confirmar compartilhamento total" onPress={() => perform({ type: 'approve-sharing' })} />}</View>}
      <View style={[l.card, { padding: 20, gap: 12 }]}><View style={[l.row, { gap: 10 }]}><Tile icon={Bell} /><View style={l.flex}><T font="display" size={17}>Avisos</T><T color={C.muted} size={13}>Vencimentos das suas contas e limites ultrapassados.</T></View></View><View style={[l.wrap, { gap: 8 }]}><Button kind="secondary" title="Ver notificações" onPress={() => open('notices')} />{config.push && <Button kind="ghost" title="Ativar neste aparelho" onPress={enableNotifications} />}</View></View>
    </View>;
  }

  const contentProps = { view, scope: currentScope, month, open, layout, narrow: layout.narrow, go: nav, perform };
  const purchaseAdvice = config.assistantAI ? purchase => api('/api/chat', { question: 'Que ajuste faz sentido para essa compra?', scope: currentScope, purchase }) : null;
  const pages = view ? {
    home: <Dashboard {...contentProps} />,
    transactions: <Transactions {...contentProps} changeMonth={setMonth} />,
    bills: <Bills {...contentProps} />,
    plans: <Plans {...contentProps} />,
    purchase: <PurchaseScreen {...contentProps} requestAdvice={purchaseAdvice} />,
    assistant: <Assistant {...contentProps} messages={chats[chatKey]} setMessages={messages => setChats(previous => ({ ...previous, [chatKey]: messages }))} requestAdvice={config.assistantAI ? question => api('/api/chat', { question, scope: currentScope, month }) : null} />,
    sources: <Sources {...contentProps} config={config} />,
    settings: page === 'settings' ? renderSettings() : null,
  } : null;

  function renderDialog() {
    if (!dialog) return null;
    const { kind, item } = dialog;
    if (kind === 'auth') {
      const title = { register: 'Crie sua conta', confirm: 'Confirme sua conta', reset: 'Crie uma nova senha' }[item?.mode] || 'Sua conta';
      return <Sheet title={title} close={close} narrow={layout.narrow}><Auth config={config} accept={accept} api={api} initialMode={item?.mode} linkToken={item?.token} initialMessage={item?.message} /></Sheet>;
    }
    if (!view) return null;
    const context = { view, scope: currentScope, month, commit, close, config, api };
    const details = {
      setup: ['Como quer organizar suas finanças?', null, <Setup view={view} perform={perform} finish={finish} />],
      tx: ['Novo lançamento', 'Registre uma entrada ou um gasto.', <TxForm {...context} draft={item} />],
      import: ['Importar extrato', 'Confira a prévia antes de salvar as movimentações.', <ImportForm {...context} />],
      detail: [item?.title, 'Detalhes da movimentação', item && <TxDetail {...context} row={item} />],
      bank: [item?.title || 'Conectar Open Finance', null, <BankForm {...context} row={item} sync={sync} />],
      bill: [item?.id ? 'Editar conta a pagar' : 'Nova conta a pagar', null, <BillForm {...context} draft={item} />],
      goal: ['Nova meta', null, <GoalForm {...context} />],
      goalDetail: [item?.title, 'Progresso e simulação', item && <GoalDetail row={item} fresh={view.goals.find(goal => goal.id === item.id)} commit={commit} />],
      limit: ['Definir limite mensal', null, <LimitForm {...context} />],
      billDetail: [item?.title, 'Informações do vencimento', kind === 'billDetail' && item && <View style={{ gap: 10 }}><T font="display" size={26}>{money(item.amount)}</T><T size={13} color={C.muted}>Vencimento em {longDate(item.due)} · {item.paid ? 'Paga' : 'Pendente'}</T><T size={13} color={C.muted}>Responsável: {view.people.find(person => person.id === item.assigned)?.name || 'A definir'}</T>{(item.owner === view.me.id || item.assigned === view.me.id) && <Button title={item.paid ? 'Marcar como pendente' : 'Marcar como paga'} icon={Check} onPress={async () => { if (await perform({ type: 'bill-paid', id: item.id, month: item.occurrence, paid: !item.paid })) close(); }} />}{item.owner === view.me.id && <Button title="Editar conta" kind="secondary" onPress={() => open('bill', item)} />}</View>],
      invite: ['Código do casal', null, <View style={{ gap: 12 }}><T color={C.muted}>A outra pessoa pode criar sua própria conta e entrar com este código. Ele vale por sete dias ou até ser usado.</T><View style={{ padding: 15, borderRadius: 10, backgroundColor: C.accentSoft }}><T selectable size={25} font="display" color={C.accentText} style={{ textAlign: 'center', letterSpacing: 2 }}>{view.household?.invite && view.household.inviteUntil > Date.now() ? view.household.invite : 'Código expirado'}</T></View><Button kind="secondary" title="Gerar novo código" onPress={() => perform({ type: 'renew-invite' })} /><Button title="Concluir" onPress={close} /></View>],
      profile: ['Seu perfil', null, <View style={{ gap: 12 }}><View style={[l.row, { gap: 10 }]}><Avatar name={view.me.name} size={39} /><View><T font="bold">{view.me.name}</T><T color={C.muted} size={13}>{view.me.email}</T></View></View><Button title="Sair" icon={LogOut} kind="secondary" onPress={leave} /></View>],
      period: ['Período', 'Escolha o mês que deseja acompanhar.', <View style={{ gap: 14 }}><View style={l.between}><IconButton icon={ChevronLeft} title="Mês anterior" onPress={() => setMonth(monthShift(month, -1))} /><T font="display" size={17}>{monthLabel(month)}</T><IconButton icon={ChevronRight} title="Próximo mês" onPress={() => setMonth(monthShift(month, 1))} /></View><Button title="Ir para o mês atual" kind="ghost" onPress={() => setMonth(currentMonth())} /><Button title="Aplicar período" onPress={close} /></View>],
      notices: ['Notificações', null, <View style={{ gap: 11 }}>{alerts.map(bill => <Pressable key={`${bill.id}-${bill.occurrence}`} accessibilityRole="button" onPress={() => open('billDetail', bill)} style={[l.row, { gap: 9, padding: 9, borderRadius: 10, backgroundColor: C.hover }]}><Tile icon={CalendarDays} size={34} /><View style={l.flex}><T font="bold">{bill.title} está próxima do vencimento</T><T size={12} color={C.muted}>{longDate(bill.due)} · {money(bill.amount)}</T></View></Pressable>)}{over.map(limit => <Pressable key={limit.id} accessibilityRole="button" onPress={() => { close(); nav('plans'); }} style={[l.row, { gap: 9, padding: 9, borderRadius: 10, backgroundColor: C.pinkSoft }]}><Tile icon={Bell} size={34} color={C.pink} background={C.surface} /><View style={l.flex}><T font="bold">Limite de {limit.category.toLowerCase()} ultrapassado</T><T size={12} color={C.muted}>{money(activeTotals.byCategory[limit.category] - limit.amount)} acima do teto mensal.</T></View></Pressable>)}{!alerts.length && !over.length && <Empty title="Tudo em dia" text="Avisos de vencimento e de orçamento aparecem aqui." icon={Bell} />}{config.push && <Button title="Ativar avisos neste aparelho" kind="secondary" onPress={enableNotifications} />}</View>],
      menu: ['Menu', null, <View style={{ gap: 4 }}>{[...NAV, ...AUX].map(option => <NavItem key={option.key} option={option} active={page === option.key} onPress={() => { close(); nav(option.key); }} />)}<Button title="Meu perfil" icon={UserRound} kind="secondary" onPress={() => open('profile')} /></View>],
    };
    const [title, detail, body] = details[kind];
    return <Sheet key={`${kind}-${item?.id || ''}`} title={title} detail={detail} close={close} narrow={layout.narrow}>{body}</Sheet>;
  }

  if (!loaded || booting) return <AppearanceProvider value={appearance}><View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}><Brand compact /></View></AppearanceProvider>;
  return <AppearanceProvider value={appearance}><View style={[styles.app, { backgroundColor: C.bg }]}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    {!view ? <Welcome layout={layout} openLogin={() => open('auth')} openRegister={() => open('auth', { mode: 'register' })} /> : <>
    {layout.desktop && <Sidebar page={page} go={nav} view={view} open={open} />}
    <View style={styles.workspace}>
      <View style={[styles.header, { backgroundColor: dark ? C.bg : C.surface, borderBottomColor: C.line, paddingHorizontal: layout.desktop ? 32 : 14, minHeight: layout.narrow ? 58 : 65 }]}>
        <View style={[l.row, { gap: layout.narrow ? 5 : 13 }]}>{!layout.desktop && <IconButton icon={Menu} title="Abrir menu" onPress={() => open('menu')} style={{ width: layout.narrow ? 29 : 38 }} />}<ScopeTabs scope={currentScope} set={changeScope} joint={Boolean(view.household)} narrow={layout.narrow} dense={width < 430} /></View>
        <View style={[l.row, { gap: layout.narrow ? 3 : 8 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Alterar período: ${monthLabel(month)}`} onPress={() => open('period')} style={({ hovered }) => [l.row, styles.period, { gap: layout.narrow ? 3 : 7, paddingHorizontal: layout.narrow ? 7 : 11, borderColor: C.line, backgroundColor: hovered ? C.hover : 'transparent' }]}>
            <CalendarDays size={layout.narrow ? 14 : 16} color={C.muted} />{!layout.narrow && <T font="bold" color={C.muted} size={12}>{monthLabel(month)}</T>}<ChevronDown size={13} color={C.muted} />
          </Pressable>
          <IconButton icon={dark ? Sun : Moon} title={dark ? 'Ativar modo claro' : 'Ativar modo noturno'} onPress={() => setMode(dark ? 'light' : 'dark')} style={layout.narrow && { width: 32 }} />
          <IconButton icon={Bell} title="Notificações" onPress={() => open('notices')} alert={Boolean(alerts.length || over.length)} style={layout.narrow && { width: 33 }} />
          {layout.desktop && <Button title="Lançar" accessibilityLabel="Novo lançamento" icon={Plus} small onPress={() => open('tx')} style={{ marginLeft: 4 }} />}
          {!layout.narrow && <Pressable accessibilityRole="button" accessibilityLabel="Meu perfil" onPress={() => open('profile')} style={[l.row, { paddingLeft: 1 }]}>
            <Avatar name={view.me.name} size={layout.narrow ? 28 : 31} index={view.people.findIndex(person => person.id === view.me.id)} bordered />
            {currentScope === 'joint' && view.people.length > 1 && !layout.narrow && <View style={{ marginLeft: -8 }}><Avatar name={view.people.find(person => person.id !== view.me.id)?.name} index={view.people.findIndex(person => person.id !== view.me.id)} size={31} bordered /></View>}
          </Pressable>}
        </View>
      </View>
      <View style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <ScrollView ref={scroll} style={{ flex: 1 }} showsVerticalScrollIndicator keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: layout.narrow ? 14 : 32, paddingTop: layout.narrow ? 18 : 26, paddingBottom: 28 }}>
          <Enter testID="current-screen" axis="x" motionKey={revision} distance={direction * Math.min(140, Math.round(width * .23))} duration={320} style={{ width: '100%', maxWidth: 1330, alignSelf: 'center' }}>{pages[page]}</Enter>
        </ScrollView>
      </View>
      {!layout.desktop && <BottomDock page={page} go={nav} add={() => open('tx')} />}
      {notice && <Enter motionKey={notice.text} accessibilityLiveRegion="polite" style={[styles.toast, { bottom: layout.desktop ? 24 : 82, borderColor: C.border, backgroundColor: C.surface, boxShadow: `0 8px 20px ${C.shadow}` }]}><Message text={notice.text} error={notice.error} dismiss={() => setNotice(null)} /></Enter>}
    </View>
    </>}
    {renderDialog()}
  </View></AppearanceProvider>;
}

const styles = StyleSheet.create({
  app: { flex: 1, flexDirection: 'row' },
  workspace: { flex: 1, minWidth: 0, position: 'relative' },
  sidebar: { width: 213, borderRightWidth: 1, paddingHorizontal: 14, paddingTop: 19, paddingBottom: 17 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 42, borderRadius: 10, paddingHorizontal: 12 },
  header: { borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 23, borderWidth: 1, padding: 3 },
  tab: { borderRadius: 19, minHeight: 29, justifyContent: 'center' },
  period: { minHeight: 35, borderRadius: 20, borderWidth: 1, alignItems: 'center' },
  toast: { position: 'absolute', right: 14, left: 14, maxWidth: 420, zIndex: 5, alignSelf: 'center', borderWidth: 1, borderRadius: 11 },
});
