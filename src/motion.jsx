import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import { useAppearance } from './appearance.jsx';

const easeOut = Easing.bezier(.2, .7, .2, 1);

export function useReveal(key, { duration = 320, delay = 0, native = true, enabled = true } = {}) {
  const { reducedMotion } = useAppearance();
  const animate = enabled && !reducedMotion;
  const progress = useRef(new Animated.Value(animate ? 0 : 1)).current;
  useLayoutEffect(() => {
    if (!animate) {
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration, delay, easing: easeOut, useNativeDriver: native && Platform.OS !== 'web', isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [animate, delay, duration, key, native, progress]);
  return progress;
}

export function Enter({ children, motionKey, delay = 0, distance = 7, duration = 340, axis = 'y', style, ...props }) {
  const { reducedMotion } = useAppearance();
  const enabled = distance !== 0;
  const progress = useReveal(motionKey, { delay, duration, enabled });
  const translation = progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] });
  const opacity = progress.interpolate({ inputRange: [0, 1], outputRange: [axis === 'x' ? .67 : .28, 1] });
  const transform = axis === 'x' ? [{ translateX: translation }] : [{ translateY: translation }];
  return <Animated.View style={[style, enabled && !reducedMotion && { opacity, transform }]} {...props}>{children}</Animated.View>;
}

export function useAnimatedAmount(amount, context) {
  const { reducedMotion } = useAppearance();
  const meter = useRef(new Animated.Value(0)).current;
  const [frame, setFrame] = useState({ value: 0, context });
  const previousContext = useRef(context);
  useEffect(() => {
    if (previousContext.current !== context) {
      previousContext.current = context;
      meter.setValue(0);
    }
    if (reducedMotion) {
      meter.setValue(amount);
      setFrame({ value: amount, context });
      return undefined;
    }
    const listener = meter.addListener(({ value }) => setFrame({ value, context }));
    const animation = Animated.timing(meter, { toValue: amount, duration: 520, easing: easeOut, useNativeDriver: false, isInteraction: false });
    animation.start(({ finished }) => { if (finished) setFrame({ value: amount, context }); });
    return () => { animation.stop(); meter.removeListener(listener); };
  }, [amount, context, meter, reducedMotion]);
  return reducedMotion ? amount : frame.context === context ? frame.value : 0;
}

export function useAnimatedRatio(ratio) {
  const { reducedMotion } = useAppearance();
  const safe = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
  const progress = useRef(new Animated.Value(reducedMotion ? safe : 0)).current;
  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(safe);
      return undefined;
    }
    const animation = Animated.timing(progress, { toValue: safe, duration: 520, easing: easeOut, useNativeDriver: false, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [progress, reducedMotion, safe]);
  return { safe, fill: reducedMotion ? `${safe * 100}%` : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) };
}
