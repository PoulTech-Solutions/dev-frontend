import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import {
  useAdminUsers,
  useConfirmInternalUser,
  useDeleteInternalUser,
  useSetInternalUserActive,
  useStartInternalUser,
} from "../../hooks/useAdminUsers";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useResendOtp } from "../../hooks/useAuth";
import { useOtpResendCooldown } from "../../hooks/useOtpResendCooldown";
import { useAuthStore } from "../../store/useAuthStore";
import { StatusBanner } from "../ui/StatusBanner";
import { formatApiUserMessage } from "../../utils/apiErrors";
import { useLanguage } from "../../utils/i18n";
import { canManageAdmins, canManageStaff } from "../../utils/permissions";
import type { AdminUserItem, InternalRole } from "../../services/adminService";
import { FormModal } from "../ui/FormModal";
import { useAdminSubscribers } from "../../hooks/usePlatformBilling";
import { formatPaiseInr, type SubscriberListItem } from "../../services/platformBillingService";

const REGULAR = "Poppins_400Regular";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";

/** Directory section order — known roles first, anything else last. */
const ROLE_GROUP_ORDER = [
  "super_admin",
  "admin",
  "staff",
  "farm_owner",
  "farm_member",
  "farmer",
  "user",
] as const;

function formatWhen(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function placeLine(row: AdminUserItem) {
  return [row.village_city, row.tehsil, row.district, row.state, row.pincode].filter(Boolean).join(", ");
}

function displayName(row: AdminUserItem) {
  const name = `${row.first_name ?? ""} ${row.last_name ?? ""}`.trim();
  if (name) return name;
  const local = row.email?.split("@")[0]?.trim();
  return local || "User";
}

function normalizeRoleKey(role: string) {
  return role.trim().toLowerCase() || "other";
}

function roleLabel(role: string, t: (s: string) => string) {
  const r = normalizeRoleKey(role);
  if (r === "super_admin") return t("Super admin");
  if (r === "admin") return t("Admin");
  if (r === "staff") return t("Staff");
  if (r === "farm_owner") return t("Farm owner");
  if (r === "farm_member") return t("Farm member");
  if (r === "farmer" || r === "user") return t("Farmer");
  return role;
}

function roleGroupSortIndex(roleKey: string) {
  const idx = ROLE_GROUP_ORDER.indexOf(roleKey as (typeof ROLE_GROUP_ORDER)[number]);
  return idx === -1 ? ROLE_GROUP_ORDER.length : idx;
}

function groupUsersByRole(users: AdminUserItem[]) {
  const buckets = new Map<string, AdminUserItem[]>();
  for (const row of users) {
    const key = normalizeRoleKey(row.role);
    const list = buckets.get(key);
    if (list) list.push(row);
    else buckets.set(key, [row]);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => roleGroupSortIndex(a) - roleGroupSortIndex(b) || a.localeCompare(b))
    .map(([roleKey, items]) => ({ roleKey, items }));
}

export function InternalUsersPanel({
  createOpen = false,
  onCreateOpenChange,
}: {
  createOpen?: boolean;
  onCreateOpenChange?: (open: boolean) => void;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const backendRole = useAuthStore((state) => state.user?.backendRole);
  const allowAdminRole = canManageAdmins(backendRole);
  const canCreateAndManage = canManageStaff(backendRole);
  const listQuery = useAdminUsers();
  const startMutation = useStartInternalUser();
  const confirmMutation = useConfirmInternalUser();
  const resendOtp = useResendOtp();
  const cooldown = useOtpResendCooldown();
  const statusMutation = useSetInternalUserActive();
  const deleteMutation = useDeleteInternalUser();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<InternalRole>("staff");
  const [otp, setOtp] = useState("");
  const [otpSessionId, setOtpSessionId] = useState("");
  const [masked, setMasked] = useState("");
  const [hint, setHint] = useState("");
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserItem | null>(null);
  const subscribersQuery = useAdminSubscribers();

  const fieldStyle = {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: REGULAR,
    fontSize: 14,
    color: colors.ink,
    marginBottom: 8,
  } as const;

  const resetForm = () => {
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setRole("staff");
    setOtp("");
    setOtpSessionId("");
    setMasked("");
    setHint("");
    startMutation.reset();
    confirmMutation.reset();
  };

  const closeCreate = () => {
    onCreateOpenChange?.(false);
    resetForm();
  };

  const sendCode = () => {
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !phone.trim() || !password.trim()) return;
    startMutation.mutate(
      {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        role: allowAdminRole ? role : "staff",
      },
      {
        onSuccess: (challenge) => {
          setOtpSessionId(challenge.otp_session_id);
          setMasked(challenge.masked_destination ?? email.trim());
          setHint(challenge.hint ?? "");
          cooldown.startFromChallenge(challenge.resend_after);
        },
      },
    );
  };

  const confirm = () => {
    if (!otpSessionId || !/^\d{6}$/.test(otp)) return;
    confirmMutation.mutate(
      { otp_session_id: otpSessionId, otp, purpose: "internal_signup" },
      {
        onSuccess: () => {
          resetForm();
          onCreateOpenChange?.(false);
        },
      },
    );
  };

  const resend = () => {
    if (!otpSessionId || !cooldown.canResend) return;
    resendOtp.mutate(
      { otp_session_id: otpSessionId, purpose: "internal_signup" },
      {
        onSuccess: (challenge) => {
          setHint(challenge.hint ?? "");
          cooldown.startFromChallenge(challenge.resend_after);
        },
      },
    );
  };

  const pending = startMutation.isPending || confirmMutation.isPending || resendOtp.isPending;
  const stepError = startMutation.error ?? confirmMutation.error ?? resendOtp.error;
  const users = listQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const roleGroups = useMemo(() => groupUsersByRole(users), [users]);
  const activeRole =
    selectedRole && roleGroups.some((g) => g.roleKey === selectedRole)
      ? selectedRole
      : (roleGroups[0]?.roleKey ?? null);
  const activeGroup = roleGroups.find((g) => g.roleKey === activeRole) ?? null;
  const planFor = (userId: string): SubscriberListItem | null => {
    const rows = (subscribersQuery.data?.items ?? []).filter((item) => item.user_id === userId);
    return rows.find((item) => /active/i.test(item.status)) ?? rows[0] ?? null;
  };

  useEffect(() => {
    if (!roleGroups.length) {
      if (selectedRole !== null) setSelectedRole(null);
      return;
    }
    if (!selectedRole || !roleGroups.some((g) => g.roleKey === selectedRole)) {
      setSelectedRole(roleGroups[0].roleKey);
    }
  }, [roleGroups, selectedRole]);

  return (
    <View style={{ gap: 10 }}>
      {listQuery.isLoading ? <ActivityIndicator color={colors.ink} /> : null}

      {!listQuery.isLoading && users.length === 0 ? (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 14,
            backgroundColor: colors.card,
            padding: 16,
          }}
        >
          <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 13 }}>
            {t("No users in the directory yet.")}
          </Text>
        </View>
      ) : null}

      {roleGroups.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
            {t("Choose a role to view people in that group.")}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {roleGroups.map(({ roleKey, items }) => {
              const selected = roleKey === activeRole;
              return (
                <Pressable
                  key={roleKey}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${roleLabel(roleKey, t)}, ${items.length}`}
                  onPress={() => setSelectedRole(roleKey)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    minHeight: 36,
                    borderRadius: 999,
                    borderWidth: 1.5,
                    borderColor: selected ? "#15803D" : colors.line,
                    backgroundColor: selected ? "#F0FDF4" : "#FFFFFF",
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                  }}
                >
                  <Text
                    style={{
                      color: selected ? "#166534" : colors.ink,
                      fontFamily: SEMIBOLD,
                      fontSize: 12,
                    }}
                  >
                    {roleLabel(roleKey, t)}
                  </Text>
                  <View
                    style={{
                      borderRadius: 999,
                      backgroundColor: selected ? "#DCFCE7" : "#F1F5F9",
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                    }}
                  >
                    <Text
                      style={{
                        color: selected ? "#166534" : colors.muted,
                        fontFamily: SEMIBOLD,
                        fontSize: 10,
                      }}
                    >
                      {items.length}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {activeGroup ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13 }}>
                {roleLabel(activeGroup.roleKey, t)}
                <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                  {` · ${
                    activeGroup.items.length === 1
                      ? `1 ${t("user")}`
                      : `${activeGroup.items.length} ${t("users")}`
                  }`}
                </Text>
              </Text>

              <ScrollView
                nestedScrollEnabled
                showsVerticalScrollIndicator
                style={{ maxHeight: 420, width: "100%" }}
                contentContainerStyle={{ width: "100%", flexDirection: "row", flexWrap: "wrap", gap: 14, paddingBottom: 8 }}
              >
              {activeGroup.items.map((row) => (
                <View
                  key={row.user_id}
                  style={{
                    flexGrow: 1,
                    flexShrink: 1,
                    flexBasis: "22%",
                    minWidth: 180,
                    maxWidth: "25%",
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 14,
                    backgroundColor: "#FFFFFF",
                    paddingHorizontal: 14,
                    paddingVertical: 14,
                    gap: 12,
                    justifyContent: "space-between",
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t("User details")} ${displayName(row)}`}
                    onPress={() => setSelectedUser(row)}
                    style={{ gap: 6 }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View
                        accessibilityLabel={row.is_active ? t("Active") : t("Deactivated")}
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 5,
                          backgroundColor: row.is_active ? "#16A34A" : "#DC2626",
                        }}
                      />
                      <Text style={{ flex: 1, color: colors.ink, fontFamily: BOLD, fontSize: 14 }} numberOfLines={1}>
                        {displayName(row)}
                      </Text>
                      <Ionicons color={colors.muted} name="chevron-forward" size={16} />
                    </View>
                    <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12, lineHeight: 17 }} numberOfLines={2}>
                      {row.email}
                    </Text>
                    <Text
                      style={{
                        color: row.is_email_verified ? "#15803D" : "#B45309",
                        fontFamily: SEMIBOLD,
                        fontSize: 11,
                      }}
                    >
                      {row.is_email_verified ? t("Verified") : t("Not verified")}
                    </Text>
                  </Pressable>

                  {canCreateAndManage ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          statusMutation.mutate({ userId: row.user_id, isActive: !row.is_active })
                        }
                        style={{
                          borderRadius: 8,
                          backgroundColor: "#EFF6FF",
                          borderWidth: 1,
                          borderColor: "#BFDBFE",
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                        }}
                      >
                        <Text style={{ color: "#1D4ED8", fontFamily: SEMIBOLD, fontSize: 12 }}>
                          {row.is_active ? t("Deactivate") : t("Reactivate")}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => deleteMutation.mutate(row.user_id)}
                        style={{
                          borderRadius: 8,
                          backgroundColor: "#FEF2F2",
                          borderWidth: 1,
                          borderColor: "#FECACA",
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                        }}
                      >
                        <Text style={{ color: "#B91C1C", fontFamily: SEMIBOLD, fontSize: 12 }}>
                          {t("Delete")}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      ) : null}

      {listQuery.hasNextPage ? (
        <Pressable
          onPress={() => void listQuery.fetchNextPage()}
          style={{
            alignSelf: "flex-start",
            borderRadius: 8,
            backgroundColor: "#EFF6FF",
            borderWidth: 1,
            borderColor: "#BFDBFE",
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}
        >
          {listQuery.isFetchingNextPage ? (
            <ActivityIndicator color="#1D4ED8" />
          ) : (
            <Text style={{ color: "#1D4ED8", fontFamily: SEMIBOLD, fontSize: 12 }}>{t("Load more")}</Text>
          )}
        </Pressable>
      ) : null}

      {canCreateAndManage ? (
        <FormModal
          onClose={closeCreate}
          title={allowAdminRole ? "Add staff or admin" : "Add staff"}
          visible={createOpen}
        >
          <View style={{ gap: 4 }}>
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11, lineHeight: 16, marginBottom: 8 }}>
              {t(
                allowAdminRole
                  ? "Create admin or staff. We email a code to their address first. After it is verified the account is created with email verified."
                  : "Create staff. We email a code to their address first. After it is verified the account is created with email verified.",
              )}
            </Text>

            <TextInput
              onChangeText={setFirstName}
              placeholder={t("First name")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={firstName}
            />
            <TextInput
              onChangeText={setLastName}
              placeholder={t("Last name")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={lastName}
            />
            <TextInput
              autoCapitalize="none"
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder={t("Email")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={email}
            />
            <TextInput
              keyboardType="phone-pad"
              onChangeText={setPhone}
              placeholder={t("Mobile number")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={phone}
            />
            <TextInput
              onChangeText={setPassword}
              placeholder={t("Temporary password")}
              placeholderTextColor={colors.muted}
              secureTextEntry
              style={fieldStyle}
              value={password}
            />

            {allowAdminRole ? (
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
                {(["staff", "admin"] as const).map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setRole(item)}
                    style={{
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: role === item ? "#15803D" : colors.line,
                      backgroundColor: role === item ? "#F0FDF4" : colors.card,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                      {t(item === "admin" ? "Admin" : "Staff")}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Pressable
              onPress={sendCode}
              style={{
                alignSelf: "flex-start",
                borderRadius: 10,
                backgroundColor: "#15803D",
                paddingHorizontal: 14,
                paddingVertical: 10,
                marginBottom: 8,
              }}
            >
              {startMutation.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 13 }}>
                  {t(otpSessionId ? "Send a new code" : "Send verification code")}
                </Text>
              )}
            </Pressable>

            {otpSessionId ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                  {hint || t("Enter the 6-digit code sent to")} {masked}
                </Text>
                <TextInput
                  keyboardType="number-pad"
                  maxLength={6}
                  onChangeText={setOtp}
                  placeholder="000000"
                  placeholderTextColor={colors.muted}
                  style={fieldStyle}
                  value={otp}
                />
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                  <Pressable
                    onPress={confirm}
                    style={{ borderRadius: 10, backgroundColor: "#15803D", paddingHorizontal: 14, paddingVertical: 10 }}
                  >
                    {confirmMutation.isPending ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 13 }}>
                        {t("Verify and create")}
                      </Text>
                    )}
                  </Pressable>
                  <Pressable disabled={!cooldown.canResend || pending} onPress={resend}>
                    <Text
                      style={{
                        color: cooldown.canResend ? colors.accent : colors.muted,
                        fontFamily: SEMIBOLD,
                        fontSize: 12,
                      }}
                    >
                      {cooldown.canResend ? t("Resend code") : `${t("Resend in")} ${cooldown.secondsLeft}s`}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {stepError ? (
              <StatusBanner
                message={formatApiUserMessage(stepError, t, { fallback: t("Could not create account.") })}
                style={{ marginTop: 4 }}
                variant="error"
              />
            ) : null}
          </View>
        </FormModal>
      ) : null}

      <FormModal
        onClose={() => setSelectedUser(null)}
        title="User details"
        visible={selectedUser != null}
      >
        {selectedUser ? (
          <UserDetailBody
            plan={planFor(selectedUser.user_id)}
            user={selectedUser}
          />
        ) : null}
      </FormModal>
    </View>
  );
}

function UserDetailBody({ user, plan }: { user: AdminUserItem; plan: SubscriberListItem | null }) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const place = placeLine(user);
  const rows: { label: string; value: string }[] = [
    { label: t("Email"), value: user.email },
    { label: t("Mobile number"), value: user.phone || "—" },
    { label: t("Role"), value: roleLabel(user.role, t) },
    {
      label: t("Plan"),
      value: plan
        ? `${plan.plan_name}${plan.amount_paise != null ? ` · ${formatPaiseInr(plan.amount_paise)}` : ""} · ${plan.status_label || plan.status}`
        : t("No plan yet"),
    },
    { label: t("Account"), value: user.is_active ? t("Active") : t("Deactivated") },
    { label: t("Email status"), value: user.is_email_verified ? t("Verified") : t("Not verified") },
    { label: t("Location"), value: place || "—" },
    { label: t("Address"), value: user.address_line1 || "—" },
    { label: t("Joined"), value: formatWhen(user.created_at) },
    { label: t("Last login"), value: formatWhen(user.last_login_at) },
  ];

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: user.is_active ? "#16A34A" : "#DC2626",
          }}
        />
        <Text style={{ flex: 1, color: colors.ink, fontFamily: BOLD, fontSize: 16 }}>{displayName(user)}</Text>
      </View>
      {rows.map((row) => (
        <View
          key={row.label}
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.line,
            paddingTop: 8,
            gap: 2,
          }}
        >
          <Text style={{ color: colors.muted, fontFamily: SEMIBOLD, fontSize: 10 }}>{row.label}</Text>
          <Text style={{ color: colors.ink, fontFamily: REGULAR, fontSize: 13, lineHeight: 18 }}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}
