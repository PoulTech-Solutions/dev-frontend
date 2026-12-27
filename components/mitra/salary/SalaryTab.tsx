import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useAppTheme } from "../../../hooks/useAppTheme";
import type { FarmUnit } from "../../../services/mitraService";
import {
  addSalaryPayment,
  deleteSalary,
  deleteSalaryPayment,
  deleteWorker,
  fetchPayroll,
  listSalaryPayments,
  saveSalary,
  saveWorker,
  type PaymentMode,
  type PayrollRow,
  type Worker,
} from "../../../services/salaryService";
import { cleanMoney, displayToIso, isoOf, isoToDisplay, maskDate } from "../../../utils/salaryInput";
import { useLanguage } from "../../../utils/i18n";
import { Ionicons } from "@expo/vector-icons";
import { BOLD, Btn, Card, CardHeader, Chips, ConfirmBtn, ErrorText, Fields, Input, MEDIUM, SEMIBOLD, Stats, StatusPill, inr, useAction } from "./ui";

interface Props {
  farmId: string;
  sheds: FarmUnit[];
  month: string;
  canWrite: boolean;
  reload: () => void;
}

function WorkerForm({
  farmId,
  sheds,
  worker,
  reload,
  onDone,
}: {
  farmId: string;
  sheds: FarmUnit[];
  worker: Worker | null;
  reload: () => void;
  onDone: () => void;
}) {
  const { t } = useLanguage();
  const { run, error, setError, busy } = useAction(reload);
  const [name, setName] = useState(worker?.name ?? "");
  const [phone, setPhone] = useState(worker?.phone ?? "");
  const [role, setRole] = useState(worker?.role ?? "");
  const [unitId, setUnitId] = useState(worker?.unit_id ?? "");
  const [salary, setSalary] = useState(worker ? String(Number(worker.monthly_salary)) : "");
  const [joined, setJoined] = useState(isoToDisplay(worker?.join_date ?? isoOf(new Date())));
  const [left, setLeft] = useState(isoToDisplay(worker?.left_date));

  const submit = () => {
    const join = displayToIso(joined);
    const leftIso = left ? displayToIso(left) : null;
    if (!name.trim()) return setError(t("Enter the worker's name."));
    if (!(Number(salary) > 0)) return setError(t("Enter the monthly salary."));
    if (!join || (left && !leftIso)) return setError(t("Enter the date as dd/mm/yyyy."));
    if (phone && !/^[6-9]\d{9}$/.test(phone)) return setError(t("Enter a 10-digit mobile number or leave it empty."));
    void run(
      () =>
        saveWorker(farmId, worker?.id ?? null, {
          name: name.trim(),
          phone: phone || null,
          role: role.trim() || null,
          unit_id: unitId || null,
          monthly_salary: Number(salary),
          join_date: join,
          left_date: leftIso,
        }),
      onDone,
    );
  };

  return (
    <View style={{ gap: 10 }}>
      <Fields>
        <Input label={t("Name")} maxLength={120} onChangeText={setName} value={name} />
        <Input label={t("Mobile (optional)")} keyboardType="number-pad" onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(0, 10))} value={phone} />
        <Input label={t("Work (optional)")} maxLength={80} onChangeText={setRole} placeholder={t("e.g. Supervisor")} value={role} />
        <Input label={t("Monthly salary ₹")} keyboardType="decimal-pad" onChangeText={(v) => setSalary(cleanMoney(v))} value={salary} />
        <Input label={t("Joining date")} keyboardType="number-pad" onChangeText={(v) => setJoined(maskDate(v))} placeholder="dd/mm/yyyy" value={joined} />
        {worker ? (
          <Input label={t("Leaving date (if left)")} keyboardType="number-pad" onChangeText={(v) => setLeft(maskDate(v))} placeholder="dd/mm/yyyy" value={left} />
        ) : null}
      </Fields>
      <Chips
        label={t("Shed")}
        onChange={setUnitId}
        options={[{ id: "", label: t("Whole farm") }, ...sheds.map((s) => ({ id: s.id, label: s.name }))]}
        value={unitId}
      />
      <ErrorText message={error} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Btn disabled={busy} label={worker ? t("Save changes") : t("Add worker")} onPress={submit} tone="solid" />
        <Btn label={t("Cancel")} onPress={onDone} />
        {worker ? <ConfirmBtn disabled={busy} label={t("Delete worker")} onConfirm={() => void run(() => deleteWorker(farmId, worker.id), onDone)} /> : null}
      </View>
    </View>
  );
}

type Panel = "salary" | "pay" | "advance" | "history" | "worker" | null;

function WorkerCard({ row, daysInMonth, farmId, sheds, month, canWrite, reload }: Props & { row: PayrollRow; daysInMonth: number }) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const { worker, salary } = row;
  const { run, error, setError, busy } = useAction(reload);
  const [panel, setPanel] = useState<Panel>(null);
  const [days, setDays] = useState("");
  const [bonus, setBonus] = useState("");
  const [cut, setCut] = useState("");
  const [advanceCut, setAdvanceCut] = useState("");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(isoToDisplay(isoOf(new Date())));
  const [mode, setMode] = useState<PaymentMode>("cash");
  const [reference, setReference] = useState("");

  const history = useQuery({
    queryKey: ["mitra", "salary-payments", worker.id],
    queryFn: () => listSalaryPayments(farmId, worker.id),
    enabled: panel === "history",
  });

  // Advance this salary may cut: what is still due, plus what it already cuts.
  const advanceAvailable = Number(row.advance_outstanding_inr) + Number(salary?.advance_deducted_inr ?? 0);
  const futureMonth = month > isoOf(new Date()).slice(0, 7);

  const open = (next: Panel) => {
    setError("");
    if (next === "salary") {
      setDays(String(Number(salary?.days_paid ?? row.payable_days)));
      setBonus(salary ? String(Number(salary.bonus_inr)) : "");
      setCut(salary ? String(Number(salary.deduction_inr)) : "");
      setAdvanceCut(salary ? String(Number(salary.advance_deducted_inr)) : "");
    }
    if (next === "pay") setAmount(String(Number(salary?.balance_inr ?? 0)));
    if (next === "advance") setAmount("");
    setPanel(panel === next ? null : next);
  };

  const base = Number(salary?.base_salary ?? worker.monthly_salary);
  const preview =
    Math.round(((base * (Number(days) || 0)) / daysInMonth) * 100) / 100 +
    (Number(bonus) || 0) -
    (Number(cut) || 0) -
    (Number(advanceCut) || 0);

  const submitSalary = () => {
    if ((Number(days) || 0) > row.payable_days) return setError(`${t("Days paid cannot be more than")} ${row.payable_days}.`);
    if ((Number(advanceCut) || 0) > advanceAvailable) return setError(`${t("Advance still due is only")} ${inr(advanceAvailable)}.`);
    if (preview < 0) return setError(t("Deductions are more than the salary."));
    void run(
      () =>
        saveSalary(farmId, worker.id, month, {
          days_paid: Number(days) || 0,
          bonus_inr: Number(bonus) || 0,
          deduction_inr: Number(cut) || 0,
          advance_deducted_inr: Number(advanceCut) || 0,
        }),
      () => setPanel(null),
    );
  };

  const submitPayment = (kind: "salary" | "advance") => {
    const iso = displayToIso(paidOn);
    if (!(Number(amount) > 0)) return setError(t("Enter the amount."));
    if (!iso) return setError(t("Enter the date as dd/mm/yyyy."));
    void run(
      () =>
        addSalaryPayment(farmId, worker.id, {
          kind,
          month: kind === "salary" ? month : null,
          amount_inr: Number(amount),
          paid_on: iso,
          mode,
          reference: reference.trim() || null,
        }),
      () => {
        setPanel(null);
        setReference("");
      },
    );
  };

  const statusLabel = !salary
    ? row.payable_days === 0
      ? t("Not employed this month")
      : t("Salary not made")
    : salary.status === "paid"
      ? t("Paid")
      : salary.status === "partial"
        ? t("Part paid")
        : t("Unpaid");

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
        <View style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "#F0FDF4" }}>
          <Ionicons color="#15803D" name="person-outline" size={20} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 15 }}>{worker.name}</Text>
          <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 11 }}>
            {[worker.role, worker.unit_name ?? t("Whole farm"), `${inr(worker.monthly_salary)} / ${t("month")}`].filter(Boolean).join(" · ")}
          </Text>
          {worker.left_date ? (
            <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 11 }}>{t("Left on")} {isoToDisplay(worker.left_date)}</Text>
          ) : null}
        </View>
        <StatusPill
          label={statusLabel}
          tone={!salary ? "muted" : salary.status === "paid" ? "paid" : salary.status === "partial" ? "partial" : "pending"}
        />
      </View>

      {salary ? (
        <Stats
          inset
          items={[
            [t("Days paid"), `${Number(salary.days_paid)} / ${daysInMonth}`],
            [t("Net salary"), inr(salary.net_payable_inr)],
            [t("Paid"), inr(salary.paid_inr)],
            [t("Balance"), inr(salary.balance_inr)],
          ]}
        />
      ) : null}
      {Number(row.advance_outstanding_inr) > 0 ? (
        <Text style={{ color: "#B45309", fontFamily: SEMIBOLD, fontSize: 12 }}>
          {t("Advance still due")}: {inr(row.advance_outstanding_inr)}
        </Text>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {canWrite && row.payable_days > 0 && !futureMonth ? (
          <Btn icon={salary ? "create-outline" : "calculator-outline"} label={salary ? t("Edit salary") : t("Make salary")} onPress={() => open("salary")} tone={salary ? "plain" : "solid"} />
        ) : null}
        {canWrite && salary && Number(salary.balance_inr) > 0 ? <Btn icon="cash-outline" label={t("Pay")} onPress={() => open("pay")} tone="solid" /> : null}
        {canWrite && !worker.left_date ? <Btn icon="arrow-up-circle-outline" label={t("Give advance")} onPress={() => open("advance")} /> : null}
        <Btn icon="time-outline" label={t("Payments")} onPress={() => open("history")} />
        {canWrite ? <Btn icon="person-circle-outline" label={t("Edit worker")} onPress={() => open("worker")} /> : null}
      </View>

      {panel === "salary" ? (
        <View style={{ gap: 10 }}>
          <Fields>
            <Input label={`${t("Days paid")} (${t("max")} ${row.payable_days})`} keyboardType="decimal-pad" onChangeText={(v) => setDays(cleanMoney(v))} value={days} />
            <Input label={t("Bonus ₹")} keyboardType="decimal-pad" onChangeText={(v) => setBonus(cleanMoney(v))} value={bonus} />
            <Input label={t("Deduction ₹")} keyboardType="decimal-pad" onChangeText={(v) => setCut(cleanMoney(v))} value={cut} />
            {advanceAvailable > 0 ? (
              <Input label={`${t("Cut from advance")} (${t("max")} ${inr(advanceAvailable)})`} keyboardType="decimal-pad" onChangeText={(v) => setAdvanceCut(cleanMoney(v))} value={advanceCut} />
            ) : null}
          </Fields>
          <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 14 }}>{t("Net salary")}: {inr(preview)}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Btn disabled={busy} label={t("Save salary")} onPress={submitSalary} tone="solid" />
            {salary ? <ConfirmBtn disabled={busy} label={t("Delete salary")} onConfirm={() => void run(() => deleteSalary(farmId, worker.id, month), () => setPanel(null))} /> : null}
          </View>
        </View>
      ) : null}

      {panel === "pay" || panel === "advance" ? (
        <View style={{ gap: 10 }}>
          <Fields>
            <Input label={t("Amount ₹")} keyboardType="decimal-pad" onChangeText={(v) => setAmount(cleanMoney(v))} value={amount} />
            <Input label={t("Paid on")} keyboardType="number-pad" onChangeText={(v) => setPaidOn(maskDate(v))} placeholder="dd/mm/yyyy" value={paidOn} />
            <Input label={t("Reference (optional)")} maxLength={80} onChangeText={setReference} value={reference} />
          </Fields>
          <Chips
            label={t("Paid by")}
            onChange={setMode}
            options={[
              { id: "cash", label: t("Cash") },
              { id: "upi", label: "UPI" },
              { id: "bank", label: t("Bank") },
              { id: "cheque", label: t("Cheque") },
            ]}
            value={mode}
          />
          <Btn disabled={busy} label={panel === "pay" ? t("Record payment") : t("Record advance")} onPress={() => submitPayment(panel === "pay" ? "salary" : "advance")} tone="solid" />
        </View>
      ) : null}

      {panel === "history" ? (
        history.isLoading ? (
          <ActivityIndicator />
        ) : !history.data?.length ? (
          <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 12 }}>{t("No payments yet.")}</Text>
        ) : (
          history.data.map((p) => (
            <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 }}>
              <Text style={{ flex: 1, color: colors.ink, fontFamily: MEDIUM, fontSize: 12 }}>
                {isoToDisplay(p.paid_on)} · {p.month ? `${t("Salary")} ${p.month.split("-").reverse().join("/")}` : t("Advance")} · {p.mode.toUpperCase()}
                {p.reference ? ` · ${p.reference}` : ""}
              </Text>
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13 }}>{inr(p.amount_inr)}</Text>
              {canWrite ? <ConfirmBtn disabled={busy} label={t("Delete")} onConfirm={() => void run(() => deleteSalaryPayment(farmId, worker.id, p.id))} /> : null}
            </View>
          ))
        )
      ) : null}

      {panel === "worker" ? <WorkerForm farmId={farmId} onDone={() => setPanel(null)} reload={reload} sheds={sheds} worker={worker} /> : null}
      {panel !== "worker" ? <ErrorText message={error} /> : null}
    </Card>
  );
}

export function SalaryTab(props: Props) {
  const { farmId, month, canWrite, sheds, reload } = props;
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const [adding, setAdding] = useState(false);
  const payroll = useQuery({ queryKey: ["mitra", "payroll", farmId, month], queryFn: () => fetchPayroll(farmId, month) });

  if (payroll.isLoading) return <ActivityIndicator />;
  if (!payroll.data) return <ErrorText message={t("Could not load salaries. Pull down or reopen this screen.")} />;
  const data = payroll.data;

  return (
    <View style={{ gap: 12 }}>
      <Stats
        items={[
          [t("Total salary"), inr(data.total_net_inr)],
          [t("Paid"), inr(data.total_paid_inr)],
          [t("Balance"), inr(data.total_balance_inr)],
          [t("Advance still due"), inr(data.total_advance_outstanding_inr)],
        ]}
      />
      {canWrite ? (
        adding ? (
          <Card>
            <CardHeader icon="person-add-outline" subtitle={t("Name, monthly salary and joining date. The shed is optional.")} title={t("Add worker")} />
            <WorkerForm farmId={farmId} onDone={() => setAdding(false)} reload={reload} sheds={sheds} worker={null} />
          </Card>
        ) : (
          <View style={{ alignItems: "flex-start" }}>
            <Btn icon="person-add-outline" label={t("Add worker")} onPress={() => setAdding(true)} tone="solid" />
          </View>
        )
      ) : null}
      {data.rows.length === 0 ? (
        <Card>
          <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 13, textAlign: "center" }}>{t("No workers yet. Add the people you pay a salary to.")}</Text>
        </Card>
      ) : (
        data.rows.map((row) => <WorkerCard key={`${row.worker.id}-${month}`} {...props} daysInMonth={data.days_in_month} row={row} />)
      )}
    </View>
  );
}
