/** Small form pieces shared by the Salary and Expenses tabs. */
import { useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View, type TextInputProps } from "react-native";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { formatMitraUserMessage } from "../../../utils/apiErrors";
import { useLanguage } from "../../../utils/i18n";

export const MEDIUM = "Poppins_500Medium";
export const SEMIBOLD = "Poppins_600SemiBold";
export const BOLD = "Poppins_700Bold";
export const VIOLET = "#7C3AED";
export const DANGER = "#B91C1C";

export const inr = (value: string | number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function Card({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.card, padding: 14, gap: 10 }}>
      {children}
    </View>
  );
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexGrow: 1, flexBasis: 150 }}>
      <Text style={{ marginBottom: 4, color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#94A3B8"
        {...props}
        style={{ minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.cardSoft, paddingHorizontal: 12, color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 13 }}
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
    <View style={{ gap: 4 }}>
      {label ? <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>{label}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {options.map((option) => {
          const active = option.id === value;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(option.id)}
              style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: active ? VIOLET : colors.line, backgroundColor: active ? "#EDE9FE" : colors.cardSoft }}
            >
              <Text style={{ color: active ? "#5B21B6" : colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>{option.label}</Text>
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
}: {
  label: string;
  onPress: () => void;
  tone?: "solid" | "plain" | "danger";
  disabled?: boolean;
}) {
  const color = tone === "solid" ? "#FFFFFF" : tone === "danger" ? DANGER : VIOLET;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: color === "#FFFFFF" ? VIOLET : color, backgroundColor: tone === "solid" ? VIOLET : "transparent", opacity: disabled ? 0.5 : 1 }}
    >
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

export function Stats({ items }: { items: [string, string][] }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {items.map(([label, value]) => (
        <View key={label} style={{ flexGrow: 1, flexBasis: 130, borderRadius: 12, backgroundColor: colors.cardSoft, padding: 10 }}>
          <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 11 }}>{label}</Text>
          <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 15 }}>{value}</Text>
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
