import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const palettes = {
  light: {
    bg: '#e8eef6', surface: '#ffffff', ink: '#17243a', muted: '#4c5b70', faint: '#5f6e83',
    line: '#dce5f0', border: '#c5d2e4', input: '#f3f7fc', hover: '#eaf1f9', inset: '#e7eef8',
    accent: '#087e60', accentText: '#08624c', accentSoft: '#e5f6ee', accentHover: '#d6efe3', accentBorder: '#9ad3bf', cyan: '#126986',
    primary: '#172a45', onPrimary: '#ffffff', primaryHover: '#294568',
    progress: '#118360', progressTrack: '#dfe8f3', benchmark: '#66758a', positive: '#306f53',
    pink: '#a02181', pinkSoft: '#fde8f8', pinkFill: '#e73bb8',
    purple: '#5f547d', purpleSoft: '#efedf4', purpleFill: '#8a7aa9',
    avatar: '#f2e5df', avatarInk: '#88432d', lavenderAvatar: '#eae8ee', lavenderInk: '#655774',
    dialogOverlay: 'rgba(20,35,57,.38)', shadow: '#20385b29',
    cardShadow: '0 1px 2px #2340640d, 0 6px 18px #23406412',
    dock: { surface: '#ffffff', edge: '#e0e5ee', muted: '#5a6474', active: '#194ab6', highlight: '#e7efff', action: '#215edc' },
    risk: { green: ['#087654', '#e5f7eb', '#78b99e'], yellow: ['#8a580b', '#fff3d7', '#d7b66e'], red: ['#a6293c', '#ffeaed', '#d98794'] },
  },
  dark: {
    bg: '#09090b', surface: '#131419', ink: '#f5f6fa', muted: '#aeb4c2', faint: '#969eaf',
    line: '#24262e', border: '#373d48', input: '#0d0e13', hover: '#1d2029', inset: '#191b23',
    accent: '#60f1bd', accentText: '#9df8d7', accentSoft: '#102a24', accentHover: '#173b32', accentBorder: '#29594c', cyan: '#7cdff8',
    primary: '#76f2c5', onPrimary: '#07170f', primaryHover: '#a1f9db',
    progress: '#55e6b8', progressTrack: '#292d38', benchmark: '#808797', positive: '#81e9bc',
    pink: '#ff68e1', pinkSoft: '#321a31', pinkFill: '#ff55d8',
    purple: '#c9b9e1', purpleSoft: '#2c2535', purpleFill: '#b0a1c8',
    avatar: '#17372e', avatarInk: '#a6f8db', lavenderAvatar: '#2a233c', lavenderInk: '#d9ccff',
    dialogOverlay: 'rgba(0,0,0,.72)', shadow: '#00000084',
    dock: { surface: '#17191f', edge: '#2a2e38', muted: '#a1a8b7', active: '#87b5ff', highlight: '#24344e', action: '#2665e5' },
    risk: { green: ['#75f3c0', '#102922', '#316653'], yellow: ['#ffcf68', '#2d2516', '#7b6236'], red: ['#ff5b73', '#32151e', '#a34453'] },
  },
};

const browser = Platform.OS === 'web';
const validMode = value => ['light', 'dark', 'system'].includes(value);
const preferenceKey = profile => `sem-aperto:aparencia:${profile}`;
const AppearanceContext = createContext({ colors: palettes.light, dark: false, reducedMotion: false });
export const AppearanceProvider = AppearanceContext.Provider;
export const useAppearance = () => useContext(AppearanceContext);

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => browser ? Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) : true);
  useEffect(() => {
    if (browser) {
      const query = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
      const listener = event => setReduced(event.matches);
      query?.addEventListener('change', listener);
      return () => query?.removeEventListener('change', listener);
    }
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => active && setReduced(value)).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; listener.remove(); };
  }, []);
  return reduced;
}

export function useAppearancePreference(profile) {
  const system = useColorScheme();
  const reducedMotion = useReducedMotion();
  const [preferences, setPreferences] = useState({});
  const account = preferenceKey(profile);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(account).then(value => {
      if (active && validMode(value)) setPreferences(previous => account in previous ? previous : { ...previous, [account]: value });
    }).catch(() => {});
    return () => { active = false; };
  }, [account]);
  const mode = preferences[account] || 'dark';
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const colors = palettes[dark ? 'dark' : 'light'];
  const appearance = useMemo(() => ({ colors, dark, reducedMotion }), [colors, dark, reducedMotion]);
  useEffect(() => {
    if (!browser) return;
    const root = document.documentElement;
    root.style.colorScheme = dark ? 'dark' : 'light';
    root.style.backgroundColor = colors.bg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.bg);
  }, [colors, dark]);
  function setMode(value) {
    if (!validMode(value)) return;
    setPreferences(previous => ({ ...previous, [account]: value }));
    AsyncStorage.setItem(account, value).catch(() => {});
  }
  return { appearance, mode, setMode };
}
