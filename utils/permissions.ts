const MARKET_RATES_MANAGE = "market:rates:manage";

function roleName(backendRole: string | undefined | null): string {
  return (backendRole ?? "").toLowerCase();
}

function hasPermission(codes: readonly string[] | undefined, code: string, fallback: boolean): boolean {
  if (codes && codes.length > 0) return codes.includes(code);
  return fallback;
}

function isOwnerFarmerRole(backendRole: string | undefined | null): boolean {
  const r = roleName(backendRole);
  return r === "user" || r === "farmer" || r === "farm_owner" || r === "farm_member" || r === "";
}

/** Owner Farm Mitra (not staff/admin — those use admin dashboard only). */
export function canReadMitra(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
  mitraPurchased = true,
): boolean {
  if (mitraPurchased === false) return false;
  if (!isOwnerFarmerRole(backendRole)) return false;
  return hasPermission(permissionCodes ?? undefined, "mitra:read", true);
}

export function canWriteMitra(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
  mitraPurchased = true,
): boolean {
  if (mitraPurchased === false) return false;
  if (!isOwnerFarmerRole(backendRole)) return false;
  return hasPermission(permissionCodes ?? undefined, "mitra:write", true);
}

/** Same as write — owners add, edit, remove, restore their own units (not staff/admin). */
export function canDeleteMitra(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
  mitraPurchased = true,
): boolean {
  return canWriteMitra(backendRole, permissionCodes, mitraPurchased);
}

export function canManageMarketRates(backendRole: string | undefined | null): boolean {
  const r = roleName(backendRole);
  return r === "staff" || r === "admin" || r === "super_admin";
}

export function canManageStaff(backendRole: string | undefined | null): boolean {
  const r = roleName(backendRole);
  return r === "admin" || r === "super_admin";
}

/** Matches backend permission admin:mitra:read (admin + super_admin). */
export function canReadAdminMitraDashboard(backendRole: string | undefined | null): boolean {
  const r = roleName(backendRole);
  return r === "admin" || r === "super_admin";
}

export function canListDirectory(backendRole: string | undefined | null): boolean {
  const r = roleName(backendRole);
  return r === "staff" || r === "admin" || r === "super_admin";
}

export function canManageAdmins(backendRole: string | undefined | null): boolean {
  return roleName(backendRole) === "super_admin";
}

export function isInternalAccount(backendRole: string | undefined | null): boolean {
  const r = roleName(backendRole);
  return r === "staff" || r === "admin" || r === "super_admin";
}

/** Matches backend `billing:checkout`. */
export function canPurchaseSubscription(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  const roleFallback = r === "user" || r === "farmer" || r === "farm_owner" || r === "farm_member" || r === "";
  return hasPermission(permissionCodes ?? undefined, "billing:checkout", roleFallback);
}

/** Matches backend `billing:plans:manage`. */
export function canManageBillingPlans(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  return hasPermission(permissionCodes ?? undefined, "billing:plans:manage", r === "admin" || r === "super_admin");
}

/** Matches backend `billing:subscribers:read`. */
export function canReadBillingSubscribers(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  return hasPermission(
    permissionCodes ?? undefined,
    "billing:subscribers:read",
    r === "staff" || r === "admin" || r === "super_admin",
  );
}

/** Matches backend `billing:coupons:manage`. */
export function canManageBillingCoupons(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  return hasPermission(permissionCodes ?? undefined, "billing:coupons:manage", r === "admin" || r === "super_admin");
}

/** Matches backend `billing:discount:assign`. */
export function canAssignBillingDiscount(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  return hasPermission(permissionCodes ?? undefined, "billing:discount:assign", r === "admin" || r === "super_admin");
}

/** Matches backend `billing:refund:request`. */
export function canRequestBillingRefund(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  return hasPermission(
    permissionCodes ?? undefined,
    "billing:refund:request",
    r === "staff" || r === "admin" || r === "super_admin",
  );
}

/** Matches backend `billing:refund:approve`. */
export function canApproveBillingRefund(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  return hasPermission(permissionCodes ?? undefined, "billing:refund:approve", r === "admin" || r === "super_admin");
}

/** @deprecated Prefer canRequestBillingRefund / canApproveBillingRefund. */
export function canManageBillingRefunds(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  return (
    canRequestBillingRefund(backendRole, permissionCodes) ||
    canApproveBillingRefund(backendRole, permissionCodes)
  );
}

/** Matches backend `billing:settings:manage`. */
export function canManageBillingSettings(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  return hasPermission(permissionCodes ?? undefined, "billing:settings:manage", r === "admin" || r === "super_admin");
}

/** Matches backend `billing:leads:read`. */
export function canReadBillingLeads(
  backendRole: string | undefined | null,
  permissionCodes?: readonly string[] | null,
): boolean {
  const r = roleName(backendRole);
  return hasPermission(
    permissionCodes ?? undefined,
    "billing:leads:read",
    r === "staff" || r === "admin" || r === "super_admin",
  );
}

export { MARKET_RATES_MANAGE };
