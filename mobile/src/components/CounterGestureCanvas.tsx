import React, { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Polyline } from 'react-native-svg';
import { AppTheme } from '../theme/themes';
import { ResetGestureMode } from '../types/models';
import {
  detectHorizontalSwipe,
  DrawnStroke,
  GesturePoint,
  recognizeResetGesture,
} from '../utils/gestureRecognizer';

export interface CounterGestureCanvasProps {
  children: React.ReactNode;
  theme: AppTheme;
  resetGestureMode: ResetGestureMode;
  disabled?: boolean;
  onTap: () => void;
  onSwipeNext: () => void;
  onSwipePrev: () => void;
  onResetGesture: (gesture: 'circle' | 'cross') => void;
  onPressStateChange?: (pressed: boolean) => void;
}

const CROSS_STROKE_WINDOW_MS = 950;

/**
 * Captures tap (increment), horizontal swipe (next/prev activeQueue counter),
 * and drawn Circle (◯) / Cross (✕) reset gestures over the counter dial.
 */
export function CounterGestureCanvas({
  children,
  theme,
  resetGestureMode,
  disabled = false,
  onTap,
  onSwipeNext,
  onSwipePrev,
  onResetGesture,
  onPressStateChange,
}: CounterGestureCanvasProps): React.JSX.Element {
  const [livePoints, setLivePoints] = useState<GesturePoint[]>([]);
  const [previousStroke, setPreviousStroke] = useState<DrawnStroke | null>(
    null
  );

  const activeStrokeRef = useRef<GesturePoint[]>([]);
  const prevStrokeRef = useRef<{ stroke: DrawnStroke; endedAt: number } | null>(
    null
  );
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPreviewSoon = useCallback((delayMs: number) => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
    }
    clearTimerRef.current = setTimeout(() => {
      setLivePoints([]);
      setPreviousStroke(null);
      prevStrokeRef.current = null;
    }, delayMs);
  }, []);

  const handlePanBegin = useCallback(
    (x: number, y: number) => {
      if (clearTimerRef.current) {
        clearTimeout(clearTimerRef.current);
      }
      const startPt = { x, y };
      activeStrokeRef.current = [startPt];
      setLivePoints([startPt]);
    },
    []
  );

  const handlePanUpdate = useCallback((x: number, y: number) => {
    const stroke = activeStrokeRef.current;
    const last = stroke[stroke.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) >= 4) {
      stroke.push({ x, y });
      setLivePoints([...stroke]);
    }
  }, []);

  const handlePanEnd = useCallback(() => {
    const stroke = activeStrokeRef.current.slice();
    activeStrokeRef.current = [];

    if (disabled || stroke.length < 3) {
      setLivePoints([]);
      return;
    }

    const now = Date.now();
    const recentPrev =
      prevStrokeRef.current &&
      now - prevStrokeRef.current.endedAt <= CROSS_STROKE_WINDOW_MS
        ? prevStrokeRef.current.stroke
        : null;

    const strokesToEvaluate: DrawnStroke[] = recentPrev
      ? [recentPrev, stroke]
      : [stroke];

    // 1. Check Circle / Cross reset gesture first
    const recognizedReset = recognizeResetGesture(
      strokesToEvaluate,
      resetGestureMode
    );
    if (recognizedReset) {
      prevStrokeRef.current = null;
      setPreviousStroke(null);
      onResetGesture(recognizedReset);
      clearPreviewSoon(180);
      return;
    }

    // 2. Check clean horizontal swipe for Next / Previous Dhikr in activeQueue
    const swipe = detectHorizontalSwipe(stroke);
    if (swipe === 'left') {
      prevStrokeRef.current = null;
      setPreviousStroke(null);
      setLivePoints([]);
      onSwipeNext();
      return;
    }
    if (swipe === 'right') {
      prevStrokeRef.current = null;
      setPreviousStroke(null);
      setLivePoints([]);
      onSwipePrev();
      return;
    }

    // 3. Keep first diagonal stroke briefly if Cross gesture is enabled
    if (resetGestureMode === 'both' || resetGestureMode === 'cross') {
      prevStrokeRef.current = { stroke, endedAt: now };
      setPreviousStroke(stroke);
      setLivePoints([]);
      clearPreviewSoon(CROSS_STROKE_WINDOW_MS);
    } else {
      setLivePoints([]);
    }
  }, [
    clearPreviewSoon,
    disabled,
    onResetGesture,
    onSwipeNext,
    onSwipePrev,
    resetGestureMode,
  ]);

  const composedGesture = useMemo(() => {
    const tapGesture = Gesture.Tap()
      .runOnJS(true)
      .maxDistance(16)
      .onBegin(() => {
        if (!disabled) onPressStateChange?.(true);
      })
      .onEnd((_e, success) => {
        onPressStateChange?.(false);
        if (success && !disabled) {
          onTap();
        }
      })
      .onFinalize(() => {
        onPressStateChange?.(false);
      });

    const panGesture = Gesture.Pan()
      .runOnJS(true)
      .minDistance(14)
      .onBegin((e) => {
        if (!disabled) {
          handlePanBegin(e.x, e.y);
        }
      })
      .onUpdate((e) => {
        if (!disabled) {
          handlePanUpdate(e.x, e.y);
        }
      })
      .onEnd(() => {
        handlePanEnd();
      })
      .onFinalize(() => {
        onPressStateChange?.(false);
      });

    return Gesture.Exclusive(panGesture, tapGesture);
  }, [
    disabled,
    handlePanBegin,
    handlePanEnd,
    handlePanUpdate,
    onPressStateChange,
    onTap,
  ]);

  const toPolylinePoints = (pts: DrawnStroke | null): string =>
    pts ? pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') : '';

  const showTrail = livePoints.length > 1 || (previousStroke && previousStroke.length > 1);

  return (
    <GestureDetector gesture={composedGesture}>
      <View style={styles.canvas}>
        {children}

        {showTrail && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%">
              {previousStroke && previousStroke.length > 1 && (
                <Polyline
                  points={toPolylinePoints(previousStroke)}
                  fill="none"
                  stroke={theme.accent}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={theme.isStealth ? 0.25 : 0.45}
                />
              )}
              {livePoints.length > 1 && (
                <Polyline
                  points={toPolylinePoints(livePoints)}
                  fill="none"
                  stroke={theme.accent}
                  strokeWidth={3.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={theme.isStealth ? 0.35 : 0.8}
                />
              )}
            </Svg>
          </View>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  canvas: {
    width: 268,
    height: 268,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
