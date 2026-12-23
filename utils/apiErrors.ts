import axios from "axios";

export type ApiErrorKind = "network" | "timeout" | "http" | "unknown";

export type ParsedApiError = {
  code?: string;
  message?: string;
  details: string[];
  status?: number;
  requestId?: string;
  kind: ApiErrorKind;
  retryAfterSeconds?: number;
};

type Translate = (key: string) => string;

function identityT(key: string): string {
  return key;
}

function cleanBackendValidationText(raw: string): string {
  return raw
    .replace(/^Value error,\s*/i, "")
    .replace(/^String should have at least \d+ characters?,?\s*/i, "")
    .trim();
}

/** Backend `details` is a field list on 422, or a plain object (e.g. already_signed_in). */
function billingPurgeDetailsHint(details: unknown): string | undefined {
  if (!details || typeof details !== "object" || Array.isArray(details)) return undefined;
  const row = details as {
    open_invoices?: { invoice_no?: string; balance_inr?: string }[];
  };
  if (!Array.isArray(row.open_invoices) || !row.open_invoices.length) return undefined;
  const parts = row.open_invoices
    .map((inv) => {
      const no = inv.invoice_no ?? "";
      const bal = inv.balance_inr ?? "";
      return bal ? `${no} (₹${bal})` : no;
    })
    .filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

function fieldErrorLines(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  return details
    .map((d) => {
      if (!d || typeof d !== "object") return "";
      const row = d as { field?: string; message?: string };
      const msg = row.message ? cleanBackendValidationText(row.message) : "";
      if (!msg) return "";
      const field = (row.field ?? "").replace(/^body\.?/, "").trim();
      return field ? `${field}: ${msg}` : msg;
    })
    .filter((m): m is string => Boolean(m));
}

function isTechnicalAxiosMessage(message: string | undefined): boolean {
  if (!message) return true;
  return /request failed with status code|network error|timeout of \d+ms exceeded|ECONNREFUSED|ERR_/i.test(
    message,
  );
}

export function parseApiError(error: unknown): ParsedApiError {
  if (!axios.isAxiosError(error)) {
    const message = error instanceof Error ? error.message : undefined;
    return { message, details: [], kind: "unknown" };
  }

  if (error.code === "ECONNABORTED" || /timeout/i.test(error.message)) {
    return { details: [], kind: "timeout", message: error.message };
  }

  if (!error.response) {
    return { details: [], kind: "network", message: error.message };
  }

  const payload = error.response.data as
    | {
        error?: {
          message?: string;
          code?: string;
          request_id?: string;
          details?: unknown;
        };
        detail?: unknown;
        message?: unknown;
      }
    | undefined;

  const details = fieldErrorLines(payload?.error?.details);
  const objectDetailHint = billingPurgeDetailsHint(payload?.error?.details);
  const retryRaw = error.response.headers?.["retry-after"];
  const retryAfterSeconds =
    typeof retryRaw === "string" && /^\d+$/.test(retryRaw) ? Number(retryRaw) : undefined;

  let message = payload?.error?.message;
  if (!message && typeof payload?.detail === "string") message = payload.detail;
  if (!message && typeof payload?.message === "string") message = payload.message;
  if (!message && Array.isArray(payload?.detail)) {
    message = payload.detail
      .map((item) =>
        typeof item === "object" && item !== null && "msg" in item
          ? String((item as { msg: string }).msg)
          : String(item),
      )
      .join(" ");
  }

  const extraDetails = objectDetailHint ? [objectDetailHint] : [];
  return {
    code: payload?.error?.code,
    message: message ? cleanBackendValidationText(message) : undefined,
    details: [...details, ...extraDetails],
    status: error.response.status,
    requestId: payload?.error?.request_id,
    kind: "http",
    retryAfterSeconds,
  };
}

/** Map known backend codes to clear copy (English keys for `t()`). */
function messageForCode(code: string | undefined, t: Translate): string | undefined {
  if (!code) return undefined;
  switch (code) {
    case "mitra_not_purchased":
      return t("Farm Mitra requires an active plan. Purchase a plan to add farm units.");
    case "permission_required":
      return t(
        "Farm Mitra needs owner access. Sign in as a poultry owner or ask support to enable mitra permissions.",
      );
    case "mitra_restore_expired":
      return t("This farm unit can no longer be restored. The 30-day window has ended.");
    case "mitra_unit_cap":
      return t("You can register at most 10 farm units. Remove or deactivate one before adding another.");
    case "mitra_unit_billing_blocks_purge":
      return t(
        "This shed has Bill Book invoices on file. They stay for audit. Restore the shed to collect or cancel invoices, or leave it in Trash. Permanent delete is only allowed when no bills were ever issued.",
      );
    case "mitra_billing_use_void":
      return t("Bill lines cannot be deleted. Cancel the invoice instead.");
    case "schema_outdated":
      return t(
        "The API database needs a migration. Ask your admin to run alembic upgrade head, then restart the API.",
      );
    case "already_signed_in":
      return t(
        "This account is already signed in elsewhere. On the login screen, choose Sign in on this device, or sign out in the other tab first.",
      );
    case "invalid_google_token":
      return t("Google sign-in was rejected. Try again, or use email login.");
    case "google_not_configured":
      return t("Google sign-in is not available right now. Use email login instead.");
    case "unverified_google_email":
      return t("Google did not confirm this email. Use a verified Google account.");
    case "missing_token":
    case "invalid_token":
      return t("Your session expired. Please sign in again.");
    case "profile_location_required":
      return t("Add your location in Profile so we can show rates for your area.");
    case "market_data_unavailable":
      return t("Market rates are not available yet. Please try again later.");
    case "rate_limit_exceeded":
    case "too_many_requests":
      return t("Too many requests. Please wait a moment and try again.");
    default:
      return undefined;
  }
}

export type FormatApiUserMessageOptions = {
  /** Override generic fallback */
  fallback?: string;
  /** Prefer Mitra-specific wording for permission codes (default true when domain=mitra) */
  domain?: "general" | "mitra" | "auth" | "billing" | "market";
};

/**
 * Single user-facing string for any API/unknown error.
 * Never returns raw Axios status text when a clearer message exists.
 */
export function formatApiUserMessage(
  error: unknown,
  t: Translate = identityT,
  options?: FormatApiUserMessageOptions,
): string {
  const parsed = parseApiError(error);
  const fallback = options?.fallback ?? t("Something went wrong. Please try again.");

  if (parsed.kind === "timeout") {
    return t("The server took too long to respond. Please try again.");
  }
  if (parsed.kind === "network") {
    return t("Cannot reach the server. Check that the API is running and try again.");
  }

  if (parsed.details.length) {
    return parsed.details.join(" ");
  }

  const mapped = messageForCode(parsed.code, t);
  if (mapped) return mapped;

  if (parsed.status === 429) {
    const base = parsed.message ?? t("Too many requests. Please wait a moment and try again.");
    if (parsed.retryAfterSeconds) {
      return `${base} ${t("Try again in about {seconds} seconds.")}`.replace(
        "{seconds}",
        String(parsed.retryAfterSeconds),
      );
    }
    return base;
  }

  if (parsed.status === 503) {
    return parsed.message ?? t("The service is temporarily unavailable. Please try again shortly.");
  }

  if (parsed.message && !isTechnicalAxiosMessage(parsed.message)) {
    return parsed.message;
  }

  if (parsed.status === 401) {
    return t("Your session expired. Please sign in again.");
  }
  if (parsed.status === 403) {
    return t("You do not have permission to do that.");
  }
  if (parsed.status === 404) {
    return t("We could not find what you asked for.");
  }

  return fallback;
}

export function getApiErrorCode(error: unknown): string | undefined {
  return parseApiError(error).code;
}

/** Raw backend message / field details (no code maps). Prefer `formatApiUserMessage` for UI. */
export function getApiErrorMessage(error: unknown): string | undefined {
  const parsed = parseApiError(error);
  if (parsed.kind === "network" || parsed.kind === "timeout") {
    return formatApiUserMessage(error, identityT);
  }
  if (parsed.details.length) return parsed.details.join(" ");
  if (parsed.message && !isTechnicalAxiosMessage(parsed.message)) return parsed.message;
  return undefined;
}

/** User-facing Mitra errors (maps backend codes where helpful). */
export function formatMitraUserMessage(error: unknown, t: Translate): string {
  return formatApiUserMessage(error, t, {
    domain: "mitra",
    fallback: t("Something went wrong. Please try again."),
  });
}
