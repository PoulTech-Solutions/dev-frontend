import axios from "axios";

export function getApiErrorCode(error: unknown): string | undefined {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as { error?: { code?: string } } | undefined;
    return payload?.error?.code;
  }
  return undefined;
}

/** User-facing Mitra errors (maps backend codes where helpful). */
export function formatMitraUserMessage(
  error: unknown,
  t: (key: string) => string,
): string {
  const code = getApiErrorCode(error);
  if (code === "mitra_not_purchased") {
    return t("Farm Mitra requires an active plan. Purchase a plan to add farm units.");
  }
  if (code === "permission_required") {
    return t("Farm Mitra needs owner access. Sign in as a poultry owner or ask support to enable mitra permissions.");
  }
  if (code === "mitra_restore_expired") {
    return t("This farm unit can no longer be restored. The 30-day window has ended.");
  }
  if (code === "mitra_unit_cap") {
    return t("You can register at most 10 farm units. Remove or deactivate one before adding another.");
  }
  return getApiErrorMessage(error) ?? t("Something went wrong. Please try again.");
}

export function getApiErrorMessage(error: unknown): string | undefined {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as {
      error?: { message?: string; details?: Array<{ field?: string; message?: string }> };
    } | undefined;
    const rawDetails = payload?.error?.details;
    const details = Array.isArray(rawDetails)
      ? rawDetails
          .map((d) => d?.message)
          .filter(Boolean)
          .join(" ")
      : undefined;
    return details || payload?.error?.message;
  }
  return undefined;
}