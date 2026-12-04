import { api } from "./api";

export type InternalRole = "admin" | "staff";

export interface AdminUserItem {
  user_id: string;
  email: string;
  role: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  address_line1?: string | null;
  village_city?: string | null;
  tehsil?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  is_active: boolean;
  is_email_verified: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface AdminUserListResponse {
  items: AdminUserItem[];
  total: number;
  limit: number;
  offset: number;
  has_more: boolean;
}

export async function listInternalUsers(params?: {
  limit?: number;
  offset?: number;
}): Promise<AdminUserListResponse> {
  const { data } = await api.get<AdminUserListResponse>("/admin/users", { params });
  return data;
}

export async function startInternalUser(body: {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  phone: string;
  role: InternalRole;
}): Promise<{
  otp_session_id: string;
  purpose: string;
  expires_in?: number;
  resend_after?: number;
  masked_destination?: string;
  hint?: string;
}> {
  const { data } = await api.post("/admin/users", body);
  return data;
}

export async function confirmInternalUser(body: {
  otp_session_id: string;
  otp: string;
  purpose?: string;
}): Promise<AdminUserItem> {
  const { data } = await api.post<AdminUserItem>("/admin/users/verify", {
    otp_session_id: body.otp_session_id,
    otp: body.otp,
    purpose: body.purpose ?? "internal_signup",
  });
  return data;
}

export async function setInternalUserActive(userId: string, isActive: boolean): Promise<AdminUserItem> {
  const { data } = await api.patch<AdminUserItem>(`/admin/users/${userId}`, { is_active: isActive });
  return data;
}

export async function deleteInternalUser(userId: string): Promise<void> {
  await api.delete(`/admin/users/${userId}`);
}

export interface AdminDashboardSaleItem {
  id: string;
  invoice_no: string;
  sale_date: string;
  buyer: string;
  item: string;
  quantity: number | string;
  qty_unit: string;
  amount_inr: number | string;
  received_inr: number | string;
  balance_inr: number | string;
}

export interface AdminDashboardFarmCard {
  farm_id?: string;
  farm_name?: string;
  unit_id: string;
  unit_name: string;
  farm_type: string;
  state?: string | null;
  district?: string | null;
  owner_user_id: string;
  owner_email: string;
  owner_name?: string;
  income_inr: number | string;
  expenses_inr: number | string;
  profit_inr: number | string;
  to_receive_inr: number | string;
  to_pay_inr: number | string;
  units_sold: number | string;
  sale_count: number;
  expense_count: number;
  sales: AdminDashboardSaleItem[];
}

export interface AdminDashboardTotals {
  farm_count: number;
  shed_count?: number;
  owner_count: number;
  sale_count: number;
  expense_count: number;
  income_inr: number | string;
  expenses_inr: number | string;
  profit_inr: number | string;
  to_receive_inr: number | string;
  to_pay_inr: number | string;
  units_sold: number | string;
}

export interface AdminDashboardResponse {
  from_date?: string | null;
  to_date?: string | null;
  totals: AdminDashboardTotals;
  farms: AdminDashboardFarmCard[];
}

export type StaffTaskKind =
  | "call_user"
  | "raw_material_rate"
  | "egg_rate"
  | "broiler_rate"
  | "cull_rate"
  | "other";

export interface StaffTaskItem {
  id: string;
  kind: string;
  note: string;
  subject: string | null;
  created_at: string;
  staff_user_id: string;
  staff_name: string;
  staff_email: string;
}

export interface StaffTaskListResponse {
  items: StaffTaskItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface StaffTaskKindCount {
  kind: string;
  count: number;
}

export interface StaffTaskPersonSummary {
  staff_user_id: string;
  staff_name: string;
  staff_email: string;
  total: number;
  by_kind: StaffTaskKindCount[];
}

export interface StaffTaskSummaryResponse {
  people: StaffTaskPersonSummary[];
  total: number;
}

export async function listStaffTasks(params?: {
  limit?: number;
  offset?: number;
  staff_user_id?: string;
  kind?: StaffTaskKind;
  q?: string;
}): Promise<StaffTaskListResponse> {
  const { data } = await api.get<StaffTaskListResponse>("/admin/staff-tasks", { params });
  return data;
}

export async function fetchStaffTaskSummary(): Promise<StaffTaskSummaryResponse> {
  const { data } = await api.get<StaffTaskSummaryResponse>("/admin/staff-tasks/summary");
  return data;
}

export interface StaffTaskTypeItem {
  slug: string;
  label: string;
  is_builtin: boolean;
}

export async function listStaffTaskTypes(): Promise<StaffTaskTypeItem[]> {
  const { data } = await api.get<StaffTaskTypeItem[]>("/admin/staff-task-types");
  return data;
}

export async function createStaffTaskType(label: string): Promise<StaffTaskTypeItem> {
  const { data } = await api.post<StaffTaskTypeItem>("/admin/staff-task-types", { label });
  return data;
}

export async function createStaffTask(body: {
  kind: string;
  note: string;
  subject?: string | null;
}): Promise<StaffTaskItem> {
  const { data } = await api.post<StaffTaskItem>("/admin/staff-tasks", body);
  return data;
}

export async function fetchAdminDashboard(params?: {
  from_date?: string;
  to_date?: string;
  sales_limit?: number;
}): Promise<AdminDashboardResponse> {
  const { data } = await api.get<AdminDashboardResponse>("/admin/dashboard", { params });
  return data;
}
