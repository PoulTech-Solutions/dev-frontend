import { Ionicons } from "@expo/vector-icons";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SIDEBAR_BREAKPOINT } from "../../hooks/useAppLayout";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useKeyboardVisible } from "../../hooks/useKeyboardVisible";
import { useLanguage } from "../../utils/i18n";

const ENTER_MS = 260;
const EXIT_MS = 200;
/** Drag the sheet down this far (or flick it) to close it. */
const CLOSE_DISTANCE = 90;
const CLOSE_VELOCITY = 0.9;

/** Below this width, menus, pickers and forms open as bottom sheets instead of dialogs or dropdowns. */
export function useSheetLayout(): boolean {
  const { width } = useWindowDimensions();
  return width < SIDEBAR_BREAKPOINT;
}

// iOS can't present a modal while another one is still being dismissed, so a sheet that opens
// right after another closes (cart → payment, one picker → the next) waits for it to finish.
let busyUntil = 0;

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => {
        if (alive) setReduce(value);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReduce);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return reduce;
}

export type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Shown in the sheet header next to the close button. */
  title?: string;
  subtitle?: string;
  /** Pinned below the content and above the keyboard: put the primary action here. */
  footer?: ReactNode;
  /**
   * false: the children fill the sheet edge to edge and bring their own header, padding and scrolling.
   * The drag handle floats over the top.
   */
  chrome?: boolean;
  /** Wrap the children in a ScrollView (chrome mode only). Turn off when the children scroll themselves. */
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  backgroundColor?: string;
  handleColor?: string;
  accessibilityLabel?: string;
};

/**
 * Sheet that slides up from the bottom edge. Respects the safe area, rises with the keyboard,
 * closes on backdrop tap, Android back, the close button, or a downward drag.
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  title,
  subtitle,
  footer,
  chrome = true,
  scroll = true,
  contentStyle,
  backgroundColor,
  handleColor,
  accessibilityLabel,
}: BottomSheetProps) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const keyboardVisible = useKeyboardVisible();
  const reduceMotion = useReduceMotion();
  const [mounted, setMounted] = useState(false);
  const [closePressed, setClosePressed] = useState(false);
  const slide = useRef(new Animated.Value(windowHeight)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const backdrop = useRef(new Animated.Value(0)).current;
  const visibleRef = useRef(visible);
  const onCloseRef = useRef(onClose);
  visibleRef.current = visible;
  onCloseRef.current = onClose;
  const sheetBg = backgroundColor ?? colors.card;

  useEffect(() => {
    if (visible) {
      const wait = busyUntil - Date.now();
      if (wait <= 0) {
        setMounted(true);
        return undefined;
      }
      const timer = setTimeout(() => setMounted(true), wait);
      return () => clearTimeout(timer);
    }
    if (!mounted) return undefined;
    const duration = reduceMotion ? 0 : EXIT_MS;
    busyUntil = Date.now() + duration + 80;
    Animated.parallel([
      Animated.timing(slide, {
        toValue: windowHeight,
        duration,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(backdrop, { toValue: 0, duration, useNativeDriver: true }),
    ]).start(() => {
      if (visibleRef.current) return;
      drag.setValue(0);
      setMounted(false);
    });
    return undefined;
    // Only react to open/close; the animated values are stable refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (!mounted || !visible) return;
    const duration = reduceMotion ? 0 : ENTER_MS;
    Animated.parallel([
      Animated.timing(slide, {
        toValue: 0,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(backdrop, { toValue: 1, duration, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, visible]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        // The handle/header owns its touches (the close button, deeper in the tree, still gets its taps first).
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => drag.setValue(Math.max(0, gesture.dy)),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > CLOSE_DISTANCE || gesture.vy > CLOSE_VELOCITY) {
            onCloseRef.current();
          } else {
            Animated.spring(drag, { toValue: 0, bounciness: 0, useNativeDriver: true }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(drag, { toValue: 0, bounciness: 0, useNativeDriver: true }).start();
        },
      }),
    [drag],
  );

  if (!mounted) return null;

  const handle = (
    <View style={{ alignItems: "center", paddingTop: 8, paddingBottom: 6 }}>
      <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: handleColor ?? colors.line }} />
    </View>
  );

  const body = chrome ? (
    <>
      <View {...pan.panHandlers}>
        {handle}
        {title ? (
          <View
            style={{
              minHeight: 52,
              flexDirection: "row",
              alignItems: "center",
              paddingLeft: 20,
              paddingRight: 10,
              paddingBottom: 6,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text accessibilityRole="header" numberOfLines={2} style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                {title}
              </Text>
              {subtitle ? (
                <Text numberOfLines={2} style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityLabel={t("Close")}
              accessibilityRole="button"
              android_ripple={{ color: colors.line, borderless: true, radius: 22 }}
              hitSlop={4}
              onPress={onClose}
              onPressIn={() => setClosePressed(true)}
              onPressOut={() => setClosePressed(false)}
              // A plain object: NativeWind's JSX wrapper drops function styles on Pressable.
              style={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 22,
                backgroundColor: closePressed && Platform.OS === "ios" ? colors.cardSoft : "transparent",
              }}
            >
              <Ionicons color={colors.ink} name="close" size={24} />
            </Pressable>
          </View>
        ) : null}
      </View>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          style={{ flexGrow: 0, flexShrink: 1 }}
          contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: title ? 4 : 0, paddingBottom: 16 }, contentStyle]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flexShrink: 1, paddingHorizontal: 20, paddingBottom: 16 }, contentStyle]}>{children}</View>
      )}
      {footer ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.line,
            backgroundColor: sheetBg,
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: 12,
          }}
        >
          {footer}
        </View>
      ) : null}
    </>
  ) : (
    <View style={[{ flexShrink: 1 }, contentStyle]}>
      {children}
      <View
        {...pan.panHandlers}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 22 }}
      >
        {handle}
      </View>
    </View>
  );

  return (
    <Modal
      animationType="none"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible
    >
      <View style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay, opacity: backdrop }]}>
          <Pressable accessibilityLabel={t("Close")} accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <KeyboardAvoidingView
          // From react-native-keyboard-controller: follows the keyboard inside the edge-to-edge modal on Android too.
          behavior="padding"
          pointerEvents="box-none"
          style={{ flex: 1, justifyContent: "flex-end", paddingTop: insets.top + 12 }}
        >
          <Animated.View
            accessibilityLabel={accessibilityLabel ?? title}
            accessibilityViewIsModal
            style={{
              flexShrink: 1,
              width: "100%",
              maxWidth: 640,
              alignSelf: "center",
              overflow: "hidden",
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              backgroundColor: sheetBg,
              paddingBottom: keyboardVisible ? 0 : insets.bottom,
              shadowColor: "#0F172A",
              shadowOpacity: 0.18,
              shadowRadius: 18,
              shadowOffset: { width: 0, height: -4 },
              elevation: 18,
              transform: [{ translateY: Animated.add(slide, drag) }],
            }}
          >
            {body}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
