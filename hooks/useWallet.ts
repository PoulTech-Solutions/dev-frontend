import { useEffect } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  adjustAdminWallet,
  applyReferralCode,
  getAdminWallet,
  getMyWallet,
  getReferralProgram,
  listWalletEntries,
  saveReferralProgram,
  type ReferralProgram,
} from "../services/walletService";
import { useAuthStore } from "../store/useAuthStore";
import { canAssignBillingDiscount, canManageBillingSettings, canReadBillingSubscribers } from "../utils/permissions";
import { isMockAuthEnabled } from "./useAuth";

const PAGE = 20;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const walletKeys = {
  all: ["wallet"] as const,
  summary: ["wallet", "summary"] as const,
  entries: ["wallet", "entries"] as const,
  program: ["wallet", "admin", "program"] as const,
  adminUser: (id: string) => ["wallet", "admin", "user", id] as const,
};

/** Demo ("mock-") sessions have no backend account, so they never call the wallet API. */
function useLiveSession() {
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  const isDemo = useAuthStore((s) => Boolean(s.user?.id?.startsWith("mock-")));
  return authenticated && !isDemo && !isMockAuthEnabled;
}

export function useWalletSummary(enabled = true) {
  const live = useLiveSession();
  return useQuery({
    queryKey: walletKeys.summary,
    queryFn: getMyWallet,
    enabled: enabled && live,
    staleTime: 30_000,
  });
}

/** Older entries, after the 20 that come with the summary. */
export function useWalletEntries(enabled: boolean) {
  const live = useLiveSession();
  return useInfiniteQuery({
    queryKey: walletKeys.entries,
    queryFn: ({ pageParam }) => listWalletEntries(pageParam, PAGE),
    initialPageParam: PAGE,
    getNextPageParam: (last) => (last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined),
    enabled: enabled && live,
    staleTime: 30_000,
  });
}

export function useApplyReferralCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => applyReferralCode(code),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: walletKeys.all });
    },
  });
}

export function useReferralProgramAdmin(enabled = true) {
  const role = useAuthStore((s) => s.user?.backendRole);
  const permissions = useAuthStore((s) => s.user?.permissions);
  const live = useLiveSession();
  return useQuery({
    queryKey: walletKeys.program,
    queryFn: getReferralProgram,
    enabled: enabled && live && canManageBillingSettings(role, permissions),
    staleTime: 30_000,
  });
}

export function useSaveReferralProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (program: ReferralProgram) => saveReferralProgram(program),
    onSuccess: async (saved) => {
      queryClient.setQueryData(walletKeys.program, saved);
      await queryClient.invalidateQueries({ queryKey: walletKeys.summary });
    },
  });
}

export function useAdminWallet(userId: string) {
  const role = useAuthStore((s) => s.user?.backendRole);
  const permissions = useAuthStore((s) => s.user?.permissions);
  const live = useLiveSession();
  const id = userId.trim();
  return useQuery({
    queryKey: walletKeys.adminUser(id),
    queryFn: () => getAdminWallet(id),
    enabled: live && UUID_RE.test(id) && canReadBillingSubscribers(role, permissions),
    staleTime: 10_000,
    retry: false,
  });
}

export function useAdjustAdminWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adjustAdminWallet,
    onSuccess: (view) => {
      queryClient.setQueryData(walletKeys.adminUser(view.user_id), view);
    },
  });
}

export function canAdjustWallets(role?: string | null, permissions?: readonly string[] | null) {
  return canAssignBillingDiscount(role, permissions);
}

export { UUID_RE as WALLET_USER_ID_RE };

/**
 * Applies a referral code typed at signup once the new account is signed in.
 * Mount once inside the signed-in layout.
 */
export function useApplyPendingReferral() {
  const live = useLiveSession();
  const email = useAuthStore((s) => s.user?.email ?? null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!live || !email) return;
    let cancelled = false;
    void (async () => {
      const { clearPendingReferral, takePendingReferral } = await import("../utils/pendingReferral");
      const code = await takePendingReferral(email);
      if (!code || cancelled) return;
      try {
        await applyReferralCode(code);
        await clearPendingReferral();
        await queryClient.invalidateQueries({ queryKey: walletKeys.all });
      } catch (err) {
        // A 4xx answer is final (wrong code, window closed, already used): stop retrying.
        // Network or server trouble keeps the code for the next sign-in.
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status && status >= 400 && status < 500 && status !== 429) await clearPendingReferral();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [live, email, queryClient]);
}
