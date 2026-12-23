import { api } from "./api";
import { mapBackendRole, mapProfileToAuthUser } from "./authMapper";
import type { AuthUser } from "../store/useAuthStore";
import { syncOtpEnabledFromApi } from "../utils/apiConfig";

export interface AuthPublicConfig {
  otp_enabled: boolean;
}

/** Unauthenticated — call on login screen so OTP UI matches OTP_ENABLED on the API. */
export async function fetchAuthPublicConfig(): Promise<AuthPublicConfig> {
  const { data } = await api.get<AuthPublicConfig>("/auth/config");
  syncOtpEnabledFromApi(data.otp_enabled);
  return data;
}

export interface OtpChallenge {
  otp_required?: boolean;
  otp_session_id: string;
  purpose: string;
  expires_in?: number;
  resend_after?: number;
  masked_destination?: string;
  hint?: string;
}

export interface SignupCompleteResponse {
  otp_required: false;
  message: string;
}

export type SignupResponse = OtpChallenge | SignupCompleteResponse;

export function isTokenPayload(value: unknown): value is TokenPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    "access_token" in value &&
    typeof (value as TokenPayload).access_token === "string" &&
    (value as TokenPayload).access_token.length > 0
  );
}

export function isSignupComplete(value: SignupResponse): value is SignupCompleteResponse {
  return "otp_required" in value && value.otp_required === false;
}

export interface TokenPayload {
  access_token: string;
  token_type?: string;
  expires_in?: number;
  role?: string;
  session_id?: string;
  must_change_password?: boolean;
  must_verify_email?: boolean;
  refresh_token?: string;
}

export interface LoginChallengeOptions {
  remember_me?: boolean;
  confirm_device_switch?: boolean;
}

export interface VerifyLoginOtpOptions {
  remember_me?: boolean;
  confirm_device_switch?: boolean;
}

export interface SendOtpResponse {
  message: string;
}

export interface VerifyOtpResponse {
  access_token: string;
  user: AuthUser;
}

export interface AuthResponse {
  access_token: string;
  user: AuthUser & { is_new_user?: boolean };
  is_new_user?: boolean;
}

export interface SignupRequestBody {
  email: string;
  password: string;
  confirm_password: string;
  first_name: string;
  last_name: string;
  phone: string;
}

export async function signup(body: SignupRequestBody): Promise<SignupResponse> {
  const { data } = await api.post<SignupResponse>("/auth/signup", body);
  return data;
}

export async function verifySignupEmail(
  otp_session_id: string,
  otp: string,
): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>("/auth/verify-email", {
    otp_session_id,
    otp,
    purpose: "signup",
  });
  return data;
}

export async function resendOtpChallenge(
  otp_session_id: string,
  purpose: string,
): Promise<OtpChallenge> {
  const { data } = await api.post<OtpChallenge>("/auth/resend-otp", {
    otp_session_id,
    purpose,
  });
  return data;
}

export type LoginChallengeResult = OtpChallenge | TokenPayload;

export async function loginChallenge(
  email: string,
  password: string,
  options?: LoginChallengeOptions,
): Promise<LoginChallengeResult> {
  const { data } = await api.post<LoginChallengeResult>("/auth/login", {
    email,
    password,
    remember_me: options?.remember_me ?? false,
    confirm_device_switch: options?.confirm_device_switch ?? false,
  });
  return data;
}

export async function verifyLoginOtp(
  otp_session_id: string,
  otp: string,
  options?: VerifyLoginOtpOptions,
): Promise<TokenPayload> {
  const { data } = await api.post<TokenPayload>("/auth/verify-otp", {
    otp_session_id,
    otp,
    purpose: "login",
    remember_me: options?.remember_me ?? false,
    confirm_device_switch: options?.confirm_device_switch ?? false,
  });
  return data;
}

/** Rotate access token using HttpOnly refresh cookie (web) or body token (native). */
export async function refreshAccessToken(refreshToken?: string | null): Promise<TokenPayload> {
  const body = refreshToken ? { refresh_token: refreshToken } : {};
  const { data } = await api.post<TokenPayload>("/auth/refresh", body, {
    headers: { "X-Poultech-Refresh": "1" },
    skipAuthRefresh: true,
  });
  return data;
}

/** Revokes current server session and clears refresh cookie. */
export async function logoutSession(accessToken?: string | null): Promise<void> {
  await api.post("/auth/logout", null, {
    skipAuthRefresh: true,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
  });
}

export async function fetchProfile(accessToken: string): Promise<AuthUser> {
  const { data } = await api.get<Record<string, unknown>>("/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return mapProfileToAuthUser(data);
}

export async function googleLogin(idToken: string): Promise<AuthResponse> {
  const { data } = await api.post<
    TokenPayload & { is_new_user?: boolean; auth_provider?: string }
  >("/auth/google", {
    id_token: idToken,
  });
  const user = await mapProfileFromToken(data);
  return {
    access_token: data.access_token,
    user,
    is_new_user: Boolean(data.is_new_user),
  };
}

export async function changePassword(body: {
  current_password: string;
  password: string;
  confirm_password: string;
}): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>("/auth/password/change", body);
  return data;
}

export async function patchMyProfile(body: {
  first_name?: string;
  last_name?: string;
  phone?: string;
  village_city?: string;
  state?: string;
  district?: string;
  tehsil?: string;
  pincode?: string;
  region?: string;
  preferred_language?: string;
  payment_account_holder?: string;
  payment_bank_name?: string;
  payment_account_number?: string;
  payment_ifsc?: string;
  payment_upi_id?: string;
}): Promise<AuthUser> {
  const payload: Record<string, string> = {};
  const paymentKeys = new Set([
    "payment_account_holder",
    "payment_bank_name",
    "payment_account_number",
    "payment_ifsc",
    "payment_upi_id",
  ]);
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined) continue;
    if (paymentKeys.has(key)) {
      payload[key] = typeof value === "string" ? value.trim() : "";
      continue;
    }
    if (typeof value === "string" && value.trim()) payload[key] = value.trim();
  }
  const { data } = await api.patch<Record<string, unknown>>("/me/profile", payload);
  return mapProfileToAuthUser(data);
}

async function mapProfileFromToken(tokens: TokenPayload): Promise<AuthUser> {
  try {
    return await fetchProfile(tokens.access_token);
  } catch {
    return {
      id: tokens.session_id ?? "unknown",
      name: "User",
      role: mapBackendRole(tokens.role),
    };
  }
}

// Legacy export used for phone demo — not supported by backend yet.
export async function sendOtp(_phone: string): Promise<SendOtpResponse> {
  throw new Error("Phone OTP is not available. Sign in with email and password.");
}

export interface ForgotPasswordResult extends SendOtpResponse {
  otp_session_id?: string;
  masked_destination?: string;
  resend_after?: number;
}

export async function forgotPassword(email: string): Promise<ForgotPasswordResult> {
  const { data } = await api.post<OtpChallenge>("/auth/forgot-password", { email });
  const hint = data.hint ?? "If an account exists, we sent a verification code to your email.";
  return {
    message: hint,
    otp_session_id: data.otp_session_id,
    masked_destination: data.masked_destination,
    resend_after: data.resend_after,
  };
}

export async function resetPassword(body: {
  otp_session_id?: string;
  otp?: string;
  email?: string;
  password: string;
  confirm_password: string;
}): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>("/auth/reset-password", body);
  return data;
}

export async function verifyOtp(
  otp_session_id: string,
  otp: string,
  purpose = "login",
): Promise<VerifyOtpResponse> {
  const { data } = await api.post<TokenPayload>("/auth/verify-otp", {
    otp_session_id,
    otp,
    purpose,
  });
  const user = await fetchProfile(data.access_token);
  return { access_token: data.access_token, user };
}

/** Soft-deleted account → email OTP challenge (same shape as forgot-password). */
export type AccountRestoreStartResult = ForgotPasswordResult & { access_token?: string };

export async function requestAccountRestore(email: string): Promise<AccountRestoreStartResult> {
  const { data } = await api.post<OtpChallenge & TokenPayload>("/auth/restore", { email });
  if (isTokenPayload(data)) {
    return {
      message: "Account restored.",
      access_token: data.access_token,
    };
  }
  const challenge = data as OtpChallenge;
  return {
    message: challenge.hint ?? "If an account can be restored, we sent a code to your email.",
    otp_session_id: challenge.otp_session_id,
    masked_destination: challenge.masked_destination,
    resend_after: challenge.resend_after,
  };
}

/** Confirm restore OTP → new session tokens. */
export async function confirmAccountRestore(
  otp_session_id: string,
  otp: string,
): Promise<AuthResponse> {
  const { data } = await api.post<TokenPayload>("/auth/restore/confirm", {
    otp_session_id,
    otp,
    purpose: "restore",
  });
  const user = await mapProfileFromToken(data);
  return { access_token: data.access_token, user };
}

export type EmailChangeStartResult = OtpChallenge | (TokenPayload & { profile?: Record<string, unknown> });

export async function startEmailChange(body: {
  email: string;
  password: string;
}): Promise<EmailChangeStartResult> {
  const { data } = await api.post<EmailChangeStartResult>("/me/email", body);
  return data;
}

export async function confirmEmailChange(body: {
  otp_session_id: string;
  otp: string;
}): Promise<AuthResponse> {
  const { data } = await api.post<
    TokenPayload & { profile?: Record<string, unknown> }
  >("/me/email/confirm", body);
  const user = data.profile
    ? mapProfileToAuthUser(data.profile)
    : await mapProfileFromToken(data);
  return { access_token: data.access_token, user };
}

export interface AuthSessionItem {
  session_id: string;
  created_at: string;
  last_used_at: string;
  expires_at: string;
  user_agent?: string | null;
  ip_address?: string | null;
  current?: boolean;
}

export async function listMySessions(): Promise<{
  items: AuthSessionItem[];
  one_device_at_a_time?: boolean;
}> {
  const { data } = await api.get<{ items: AuthSessionItem[]; one_device_at_a_time?: boolean }>(
    "/me/sessions",
  );
  return data;
}

export async function revokeMySession(sessionId: string): Promise<void> {
  await api.delete(`/me/sessions/${sessionId}`);
}

export async function deleteMyAccount(password: string): Promise<{ message: string }> {
  const { data } = await api.delete<{ message: string }>("/me", { data: { password } });
  return data;
}