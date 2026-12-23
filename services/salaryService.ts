import { api } from "./api";
import type { ExpenseItem } from "./mitraService";

type Money = string;
export type PaymentMode = "cash" | "upi" | "bank" | "cheque";

export interface Worker {
  id: string;
  farm_id: string;
  unit_id: string | null;
  unit_name: string | null;
  name: string;
  phone: string | null;
  role: string | null;
  monthly_salary: Money;
  join_date: string;
  left_date: string | null;
}

export interface WorkerWrite {
  name: string;
  phone: string | null;
  role: string | null;
  unit_id: string | null;
  monthly_salary: number;
  join_date: string;
  left_date: string | null;
}

export interface Salary {
  id: string;
  month: string;
  base_salary: Money;
  days_paid: Money;
  earned_inr: Money;
  bonus_inr: Money;
  deduction_inr: Money;
  advance_deducted_inr: Money;
  net_payable_inr: Money;
  note: string | null;
  paid_inr: Money;
  balance_inr: Money;
  status: "unpaid" | "partial" | "paid";
}

export interface SalaryWrite {
  days_paid: number;
  bonus_inr: number;
  deduction_inr: number;
  advance_deducted_inr: number;
}

export interface PayrollRow {
  worker: Worker;
  salary: Salary | null;
  payable_days: number;
  advance_outstanding_inr: Money;
}

export interface Payroll {
  month: string;
  days_in_month: number;
  rows: PayrollRow[];
  total_net_inr: Money;
  total_paid_inr: Money;
  total_balance_inr: Money;
  total_advance_outstanding_inr: Money;
}

export interface SalaryPayment {
  id: string;
  month: string | null;
  amount_inr: Money;
  paid_on: string;
  mode: PaymentMode;
  reference: string | null;
}

export interface FarmExpense extends ExpenseItem {
  unit_name: string;
  editable: boolean;
}

export interface FarmSpend {
  expenses: FarmExpense[];
  by_category: { category: string; amount_inr: Money }[];
  expenses_total_inr: Money;
  expenses_unpaid_inr: Money;
  salary_paid_inr: Money;
  advance_paid_inr: Money;
  total_inr: Money;
}

const farmUrl = (farmId: string) => `/mitra/farms/${farmId}`;
const workerUrl = (farmId: string, workerId: string) => `${farmUrl(farmId)}/workers/${workerId}`;

export async function fetchPayroll(farmId: string, month: string): Promise<Payroll> {
  return (await api.get<Payroll>(`${farmUrl(farmId)}/payroll`, { params: { month } })).data;
}

export async function saveWorker(farmId: string, workerId: string | null, body: WorkerWrite): Promise<void> {
  if (workerId) await api.patch(workerUrl(farmId, workerId), body);
  else await api.post(`${farmUrl(farmId)}/workers`, body);
}

export async function deleteWorker(farmId: string, workerId: string): Promise<void> {
  await api.delete(workerUrl(farmId, workerId));
}

export async function saveSalary(farmId: string, workerId: string, month: string, body: SalaryWrite): Promise<void> {
  await api.put(`${workerUrl(farmId, workerId)}/salaries/${month}`, body);
}

export async function deleteSalary(farmId: string, workerId: string, month: string): Promise<void> {
  await api.delete(`${workerUrl(farmId, workerId)}/salaries/${month}`);
}

export async function listSalaryPayments(farmId: string, workerId: string): Promise<SalaryPayment[]> {
  return (await api.get<{ items: SalaryPayment[] }>(`${workerUrl(farmId, workerId)}/payments`)).data.items;
}

export async function addSalaryPayment(
  farmId: string,
  workerId: string,
  body: {
    kind: "advance" | "salary";
    month: string | null;
    amount_inr: number;
    paid_on: string;
    mode: PaymentMode;
    reference: string | null;
  },
): Promise<void> {
  await api.post(`${workerUrl(farmId, workerId)}/payments`, body);
}

export async function deleteSalaryPayment(farmId: string, workerId: string, paymentId: string): Promise<void> {
  await api.delete(`${workerUrl(farmId, workerId)}/payments/${paymentId}`);
}

export async function fetchFarmSpend(farmId: string, fromDate: string, toDate: string): Promise<FarmSpend> {
  return (await api.get<FarmSpend>(`${farmUrl(farmId)}/spend`, { params: { from_date: fromDate, to_date: toDate } })).data;
}
