import React, { useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { ArrowDownLeft, ArrowDownRight, ArrowUpRight, CalendarDays, Eye, EyeOff, Plane, ShieldCheck, Sparkles, Target, Utensils, Wallet } from 'lucide-react-native';
import { billOccurrence, currentMonth, dayInMonth, daysBetween, goalProjection, longDate, makeTotals, money, monthShift, sum, today } from './finance.js';
import { scopeRows } from './model.js';
import { Avatar, Badge, Button, Empty, F, IconButton, MoneyText, Progress, SectionTitle, T, Tile, TransactionRow, useUi } from './ui.jsx';
import { Enter, useReveal } from './motion.jsx';

export const cardPad = { padding: 21 };
const goalIcons = { plane: Plane, shield: ShieldCheck, sparkles: Sparkles };

function Balance({ total, previous, joint, narrow, motionKey }) {
  const { C, l } = useUi();
  const [visible, setVisible] = useState(true);
  const difference = previous?.balance ? (total.balance - previous.balance) / Math.abs(previous.balance) : null;
  const deltaDirection = difference >= 0 ? ArrowUpRight : ArrowDownRight;
  const amountSize = narrow ? 41 : 53;
  const amountStyle = { letterSpacing: narrow ? -2.1 : -3, lineHeight: amountSize * 1.16 };
  return <View style={{ gap: 9, paddingBottom: 20 }}>
    <View style={[l.row, { gap: 5 }]}>
      <T color={C.muted} font="semibold" size={14}>{joint ? 'Saldo do casal' : 'Meu saldo'}</T>
      <IconButton icon={visible ? Eye : EyeOff} size={16} title={visible ? 'Ocultar saldo' : 'Mostrar saldo'} onPress={() => setVisible(value => !value)} style={{ width: 29, height: 29 }} />
    </View>
    {visible ? <MoneyText amount={total.balance} motionKey={motionKey} size={amountSize} font="display" style={amountStyle} numberOfLines={1} adjustsFontSizeToFit /> : <T size={amountSize} font="display" style={amountStyle} numberOfLines={1}>R$ •••••</T>}
    <View style={[l.wrap, { gap: 8 }]}>
      {difference !== null && <><Badge icon={deltaDirection}>{`${difference >= 0 ? '+' : ''}${(difference * 100).toFixed(1).replace('.', ',')}%`}</Badge><T color={C.muted} size={12}>em relação ao mês anterior</T></>}
    </View>
  </View>;
}

function Stat({ label, value, icon: Icon, narrow, motionKey, separated }) {
  const { C, l } = useUi();
  return <View style={{ flex: 1, minWidth: 0, gap: 7, paddingLeft: separated ? (narrow ? 8 : 16) : 0, borderLeftWidth: separated ? 1 : 0, borderLeftColor: C.line }}>
    <View style={[l.row, { gap: 5 }]}><Icon size={narrow ? 13 : 15} color={C.muted} strokeWidth={1.8} /><T size={narrow ? 11 : 12} color={C.muted} font="semibold">{label}</T></View>
    <MoneyText amount={value} motionKey={motionKey} size={narrow ? 13 : 20} font="display" style={{ letterSpacing: -.55 }} numberOfLines={1} adjustsFontSizeToFit />
  </View>;
}

function StatCards({ total, bills, narrow, motionKey }) {
  const { C } = useUi();
  const pending = sum(bills.filter(item => !item.paid).map(item => item.amount));
  return <View style={{ flexDirection: 'row', gap: narrow ? 6 : 12, borderTopColor: C.line, borderBottomColor: C.line, borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: narrow ? 13 : 16 }}>
    <Stat label="Entradas" value={total.income} icon={ArrowDownLeft} narrow={narrow} motionKey={motionKey} />
    <Stat label="Saídas" value={total.expenses} icon={ArrowUpRight} narrow={narrow} motionKey={motionKey} separated />
    <Stat label="A pagar" value={pending} icon={CalendarDays} narrow={narrow} motionKey={motionKey} separated />
  </View>;
}

function Chart({ entries, previous, month, narrow, motionKey }) {
  const { C, l, reducedMotion } = useUi();
  const [active, setActive] = useState(null);
  const [hover, setHover] = useState(null);
  const [showPrevious, setShowPrevious] = useState(true);
  const [width, setWidth] = useState(540);
  const height = narrow ? 165 : 209;
  const right = 8;
  const left = 44;
  const top = 12;
  const bottom = height - 27;
  const domain = month === currentMonth() ? Math.max(7, Number(today().slice(8))) : Number(dayInMonth(month, 31).slice(8));
  const marks = Array.from({ length: 7 }, (_, index) => Math.max(1, Math.round(index / 6 * (domain - 1)) + 1));
  const previousMonth = monthShift(month, -1);
  const cash = rows => rows.filter(entry => entry.amount < 0);
  const accumulate = (rows, range) => marks.map(day => sum(cash(rows).filter(row => row.date <= dayInMonth(range, day)).map(row => -row.amount)));
  const current = accumulate(entries, month);
  const earlier = accumulate(previous, previousMonth);
  const plot = useReveal(`${motionKey}:${month}:${showPrevious}:${current.join(',')}`, { duration: 640, delay: 90, native: false });
  const max = Math.max(...current, ...(showPrevious ? earlier : []), 150);
  const interval = Math.ceil(max / 3 / (max > 3000 ? 500 : max > 600 ? 100 : 50)) * (max > 3000 ? 500 : max > 600 ? 100 : 50);
  const ceiling = interval * 3;
  const x = index => left + (width - left - right) * index / 6;
  const y = value => bottom - (bottom - top) * value / ceiling;
  function pathFor(values) {
    return values.map((value, index) => !index ? `M${x(0)},${y(value)}` : `C${(x(index - 1) + x(index)) / 2},${y(values[index - 1])} ${(x(index - 1) + x(index)) / 2},${y(value)} ${x(index)},${y(value)}`).join(' ');
  }
  const curve = pathFor(current);
  const selected = hover ?? active ?? 6;
  const formatTick = value => value >= 1000 ? `R$ ${(value / 1000).toLocaleString('pt-BR')}k` : `R$ ${value}`;
  return <View style={{ gap: 13, paddingTop: 18 }}>
    <SectionTitle title="Fluxo de gastos" />
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ height, position: 'relative', overflow: 'hidden' }}>
      <Svg width={width} height={height}>
        {[0, 1, 2, 3].map(level => <React.Fragment key={level}><Line x1={left} x2={width - right} y1={y(interval * level)} y2={y(interval * level)} stroke={C.line} strokeDasharray={level ? '4 4' : undefined}/><SvgText fill={C.faint} x={0} y={y(interval * level) + 4} fontSize={10} fontFamily={F.body}>{formatTick(interval * level)}</SvgText></React.Fragment>)}
        {showPrevious && <Path d={pathFor(earlier)} fill="none" stroke={C.benchmark} strokeWidth={1.8} strokeDasharray="5 5" />}
        {marks.map((day, index) => <SvgText key={index} x={x(index)} y={height - 8} textAnchor={index === 0 ? 'start' : index === 6 ? 'end' : 'middle'} fill={C.faint} fontSize={10} fontFamily={F.body}>{day.toString().padStart(2, '0')}/{month.slice(5)}</SvgText>)}
      </Svg>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, height, overflow: 'hidden', width: reducedMotion ? width : plot.interpolate({ inputRange: [0, 1], outputRange: [left, Math.max(width, left + 1)] }) }}>
        <Svg width={width} height={height}>
          <Defs><LinearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.progress} stopOpacity=".18"/><Stop offset="1" stopColor={C.progress} stopOpacity=".025"/></LinearGradient></Defs>
          <Path d={`${curve} L${x(6)},${bottom} L${x(0)},${bottom} Z`} fill="url(#chartFill)" />
          <Path d={curve} fill="none" stroke={C.progress} strokeWidth={3} strokeLinecap="round" />
          <Circle cx={x(selected)} cy={y(current[selected])} r={4.5} fill={C.progress} stroke={C.surface} strokeWidth={2} />
        </Svg>
      </Animated.View>
      <View style={{ position: 'absolute', top: 0, left, right, bottom: 23, flexDirection: 'row' }}>{marks.map((day, index) => <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Ver gastos até dia ${day}`} accessibilityState={{ selected: active === index }} onHoverIn={() => setHover(index)} onHoverOut={() => setHover(null)} onPress={() => setActive(value => value === index ? null : index)} style={{ flex: 1 }} />)}</View>
      {(hover !== null || active !== null) && <Enter motionKey={selected} distance={3} duration={160} pointerEvents="none" style={{ position: 'absolute', top: Math.max(0, y(current[selected]) - 30), left: Math.max(left, Math.min(width - 100, x(selected) - 39)), borderRadius: 8, backgroundColor: C.inset, borderWidth: 1, borderColor: C.border, paddingVertical: 4, paddingHorizontal: 6 }}><T color={C.ink} font="bold" size={11}>{money(current[selected])}</T></Enter>}
    </View>
    <View style={[l.row, { justifyContent: 'center', gap: 17 }]}>
      <View style={[l.row, { gap: 5 }]}><View style={{ width: 13, height: 3, borderRadius: 2, backgroundColor: C.progress }} /><T size={11} color={C.muted}>{month === currentMonth() ? 'Mês atual' : 'Mês selecionado'}</T></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Alternar mês anterior" accessibilityState={{ selected: showPrevious }} onPress={() => setShowPrevious(!showPrevious)} style={[l.row, { gap: 5, opacity: showPrevious ? 1 : .5 }]}><View style={{ width: 13, height: 2, backgroundColor: C.benchmark }} /><T size={11} color={C.muted}>Mês anterior</T></Pressable>
    </View>
  </View>;
}

function Insight({ limits, total, goals, open }) {
  const { C, l } = useUi();
  const delivery = total.byCategory.Delivery || 0;
  const ceiling = limits.find(limit => limit.category === 'Delivery')?.amount;
  const over = ceiling && delivery > ceiling;
  const title = over ? 'Delivery acima do limite' : ceiling && delivery ? 'Delivery neste mês' : 'Planeje o próximo passo';
  const text = over ? `${money(delivery - ceiling)} acima do limite mensal.` : ceiling && delivery
    ? `${money(delivery)} usados de ${money(ceiling)}.`
    : goals.length ? 'Calcule um aporte para a sua meta.' : 'Explore sugestões a partir do orçamento.';
  return <Pressable accessibilityRole="button" accessibilityLabel="Conversar com o assistente" onPress={open} style={({ hovered }) => [l.card, l.row, { gap: 11, padding: 16, backgroundColor: hovered ? C.hover : C.surface }]}>
    <Tile icon={over ? Utensils : Sparkles} size={34} color={over ? C.pink : C.accent} background={over ? C.pinkSoft : C.accentSoft} />
    <View style={l.flex}><T font="bold" size={13}>{title}</T><T size={12} color={C.muted} style={{ marginTop: 3 }}>{text}</T></View>
    <ArrowUpRight size={16} color={C.muted} />
  </Pressable>;
}

export function GoalCard({ goal, onPress, mini = false }) {
  const { C, l, reducedMotion } = useUi();
  const projection = goalProjection(goal);
  const ratio = projection.progress;
  const Icon = goalIcons[goal.icon] || Target;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Abrir meta ${goal.title}`} onPress={onPress} style={({ hovered, pressed }) => [{ gap: 10, padding: mini ? 0 : 17, borderWidth: mini ? 0 : 1, borderRadius: mini ? 0 : 14, borderColor: C.line, backgroundColor: hovered || pressed ? C.hover : C.surface }, pressed && !reducedMotion && { transform: [{ scale: .985 }] }]}>
    <View style={[l.row, { gap: 9 }]}><Tile icon={Icon} color={goal.icon === 'plane' ? C.purple : C.ink} background={goal.icon === 'plane' ? C.purpleSoft : C.inset} size={36} />
      <View style={[l.flex, { gap: 3 }]}><T size={13} font="bold" numberOfLines={1}>{goal.title}</T><T size={11} color={C.muted}>{money(goal.saved)} de {money(goal.target)}</T></View>
      <T size={13} font="bold" color={C.ink}>{Math.round(ratio * 100)}%</T>
    </View>
    <Progress label={`Progresso da meta ${goal.title}`} ratio={ratio} color={goal.icon === 'plane' ? C.purpleFill : C.progress} />
  </Pressable>;
}

function GoalsOverview({ goals, navigate, open }) {
  const { l } = useUi();
  return <View style={[l.card, cardPad, { gap: 18 }]}>
    <SectionTitle title="Metas" action="Ver todas" onAction={navigate} />
    {goals.length ? goals.slice(0, 2).map(goal => <GoalCard key={goal.id} goal={goal} mini onPress={() => open(goal)} />) : <Empty title="Comece com uma meta" icon={Target} text="Escolha um valor, um prazo e calcule o aporte mensal." />}
  </View>;
}

export function BillRow({ bill, people, user, open, onToggle, compact = false }) {
  const { C, l } = useUi();
  const assigned = people.find(person => person.id === bill.assigned)?.name;
  const due = daysBetween(today(), bill.due);
  const dueText = bill.paid ? 'Paga' : due < 0 ? 'Vencida' : due === 0 ? 'Vence hoje' : due === 1 ? 'Vence amanhã' : `Vence ${longDate(bill.due)}`;
  const allowed = bill.owner === user || bill.assigned === user;
  return <View style={[l.between, { minHeight: 58, borderBottomWidth: 1, borderBottomColor: C.line, gap: 8 }]}>
    <Pressable accessibilityRole="button" onPress={open} style={[l.row, l.flex, { gap: 8, paddingVertical: 8 }]}><Tile icon={CalendarDays} size={33} color={bill.paid ? C.positive : C.muted} background={C.inset} /><View style={l.flex}><T size={13} font="bold" numberOfLines={1}>{bill.title}</T><T size={11} color={bill.paid ? C.positive : C.muted} numberOfLines={1}>{dueText}{assigned ? ` · ${assigned}` : ' · A definir'}</T></View></Pressable>
    <T size={13} font="bold">{money(bill.amount)}</T>
    {!compact && allowed && <Button kind="soft" title={bill.paid ? 'Reabrir' : 'Pagar'} small onPress={onToggle}/>}</View>;
}

export function BudgetCard({ limit, total }) {
  const { C, l } = useUi();
  const spent = total.byCategory[limit.category] || 0;
  const over = spent > limit.amount;
  return <View style={{ gap: 9 }}>
    <View style={[l.row, { gap: 8 }]}><Tile icon={limit.category === 'Delivery' ? Utensils : Wallet} size={34} color={over ? C.pink : C.accent} background={over ? C.pinkSoft : C.accentSoft} /><View style={l.flex}><T font="bold" size={13}>{limit.category}</T><T size={11} color={C.muted}>{money(spent)} de {money(limit.amount)}</T></View>{over && <Badge color={C.pink} background={C.pinkSoft}>Limite atingido</Badge>}</View>
    <Progress label={`Uso do limite de ${limit.category.toLowerCase()}`} ratio={spent / limit.amount} color={over ? C.pinkFill : C.progress} />
  </View>;
}

export default function Dashboard({ view, scope, month, layout, go, open }) {
  const { C, l } = useUi();
  const joint = scope === 'joint';
  const entries = scopeRows(view, 'tx', scope);
  const scopedMonth = entries.filter(row => row.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  const total = view.totalsByMonth[month]?.[joint ? 'joint' : 'own'] || makeTotals([]);
  const previousMonth = monthShift(month, -1);
  const previous = view.totalsByMonth[previousMonth]?.[joint ? 'joint' : 'own'];
  const bills = scopeRows(view, 'bills', scope).map(row => billOccurrence(row, month)).filter(Boolean).sort((a, b) => a.due.localeCompare(b.due));
  const pendingBills = bills.filter(bill => !bill.paid);
  const goals = scopeRows(view, 'goals', scope);
  const limits = scopeRows(view, 'limits', scope);
  const motionKey = `${view.me.id}:${scope}`;
  const members = joint ? view.people : [view.me];
  const names = members.map(person => person.name.split(' ')[0]).join(' e ');
  const transactions = <View style={[l.card, cardPad, { gap: 7 }]}>
    <SectionTitle title="Movimentações recentes" action="Ver todas" onAction={() => go('transactions')} />
    {scopedMonth.length ? scopedMonth.slice(0, 5).map(row => <TransactionRow key={row.id} row={row} people={view.people} compact={!layout.desktop} onPress={() => open('detail', row)} />) : <Empty title="Nenhuma movimentação neste mês" text="Lance um valor ou importe um extrato." icon={Wallet} />}
  </View>;
  return <View style={{ gap: 17 }}>
    <View style={[l.between, { gap: 10, flexWrap: 'wrap', marginBottom: 3 }]}>
      <T size={layout.narrow ? 30 : 37} font="display" style={{ letterSpacing: -1.65 }}>Visão geral</T>
      <View style={[l.row, { gap: 8 }]}>
        <View style={l.row}>{members.map((person, index) => <View key={person.id} style={{ marginLeft: index ? -5 : 0 }}><Avatar name={person.name} index={index} size={25} bordered /></View>)}</View>
        <T color={C.muted} size={13} font="semibold">{names}</T>
      </View>
    </View>
    <View style={{ flexDirection: layout.twoColumns ? 'row' : 'column', alignItems: 'flex-start', gap: 16 }}>
      <View style={{ flex: layout.twoColumns ? 1.8 : undefined, width: layout.twoColumns ? undefined : '100%', minWidth: 0, gap: 16 }}>
        <View style={[l.card, { padding: layout.narrow ? 16 : 24 }]}>
          <Balance total={total} previous={previous} joint={joint} narrow={layout.narrow} motionKey={motionKey} />
          <StatCards total={total} bills={bills} narrow={layout.narrow} motionKey={motionKey} />
          <Chart entries={scopedMonth} previous={entries.filter(row => row.date.startsWith(previousMonth))} month={month} narrow={layout.narrow} motionKey={motionKey} />
        </View>
        {layout.twoColumns && transactions}
      </View>
      <View style={{ flex: layout.twoColumns ? 1 : undefined, width: layout.twoColumns ? undefined : '100%', minWidth: 0, gap: 16 }}>
        <GoalsOverview goals={goals} navigate={() => go('plans')} open={goal => open('goalDetail', goal)} />
        <View style={[l.card, cardPad, { gap: 8 }]}>
          <SectionTitle title="Próximas contas" action="Ver agenda" onAction={() => go('bills')} />
          {pendingBills.length ? pendingBills.slice(0, 3).map(bill => <BillRow key={bill.id} bill={bill} people={view.people} user={view.me.id} compact open={() => open('billDetail', bill)} />) : <Empty title="Nenhuma conta pendente" icon={CalendarDays} />}
        </View>
        <Insight limits={limits} total={total} goals={goals} open={() => go('assistant')} />
        {limits.length > 0 && <View style={[l.card, cardPad, { gap: 14 }]}><SectionTitle title="Limites do mês" action="Ajustar" onAction={() => go('plans')} />{limits.slice(0, 2).map(limit => <BudgetCard key={limit.id} limit={limit} total={total} />)}</View>}
        {joint && view.people.length > 1 && <View style={[l.card, cardPad, { gap: 12 }]}><SectionTitle title="Entradas por pessoa" />{view.people.map((person, index) => <View key={person.id} style={[l.row, { gap: 8 }]}><Avatar name={person.name} index={index} size={28} /><T style={l.flex} font="bold" size={13}>{person.name}</T><T font="bold" size={13}>{money(view.totalsByMonth[month]?.members[person.id]?.income)}</T></View>)}</View>}
      </View>
    </View>
    {!layout.twoColumns && transactions}
  </View>;
}
