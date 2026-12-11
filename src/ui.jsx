import React from 'react';
import { Animated, Image, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { ArrowUpRight, Banknote, CircleHelp, CreditCard, HeartPulse, House, ShoppingBag, ShoppingCart, Sparkles, Utensils, CarFront, X } from 'lucide-react-native';
import { categories, money } from './finance.js';
import { palettes, useAppearance } from './appearance.jsx';
import { useAnimatedAmount, useAnimatedRatio } from './motion.jsx';
export const F = { body: 'DMSans_400Regular', medium: 'DMSans_500Medium', semibold: 'DMSans_600SemiBold', bold: 'DMSans_700Bold', display: 'Manrope_800ExtraBold', title: 'Manrope_700Bold' };
const makeLayout = C => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  card: { borderRadius: 17, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, boxShadow: C.cardShadow },
  flex: { flex: 1, minWidth: 0 },
  divider: { height: 1, backgroundColor: C.line },
});
const layouts = { light: makeLayout(palettes.light), dark: makeLayout(palettes.dark) };
export function useUi(override) {
  const context = useAppearance();
  const { colors: C, dark, reducedMotion } = override || context;
  return { C, l: layouts[dark ? 'dark' : 'light'], dark, reducedMotion };
}
const visual = StyleSheet.create({
  baseButton: { borderRadius: 24, minHeight: 44, paddingHorizontal: 17, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' },
  iconButton: { width: 38, height: 38, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: 13, fontSize: 15, fontFamily: F.body },
  inputMultiline: { minHeight: 86, paddingTop: 10, textAlignVertical: 'top' },
});
export function T({ children, size = 14, font = 'body', color, style, ...rest }) {
  const { C } = useUi();
  return <Text {...rest} style={[{ fontFamily: F[font], fontSize: size, color: color ?? C.ink }, style]}>{children}</Text>;
}
export function AppMark({ size = 36 }) {
  const { dark } = useUi();
  return <Image
    source={require('../assets/marca-carteira-leve.png')}
    accessibilityRole="image"
    accessibilityLabel="Carteira sorridente do Sem Aperto"
    testID="brand-mark"
    resizeMode="contain"
    style={{ width: size, height: size, borderRadius: size * .26, backgroundColor: dark ? '#bfe5d2' : 'transparent' }}
  />;
}

export function Brand({ compact = false, size = 36 }) {
  const { l } = useUi();
  return <View style={[l.row, { gap: 10 }]}><AppMark size={size} />{!compact && <T size={20} font="display" style={{ letterSpacing: -.75 }}>Sem Aperto</T>}</View>;
}
export function Button({ title, icon: Icon, trailing: Trailing, kind = 'primary', onPress, style, disabled, small, ...rest }) {
  const { C, reducedMotion } = useUi();
  const themes = {
    primary: [C.primary, C.onPrimary, C.primaryHover, C.primary],
    secondary: ['transparent', C.ink, C.hover, C.border],
    soft: [C.inset, C.ink, C.hover, 'transparent'],
    ghost: ['transparent', C.ink, C.hover, 'transparent'],
  };
  const [background, color, hover, border] = themes[kind];
  return <Pressable {...rest} accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ pressed, hovered }) => [visual.baseButton, { backgroundColor: pressed || hovered ? hover : background, borderColor: border, borderWidth: 1, opacity: disabled ? .45 : (pressed ? .9 : 1) }, pressed && !reducedMotion && { transform: [{ scale: .97 }] }, small && { minHeight: 34, paddingHorizontal: 12 }, style]}>
    {!!Icon && <Icon size={small ? 15 : 17} color={color} strokeWidth={2} />}
    <T size={small ? 12 : 13} font="bold" color={color}>{title}</T>
    {!!Trailing && <Trailing size={15} color={color} />}
  </Pressable>;
}
export function IconButton({ icon: Icon, title, onPress, active, style, size = 19, alert = false, border = false, filled = false, disabled = false }) {
  const { C, reducedMotion } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={onPress} style={({ hovered, pressed }) => [visual.iconButton, { backgroundColor: filled ? (hovered || pressed ? C.primaryHover : C.primary) : (hovered || pressed || active ? C.hover : 'transparent'), borderWidth: border ? 1 : 0, borderColor: C.line, opacity: disabled ? .38 : 1 }, pressed && !reducedMotion && { transform: [{ scale: .94 }] }, style]}>
    <Icon size={size} color={filled ? C.onPrimary : active ? C.ink : C.muted} strokeWidth={filled ? 2.15 : 1.8} />
    {alert && <View style={{ position: 'absolute', top: 8, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: C.progress, borderColor: C.surface, borderWidth: 1 }} />}
  </Pressable>;
}
export function Badge({ children, color, background, icon: Icon }) {
  const { C, l } = useUi();
  color ??= C.ink;
  background ??= C.inset;
  return <View style={[l.row, { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: background, gap: 4 }]}>
    {!!Icon && <Icon size={12} color={color} strokeWidth={2.1} />}<T color={color} size={11} font="bold">{children}</T>
  </View>;
}
export function Tile({ icon: Icon, color, background, size = 40, radius = 11 }) {
  const { C } = useUi();
  return <View style={{ height: size, width: size, borderRadius: radius, backgroundColor: background ?? C.inset, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
    <Icon size={Math.round(size * .48)} color={color ?? C.ink} strokeWidth={1.8} />
  </View>;
}
export function Avatar({ name, index = 0, size = 32, bordered = false }) {
  const { C } = useUi();
  const styles = [[C.avatar, C.avatarInk], [C.lavenderAvatar, C.lavenderInk]];
  const [backgroundColor, color] = styles[Math.max(0, index) % 2];
  const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor, borderWidth: bordered ? 2 : 0, borderColor: C.surface }}><T size={size <= 29 ? 10 : 12} color={color} font="bold">{initials}</T></View>;
}
export function SectionTitle({ title, description, action, onAction }) {
  const { C, l } = useUi();
  return <View style={[l.between, { gap: 10 }]}>
    <View style={l.flex}><T size={18} font="display" style={{ letterSpacing: -.45 }}>{title}</T>{description && <T size={13} color={C.muted} style={{ marginTop: 4 }}>{description}</T>}</View>
    {action && <Pressable accessibilityRole="button" onPress={onAction} style={({ hovered }) => [l.row, { gap: 4, paddingVertical: 7, paddingHorizontal: 7, marginRight: -7, borderRadius: 16, backgroundColor: hovered ? C.hover : 'transparent' }]}><T size={12} font="bold" color={C.ink}>{action}</T><ArrowUpRight size={13} color={C.muted} /></Pressable>}
  </View>;
}
export function Empty({ title, text, icon = CircleHelp }) {
  const { C } = useUi();
  return <View style={{ paddingVertical: 29, paddingHorizontal: 13, alignItems: 'center', gap: 8 }}>
    <Tile icon={icon} size={39} /><T font="bold" style={{ textAlign: 'center' }}>{title}</T>{text && <T color={C.muted} size={13} style={{ textAlign: 'center', maxWidth: 340 }}>{text}</T>}
  </View>;
}
export function Field({ label, hint, multiline, ...rest }) {
  const { C, dark } = useUi();
  return <View style={{ gap: 6 }}><T font="bold" size={13}>{label}</T>
    <TextInput accessibilityLabel={label} multiline={multiline} placeholderTextColor={C.faint} keyboardAppearance={dark ? 'dark' : 'light'} style={[visual.input, { color: C.ink, backgroundColor: C.input, borderColor: C.border }, multiline && visual.inputMultiline]} {...rest} />
    {hint && <T color={C.muted} size={12}>{hint}</T>}
  </View>;
}
export function Toggle({ label, value, set, detail }) {
  const { C, l } = useUi();
  return <View style={[l.between, { gap: 10, paddingVertical: 3 }]}><View style={l.flex}><T font="bold" size={13}>{label}</T>{detail && <T size={12} color={C.muted} style={{ marginTop: 3 }}>{detail}</T>}</View><Switch accessibilityLabel={label} value={value} onValueChange={set} trackColor={{ false: C.border, true: C.primary }} thumbColor={value ? C.onPrimary : C.faint}/></View>;
}
export function Chips({ options, value, set, small }) {
  const { C, l } = useUi();
  return <View style={[l.wrap, { gap: 6 }]}>{options.map(option => {
    const label = typeof option === 'string' ? option : option.label;
    const key = typeof option === 'string' ? option : option.value;
    const active = key === value;
    return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => set(key)} style={({ hovered }) => ({ backgroundColor: active ? C.primary : hovered ? C.hover : 'transparent', borderColor: active ? C.primary : C.border, borderWidth: 1, paddingHorizontal: small ? 10 : 13, paddingVertical: small ? 6 : 8, borderRadius: 19 })}><T color={active ? C.onPrimary : C.muted} font={active ? 'bold' : 'semibold'} size={small ? 12 : 13}>{label}</T></Pressable>;
  })}</View>;
}
export function Progress({ ratio, color, background, height = 7, label }) {
  const { C } = useUi();
  const { safe, fill } = useAnimatedRatio(ratio);
  const percent = Math.round(safe * 100);
  return <View accessibilityRole="progressbar" accessibilityLabel={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} style={{ height, borderRadius: height, overflow: 'hidden', backgroundColor: background ?? C.progressTrack }}>
    <Animated.View style={{ width: fill, height, borderRadius: height, backgroundColor: color ?? C.progress }} />
  </View>;
}
export function MoneyText({ amount, motionKey, style, ...props }) {
  const display = useAnimatedAmount(amount, motionKey);
  return <T {...props} accessibilityLabel={money(amount)} style={[{ fontVariant: ['tabular-nums'] }, style]}>{money(display)}</T>;
}
export const categoryIcons = { Moradia: House, Mercado: ShoppingCart, Delivery: Utensils, Transporte: CarFront, Saúde: HeartPulse, Lazer: Sparkles, Compras: ShoppingBag, Renda: Banknote, Outros: CreditCard };
export function CategoryTile({ category, size = 38 }) {
  const { C } = useUi();
  return <Tile icon={categoryIcons[category] || CreditCard} color={categories[category] || C.accent} background={`${categories[category] || C.accent}20`} size={size}/>;
}
export function TransactionRow({ row, people, onPress, compact, showCompactOwner }) {
  const { C, l } = useUi();
  const ownerIndex = people.findIndex(person => person.id === row.owner);
  const owner = people[ownerIndex];
  const compactOwner = compact && showCompactOwner && people.length > 1 ? owner?.name : null;
  return <Pressable accessibilityRole="button" accessibilityLabel={[row.title, money(row.amount), compactOwner].filter(Boolean).join(', ')} onPress={onPress} style={({ hovered }) => [{ minHeight: compact ? 63 : 67, paddingHorizontal: 2, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: hovered ? C.hover : C.surface }, l.between, { gap: 10 }]}>
    <CategoryTile category={row.category} />
    <View style={[l.flex, { gap: 3 }]}><T font="bold" numberOfLines={1}>{row.title}</T><T size={12} color={C.muted} numberOfLines={1}>{row.category} · {compactOwner || `${row.date.slice(8)}/${row.date.slice(5, 7)}`}{row.installment ? ` · ${row.installment.current}/${row.installment.total}` : ''}</T></View>
    {!compact && people.length > 1 && owner && <View style={[l.row, { gap: 6, marginRight: 11 }]}><Avatar name={owner.name} index={ownerIndex} size={25} /><T size={12} color={C.muted}>{owner.name}</T></View>}
    <T font="bold" color={row.amount > 0 ? C.positive : C.ink} style={{ textAlign: 'right', fontVariant: ['tabular-nums'] }}>{row.amount > 0 ? '+' : '−'} {money(Math.abs(row.amount))}</T>
  </Pressable>;
}
export function Message({ text, error = false, dismiss }) {
  const { C, l } = useUi();
  if (!text) return null;
  return <View style={[l.between, { padding: 12, gap: 10, borderRadius: 10, backgroundColor: error ? C.pinkSoft : C.accentSoft }]}><T style={l.flex} font="semibold" size={13} color={error ? C.pink : C.accentText}>{text}</T>{dismiss && <IconButton icon={X} title="Dispensar mensagem" onPress={dismiss} style={{ width: 25, height: 25 }} />}</View>;
}
