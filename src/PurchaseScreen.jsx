import React, { useMemo, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { ArrowUpRight, ChevronDown, ChevronRight, CircleAlert, CircleCheck, CircleHelp, ShieldAlert, Sparkles } from 'lucide-react-native';
import { amountFrom, money, monthLabel } from './finance.js';
import { MAX_INSTALLMENTS, MAX_PURCHASE, purchaseLabels, purchaseSummary, simulatePurchase } from './purchase.js';
import { Enter } from './motion.jsx';
import { Badge, Button, F, Progress, T, Tile, useUi } from './ui.jsx';

const icons = { green: CircleCheck, yellow: CircleAlert, red: ShieldAlert, insufficient: CircleHelp, invalid: CircleHelp };
const riskSteps = [['green', 'Com folga'], ['yellow', 'No limite'], ['red', 'Estoura']];
const valueSliderMin = 100;
const valueSliderDefaultMax = 6000;
const amountFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Range({ label, valueText, min, max, value, step, change, color }) {
  const { C, dark } = useUi();
  if (Platform.OS === 'web') {
    const filled = (value - min) / (max - min) * 100;
    return <input className="sa-range" aria-label={label} aria-valuetext={valueText} type="range" min={min} max={max} step={step} value={value} onChange={event => change(Number(event.currentTarget.value))} style={{ '--sa-thumb': color, '--sa-thumb-ring': C.surface, '--sa-thumb-glow': dark ? `${color}46` : `${color}26`, '--sa-range-track': `linear-gradient(to right, ${color} ${filled}%, ${C.progressTrack} ${filled}%)`, '--sa-focus': C.accent }} />;
  }
  return <Slider accessibilityLabel={label} accessibilityValue={{ min, max, now: value, text: valueText }} minimumValue={min} maximumValue={max} value={value} step={step} onValueChange={change} minimumTrackTintColor={color} maximumTrackTintColor={C.progressTrack} thumbTintColor={color} tapToSeek style={{ width: '100%', height: 40 }}/>;
}

function ticks(max) {
  return [money(valueSliderMin), money(Math.round(max / 2)), money(max)].map(label => label.replace(',00', ''));
}

function PurchaseControls({ raw, changeAmount, amount, count, setCount, result }) {
  const { C, l, dark } = useUi();
  const available = result.rows.length ? Math.max(0, Math.min(...result.rows.slice(0, count).map(row => row.before))) * count : 0;
  const scenarioMax = Math.ceil((available + Math.max(100, available * .1)) / 1000) * 1000;
  const enteredMax = Number.isFinite(amount) ? Math.ceil(amount / 1000) * 1000 : 0;
  const max = Math.min(MAX_PURCHASE, Math.max(valueSliderDefaultMax, scenarioMax, enteredMax));
  const thumb = Math.min(max, Math.max(valueSliderMin, Number.isFinite(amount) ? amount : valueSliderMin));
  return <View style={[l.card, { padding: 20, gap: 14 }]}>
    <View style={[l.between, { gap: 7 }]}>
      <T font="bold">Valor da compra</T>
      <View style={[l.row, { borderRadius: 9, borderWidth: 1, borderColor: C.accentBorder, backgroundColor: C.input, paddingHorizontal: 9, minHeight: 36, gap: 4 }]}>
        <T size={12} color={C.accentText} font="bold">R$</T>
        <TextInput accessibilityLabel="Valor da compra (R$)" value={raw} onChangeText={changeAmount} onBlur={() => { if (Number.isFinite(amount)) changeAmount(amountFormat.format(amount)); }} keyboardType="decimal-pad" keyboardAppearance={dark ? 'dark' : 'light'} inputMode="decimal" maxLength={17} placeholder="0,00" placeholderTextColor={C.faint} style={{ width: 96, color: C.accentText, fontFamily: F.bold, fontSize: 15, textAlign: 'right', paddingVertical: 7 }} />
      </View>
    </View>
    <View><Range label="Ajustar valor da compra" valueText={money(thumb)} min={valueSliderMin} max={max} value={thumb} step={50} color={C.accent} change={value => changeAmount(amountFormat.format(value))} />
      <View style={l.between}>{ticks(max).map(tick => <T key={tick} color={C.faint} size={11}>{tick}</T>)}</View>
    </View>
    <T color={C.muted} size={12}>Use o valor total, incluindo juros se houver.</T>
    <View style={l.divider} />
    <View style={l.between}><T font="bold">Parcelamento</T><T font="display" size={16} color={C.cyan}>{count === 1 ? 'À vista' : `${count} parcelas`}</T></View>
    <View><Range label="Quantidade de parcelas" valueText={`${count} ${count === 1 ? 'parcela' : 'parcelas'}`} min={1} max={MAX_INSTALLMENTS} value={count} step={1} change={setCount} color={C.cyan} />
      <View style={l.between}>{[[1, 'À vista'], [6, '6x'], [MAX_INSTALLMENTS, `${MAX_INSTALLMENTS}x`]].map(([value, label]) => <Pressable key={value} onPress={() => setCount(value)} accessibilityRole="button" accessibilityState={{ selected: count === value }} hitSlop={8}><T color={count === value ? C.cyan : C.faint} font={count === value ? 'bold' : 'medium'} size={11}>{label}</T></Pressable>)}</View>
    </View>
  </View>;
}

function Result({ result, count }) {
  const { C, l, dark } = useUi();
  const tone = C.risk[result.status];
  const [foreground, tint, border] = tone || [C.muted, C.inset, C.line];
  const StatusIcon = icons[result.status];
  return <View testID="purchase-result" style={[l.card, { padding: 21, borderRadius: 21, borderColor: border, gap: 16, boxShadow: dark && tone ? `0 0 30px ${foreground}17` : undefined }]}>
    <View style={[l.between, { flexWrap: 'wrap', gap: 8 }]}>
      <Enter motionKey={result.status} duration={220} distance={3} accessibilityLiveRegion="polite"><Badge color={foreground} background={tint} icon={StatusIcon}>{purchaseLabels[result.status]}</Badge></Enter>
      {tone && <T color={foreground} font="bold" size={12}>{result.status === 'red' ? 'Saldo negativo' : `Folga: ${result.percent}%`}</T>}
    </View>
    {result.firstPayment !== undefined && <View style={{ gap: 4 }}><T color={C.muted} size={12} font="semibold">{count > 1 ? 'Parcela estimada' : 'Pagamento à vista'}</T><T size={31} font="display" style={{ letterSpacing: -1.05, fontVariant: ['tabular-nums'] }}>{count > 1 ? `${count}x de ` : ''}{money(result.firstPayment)}</T></View>}
    <T color={C.muted} size={14} style={{ lineHeight: 21 }}>{purchaseSummary(result)}</T>
    <View testID="purchase-risk-scale" style={[l.row, { gap: 8 }]}>
      {riskSteps.map(([level, label]) => {
        const [color, , borderColor] = C.risk[level];
        const active = result.status === level;
        return <View key={level} style={[l.flex, { gap: 5 }]}>
          <View style={{ height: 3, borderRadius: 3, backgroundColor: active ? color : borderColor }} />
          <T size={11} font={active ? 'bold' : 'medium'} color={active ? color : C.muted}>{label}</T>
        </View>;
      })}
    </View>
  </View>;
}

function Projection({ result, wide }) {
  const { C, l } = useUi();
  const [all, setAll] = useState(false);
  const [details, setDetails] = useState(false);
  if (!result.rows.length) return null;
  const months = result.rows.slice(0, all ? result.rows.length : 3);
  const scale = Math.max(1, ...result.rows.map(row => row.before));
  const tightest = result.tightest;
  return <View style={[l.card, { padding: 20, gap: 15 }]}>
    <View style={[l.between, { gap: 6, flexWrap: 'wrap' }]}>
      <T size={18} font="display" style={{ letterSpacing: -.4 }}>Projeção dos próximos meses</T>
      {result.rows.length > 3 && <Button kind="ghost" small title={all ? 'Ver 3 meses' : 'Ver todos os meses'} trailing={ChevronDown} onPress={() => setAll(value => !value)} />}
    </View>
    <View style={{ flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', gap: 9 }}>
      {months.map(row => {
        const color = row.after < 0 ? C.risk.red[0] : row.month === tightest.month && result.status !== 'green' ? C.risk[result.status][0] : C.progress;
        return <View key={row.month} style={[wide && { flexBasis: '31.6%' }, { borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.input, padding: 12, gap: 7 }]}>
          <View style={[l.between, { gap: 6 }]}><T font="bold" size={12}>{monthLabel(row.month)}</T>{!wide && row.payment > 0 && <T color={C.muted} size={11}>−{money(row.payment)}</T>}</View>
          <T font="display" size={19} color={color}>{money(row.after)}</T>
          <Progress ratio={Math.max(0, row.after) / scale} color={color} height={4} label={`Folga de ${monthLabel(row.month)}`} />
          {wide && row.payment > 0 && <T color={C.muted} size={11}>−{money(row.payment)} da compra</T>}
        </View>;
      })}
    </View>
    <View><T color={C.muted} size={12}>{result.source === 'current' ? 'Base da projeção: mês atual em andamento.' : `Base da projeção: ${result.samples} ${result.samples === 1 ? 'mês encerrado' : 'meses encerrados'} com movimentações.`}</T>
      <Pressable accessibilityRole="button" onPress={() => setDetails(value => !value)} accessibilityState={{ expanded: details }} style={[l.row, { gap: 5, paddingVertical: 8, alignSelf: 'flex-start' }]}><T size={12} font="bold" color={C.accentText}>{details ? 'Ocultar cálculo' : 'Como foi calculado'}</T>{details ? <ChevronDown color={C.accent} size={14} /> : <ChevronRight color={C.accent} size={14} />}</Pressable>
    </View>
    {details && <View style={{ gap: 6 }}>
      <T size={13} font="bold">{monthLabel(tightest.month)}</T>
      <T size={12} color={C.muted}>Renda estimada {money(tightest.income)} · despesas previstas {money(tightest.expenses)}</T>
      <T size={12} color={C.muted}>As despesas incluem {money(tightest.accounts)} de contas e {money(tightest.priorInstallments)} de parcelas identificadas. Os aportes previstos às metas somam {money(tightest.savings)}.</T>
      <T size={12} color={C.muted}>Verde quando restam pelo menos 85% da folga em cada mês com pagamento. Amarelo quando a compra cabe, mas deixa menos folga. Vermelho quando falta dinheiro em algum mês com pagamento.</T>
    </View>}
  </View>;
}

function assistantSuggestion(result, amount, count) {
  const payment = money(result.comfortablePayment);
  if (result.status === 'green') return `O cenário mantém os aportes das metas. Compare o custo total de ${money(amount)} com outras formas de pagamento antes de decidir.`;
  if (result.comfortablePayment <= 0) return 'Revise os compromissos e os aportes do mês mais apertado antes de adicionar uma nova parcela.';
  const target = money(Math.floor(result.comfortablePayment * count));
  return `Com ${count === 1 ? 'pagamento à vista' : `${count} parcelas`}, simule um valor total de até ${target} para manter a parcela em aproximadamente ${payment}. Compare o custo total ao mudar o prazo.`;
}

export default function PurchaseScreen({ view, scope, layout, requestAdvice, go }) {
  const { C, l } = useUi();
  const [raw, changeAmount] = useState('3.150,00');
  const [count, setCount] = useState(6);
  const [advice, setAdvice] = useState(null);
  const amount = /^\d{1,3}(?:\.\d{3})+$/.test(raw.trim()) ? Number(raw.replaceAll('.', '')) : amountFrom(raw);
  const result = useMemo(() => simulatePurchase(view, scope, amount, count), [view, scope, amount, count]);
  const adviceKey = `${view.me.id}:${scope}:${amount}:${count}:${result.tightest?.before}:${result.status}`;
  const shown = advice?.key === adviceKey && advice;
  async function explain() {
    const fallback = assistantSuggestion(result, amount, count);
    if (!requestAdvice) { setAdvice({ key: adviceKey, text: fallback }); return; }
    setAdvice({ key: adviceKey, busy: true });
    let text = fallback;
    try { text = (await requestAdvice({ amount, installments: count, expectedAfter: result.tightest.after })).text || text; } catch { /* Use the calculated suggestion when the model is offline. */ }
    setAdvice(current => current?.key === adviceKey ? { key: adviceKey, text } : current);
  }
  const controls = <PurchaseControls raw={raw} changeAmount={changeAmount} amount={amount} count={count} setCount={setCount} result={result} />;
  const action = result.rows.length ? <View style={[l.card, { padding: 16, gap: 10 }]}>
    <View style={[l.row, { gap: 9 }]}><Tile icon={Sparkles} color={C.accent} background={C.accentSoft} size={32} /><T style={l.flex} font="bold">{requestAdvice ? 'Análise da IA' : 'Análise do assistente'}</T><Button title={shown?.busy ? 'Analisando…' : 'Ver sugestão'} kind="secondary" small disabled={Boolean(shown?.busy)} onPress={explain} trailing={ArrowUpRight} /></View>
    {shown?.text && <Enter testID="purchase-advice" distance={4} accessibilityLiveRegion="polite"><T color={C.muted} size={13} style={{ lineHeight: 20 }}>{shown.text}</T></Enter>}
  </View> : result.status === 'insufficient' ? <Button title="Adicionar dados do orçamento" kind="secondary" trailing={ChevronRight} onPress={() => go('sources')} /> : null;

  return <View style={{ gap: 16 }}>
    <View style={{ gap: 5, marginBottom: 2 }}><T size={layout.narrow ? 30 : 37} font="display" style={{ letterSpacing: -1.45 }}>Posso comprar?</T><T size={13} color={C.muted}>{scope === 'joint' ? 'Simule o impacto no orçamento do casal.' : 'Simule o impacto no seu orçamento.'}</T></View>
    <View style={{ flexDirection: layout.twoColumns ? 'row' : 'column', alignItems: 'flex-start', gap: 16 }}>
      <View style={{ flex: layout.twoColumns ? 1.45 : undefined, width: layout.twoColumns ? undefined : '100%', minWidth: 0, gap: 15 }}>
        <Result result={result} count={count} />
        {!layout.twoColumns && controls}
        <Projection result={result} wide={!layout.narrow} />
        {!layout.twoColumns && action}
      </View>
      {layout.twoColumns && <View style={{ flex: 1, minWidth: 0, gap: 15 }}>{controls}{action}</View>}
    </View>
  </View>;
}
