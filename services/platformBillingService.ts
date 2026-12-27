import { api } from "./api";

export type PlanInterval = "month" | "year";
export type LeadEventType =
  | "viewed_plans"
  | "started_checkout"
  | "payment_failed"
  | "abandoned";

export interface BillingPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_paise: number;
  interval: PlanInterval | string;
  trial_days: number;
  features: Record<string, unknown>;
  /** null = unlimited */
  farm_limit?: number | null;
  discount_percent?: number;
  offer_price_paise?: number;
  version?: number;
  is_active?: boolean;
  gateway_plan_id?: string | null;
}

export interface CheckoutResponse {
  order_id: string;
  total_paise: number;
  currency: string;
  razorpay_order_id: string | null;
  razorpay_key_id: string | null;
  mock_mode: boolean;
  expires_at: string | null;
  pricing: Record<string, unknown>;
}

export interface SubscriptionResponse {
  id: string;
  status: string;
  renewal_mode: string;
  current_period_start: string | null;
  current_period_end: string | null;
  plan_id: string;
  cancel_at_period_end: boolean;
  farm_limit?: number | null;
  farms_used?: number;
}

export interface SubscriberListItem {
  user_id: string;
  email: string | null;
  plan_name: string;
  status: string;
  status_label: string;
  detail_message: string;
  subscribed_at: string | null;
  amount_paise: number | null;
}

export interface PagedList<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export function formatPaiseInr(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function farmLimitLabel(limit: number | null | undefined) {
  if (!limit) return "Unlimited farms";
  return limit === 1 ? "1 farm" : `${limit} farms`;
}

export function planPeriodLabel(interval: string) {
  if (interval === "year") return "per year";
  if (interval === "month") return "per month";
  return interval;
}

function randomKey(prefix = "chk") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function listBillingPlans(): Promise<BillingPlan[]> {
  const { data } = await api.get<BillingPlan[]>("/billing/plans");
  return data;
}

export async function getMySubscription(): Promise<SubscriptionResponse | null> {
  const { data } = await api.get<SubscriptionResponse | null>("/billing/subscription");
  return data ?? null;
}

export async function recordBillingLead(event_type: LeadEventType, plan_id?: string) {
  await api.post("/billing/leads/event", {
    event_type,
    plan_id: plan_id ?? null,
  });
}

export async function startBillingCheckout(input: {
  plan_id: string;
  coupon_code?: string;
  renewal_mode?: string;
  idempotency_key?: string;
  /** Pay part of the plan from the Refer & Earn wallet. */
  use_wallet?: boolean;
}): Promise<CheckoutResponse> {
  const { data } = await api.post<CheckoutResponse>("/billing/checkout", {
    plan_id: input.plan_id,
    coupon_code: input.coupon_code,
    use_wallet: input.use_wallet ?? false,
    renewal_mode: input.renewal_mode ?? "manual",
    idempotency_key: input.idempotency_key ?? randomKey(),
  });
  return data;
}

export async function verifyBillingCheckout(input: {
  order_id: string;
  razorpay_payment_id: string;
  razorpay_order_id?: string | null;
  razorpay_signature?: string | null;
}): Promise<{ status: string }> {
  const { data } = await api.post<{ status: string }>("/billing/checkout/verify", input);
  return data;
}

/** Mock-mode purchase: checkout + verify without Razorpay UI. */
export async function purchasePlanMock(planId: string, couponCode?: string) {
  await recordBillingLead("started_checkout", planId).catch(() => undefined);
  const checkout = await startBillingCheckout({
    plan_id: planId,
    coupon_code: couponCode,
  });
  if (!checkout.mock_mode) {
    throw new Error(
      "This helper is mock-only. Use the in-app Pay with Razorpay flow when RAZORPAY_MODE is test/live.",
    );
  }
  const verified = await verifyBillingCheckout({
    order_id: checkout.order_id,
    razorpay_payment_id: `pay_mock_${randomKey("pay").slice(0, 20)}`,
    razorpay_order_id: checkout.razorpay_order_id,
  });
  return { checkout, verified };
}

export async function listAdminBillingPlans(params?: {
  limit?: number;
  offset?: number;
}): Promise<BillingPlan[]> {
  const { data } = await api.get<BillingPlan[]>("/billing/admin/plans", { params });
  return data;
}

export async function createAdminBillingPlan(body: {
  code: string;
  name: string;
  description?: string;
  price_paise: number;
  interval: PlanInterval;
  trial_days?: number;
  farm_limit?: number | null;
  discount_percent?: number;
  features?: Record<string, unknown>;
  is_active?: boolean;
}): Promise<BillingPlan> {
  const { data } = await api.post<BillingPlan>("/billing/admin/plans", {
    trial_days: 0,
    features: { mitra_purchased: true },
    is_active: true,
    ...body,
  });
  return data;
}

export async function updateAdminBillingPlan(
  planId: string,
  body: Partial<{
    name: string;
    description: string | null;
    price_paise: number;
    farm_limit: number | null;
    discount_percent: number;
    trial_days: number;
    features: Record<string, unknown>;
    gateway_plan_id: string | null;
    is_active: boolean;
  }>,
): Promise<BillingPlan> {
  const { data } = await api.patch<BillingPlan>(`/billing/admin/plans/${planId}`, body);
  return data;
}

export async function assignAdminCheckoutDiscount(
  userId: string,
  body: { percent_off: number; valid_until?: string | null; reason?: string | null },
): Promise<Record<string, unknown>> {
  const { data } = await api.post<Record<string, unknown>>(
    `/billing/admin/users/${userId}/checkout-discount`,
    body,
  );
  return data;
}

export async function listAdminSubscribers(params?: {
  limit?: number;
  offset?: number;
}): Promise<PagedList<SubscriberListItem>> {
  const { data } = await api.get<PagedList<SubscriberListItem>>("/billing/admin/subscribers", {
    params,
  });
  return data;
}

export interface PaymentListItem {
  id: string;
  user_id: string;
  order_id: string;
  status: string;
  amount_paise: number;
  user_email?: string | null;
  plan_name?: string | null;
  created_at: string;
  status_label: string;
  detail_message: string;
}

export interface LeadListItem {
  id: string;
  user_id: string;
  email: string | null;
  event_type: string;
  plan_name: string | null;
  detail_message: string | null;
  created_at: string;
}

export interface RefundRequestItem {
  id: string;
  payment_id: string;
  amount_paise: number;
  reason: string;
  status: string;
  status_label?: string;
  created_at?: string;
}

export async function listAdminPayments(params?: {
  limit?: number;
  offset?: number;
}): Promise<PagedList<PaymentListItem>> {
  const { data } = await api.get<PagedList<PaymentListItem>>("/billing/admin/payments", { params });
  return data;
}

export async function listAdminLeads(params?: {
  limit?: number;
  offset?: number;
}): Promise<PagedList<LeadListItem>> {
  const { data } = await api.get<PagedList<LeadListItem>>("/billing/admin/leads", { params });
  return data;
}

export async function createAdminCoupon(body: {
  code: string;
  percent_off?: number | null;
  amount_off_paise?: number | null;
  max_redemptions?: number | null;
  is_active?: boolean;
}): Promise<Record<string, unknown>> {
  const { data } = await api.post<Record<string, unknown>>("/billing/admin/coupons", {
    is_active: true,
    ...body,
  });
  return data;
}

export async function listAdminRefundRequests(params?: {
  limit?: number;
  offset?: number;
}): Promise<PagedList<RefundRequestItem>> {
  const { data } = await api.get<PagedList<RefundRequestItem>>("/billing/admin/refund-requests", {
    params,
  });
  return data;
}

export async function createAdminRefundRequest(body: {
  payment_id: string;
  amount_paise: number;
  reason: string;
}): Promise<RefundRequestItem> {
  const { data } = await api.post<RefundRequestItem>("/billing/admin/refund-requests", body);
  return data;
}

export async function approveAdminRefund(
  requestId: string,
  body: { assigned_executor_id: string; approval_note?: string },
): Promise<RefundRequestItem> {
  const { data } = await api.post<RefundRequestItem>(
    `/billing/admin/refund-requests/${requestId}/approve`,
    body,
  );
  return data;
}

export async function rejectAdminRefund(
  requestId: string,
  body: { rejection_reason: string },
): Promise<RefundRequestItem> {
  const { data } = await api.post<RefundRequestItem>(
    `/billing/admin/refund-requests/${requestId}/reject`,
    body,
  );
  return data;
}

export async function executeAdminRefund(requestId: string): Promise<RefundRequestItem> {
  const { data } = await api.post<RefundRequestItem>(
    `/billing/admin/refund-requests/${requestId}/execute`,
  );
  return data;
}

export async function getAdminBillingSetting(key: string): Promise<{ key: string; value: Record<string, unknown> }> {
  const { data } = await api.get<{ key: string; value: Record<string, unknown> }>(
    `/billing/admin/settings/${encodeURIComponent(key)}`,
  );
  return data;
}

export async function patchAdminBillingSetting(
  key: string,
  value: Record<string, unknown>,
): Promise<{ key: string; value: Record<string, unknown> }> {
  const { data } = await api.patch<{ key: string; value: Record<string, unknown> }>(
    `/billing/admin/settings/${encodeURIComponent(key)}`,
    { value },
  );
  return data;
}
