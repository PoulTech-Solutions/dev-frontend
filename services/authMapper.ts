import type { AuthUser, UserRole } from "../store/useAuthStore";

/** Maps backend RBAC names to UI roles used in Expo routes. */
export function mapBackendRole(role: string | undefined | null): UserRole {
  const r = (role ?? "user").toLowerCase();
  // Phase-1 Mitra: `user` and farm roles can own units / daily records / billing.
  if (r === "user" || r === "farm_owner" || r === "farm_member") return "poultry_owner";
  if (r === "admin" || r === "super_admin" || r === "staff") return "admin";
  return "customer";
}

export function mapProfileToAuthUser(profile: Record<string, unknown>): AuthUser {
  const first = String(profile.first_name ?? "").trim();
  const last = String(profile.last_name ?? "").trim();
  const name = [first, last].filter(Boolean).join(" ") || String(profile.email ?? "User");
  const backendRole = String(profile.role ?? "user");
  const rawPerms = profile.permissions;
  const permissions = Array.isArray(rawPerms)
    ? rawPerms.map((p) => String(p)).filter(Boolean)
    : undefined;
  const mitraPurchased =
    typeof profile.mitra_purchased === "boolean" ? profile.mitra_purchased : true;
  return {
    id: String(profile.user_id ?? profile.id ?? ""),
    name,
    backendRole,
    email: profile.email ? String(profile.email) : undefined,
    phone: profile.phone ? String(profile.phone) : undefined,
    city: profile.village_city ? String(profile.village_city) : undefined,
    state: profile.state ? String(profile.state) : undefined,
    district: profile.district ? String(profile.district) : undefined,
    tehsil: profile.tehsil ? String(profile.tehsil) : undefined,
    pincode: profile.pincode ? String(profile.pincode) : undefined,
    farmName: profile.region ? String(profile.region) : undefined,
    role: mapBackendRole(backendRole),
    permissions,
    mitraPurchased,
    isProfileComplete: Boolean(profile.is_profile_complete),
    mustVerifyEmail: Boolean(profile.must_verify_email),
    paymentAccountHolder: profile.payment_account_holder
      ? String(profile.payment_account_holder)
      : undefined,
    paymentBankName: profile.payment_bank_name ? String(profile.payment_bank_name) : undefined,
    paymentAccountNumber: profile.payment_account_number
      ? String(profile.payment_account_number)
      : undefined,
    paymentIfsc: profile.payment_ifsc ? String(profile.payment_ifsc) : undefined,
    paymentUpiId: profile.payment_upi_id ? String(profile.payment_upi_id) : undefined,
    paymentDetailsComplete: Boolean(profile.payment_details_complete),
  };
}