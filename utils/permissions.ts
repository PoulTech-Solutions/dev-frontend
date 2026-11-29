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
  return r === "user" || r === "farm_owner";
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

export { MARKET_RATES_MANAGE };