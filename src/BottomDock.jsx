import React, { useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { ChartPie, House, MessageCircleMore, Plus, ShoppingBag } from 'lucide-react-native';
import { T, useUi } from './ui.jsx';

const items = [
  { key: 'home', label: 'Início', title: 'Visão geral', Icon: House },
  { key: 'transactions', label: 'Gastos', title: 'Movimentações', Icon: ChartPie },
  { key: 'add', title: 'Novo lançamento', Icon: Plus },
  { key: 'purchase', label: 'Comprar', title: 'Posso comprar?', Icon: ShoppingBag },
  { key: 'assistant', label: 'Assistente', title: 'Assistente', Icon: MessageCircleMore },
];

const native = Platform.OS !== 'web';
const spring = { stiffness: 330, damping: 28, mass: .8, useNativeDriver: native, isInteraction: false };

function DockItem({ item, selected, onPress }) {
  const { C, reducedMotion } = useUi();
  const press = useRef(new Animated.Value(1)).current;
  const lift = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const { Icon, label, title } = item;
  const action = !label;

  useLayoutEffect(() => {
    const target = selected ? 1 : 0;
    if (reducedMotion) {
      lift.setValue(target);
      press.setValue(1);
      return undefined;
    }
    const animation = Animated.spring(lift, { ...spring, toValue: target });
    animation.start();
    return () => animation.stop();
  }, [lift, press, reducedMotion, selected]);

  function respond(scale) {
    if (!reducedMotion) Animated.spring(press, { ...spring, toValue: scale }).start();
  }

  const glyph = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5] });
  const color = selected ? C.dock.active : C.dock.muted;
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={title}
    accessibilityState={action ? undefined : { selected }}
    aria-current={!native && selected ? 'page' : undefined}
    testID={`dock-${item.key}`}
    onPress={onPress}
    onPressIn={() => respond(action ? .9 : .93)}
    onPressOut={() => respond(1)}
    style={styles.item}
  >
    <Animated.View style={[styles.stack, !reducedMotion && { transform: [{ scale: press }] }]}>
      {action ? <View style={[styles.action, { backgroundColor: C.dock.action }]}>
        <Plus size={21} color="#ffffff" strokeWidth={2.25} />
      </View> : <>
        <Animated.View style={[styles.glyph, !reducedMotion && { transform: [{ translateY: glyph }] }]}>
          <Icon size={20} color={color} strokeWidth={selected ? 2.15 : 1.65} />
        </Animated.View>
        <T size={11} font={selected ? 'bold' : 'medium'} color={color} style={styles.label} numberOfLines={1}>{label}</T>
      </>}
    </Animated.View>
  </Pressable>;
}

export default function BottomDock({ page, go, add }) {
  const { C, reducedMotion } = useUi();
  const [width, setWidth] = useState(0);
  const index = items.findIndex(item => item.key === page);
  const position = useRef(new Animated.Value(Math.max(0, index))).current;
  const visibility = useRef(new Animated.Value(index < 0 ? 0 : 1)).current;
  const slot = width / items.length;

  useLayoutEffect(() => {
    const visible = index >= 0 ? 1 : 0;
    if (reducedMotion) {
      if (visible) position.setValue(index);
      visibility.setValue(visible);
      return undefined;
    }
    const fade = Animated.timing(visibility, { toValue: visible, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: native, isInteraction: false });
    const animation = visible ? Animated.parallel([fade, Animated.spring(position, { ...spring, toValue: index })]) : fade;
    animation.start();
    return () => animation.stop();
  }, [index, position, reducedMotion, visibility]);

  const offset = position.interpolate({ inputRange: [0, items.length - 1], outputRange: [0, slot * (items.length - 1)] });
  return <View testID="bottom-dock" accessibilityRole={native ? undefined : 'navigation'} accessibilityLabel="Menu inferior" style={[styles.shell, { backgroundColor: C.dock.surface, borderColor: C.dock.edge }]}>
    <View style={styles.row} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {slot >= indicatorWidth && <Animated.View pointerEvents="none" testID="dock-indicator" style={[styles.indicator, {
        left: (slot - indicatorWidth) / 2, backgroundColor: C.dock.highlight,
        opacity: reducedMotion ? (index < 0 ? 0 : 1) : visibility,
        transform: [{ translateX: reducedMotion ? Math.max(0, index) * slot : offset }],
      }]} />}
      {items.map(item => <DockItem key={item.key} item={item} selected={page === item.key} onPress={item.key === 'add' ? add : () => go(item.key)} />)}
    </View>
  </View>;
}

const indicatorWidth = 39;
const styles = StyleSheet.create({
  shell: { alignSelf: 'center', width: '96%', maxWidth: 480, marginTop: 3, marginBottom: 8, paddingHorizontal: 4, borderRadius: 18, borderWidth: 1 },
  row: { flexDirection: 'row', minHeight: 58, position: 'relative' },
  indicator: { position: 'absolute', top: 8, width: indicatorWidth, height: 26, borderRadius: 13 },
  item: { flex: 1, minWidth: 0, minHeight: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  stack: { alignItems: 'center', justifyContent: 'center', gap: 1, maxWidth: '100%' },
  glyph: { width: indicatorWidth, height: 26, alignItems: 'center', justifyContent: 'center' },
  label: { lineHeight: 14 },
  action: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
