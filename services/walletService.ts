import { api } from "./api";

/** Programme rules set by Poultech admins (all money in paise). */
export interface ReferralProgram {
  enabled: boolean;
  referrer_reward_paise: number;
  referee_reward_paise: number;
  /** Share of a plan's payable amount the wallet may cover, 0–100. */
  wallet_max_checkout_percent: number;
  /** Days after signup during which a friend's code can still be added. */
  apply_window_days: number;
}

export type WalletEntryKind =
  | "referral_reward"
  | "referral_welcome"
  | "referral_reversal"
  | "checkout_hold"
  | "checkout_refund"
  | "admin_credit"
  | "admin_debit"
  | string;

export interface WalletEntry {
  id: string;
  /** Positive = money in, negative = money out. */
  amount_paise: number;
  kind: WalletEntryKind;
  /** pending = reserved for a checkout that is still open. */
  status: "posted" | "pending" | "void" | string;
  description: string;
  created_at: string;
}

export interface ReferralSummary {
  code: string;
  share_message: string;
  invited_count: number;
  rewarded_count: number;
  pending_count: number;
  earned_paise: number;
  referred_by_code: string | null;
  can_apply_code: boolean;
  apply_code_until: string | null;
}

export interface WalletSummary {
  balance_paise: number;
  held_paise: number;
  lifetime_earned_paise: number;
  referral: ReferralSummary;
  program: ReferralProgram;
  entries: WalletEntry[];
  entries_total: number;
}

export interface WalletEntryPage {
  items: WalletEntry[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminWalletView {
  user_id: string;
  email: string | null;
  balance_paise: number;
  held_paise: number;
  referral_code: string | null;
  entries: WalletEntry[];
}

export const REFERRAL_CODE_LENGTH = 8;

/** Uppercase, letters and digits only; same rule the backend applies. */
export function normalizeReferralCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, REFERRAL_CODE_LENGTH);
}

export async function getMyWallet(): Promise<WalletSummary> {
  const { data } = await api.get<WalletSummary>("/wallet");
  return data;
}

export async function listWalletEntries(offset: number, limit = 20): Promise<WalletEntryPage> {
  const { data } = await api.get<WalletEntryPage>("/wallet/entries", { params: { offset, limit } });
  return data;
}

export async function applyReferralCode(code: string): Promise<ReferralSummary> {
  const { data } = await api.post<ReferralSummary>("/wallet/referral/apply", {
    code: normalizeReferralCode(code),
  });
  return data;
}

export async function getReferralProgram(): Promise<ReferralProgram> {
  const { data } = await api.get<ReferralProgram>("/wallet/admin/settings");
  return data;
}

export async function saveReferralProgram(program: ReferralProgram): Promise<ReferralProgram> {
  const { data } = await api.put<ReferralProgram>("/wallet/admin/settings", program);
  return data;
}

export async function getAdminWallet(userId: string): Promise<AdminWalletView> {
  const { data } = await api.get<AdminWalletView>(`/wallet/admin/users/${encodeURIComponent(userId)}`);
  return data;
}

export async function adjustAdminWallet(input: {
  userId: string;
  amountPaise: number;
  reason: string;
  idempotencyKey: string;
}): Promise<AdminWalletView> {
  const { data } = await api.post<AdminWalletView>(
    `/wallet/admin/users/${encodeURIComponent(input.userId)}/adjust`,
    {
      amount_paise: input.amountPaise,
      reason: input.reason,
      idempotency_key: input.idempotencyKey,
    },
  );
  return data;
}

export function newIdempotencyKey(prefix = "adj") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}
