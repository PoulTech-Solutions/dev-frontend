import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useLanguage } from "../../utils/i18n";
import { BottomSheet, useSheetLayout } from "./BottomSheet";

/** Form dialog: a bottom sheet on phones (keyboard-aware, footer pinned above it), a centred dialog on wider screens. */
export function FormModal({
  visible,
  title,
  onClose,
  children,
  footer,
  size = "default",
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Stays below the scroll area (actions, primary CTAs). */
  footer?: ReactNode;
  /** default: narrow and short; tall: narrow, nearly full height (calendars); large: wide and tall. */
  size?: "default" | "tall" | "large";
}) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const { height } = useWindowDimensions();
  const sheet = useSheetLayout();
  const large = size === "large";
  const tall = large || size === "tall";
  const maxWidth = large ? 760 : 460;
  const footerReserve = footer ? 88 : 0;
  const maxBodyHeight = Math.min(height * (tall ? 0.85 : 0.7), tall ? 720 : 420) - footerReserve;

  if (sheet) {
    return (
      <BottomSheet footer={footer} onClose={onClose} title={t(title)} visible={visible}>
        {children}
      </BottomSheet>
    );
  }

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <View style={{ flex: 1, justifyContent: "center", padding: 18, backgroundColor: colors.overlay }}>
        <Pressable accessibilityLabel={t("Close")} onPress={onClose} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />
        <View
          style={{
            width: "100%",
            maxWidth,
            alignSelf: "center",
            paddingTop: 12,
            paddingRight: 12,
          }}
        >
          <Pressable
            accessibilityLabel={t("Close")}
            onPress={onClose}
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              zIndex: 2,
              width: 36,
              height: 36,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.card,
              shadowColor: "#0F172A",
              shadowOpacity: 0.12,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            }}
          >
            <Ionicons color={colors.ink} name="close" size={20} />
          </Pressable>

          <View
            style={{
              borderRadius: 22,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.line,
              padding: large ? 20 : 18,
              paddingRight: large ? 24 : 22,
              maxHeight: height * 0.9,
            }}
          >
            <View style={{ marginBottom: 14, paddingRight: 18 }}>
              <Text
                style={{
                  color: colors.primary,
                  fontFamily: "Poppins_700Bold",
                  fontSize: large ? 20 : 18,
                  textTransform: "uppercase",
                  letterSpacing: 0.4,
                }}
              >
                {t(title)}
              </Text>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              persistentScrollbar={Platform.OS === "android"}
              showsVerticalScrollIndicator
              style={[
                { maxHeight: Math.max(180, maxBodyHeight) },
                Platform.OS === "web" ? ({ overflowY: "auto" } as object) : null,
              ]}
              contentContainerStyle={{ paddingBottom: 8, paddingRight: 4 }}
            >
              {children}
            </ScrollView>
            {footer ? (
              <View
                style={{
                  marginTop: 12,
                  paddingTop: 12,
                  borderTopWidth: 1,
                  borderTopColor: colors.line,
                }}
              >
                {footer}
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}
