import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { createExpense, deleteExpense, updateExpense, type FarmUnit } from "../../../services/mitraService";
import { fetchFarmSpend, type FarmExpense } from "../../../services/salaryService";
import { cleanMoney, displayToIso, isoOf, isoToDisplay, maskDate } from "../../../utils/salaryInput";
import { useLanguage } from "../../../utils/i18n";
import { BOLD, Btn, Card, CardHeader, Chips, ConfirmBtn, ErrorText, Fields, Input, MEDIUM, SEMIBOLD, Stats, StatusPill, inr, useAction } from "./ui";

const CATEGORIES = ["Electricity", "Water", "Medicine", "Repair", "Transport", "Feed", "Rent", "Other"];

interface Props {
  farmId: string;
  sheds: FarmUnit[];
  month: string;
  canWrite: boolean;
  reload: () => void;
}

function ExpenseForm({ sheds, expense, reload, onDone }: { sheds: FarmUnit[]; expense: FarmExpense | null; reload: () => void; onDone: () => void }) {
  const { t } = useLanguage();
  const { run, error, setError, busy } = useAction(reload);
  const [unitId, setUnitId] = useState(expense?.unit_id ?? sheds[0]?.id ?? "");
  const [when, setWhen] = useState(isoToDisplay(expense?.expense_date ?? isoOf(new Date())));
  const [category, setCategory] = useState(expense?.category ?? CATEGORIES[0]!);
  const [supplier, setSupplier] = useState(expense?.supplier ?? "");
  const [details, setDetails] = useState(expense?.description ?? "");
  const [amount, setAmount] = useState(expense ? String(Number(expense.amount_inr)) : "");
  const [paid, setPaid] = useState(expense ? String(Number(expense.paid_inr)) : "");
  const [billNo, setBillNo] = useState(expense?.bill_no ?? "");

  const submit = () => {
    const iso = displayToIso(when);
    const total = Number(amount);
    // Empty "paid" means paid in full.
    const paidNow = paid === "" ? total : Number(paid);
    if (!unitId) return setError(t("Choose a shed."));
    if (!iso) return setError(t("Enter the date as dd/mm/yyyy."));
    if (iso > isoOf(new Date())) return setError(t("Expense date cannot be in the future."));
    if (!supplier.trim()) return setError(t("Enter who was paid."));
    if (!(total > 0)) return setError(t("Enter the amount."));
    if (paidNow > total) return setError(t("Paid cannot be more than the amount."));
    const body = {
      expense_date: iso,
      category,
      supplier: supplier.trim(),
      description: details.trim() || category,
      amount_inr: total,
      paid_inr: paidNow,
      bill_no: billNo.trim() || null,
    };
    void run(() => (expense ? updateExpense(expense.unit_id, expense.id, body) : createExpense(unitId, body)), onDone);
  };

  return (
    <View style={{ gap: 10 }}>
      {/* An expense stays on the shed it was entered for. */}
      {!expense ? <Chips label={t("Shed")} onChange={setUnitId} options={sheds.map((s) => ({ id: s.id, label: s.name }))} value={unitId} /> : null}
      <Chips label={t("Category")} onChange={setCategory} options={[...new Set([...CATEGORIES, category])].map((c) => ({ id: c, label: t(c) }))} value={category} />
      <Fields>
        <Input label={t("Date")} keyboardType="number-pad" onChangeText={(v) => setWhen(maskDate(v))} placeholder="dd/mm/yyyy" value={when} />
        <Input label={t("Paid to")} maxLength={200} onChangeText={setSupplier} value={supplier} />
        <Input label={t("Details (optional)")} maxLength={500} onChangeText={setDetails} value={details} />
        <Input label={t("Amount ₹")} keyboardType="decimal-pad" onChangeText={(v) => setAmount(cleanMoney(v))} value={amount} />
        <Input label={t("Paid ₹ (empty = full)")} keyboardType="decimal-pad" onChangeText={(v) => setPaid(cleanMoney(v))} value={paid} />
        <Input label={t("Bill no. (optional)")} maxLength={64} onChangeText={setBillNo} value={billNo} />
      </Fields>
      <ErrorText message={error} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Btn disabled={busy} label={expense ? t("Save changes") : t("Add expense")} onPress={submit} tone="solid" />
        <Btn label={t("Cancel")} onPress={onDone} />
        {expense ? <ConfirmBtn disabled={busy} label={t("Delete expense")} onConfirm={() => void run(() => deleteExpense(expense.unit_id, expense.id), onDone)} /> : null}
      </View>
    </View>
  );
}

export function ExpensesTab({ farmId, sheds, month, canWrite, reload }: Props) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const [editing, setEditing] = useState<string | null>(null); // expense id, or "new"
  const [year, monthNo] = month.split("-").map(Number);
  const spend = useQuery({
    queryKey: ["mitra", "spend", farmId, month],
    queryFn: () => fetchFarmSpend(farmId, `${month}-01`, isoOf(new Date(year!, monthNo!, 0))),
  });

  if (spend.isLoading) return <ActivityIndicator />;
  if (!spend.data) return <ErrorText message={t("Could not load expenses. Reopen this screen.")} />;
  const data = spend.data;

  return (
    <View style={{ gap: 12 }}>
      <Stats
        items={[
          [t("Total spent"), inr(data.total_inr)],
          [t("Other expenses"), inr(data.expenses_total_inr)],
          [t("Salary paid"), inr(data.salary_paid_inr)],
          [t("Advances given"), inr(data.advance_paid_inr)],
          [t("Still to pay"), inr(data.expenses_unpaid_inr)],
        ]}
      />
      {data.by_category.length ? (
        <Card>
          <CardHeader icon="pie-chart-outline" title={t("Spent by category")} />
          {data.by_category.map((row) => (
            <View key={row.category} style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 13 }}>{t(row.category)}</Text>
              <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 13 }}>{inr(row.amount_inr)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {canWrite && sheds.length ? (
        editing === "new" ? (
          <Card>
            <CardHeader icon="receipt-outline" subtitle={t("Pick the shed and category, then enter who was paid and how much.")} title={t("Add expense")} />
            <ExpenseForm expense={null} onDone={() => setEditing(null)} reload={reload} sheds={sheds} />
          </Card>
        ) : (
          <View style={{ alignItems: "flex-start" }}>
            <Btn icon="add-circle-outline" label={t("Add expense")} onPress={() => setEditing("new")} tone="solid" />
          </View>
        )
      ) : null}
      {data.expenses.length === 0 ? (
        <Card>
          <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 13, textAlign: "center" }}>{t("No expenses entered for this month.")}</Text>
        </Card>
      ) : (
        data.expenses.map((item) => (
          <Card key={item.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 14 }}>
                  {t(item.category)} · {item.supplier}
                </Text>
                <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 11 }}>
                  {isoToDisplay(item.expense_date)} · {item.unit_name}
                  {item.editable ? "" : ` (${t("in trash")})`}
                  {item.description !== item.category ? ` · ${item.description}` : ""}
                  {item.bill_no ? ` · ${t("Bill")} ${item.bill_no}` : ""}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 14 }}>{inr(item.amount_inr)}</Text>
                {Number(item.balance_inr) > 0 ? (
                  <StatusPill label={`${t("To pay")} ${inr(item.balance_inr)}`} tone="partial" />
                ) : (
                  <StatusPill label={t("Paid")} tone="paid" />
                )}
              </View>
            </View>
            {editing === item.id ? (
              <ExpenseForm expense={item} onDone={() => setEditing(null)} reload={reload} sheds={sheds} />
            ) : canWrite && item.editable ? (
              <View style={{ alignItems: "flex-start" }}>
                <Btn icon="create-outline" label={t("Edit")} onPress={() => setEditing(item.id)} />
              </View>
            ) : null}
          </Card>
        ))
      )}
    </View>
  );
}
