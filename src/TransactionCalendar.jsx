import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { CalendarDays } from 'lucide-react-native';
import { dayInMonth, makeTotals, money, today } from './finance.js';
import { Empty, T, TransactionRow, useUi } from './ui.jsx';

const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' });
const dayLabel = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const compactAmount = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const cents = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const asDate = date => new Date(`${date}T12:00:00Z`);

function calendarWeeks(month) {
  const offset = (asDate(`${month}-01`).getUTCDay() + 6) % 7;
  const last = Number(dayInMonth(month, 31).slice(-2));
  return Array.from({ length: Math.ceil((offset + last) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday - offset + 1;
      return day < 1 || day > last ? null : `${month}-${String(day).padStart(2, '0')}`;
    }));
}

function CalendarDay({ date, totals, selected, current, pick, amountSize }) {
  const { C } = useUi();
  if (!date) return <View style={styles.slot} />;
  const income = totals?.income || 0;
  const expense = totals?.expenses || 0;
  const label = [fullDate.format(asDate(date)), current && 'hoje', income > 0 && `${money(income)} em entradas`, expense > 0 && `${money(expense)} em saídas`, !totals && 'sem movimentações'].filter(Boolean).join(', ');
  const amount = value => (value < 1 ? cents : compactAmount).format(value);
  return <View style={styles.slot}>
    <Pressable testID={`calendar-day-${date}`} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} aria-pressed={Platform.OS === 'web' ? selected : undefined} onPress={() => pick(date)} style={({ hovered, pressed }) => [styles.day, {
      borderColor: current || selected ? C.dock.active : 'transparent',
      backgroundColor: selected ? C.dock.highlight : hovered || pressed ? C.hover : 'transparent',
    }]}>
      <T size={14} font={selected || current ? 'bold' : 'medium'} color={selected || current ? C.dock.active : C.ink} style={styles.dayNumber}>{Number(date.slice(-2))}</T>
      {!!income && <T size={amountSize} font="semibold" color={C.positive} style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>+{amount(income)}</T>}
      {!!expense && <T size={amountSize} font="semibold" color={C.risk.red[0]} style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>−{amount(expense)}</T>}
    </Pressable>
  </View>;
}

export default function TransactionCalendar({ rows, month, selectedDate, selectDate, people, narrow, wide, open }) {
  const { C, l } = useUi();
  const { width } = useWindowDimensions();
  const byDate = useMemo(() => {
    const buckets = new Map();
    for (const row of rows) {
      const bucket = buckets.get(row.date) || [];
      bucket.push(row);
      buckets.set(row.date, bucket);
    }
    return new Map(Array.from(buckets, ([date, entries]) => [date, { entries, totals: makeTotals(entries) }]));
  }, [rows]);
  const currentDate = today();
  const selected = selectedDate?.startsWith(month) ? selectedDate : rows[0]?.date || (currentDate.startsWith(month) ? currentDate : `${month}-01`);
  const detail = byDate.get(selected);
  const balance = detail?.totals.balance || 0;

  return <View style={{ gap: 14, flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-start' : 'stretch' }}>
    <View testID="transactions-calendar" style={[l.card, styles.grid, wide && l.flex]}>
      <View style={[styles.week, { borderBottomColor: C.line, borderBottomWidth: 1, paddingBottom: 7 }]}>{weekdays.map(day => <T key={day} color={C.muted} size={11} font="semibold" style={styles.weekday}>{day}</T>)}</View>
      {calendarWeeks(month).map((week, index) => <View key={index} style={styles.week}>
        {week.map((date, day) => <CalendarDay key={date || day} date={date} totals={byDate.get(date)?.totals} selected={date === selected} current={date === currentDate} pick={selectDate} amountSize={width < 360 ? 9 : 10} />)}
      </View>)}
    </View>
    <View testID="calendar-day-details" style={[l.card, { paddingHorizontal: narrow ? 12 : 17, paddingVertical: 10 }, wide && l.flex]}>
      <View accessibilityLiveRegion="polite" style={[l.between, { paddingBottom: 10, borderBottomWidth: 1, borderColor: C.line, gap: 8 }]}>
        <View style={[l.row, { gap: 7, flexShrink: 1 }]}><CalendarDays size={16} color={C.dock.active} /><T size={15} font="bold">{dayLabel.format(asDate(selected))}</T></View>
        {detail && <T size={14} font="bold" color={balance < 0 ? C.risk.red[0] : balance > 0 ? C.positive : C.ink} accessibilityLabel={`Saldo do dia, ${money(balance)}`}>{balance > 0 ? '+' : ''}{money(balance)}</T>}
      </View>
      {detail ? detail.entries.map(row => <TransactionRow key={row.id} row={row} people={people} compact={narrow} showCompactOwner onPress={() => open('detail', row)} />) : <Empty icon={CalendarDays} title="Sem movimentações neste dia" />}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  grid: { paddingHorizontal: 6, paddingTop: 9, paddingBottom: 5, gap: 3 },
  week: { flexDirection: 'row', gap: 2 },
  weekday: { flex: 1, minWidth: 0, textAlign: 'center' },
  slot: { flex: 1, minWidth: 0, alignItems: 'center', minHeight: 53 },
  day: { width: '100%', maxWidth: 88, flex: 1, alignItems: 'center', paddingTop: 4, paddingBottom: 4, borderRadius: 12, borderWidth: 1 },
  dayNumber: { lineHeight: 17, fontVariant: ['tabular-nums'] },
  amount: { maxWidth: '100%', lineHeight: 12, fontVariant: ['tabular-nums'] },
});
