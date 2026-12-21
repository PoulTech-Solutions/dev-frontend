import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type LayoutRectangle,
  type ViewInstance,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PlanPicker } from "../../components/subscription/PlanPicker";
import { RazorpayCheckoutModal } from "../../components/subscription/RazorpayCheckoutModal";
import { Button } from "../../components/ui/Button";
import { FormModal } from "../../components/ui/FormModal";
import { MainCard } from "../../components/ui/MainCard";
import { ModuleHeader } from "../../components/ui/ModuleHeader";
import { pageToneColor, SectionTitle, type CardTone } from "../../components/ui/SectionTitle";
import { BottomSheet, useSheetLayout } from "../../components/ui/BottomSheet";
import { StatusBanner } from "../../components/ui/StatusBanner";
import { pageContentWidth, useAppLayout } from "../../hooks/useAppLayout";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useFloatingTabBar } from "../../hooks/useFloatingTabBar";
import { getAuthErrorMessage, isMockAuthEnabled } from "../../hooks/useAuth";
import {
  useBillingPlans,
  useMySubscription,
  useRecordPlansViewed,
} from "../../hooks/usePlatformBilling";
import { formatApiUserMessage } from "../../utils/apiErrors";
import { BACKEND_PASSWORD_HINT, BACKEND_PASSWORD_REGEX } from "../../utils/authValidation";
import { isInternalAccount } from "../../utils/permissions";
import { planFeatureLabel, planFeatureLines } from "../../utils/planFeatures";
import { AccountSecurityPanel } from "../../components/profile/AccountSecurityPanel";
import { LocationCascade } from "../../components/profile/LocationCascade";
import { pickImage } from "../../services/pickImage";
import {
  formatPaiseInr,
  planPeriodLabel,
  type BillingPlan,
} from "../../services/platformBillingService";
import { useAuthStore } from "../../store/useAuthStore";
import { useSubscriptionStore } from "../../store/useSubscriptionStore";
import { useThemeStore, type AppAppearance } from "../../store/useThemeStore";
import { planById } from "../../utils/subscriptionPlans";
import { LANGUAGE_NAMES, useLanguage } from "../../utils/i18n";
import { paymentDetailsComplete, paymentFieldsFromUser } from "../../utils/ownerPaymentDetails";

function SettingsCard({
  children,
  tone = "green",
  style,
}: {
  children: ReactNode;
  tone?: CardTone;
  style?: object;
}) {
  return (
    <MainCard tone={tone} style={[{ marginBottom: 14 }, style]}>
      {children}
    </MainCard>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, minWidth: "45%", paddingVertical: 6 }}>
      <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>
        {label}
      </Text>
      <Text style={{ marginTop: 3, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
        {value || "—"}
      </Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  keyboardType = "default",
  editable = true,
  secureTextEntry = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "email-address" | "phone-pad";
  editable?: boolean;
  secureTextEntry?: boolean;
}) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, minWidth: "45%", paddingVertical: 6 }}>
      <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={keyboardType === "email-address" || secureTextEntry ? "none" : "words"}
        autoComplete={keyboardType === "email-address" ? "email" : "off"}
        autoCorrect={keyboardType !== "email-address"}
        editable={editable}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        onChangeText={onChangeText}
        placeholder={`${t("Enter")} ${label}`}
        placeholderTextColor={colors.muted}
        style={{
          minHeight: 42,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 10,
          backgroundColor: editable ? colors.cardSoft : colors.page,
          paddingHorizontal: 10,
          color: colors.ink,
          fontFamily: "Poppins_400Regular",
          fontSize: 13,
          opacity: editable ? 1 : 0.9,
        }}
        value={value}
      />
    </View>
  );
}

function SimpleDropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
  hint?: string;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const triggerRef = useRef<ViewInstance>(null);
  const [open, setOpen] = useState(false);
  const [menuBox, setMenuBox] = useState<LayoutRectangle | null>(null);
  const selected = options.find((item) => item.value === value);
  const sheet = useSheetLayout();

  const openMenu = () => {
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
      {options.map((item, index) => {
        const active = item.value === value;
        return (
          <Pressable
            key={item.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            className="cursor-pointer hover:bg-green-50"
            onPress={() => {
              onChange(item.value);
              closeMenu();
            }}
            style={{
              minHeight: sheet ? 52 : 36,
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 12,
              backgroundColor: active ? colors.promoBg : "transparent",
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: colors.line,
            }}
          >
            <Text style={{ flex: 1, color: active ? colors.accent : colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: sheet ? 15 : 12 }}>
              {item.label}
            </Text>
            {active ? <Ionicons color={colors.accent} name="checkmark" size={sheet ? 20 : 14} /> : null}
          </Pressable>
        );
      })}
    </>
  );

  return (
    <View style={{ marginTop: 2, zIndex: open ? 40 : 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Text style={{ flexShrink: 1, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 12, paddingRight: 8 }}>
          {label}
        </Text>
        <View ref={triggerRef} collapsable={false} style={{ width: 148, flexShrink: 0 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            className="cursor-pointer hover:bg-slate-50"
            onPress={() => {
              if (open) closeMenu();
              else openMenu();
            }}
            style={{
              minHeight: 36,
              flexDirection: "row",
              alignItems: "center",
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 8,
              backgroundColor: colors.card,
              paddingHorizontal: 12,
            }}
          >
            <Text numberOfLines={1} style={{ flex: 1, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
              {selected?.label ?? "—"}
            </Text>
            <Ionicons color={colors.muted} name={open ? "chevron-up" : "chevron-down"} size={14} style={{ marginLeft: 6 }} />
          </Pressable>
        </View>
      </View>
      {hint ? (
        <Text
          style={{
            marginTop: 10,
            color: colors.muted,
            fontFamily: "Poppins_400Regular",
            fontSize: 11,
            lineHeight: 16,
            paddingRight: 4,
          }}
        >
          {hint}
        </Text>
      ) : null}

      {sheet ? (
        <BottomSheet onClose={closeMenu} title={label} visible={open}>
          {optionRows}
        </BottomSheet>
      ) : (
        <Modal transparent visible={open} animationType="fade" onRequestClose={closeMenu}>
          <View style={{ flex: 1 }}>
            <Pressable
              accessibilityLabel={t("Close")}
              accessibilityRole="button"
              onPress={closeMenu}
              style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
            />
            {menuBox ? (
              <View
                style={{
                  position: "absolute",
                  top: menuBox.y + menuBox.height + 4,
                  left: menuBox.x,
                  width: Math.max(menuBox.width, 148),
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 8,
                  backgroundColor: colors.card,
                  overflow: "hidden",
                  elevation: 8,
                  shadowColor: "#0F172A",
                  shadowOpacity: 0.16,
                  shadowRadius: 12,
                  shadowOffset: { width: 0, height: 6 },
                }}
              >
                {optionRows}
              </View>
            ) : null}
          </View>
        </Modal>
      )}
    </View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const { width, sidebarVisible } = useAppLayout();
  const { t, language, setLanguage, n } = useLanguage();
  const { colors, isDark } = useAppTheme();
  const { contentInset } = useFloatingTabBar();
  const pageBg = pageToneColor("navy", isDark, colors.page);
  const user = useAuthStore((state) => state.user);
  const completeProfile = useAuthStore((state) => state.completeProfile);
  const setUser = useAuthStore((state) => state.setUser);
  const signOut = useAuthStore((state) => state.signOut);
  const planId = useSubscriptionStore((state) => state.planId);
  const renewsAt = useSubscriptionStore((state) => state.renewsAt);
  const hydratePlan = useSubscriptionStore((state) => state.hydrate);
  const choosePlan = useSubscriptionStore((state) => state.choosePlan);
  const livePlans = useBillingPlans(!isMockAuthEnabled);
  const liveSubscription = useMySubscription(!isMockAuthEnabled);
  const recordPlansViewed = useRecordPlansViewed();
  const appearance = useThemeStore((state) => state.appearance);
  const setAppearance = useThemeStore((state) => state.setAppearance);
  const accessToken = useAuthStore((state) => state.accessToken);
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [farmName, setFarmName] = useState(user?.farmName ?? "");
  const [city, setCity] = useState(user?.city ?? "");
  const [state, setState] = useState(user?.state ?? "");
  const [district, setDistrict] = useState(user?.district ?? "");
  const [tehsil, setTehsil] = useState(user?.tehsil ?? "");
  const [pincode, setPincode] = useState(user?.pincode ?? "");
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [photoNote, setPhotoNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [checkoutCoupon, setCheckoutCoupon] = useState("");
  const [checkoutPlan, setCheckoutPlan] = useState<BillingPlan | null>(null);
  const [planMessage, setPlanMessage] = useState("");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordOk, setPasswordOk] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [editingPayment, setEditingPayment] = useState(false);
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");
  const [payHolder, setPayHolder] = useState("");
  const [payBank, setPayBank] = useState("");
  const [payAccount, setPayAccount] = useState("");
  const [payIfsc, setPayIfsc] = useState("");
  const [payUpi, setPayUpi] = useState("");
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword.length > 0 && newPassword !== confirmPassword;
  const profileLocked = isInternalAccount(user?.backendRole);
  const contentWidth = pageContentWidth(width);
  const localPlan = planById(planId);
  /** Only the real subscription — never fall back to plans[0] (that looked like a free “Basic”). */
  const activeLivePlan =
    livePlans.data?.find((item) => item.id === liveSubscription.data?.plan_id) ?? null;
  const useLiveBilling = !isMockAuthEnabled && Boolean(livePlans.data?.length);
  const hasLiveSubscription = Boolean(liveSubscription.data?.plan_id && activeLivePlan);
  const planName = useLiveBilling
    ? hasLiveSubscription
      ? activeLivePlan!.name
      : t("No plan")
    : localPlan.name;
  const planSummary = useLiveBilling
    ? hasLiveSubscription
      ? activeLivePlan!.description || t("Farm Mitra subscription")
      : t("Choose a plan to unlock Farm Mitra.")
    : localPlan.summary;
  const planPriceLabel = useLiveBilling
    ? hasLiveSubscription
      ? `${formatPaiseInr(activeLivePlan!.price_paise)} ${t(planPeriodLabel(String(activeLivePlan!.interval)))}`
      : t("No active subscription")
    : `₹${n(localPlan.price)} ${t(localPlan.period)}`;
  const planColor = useLiveBilling ? (hasLiveSubscription ? "#15803D" : "#64748B") : localPlan.color;
  const planBackground = useLiveBilling ? (hasLiveSubscription ? "#DCFCE7" : "#F1F5F9") : localPlan.background;
  const planFeatures = useLiveBilling
    ? hasLiveSubscription
      ? planFeatureLines(activeLivePlan!.features, 4)
      : []
    : localPlan.features;
  const renewLabel = useLiveBilling
    ? liveSubscription.data?.current_period_end
      ? new Date(liveSubscription.data.current_period_end).toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : liveSubscription.data
        ? t(liveSubscription.data.status)
        : t("Not started")
    : renewsAt
      ? new Date(renewsAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
      : t("Not started");

  useEffect(() => {
    if (user?.id) void hydratePlan(user.id);
  }, [hydratePlan, user?.id]);

  useEffect(() => {
    if (showPlanPicker && !isMockAuthEnabled) {
      void recordPlansViewed.mutateAsync().catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once when picker opens
  }, [showPlanPicker]);

  useEffect(() => {
    setName(user?.name ?? "");
    setEmail(user?.email ?? "");
    setPhone(user?.phone ?? "");
    setFarmName(user?.farmName ?? "");
    setCity(user?.city ?? "");
    setState(user?.state ?? "");
    setDistrict(user?.district ?? "");
    setTehsil(user?.tehsil ?? "");
    setPincode(user?.pincode ?? "");
    const pay = paymentFieldsFromUser(user);
    setPayHolder(pay.accountHolder);
    setPayBank(pay.bankName);
    setPayAccount(pay.accountNumber);
    setPayIfsc(pay.ifsc);
    setPayUpi(pay.upi);
  }, [user]);

  const closePasswordModal = () => {
    setPasswordOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordMessage("");
    setPasswordOk(false);
  };

  const savePassword = async () => {
    setPasswordMessage("");
    setPasswordOk(false);
    if (!BACKEND_PASSWORD_REGEX.test(newPassword)) {
      setPasswordMessage(BACKEND_PASSWORD_HINT);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage("New passwords do not match.");
      return;
    }
    setIsChangingPassword(true);
    try {
      const { changePassword } = await import("../../services/authService");
      const result = await changePassword({
        current_password: currentPassword,
        password: newPassword,
        confirm_password: confirmPassword,
      });
      setPasswordOk(true);
      setPasswordMessage(result.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => closePasswordModal(), 600);
    } catch (error) {
      setPasswordMessage(
        formatApiUserMessage(error, t, {
          fallback: getAuthErrorMessage(error) || t("Could not change password."),
        }),
      );
    } finally {
      setIsChangingPassword(false);
    }
  };

  const savePaymentDetails = async () => {
    setPaymentMessage("");
    if (profileLocked || !user?.role) return;
    if (!payHolder.trim()) {
      setPaymentMessage("Account holder name is required for invoice payment details.");
      return;
    }
    const hasBank = payBank.trim() && payAccount.trim() && payIfsc.trim();
    const hasUpi = payUpi.trim();
    if (!hasUpi && !hasBank) {
      setPaymentMessage("Add UPI ID, or bank name with account number and IFSC.");
      return;
    }
    setIsSavingPayment(true);
    try {
      if (isMockAuthEnabled || user.id.startsWith("mock-")) {
        setPaymentMessage("Payment details save needs a live account.");
        return;
      }
      const { patchMyProfile } = await import("../../services/authService");
      const updated = await patchMyProfile({
        payment_account_holder: payHolder.trim(),
        payment_bank_name: payBank.trim(),
        payment_account_number: payAccount.trim(),
        payment_ifsc: payIfsc.trim(),
        payment_upi_id: payUpi.trim(),
      });
      await setUser({
        ...updated,
        photoUri: user.photoUri,
        role: user.role ?? updated.role,
        email: updated.email ?? user.email,
      });
      setEditingPayment(false);
      setPaymentMessage("");
    } catch (error) {
      setPaymentMessage(
        formatApiUserMessage(error, t, { fallback: t("Could not save payment details.") }),
      );
    } finally {
      setIsSavingPayment(false);
    }
  };

  const saveProfile = async () => {
    setMessage("");
    if (profileLocked) {
      setMessage("Staff and admin accounts can change password only, not profile.");
      return;
    }
    if (!name.trim()) {
      setMessage("Full name is required.");
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage("Enter a valid email address.");
      return;
    }
    if (!user?.role) {
      setMessage("Choose your account role before updating the profile.");
      return;
    }
    const pin = pincode.trim();
    if ((state.trim() || district.trim() || tehsil.trim()) && !/^[1-9][0-9]{5}$/.test(pin)) {
      setMessage("Pick a 6-digit pincode from the list.");
      return;
    }
    setIsSaving(true);
    try {
      const useBackend = !isMockAuthEnabled && !user.id.startsWith("mock-");
      if (useBackend) {
        const { splitPersonName } = await import("../../utils/personName");
        const { first_name, last_name } = splitPersonName(name);
        const { patchMyProfile } = await import("../../services/authService");
        const updated = await patchMyProfile({
          first_name,
          last_name,
          phone: phone.trim() || undefined,
          village_city: (tehsil.trim() || district.trim() || city.trim()) || undefined,
          state: state.trim() || undefined,
          district: district.trim() || undefined,
          tehsil: tehsil.trim() || undefined,
          pincode: pin || undefined,
          region: user.role === "poultry_owner" ? farmName.trim() || undefined : undefined,
        });
        await queryClient.invalidateQueries({ queryKey: ["market"] });
        await setUser({
          ...updated,
          photoUri: user.photoUri,
          role: user.role ?? updated.role,
          email: updated.email ?? (email.trim() || undefined),
        });
      } else {
        await completeProfile({
          name,
          email,
          phone,
          farmName: user.role === "poultry_owner" ? farmName : undefined,
          city,
          state,
          photoUri: user.photoUri,
          role: user.role,
        });
      }
      setMessage("");
      setEditingProfile(false);
    } catch (error) {
      console.error("Could not save profile changes.", error);
      setMessage(formatApiUserMessage(error, t, { fallback: getAuthErrorMessage(error) }));
    } finally {
      setIsSaving(false);
    }
  };

  const changePhoto = async () => {
    if (!editingProfile) return;
    setPhotoNote("");
    try {
      const next = await pickImage();
      if (!next || !user) return;
      await setUser({ ...user, photoUri: next });
    } catch (error) {
      console.error("Could not update profile photo.", error);
      setPhotoNote(error instanceof Error ? error.message : "Could not update profile photo.");
    }
  };

  const removePhoto = async () => {
    if (!editingProfile || !user) return;
    setPhotoNote("");
    try {
      await setUser({ ...user, photoUri: undefined });
    } catch (error) {
      console.error("Could not remove profile photo.", error);
      setPhotoNote("Could not remove profile photo.");
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error("Could not sign out.", error);
    } finally {
      router.replace("/(auth)/login");
    }
  };

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView
        scrollIndicatorInsets={{ bottom: contentInset }}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28 + contentInset }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center" }}>
          <ModuleHeader
            title="My settings"
            subtitle="Manage your profile, appearance, language, and plan."
            tone="navy"
            // Phones get a back button in the screen header instead.
            leading={sidebarVisible ? (
              <Pressable
                accessibilityLabel={t("Back to dashboard")}
                accessibilityRole="button"
                className="cursor-pointer"
                onPress={() => router.replace("/(tabs)/dashboard")}
                style={{ minHeight: 36, marginBottom: 6, flexDirection: "row", alignItems: "center", alignSelf: "flex-start" }}
              >
                <Ionicons color={colors.accent} name="arrow-back" size={18} />
                <Text style={{ marginLeft: 7, color: colors.accent, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                  {t("Dashboard")}
                </Text>
              </Pressable>
            ) : undefined}
            trailing={
              <Pressable
                accessibilityLabel={t("Log out")}
                accessibilityRole="button"
                className="cursor-pointer hover:bg-red-50"
                onPress={() => void handleLogout()}
                style={{
                  minHeight: 40,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#FECACA",
                  backgroundColor: "#FEF2F2",
                  paddingHorizontal: 14,
                }}
              >
                <Ionicons color="#B91C1C" name="log-out-outline" size={18} />
                <Text style={{ color: "#B91C1C", fontFamily: "Poppins_700Bold", fontSize: 13 }}>{t("Log out")}</Text>
              </Pressable>
            }
          />

          <SettingsCard tone="green">
            <SectionTitle
              size="sm"
              title="Profile"
              tone="green"
              trailing={
                profileLocked ? undefined : !editingProfile ? (
                  <Pressable
                    accessibilityLabel={t("Update profile")}
                    className="cursor-pointer hover:bg-green-50"
                    onPress={() => setEditingProfile(true)}
                    style={{
                      minHeight: 36,
                      justifyContent: "center",
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: colors.accent,
                      backgroundColor: colors.promoBg,
                      paddingHorizontal: 12,
                    }}
                  >
                    <Text style={{ color: colors.accent, fontFamily: "Poppins_700Bold", fontSize: 12, textTransform: "uppercase" }}>
                      {t("Update profile")}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityLabel={t("Cancel")}
                    className="cursor-pointer"
                    onPress={() => {
                      setEditingProfile(false);
                      setName(user?.name ?? "");
                      setEmail(user?.email ?? "");
                      setPhone(user?.phone ?? "");
                      setFarmName(user?.farmName ?? "");
                      setCity(user?.city ?? "");
                      setState(user?.state ?? "");
                      setMessage("");
                    }}
                    style={{
                      minHeight: 36,
                      justifyContent: "center",
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: colors.line,
                      paddingHorizontal: 12,
                    }}
                  >
                    <Text style={{ color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{t("Cancel")}</Text>
                  </Pressable>
                )
              }
            />

            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  overflow: "hidden",
                  backgroundColor: colors.promoBg,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {user?.photoUri ? (
                  <Image contentFit="cover" source={{ uri: user.photoUri }} style={{ width: 56, height: 56 }} />
                ) : (
                  <Text style={{ color: colors.accent, fontFamily: "Poppins_700Bold", fontSize: 20 }}>
                    {(name || "?").trim().slice(0, 1).toUpperCase()}
                  </Text>
                )}
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 15 }}>{name || t("Your profile")}</Text>
                <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                  {email || t("No email")}
                </Text>
              </View>
              {editingProfile ? (
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Pressable
                    className="cursor-pointer"
                    onPress={() => void changePhoto()}
                    style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 11 }}>
                      {t(user?.photoUri ? "Change" : "Add")}
                    </Text>
                  </Pressable>
                  {user?.photoUri ? (
                    <Pressable
                      className="cursor-pointer"
                      onPress={() => void removePhoto()}
                      style={{ borderWidth: 1, borderColor: "#FECACA", borderRadius: 8, backgroundColor: "#FEF2F2", paddingHorizontal: 10, paddingVertical: 7 }}
                    >
                      <Text style={{ color: "#B91C1C", fontFamily: "Poppins_600SemiBold", fontSize: 11 }}>{t("Remove")}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
            {photoNote ? (
              <StatusBanner
                message={t(photoNote)}
                onDismiss={() => setPhotoNote("")}
                style={{ marginBottom: 8 }}
                variant="error"
              />
            ) : null}

            {profileLocked ? (
              <Text style={{ marginBottom: 8, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                {t("Staff and admin can change password only. Profile details stay as registered.")}
              </Text>
            ) : null}

            {editingProfile && !profileLocked ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Field label={t("Full name")} onChangeText={setName} value={name} />
                <Field editable={false} keyboardType="email-address" label={t("Email address")} onChangeText={setEmail} value={email} />
                <Field keyboardType="phone-pad" label={t("Phone number")} onChangeText={setPhone} value={phone} />
                {user?.role === "poultry_owner" ? <Field label={t("Farm name")} onChangeText={setFarmName} value={farmName} /> : null}
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <DetailRow label={t("Full name")} value={name} />
                <DetailRow label={t("Email address")} value={email} />
                <DetailRow label={t("Phone number")} value={phone} />
                {user?.role === "poultry_owner" ? <DetailRow label={t("Farm name")} value={farmName} /> : null}
                <DetailRow label={t("State")} value={state} />
                <DetailRow label={t("District")} value={district} />
                <DetailRow label={t("Tehsil / city")} value={tehsil || city} />
                <DetailRow label={t("Pincode")} value={pincode} />
              </View>
            )}
            {editingProfile && !profileLocked ? (
              <View style={{ marginTop: 10, width: "100%" }}>
                <LocationCascade
                  district={district}
                  editable
                  onSelect={(item) => {
                    setState(item.state);
                    setDistrict(item.district);
                    setTehsil(item.tehsil ?? "");
                    setPincode(item.pincode);
                    setCity(item.tehsil || item.district || "");
                  }}
                  pincode={pincode}
                  state={state}
                  tehsil={tehsil}
                />
              </View>
            ) : null}

            {message ? (
              <StatusBanner
                message={t(message)}
                onDismiss={() => setMessage("")}
                style={{ marginTop: 8 }}
                variant="error"
              />
            ) : null}
            {editingProfile && !profileLocked ? (
              <View style={{ marginTop: 12, alignSelf: "flex-start", minWidth: 180 }}>
                <Button accessibilityLabel={t("Save location")} label={t("Save location")} loading={isSaving} onPress={() => void saveProfile()} />
              </View>
            ) : null}
          </SettingsCard>

          {user?.role === "poultry_owner" && !profileLocked ? (
            <SettingsCard tone="amber">
              <SectionTitle
                size="sm"
                title={t("Payment details for invoices")}
                tone="amber"
                trailing={
                  !editingPayment ? (
                    <Pressable
                      onPress={() => {
                        setPaymentMessage("");
                        setEditingPayment(true);
                      }}
                      style={{ paddingHorizontal: 10, paddingVertical: 6 }}
                    >
                      <Text style={{ color: colors.accent, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {paymentDetailsComplete(user) ? t("Edit") : t("Add")}
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => {
                        setEditingPayment(false);
                        const pay = paymentFieldsFromUser(user);
                        setPayHolder(pay.accountHolder);
                        setPayBank(pay.bankName);
                        setPayAccount(pay.accountNumber);
                        setPayIfsc(pay.ifsc);
                        setPayUpi(pay.upi);
                        setPaymentMessage("");
                      }}
                      style={{ paddingHorizontal: 10, paddingVertical: 6 }}
                    >
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Cancel")}
                      </Text>
                    </Pressable>
                  )
                }
              />
              <Text style={{ marginBottom: 10, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                {t(
                  "Used on all Bill Book invoices for your account. Same for every farm and shed. GST invoice is optional and unchanged.",
                )}
              </Text>
              {editingPayment ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <Field label={t("Account holder")} onChangeText={setPayHolder} value={payHolder} />
                  <Field label={t("Bank name")} onChangeText={setPayBank} value={payBank} />
                  <Field
                    keyboardType="phone-pad"
                    label={t("Account number")}
                    onChangeText={(v) => setPayAccount(v.replace(/\D/g, "").slice(0, 18))}
                    value={payAccount}
                  />
                  <Field
                    label={t("IFSC")}
                    onChangeText={(v) => setPayIfsc(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11))}
                    value={payIfsc}
                  />
                  <Field label={t("UPI ID (optional)")} onChangeText={setPayUpi} value={payUpi} />
                </View>
              ) : (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <DetailRow label={t("Account holder")} value={payHolder || "—"} />
                  <DetailRow label={t("Bank name")} value={payBank || "—"} />
                  <DetailRow label={t("Account number")} value={payAccount || "—"} />
                  <DetailRow label={t("IFSC")} value={payIfsc || "—"} />
                  <DetailRow label={t("UPI ID")} value={payUpi || "—"} />
                </View>
              )}
              {paymentMessage ? (
                <StatusBanner
                  message={paymentMessage}
                  onDismiss={() => setPaymentMessage("")}
                  style={{ marginTop: 8 }}
                  variant="error"
                />
              ) : null}
              {editingPayment ? (
                <View style={{ marginTop: 12, alignSelf: "flex-start", minWidth: 200 }}>
                  <Button
                    accessibilityLabel={t("Save payment details")}
                    label={t("Save payment details")}
                    loading={isSavingPayment}
                    onPress={() => void savePaymentDetails()}
                  />
                </View>
              ) : null}
            </SettingsCard>
          ) : null}

          <View
            style={{
              flexDirection: contentWidth >= 700 ? "row" : "column",
              alignItems: "flex-start",
              gap: 14,
              marginBottom: 14,
            }}
          >
            <View style={{ flex: 1, minWidth: contentWidth >= 700 ? 0 : "100%", gap: 14, width: "100%" }}>
              <SettingsCard tone="navy" style={{ marginBottom: 0 }}>
                <SectionTitle size="sm" title="Password" tone="navy" />
                <Text style={{ marginBottom: 10, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                  {t("Change your password. Other devices will be signed out.")}
                </Text>
                <View style={{ alignSelf: "flex-start", minWidth: 160 }}>
                  <Button
                    accessibilityLabel={t("Change password")}
                    label={t("Change password")}
                    onPress={() => {
                      setPasswordMessage("");
                      setPasswordOk(false);
                      setPasswordOpen(true);
                    }}
                  />
                </View>
              </SettingsCard>

              <SettingsCard tone="blue" style={{ marginBottom: 0 }}>
                <SectionTitle size="sm" title="Language" tone="blue" />
                <SimpleDropdown
                  hint={t("Changes labels across the app. Numbers follow your selected language.")}
                  label={t("App language")}
                  onChange={(next) => {
                    void (async () => {
                      try {
                        await setLanguage(next);
                        if (!isMockAuthEnabled && user && !user.id.startsWith("mock-")) {
                          const { patchMyProfile } = await import("../../services/authService");
                          await patchMyProfile({ preferred_language: next });
                        }
                      } catch (error) {
                        console.error("Could not save the selected language.", error);
                        Alert.alert(t("Unable to change language"), t("Please try again."));
                      }
                    })();
                  }}
                  options={(
                    [
                      ["en", LANGUAGE_NAMES.en],
                      ["hi", LANGUAGE_NAMES.hi],
                      ["mr", LANGUAGE_NAMES.mr],
                    ] as const
                  ).map(([value, label]) => ({ value, label }))}
                  value={language}
                />
              </SettingsCard>

              <SettingsCard tone="navy" style={{ marginBottom: 0 }}>
                <SectionTitle size="sm" title="Appearance" tone="navy" />
                <SimpleDropdown
                  hint={t("Bright or dark look for the whole app. Changes apply immediately across all screens.")}
                  label={t("Theme")}
                  onChange={(next) => {
                    void setAppearance(next as AppAppearance);
                  }}
                  options={[
                    { value: "light", label: t("Light") },
                    { value: "dark", label: t("Dark") },
                  ]}
                  value={appearance}
                />
              </SettingsCard>
            </View>

            {!isMockAuthEnabled && user && !user.id.startsWith("mock-") ? (
              <SettingsCard
                tone="navy"
                style={{ flex: 1, marginBottom: 0, minWidth: contentWidth >= 700 ? 0 : "100%", width: "100%" }}
              >
                <SectionTitle size="sm" title="Account security" tone="navy" />
                <AccountSecurityPanel />
              </SettingsCard>
            ) : null}
          </View>

          <SettingsCard tone="amber">
            <SectionTitle
              size="sm"
              title="Subscription"
              tone="amber"
              trailing={
                !showPlanPicker ? (
                  <Pressable
                    accessibilityLabel={t("Update")}
                    className="cursor-pointer hover:bg-green-50"
                    onPress={() => {
                      setPlanMessage("");
                      setShowPlanPicker(true);
                    }}
                    style={{
                      minHeight: 36,
                      justifyContent: "center",
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: planColor,
                      backgroundColor: planBackground,
                      paddingHorizontal: 12,
                    }}
                  >
                    <Text style={{ color: planColor, fontFamily: "Poppins_700Bold", fontSize: 12, textTransform: "uppercase" }}>
                      {t("Update")}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    className="cursor-pointer"
                    onPress={() => setShowPlanPicker(false)}
                    style={{ minHeight: 36, justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12 }}
                  >
                    <Text style={{ color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{t("Close")}</Text>
                  </Pressable>
                )
              }
            />

            {!showPlanPicker ? (
              <View>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 16 }}>{t(planName)}</Text>
                    <Text style={{ marginTop: 3, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                      {t(planSummary)}
                    </Text>
                  </View>
                  <View style={{ borderRadius: 10, backgroundColor: planBackground, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Text style={{ color: planColor, fontFamily: "Poppins_700Bold", fontSize: 12 }}>{t(planName)}</Text>
                  </View>
                </View>
                <Text style={{ marginTop: 10, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                  {planPriceLabel} · {t("Renews on")} {renewLabel}
                </Text>
                <View style={{ marginTop: 10, gap: 5 }}>
                  {planFeatures.map((feature) => (
                    <View key={feature} style={{ flexDirection: "row", alignItems: "center" }}>
                      <Ionicons color={planColor} name="checkmark-circle" size={15} />
                      <Text
                        style={{
                          marginLeft: 7,
                          color: colors.ink,
                          fontFamily: "Poppins_500Medium",
                          fontSize: 12,
                          textTransform: "capitalize",
                        }}
                      >
                        {t(planFeatureLabel(feature))}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 6 }}>
                <Text style={{ marginBottom: 10, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                  {t("Choose the plan that fits your farm.")}
                </Text>
                {!isMockAuthEnabled ? (
                  <TextInput
                    autoCapitalize="characters"
                    onChangeText={setCheckoutCoupon}
                    placeholder={t("Coupon code (optional)")}
                    placeholderTextColor="#94A3B8"
                    style={{
                      marginBottom: 10,
                      minHeight: 44,
                      borderWidth: 1,
                      borderColor: colors.line,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      color: colors.ink,
                      fontFamily: "Poppins_500Medium",
                      backgroundColor: colors.cardSoft,
                    }}
                    value={checkoutCoupon}
                  />
                ) : null}
                {!isMockAuthEnabled && !livePlans.data?.length && !livePlans.isLoading ? (
                  <Text style={{ marginBottom: 10, color: "#B45309", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                    {t("No plans from the server yet. An admin must create a plan first.")}
                  </Text>
                ) : null}
                <PlanPicker
                  loading={livePlans.isLoading && !isMockAuthEnabled}
                  plans={!isMockAuthEnabled ? livePlans.data : undefined}
                  purchasingId={checkoutPlan?.id ?? null}
                  selected={useLiveBilling ? liveSubscription.data?.plan_id ?? undefined : planId}
                  onSelect={(next) => {
                    if (!user?.id) return;
                    setPlanMessage("");
                    if (isMockAuthEnabled) {
                      void choosePlan(user.id, next as "basic" | "advance").then(() =>
                        setShowPlanPicker(false),
                      );
                      return;
                    }
                    const plan = livePlans.data?.find((item) => item.id === next) ?? null;
                    if (!plan) {
                      setPlanMessage(t("No plans from the server yet. An admin must create a plan first."));
                      return;
                    }
                    // Open in-app Razorpay-style sheet (not browser confirm).
                    setCheckoutPlan(plan);
                  }}
                />
                {planMessage ? (
                  <StatusBanner
                    message={planMessage}
                    onDismiss={() => setPlanMessage("")}
                    style={{ marginTop: 10 }}
                    variant={planMessage === t("Payment successful") ? "success" : "error"}
                  />
                ) : null}
              </View>
            )}
          </SettingsCard>

          <SettingsCard tone="teal">
            <SectionTitle size="sm" title="Company" tone="teal" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 }}>
              {(
                [
                  ["Privacy policy", "/company/privacy", "shield-checkmark-outline"],
                  ["Contact us", "/company/contact", "mail-outline"],
                  ["Office address", "/company/office", "location-outline"],
                ] as const
              ).map(([title, href, icon]) => (
                <View key={href} style={{ width: "33.333%", padding: 5 }}>
                  <Pressable
                    accessibilityLabel={t(title)}
                    accessibilityRole="button"
                    className="cursor-pointer hover:bg-slate-50"
                    onPress={() => router.push(href as Href)}
                    style={{
                      minHeight: 96,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.line,
                      backgroundColor: colors.cardSoft,
                      padding: 12,
                    }}
                  >
                    <Ionicons color={colors.accent} name={icon} size={20} />
                    <Text
                      style={{
                        marginTop: 10,
                        color: colors.ink,
                        fontFamily: "Poppins_700Bold",
                        fontSize: 11,
                        textTransform: "uppercase",
                        lineHeight: 15,
                      }}
                    >
                      {t(title)}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </SettingsCard>
        </View>
      </ScrollView>

      <RazorpayCheckoutModal
        couponCode={checkoutCoupon}
        plan={checkoutPlan}
        visible={Boolean(checkoutPlan)}
        onClose={() => setCheckoutPlan(null)}
        onSuccess={() => {
          void (async () => {
            setPlanMessage(t("Payment successful"));
            setCheckoutCoupon("");
            setShowPlanPicker(false);
            if (checkoutPlan && user?.id) {
              void choosePlan(
                user.id,
                /advance/i.test(checkoutPlan.code) ? "advance" : "basic",
              );
            }
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ["billing"] }),
              queryClient.invalidateQueries({ queryKey: ["auth", "me"] }),
            ]);
            if (accessToken) {
              try {
                const { fetchProfile } = await import("../../services/authService");
                const profile = await fetchProfile(accessToken);
                await setUser(profile);
              } catch {
                // Purchase succeeded; profile refresh can retry later.
              }
            }
          })();
        }}
      />

      <FormModal
        onClose={closePasswordModal}
        title={t("Change password")}
        visible={passwordOpen}
      >
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12, lineHeight: 18 }}>
            {t("Change your password. Other devices will be signed out.")}
          </Text>
          <Field
            label={t("Current password")}
            onChangeText={setCurrentPassword}
            secureTextEntry={false}
            value={currentPassword}
          />
          <Field
            label={t("New password")}
            onChangeText={setNewPassword}
            secureTextEntry={false}
            value={newPassword}
          />
          <Field
            label={t("Confirm new password")}
            onChangeText={setConfirmPassword}
            secureTextEntry={false}
            value={confirmPassword}
          />
          {passwordsMatch ? (
            <Text style={{ color: "#15803D", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
              {t("Passwords match.")}
            </Text>
          ) : null}
          {passwordsMismatch ? (
            <Text style={{ color: "#B91C1C", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
              {t("New password and confirm password do not match.")}
            </Text>
          ) : null}
          {passwordMessage ? (
            <StatusBanner
              message={t(passwordMessage)}
              onDismiss={() => setPasswordMessage("")}
              variant={passwordOk ? "success" : "error"}
            />
          ) : null}
          <Button
            accessibilityLabel={t("Save password")}
            disabled={passwordsMismatch}
            label={t("Save password")}
            loading={isChangingPassword}
            onPress={() => void savePassword()}
          />
        </View>
      </FormModal>
    </SafeAreaView>
  );
}
