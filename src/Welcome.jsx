import React from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { ArrowRight, ArrowUpRight, CalendarDays, ShoppingBag } from 'lucide-react-native';
import { Brand, Button, T, Tile, useUi } from './ui.jsx';
import { Enter } from './motion.jsx';

function LightBackdrop({ sideBySide }) {
  const { C } = useUi();
  return <View testID="welcome-light-backdrop" pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient id="welcomeLightBase" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#f1f6fd" />
          <Stop offset="1" stopColor={C.bg} />
        </LinearGradient>
        <RadialGradient id="welcomeLightDepth" cx={sideBySide ? '78%' : '86%'} cy={sideBySide ? '42%' : '52%'} rx={sideBySide ? '65%' : '95%'} ry="55%">
          <Stop offset="0" stopColor="#b3c9ea" stopOpacity=".62" />
          <Stop offset="1" stopColor="#b3c9ea" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#welcomeLightBase)" />
      <Rect width="100%" height="100%" fill="url(#welcomeLightDepth)" />
    </Svg>
  </View>;
}

function FeatureCard() {
  const { C, l, dark } = useUi();
  return <View style={{ borderRadius: 23, borderWidth: 1, borderColor: dark ? C.accentBorder : C.border, backgroundColor: C.surface, padding: 17, gap: 15, boxShadow: dark ? '0 0 36px #55ffc317' : '0 18px 42px #243e6433, 0 3px 12px #243e641f' }}>
    <View style={[l.row, { gap: 11 }]}>
      <Tile icon={CalendarDays} size={36} />
      <View style={l.flex}><T font="bold">Contas da casa em dia</T><T color={C.muted} size={12}>Organize vencimentos e responsáveis.</T></View>
    </View>
    <View style={l.divider} />
    <View style={[l.row, { gap: 11 }]}>
      <Tile icon={ShoppingBag} size={36} />
      <View style={l.flex}><T font="bold">Posso comprar?</T><T color={C.muted} size={12}>Veja como uma compra cabe no seu orçamento.</T></View>
    </View>
  </View>;
}

export default function Welcome({ layout, openLogin, openRegister }) {
  const { C, l, dark } = useUi();
  const sideBySide = layout.twoColumns;
  const inset = layout.narrow ? 21 : 40;
  const titleStyle = { letterSpacing: layout.narrow ? -2 : -3.7, lineHeight: layout.narrow ? 50 : 72 };
  const titleSize = layout.narrow ? 43 : 68;
  return <View style={{ flex: 1 }}>
    {!dark && <LightBackdrop sideBySide={sideBySide} />}
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: inset, paddingTop: layout.narrow ? 22 : 37, paddingBottom: 32, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 1180, gap: layout.narrow ? 36 : 70 }}>
        <View style={[l.between, { gap: 10 }]}><Brand size={42} /><Button title="Entrar" kind="secondary" small trailing={ArrowUpRight} onPress={openLogin} /></View>
        <View style={{ flexDirection: sideBySide ? 'row' : 'column', alignItems: sideBySide ? 'center' : 'stretch', gap: sideBySide ? 64 : 28, paddingTop: sideBySide ? 28 : 0 }}>
          <Enter duration={390} distance={10} style={{ flex: sideBySide ? 1.04 : undefined, minWidth: 0, gap: 19 }}>
            <View>
              <T accessibilityRole="header" size={titleSize} font="display" style={titleStyle}>Planejem juntos,<T size={titleSize} font="display" color={C.accent} style={titleStyle}>{'\nsem aperto.'}</T></T>
            </View>
            <T size={layout.narrow ? 15 : 17} color={C.muted} style={{ maxWidth: 420, lineHeight: 24 }}>Organize as contas da casa, acompanhe as metas e veja se a próxima compra cabe no orçamento.</T>
            <View style={[l.wrap, { gap: 8, rowGap: 10, marginTop: 4 }]}><Button title="Criar conta" trailing={ArrowRight} onPress={openRegister} /></View>
          </Enter>
          <Enter duration={480} delay={70} distance={12} style={{ flex: sideBySide ? .92 : undefined, minWidth: 0 }}>
            <View testID="welcome-photo-frame" style={{ borderRadius: 24, backgroundColor: C.inset, boxShadow: dark ? undefined : '0 14px 36px #243e6430' }}>
              <Image
                source={require('../assets/casal-planejando.jpg')}
                accessibilityRole="image"
                accessibilityLabel="Casal planejando as finanças com um celular à mão"
                resizeMode="cover"
                style={{ width: '100%', height: layout.narrow ? (dark ? 208 : 220) : 317, borderRadius: 24 }}
              />
            </View>
            <View style={{ marginTop: layout.narrow ? (dark ? -22 : -32) : (dark ? -37 : -46), marginHorizontal: layout.narrow ? (dark ? 5 : 9) : 19 }}>
              <FeatureCard />
            </View>
          </Enter>
        </View>
      </View>
    </ScrollView>
  </View>;
}
