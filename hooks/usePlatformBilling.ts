import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveAdminRefund,
  assignAdminCheckoutDiscount,
  createAdminBillingPlan,
  createAdminCoupon,
  createAdminRefundRequest,
  executeAdminRefund,
  getAdminBillingSetting,
  getMySubscription,
  listAdminBillingPlans,
  listAdminLeads,
  listAdminPayments,
  listAdminRefundRequests,
  listAdminSubscribers,
  listBillingPlans,
  patchAdminBillingSetting,
  purchasePlanMock,
  recordBillingLead,
  rejectAdminRefund,
  updateAdminBillingPlan,
  type PlanInterval,
} from "../services/platformBillingService";
import { isMockAuthEnabled } from "./useAuth";
import { useAuthStore } from "../store/useAuthStore";
import {
  canApproveBillingRefund,
  canAssignBillingDiscount,
  canManageBillingCoupons,
  canManageBillingPlans,
  canManageBillingSettings,
  canPurchaseSubscription,
  canReadBillingLeads,
  canReadBillingSubscribers,
  canRequestBillingRefund,
} from "../utils/permissions";

function useBillingAuth() {
  const role = useAuthStore((s) => s.user?.backendRole);
  const permissions = useAuthStore((s) => s.user?.permissions);
  return { role, permissions };
}

export function useBillingPlans(enabled = true) {
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ["billing", "plans"],
    queryFn: listBillingPlans,
    enabled: enabled && authenticated && !isMockAuthEnabled,
    staleTime: 60_000,
  });
}

export function useMySubscription(enabled = true) {
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  const { role, permissions } = useBillingAuth();
  const canBuy = canPurchaseSubscription(role, permissions);
  return useQuery({
    queryKey: ["billing", "subscription"],
    queryFn: getMySubscription,
    enabled: enabled && authenticated && canBuy && !isMockAuthEnabled,
    staleTime: 30_000,
  });
}

export function usePurchasePlan() {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: ({ planId, couponCode }: { planId: string; couponCode?: string }) =>
      purchasePlanMock(planId, couponCode?.trim() || undefined),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["billing"] }),
        queryClient.invalidateQueries({ queryKey: ["auth", "me"] }),
      ]);
      if (accessToken) {
        try {
          const { fetchProfile } = await import("../services/authService");
          const profile = await fetchProfile(accessToken);
          await setUser(profile);
        } catch {
          // Purchase succeeded; profile refresh can retry on next hydrate.
        }
      }
    },
  });
}

export function useRecordPlansViewed() {
  return useMutation({
    mutationFn: () => recordBillingLead("viewed_plans"),
  });
}

export function useAdminBillingPlans(enabled = true) {
  const { role, permissions } = useBillingAuth();
  return useQuery({
    queryKey: ["billing", "admin", "plans"],
    queryFn: () => listAdminBillingPlans({ limit: 50, offset: 0 }),
    enabled: enabled && canManageBillingPlans(role, permissions) && !isMockAuthEnabled,
    staleTime: 20_000,
  });
}

export function useCreateBillingPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      code: string;
      name: string;
      price_paise: number;
      farm_limit?: number | null;
      discount_percent?: number;
      interval: PlanInterval;
      description?: string;
    }) => createAdminBillingPlan(body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["billing", "admin", "plans"] }),
        queryClient.invalidateQueries({ queryKey: ["billing", "plans"] }),
      ]);
    },
  });
}

export function useUpdateBillingPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      planId,
      body,
    }: {
      planId: string;
      body: Partial<{
        name: string;
        description: string | null;
        price_paise: number;
      farm_limit: number | null;
      discount_percent: number;
        trial_days: number;
        is_active: boolean;
      }>;
    }) => updateAdminBillingPlan(planId, body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["billing", "admin", "plans"] }),
        queryClient.invalidateQueries({ queryKey: ["billing", "plans"] }),
      ]);
    },
  });
}

export function useAdminSubscribers(enabled = true) {
  const { role, permissions } = useBillingAuth();
  return useQuery({
    queryKey: ["billing", "admin", "subscribers"],
    queryFn: () => listAdminSubscribers({ limit: 50, offset: 0 }),
    enabled: enabled && canReadBillingSubscribers(role, permissions) && !isMockAuthEnabled,
    staleTime: 15_000,
  });
}

export function useAdminPayments(enabled = true) {
  const { role, permissions } = useBillingAuth();
  return useQuery({
    queryKey: ["billing", "admin", "payments"],
    queryFn: () => listAdminPayments({ limit: 50, offset: 0 }),
    enabled: enabled && canReadBillingSubscribers(role, permissions) && !isMockAuthEnabled,
    staleTime: 15_000,
  });
}

export function useAdminLeads(enabled = true) {
  const { role, permissions } = useBillingAuth();
  return useQuery({
    queryKey: ["billing", "admin", "leads"],
    queryFn: () => listAdminLeads({ limit: 50, offset: 0 }),
    enabled: enabled && canReadBillingLeads(role, permissions) && !isMockAuthEnabled,
    staleTime: 15_000,
  });
}

export function useAdminRefundRequests(enabled = true) {
  const { role, permissions } = useBillingAuth();
  return useQuery({
    queryKey: ["billing", "admin", "refunds"],
    queryFn: () => listAdminRefundRequests({ limit: 50, offset: 0 }),
    enabled: enabled && canRequestBillingRefund(role, permissions) && !isMockAuthEnabled,
    staleTime: 15_000,
  });
}

export function useCreateAdminCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createAdminCoupon,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["billing", "admin"] });
    },
  });
}

export function useAssignCheckoutDiscount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      percent_off,
      reason,
    }: {
      userId: string;
      percent_off: number;
      reason?: string;
    }) => assignAdminCheckoutDiscount(userId, { percent_off, reason: reason ?? null }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["billing", "admin"] });
    },
  });
}

export function useCreateAdminRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createAdminRefundRequest,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["billing", "admin", "refunds"] });
    },
  });
}

export function useApproveAdminRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      assigned_executor_id,
      approval_note,
    }: {
      requestId: string;
      assigned_executor_id: string;
      approval_note?: string;
    }) => approveAdminRefund(requestId, { assigned_executor_id, approval_note }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["billing", "admin", "refunds"] });
    },
  });
}

export function useRejectAdminRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, reason }: { requestId: string; reason: string }) =>
      rejectAdminRefund(requestId, { rejection_reason: reason }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["billing", "admin", "refunds"] });
    },
  });
}

export function useExecuteAdminRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => executeAdminRefund(requestId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["billing", "admin", "refunds"] });
      await queryClient.invalidateQueries({ queryKey: ["billing", "admin", "payments"] });
    },
  });
}

export function useAdminBillingSetting(key: string, enabled = true) {
  const { role, permissions } = useBillingAuth();
  return useQuery({
    queryKey: ["billing", "admin", "settings", key],
    queryFn: () => getAdminBillingSetting(key),
    enabled: enabled && Boolean(key) && canManageBillingSettings(role, permissions) && !isMockAuthEnabled,
    staleTime: 30_000,
  });
}

export function usePatchAdminBillingSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }: { key: string; value: Record<string, unknown> }) =>
      patchAdminBillingSetting(key, value),
    onSuccess: async (_data, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["billing", "admin", "settings", vars.key] });
    },
  });
}

export {
  canApproveBillingRefund,
  canAssignBillingDiscount,
  canManageBillingCoupons,
  canManageBillingSettings,
  canReadBillingLeads,
  canRequestBillingRefund,
};
