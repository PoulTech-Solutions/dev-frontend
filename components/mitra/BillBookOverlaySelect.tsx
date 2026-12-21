import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View, type LayoutRectangle, type ViewInstance } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useLanguage } from "../../utils/i18n";
import { BottomSheet, useSheetLayout } from "../ui/BottomSheet";

type Option = { id: string; label: string };

/** Overlay farm/shed select — never expands inline. */
export function BillBookOverlaySelect({
  label,
  value,
  options,
  placeholder,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string | null;
  options: Option[];
  placeholder: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const triggerRef = useRef<ViewInstance>(null);
  const [open, setOpen] = useState(false);
  const [menuBox, setMenuBox] = useState<LayoutRectangle | null>(null);
  const selected = options.find((item) => item.id === value);
  const sheet = useSheetLayout();

  const openMenu = () => {
    if (disabled || options.length === 0) return;
    if (sheet) {
      setOpen(true);
      return;
    }
    triggerRef.current?.measureInWindow((x, y, width, height) => {
      setMenuBox({ x, y, width, height });
      setOpen(true);
    });
  };

  const closeMenu = () => {
    setOpen(false);
    setMenuBox(null);
  };

  const optionRows = (
    <>
      {options.map((option) => {
        const active = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              onChange(option.id);
              closeMenu();
            }}
            style={{
              minHeight: sheet ? 52 : 44,
              paddingHorizontal: 14,
              justifyContent: "center",
              backgroundColor: active ? "#EFF6FF" : colors.card,
              borderBottomWidth: 1,
              borderBottomColor: colors.line,
            }}
          >
            <Text
              style={{
                color: active ? "#1D4ED8" : colors.ink,
                fontFamily: active ? "Poppins_600SemiBold" : "Poppins_400Regular",
                fontSize: sheet ? 15 : 13,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </>
  );

  return (
    <View style={{ gap: 7 }}>
      <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{label}</Text>
      <View ref={triggerRef} collapsable={false}>
        <Pressable
          accessibilityLabel={label}
          accessibilityRole="button"
          accessibilityState={{ expanded: open, disabled }}
          disabled={disabled}
          onPress={() => (open ? closeMenu() : openMenu())}
          style={{
            minHeight: 50,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 14,
            backgroundColor: colors.cardSoft,
            paddingHorizontal: 14,
            flexDirection: "row",
            alignItems: "center",
            opacity: disabled ? 0.55 : 1,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: selected ? colors.ink : "#94A3B8",
              fontFamily: "Poppins_400Regular",
              fontSize: 13,
            }}
          >
            {selected?.label ?? placeholder}
          </Text>
          <Ionicons color={colors.muted} name={open ? "chevron-up" : "chevron-down"} size={16} />
        </Pressable>
      </View>
      {sheet ? (
        <BottomSheet onClose={closeMenu} title={label} visible={open}>
          {optionRows}
        </BottomSheet>
      ) : (
        <Modal transparent visible={open} animationType="fade" onRequestClose={closeMenu}>
          <View style={{ flex: 1 }}>
            <Pressable
              accessibilityLabel={t("Close")}
              onPress={closeMenu}
              style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
            />
            {menuBox ? (
              <View
                style={{
                  position: "absolute",
                  top: menuBox.y + menuBox.height + 4,
                  left: menuBox.x,
                  width: Math.max(menuBox.width, 220),
                  maxHeight: 280,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 14,
                  backgroundColor: colors.card,
                  overflow: "hidden",
                  elevation: 8,
                  shadowColor: "#0F172A",
                  shadowOpacity: 0.16,
                  shadowRadius: 12,
                  shadowOffset: { width: 0, height: 6 },
                }}
              >
                <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 280 }}>
                  {optionRows}
                </ScrollView>
              </View>
            ) : null}
          </View>
        </Modal>
      )}
    </View>
  );
}
