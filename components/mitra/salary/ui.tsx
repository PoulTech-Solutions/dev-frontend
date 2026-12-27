/** Small form pieces shared by the Salary and Expenses tabs. */
import { Ionicons } from "@expo/vector-icons";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, Text, TextInput, View, type TextInputProps } from "react-native";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { formatMitraUserMessage } from "../../../utils/apiErrors";
import { useLanguage } from "../../../utils/i18n";

export const MEDIUM = "Poppins_500Medium";
export const SEMIBOLD = "Poppins_600SemiBold";
export const BOLD = "Poppins_700Bold";
/** Same accent as Bill Book and the rest of Farm Mitra. */
export const GREEN = "#15803D";
export const GREEN_SOLID = "#16A34A";
export const GREEN_SOFT = "#F0FDF4";
export const DANGER = "#B91C1C";

type IconName = ComponentProps<typeof Ionicons>["name"];

export const inr = (value: string | number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function Card({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 22, backgroundColor: colors.card, padding: 20, gap: 12 }}>
      {children}
    </View>
  );
}

/** Card heading with an icon tile, like "Create a bill" in Bill Book. */
export function CardHeader({
  icon,
  title,
  subtitle,
  iconColor = "#1D4ED8",
  iconBg = "#EFF6FF",
  trailing,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  iconColor?: string;
  iconBg?: string;
  trailing?: ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
      <View style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: iconBg }}>
        <Ionicons color={iconColor} name={icon} size={20} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: SEMIBOLD, fontSize: 14 }}>{title}</Text>
        {subtitle ? <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );
}

/** Small coloured pill for a status such as Paid / Part paid / Unpaid. */
export function StatusPill({ label, tone }: { label: string; tone: "paid" | "partial" | "pending" | "muted" }) {
  const palette =
    tone === "paid"
      ? { fg: "#15803D", bg: "#DCFCE7", border: "#86EFAC" }
      : tone === "partial"
        ? { fg: "#B45309", bg: "#FEF3C7", border: "#FCD34D" }
        : tone === "pending"
          ? { fg: "#B91C1C", bg: "#FEE2E2", border: "#FCA5A5" }
          : { fg: "#475569", bg: "#F1F5F9", border: "#CBD5E1" };
  return (
    <View style={{ alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.bg, paddingHorizontal: 10, paddingVertical: 3 }}>
      <Text style={{ color: palette.fg, fontFamily: SEMIBOLD, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexGrow: 1, flexBasis: 150 }}>
      <Text style={{ marginBottom: 6, color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#94A3B8"
        {...props}
        style={{ minHeight: 50, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.cardSoft, paddingHorizontal: 14, color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 13 }}
      />
    </View>
  );
}

export function Fields({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{children}</View>;
}

export function Chips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>{label}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((option) => {
          const active = option.id === value;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(option.id)}
              className="cursor-pointer"
              style={{ minHeight: 34, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: active ? GREEN : colors.line, backgroundColor: active ? GREEN_SOFT : colors.card }}
            >
              <Text style={{ color: active ? GREEN : colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Btn({
  label,
  onPress,
  tone = "plain",
  disabled = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  tone?: "solid" | "plain" | "danger";
  disabled?: boolean;
  icon?: IconName;
}) {
  const { colors } = useAppTheme();
  const color = tone === "solid" ? "#FFFFFF" : tone === "danger" ? DANGER : colors.ink;
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className="cursor-pointer"
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 40,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 16,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: tone === "solid" ? GREEN_SOLID : tone === "danger" ? "#FCA5A5" : colors.line,
        backgroundColor: tone === "solid" ? GREEN_SOLID : tone === "danger" ? "transparent" : colors.card,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon ? <Ionicons color={color} name={icon} size={16} /> : null}
      <Text style={{ color, fontFamily: SEMIBOLD, fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

/** Delete needs a second tap. */
export function ConfirmBtn({ label, onConfirm, disabled }: { label: string; onConfirm: () => void; disabled?: boolean }) {
  const { t } = useLanguage();
  const [armed, setArmed] = useState(false);
  return (
    <Btn
      disabled={disabled}
      label={armed ? t("Tap again to delete") : label}
      tone="danger"
      onPress={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        onConfirm();
      }}
    />
  );
}

/** Summary tiles. `inset` is for tiles inside a card (no border, soft fill). */
export function Stats({ items, inset = false }: { items: [string, string][]; inset?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {items.map(([label, value]) => (
        <View key={label} style={{ flexGrow: 1, flexBasis: 140, borderWidth: inset ? 0 : 1, borderColor: colors.line, borderRadius: 16, backgroundColor: inset ? colors.cardSoft : colors.card, paddingHorizontal: 14, paddingVertical: 12 }}>
          <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 11 }}>{label}</Text>
          <Text style={{ marginTop: 2, color: colors.ink, fontFamily: BOLD, fontSize: 17 }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

/** Run a write, show the server's reason when a rule blocks it, then reload. */
export function useAction(reload: () => void) {
  const { t } = useLanguage();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, done?: () => void) => {
    setBusy(true);
    setError("");
    try {
      await work();
      reload();
      done?.();
    } catch (err) {
      const response = (err as { response?: { data?: { error?: { code?: string; message?: string } } } }).response;
      const body = response?.data?.error;
      // Salary and worker rules return a plain sentence that says what to do next.
      const rule = /^mitra_(salary|worker|expense)/.test(body?.code ?? "") ? body?.message : undefined;
      setError(rule ?? formatMitraUserMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  return { run, error, setError, busy };
}

export function ErrorText({ message }: { message: string }) {
  return message ? <Text style={{ color: DANGER, fontFamily: MEDIUM, fontSize: 12 }}>{message}</Text> : null;
}
