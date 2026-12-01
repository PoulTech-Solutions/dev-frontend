import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { FormModal } from "../../../components/ui/FormModal";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { StatusBanner } from "../../../components/ui/StatusBanner";
import { useAppLayout } from "../../../hooks/useAppLayout";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import {
  useCreateMitraBilling,
  useCreateMitraExpense,
  useCreateMitraGstSlab,
  useDeleteMitraBilling,
  useDeleteMitraExpense,
  useDeleteMitraGstSlab,
  useExportMitraUnit,
  useMitraBilling,
  useMitraBillingSettings,
  useMitraExpenses,
  useMitraGstSlabs,
  useMitraProfit,
  useMitraUnits,
  useUpdateMitraBilling,
  useUpdateMitraExpense,
  useUpdateMitraGstSlab,
  useUpsertMitraBillingSettings,
} from "../../../hooks/useMitra";
import type { BillingSale, ExpenseItem, GstRateSlab } from "../../../services/mitraService";
import { moneyNumber } from "../../../services/mitraService";
import { useLanguage } from "../../../utils/i18n";
import { useAuthStore } from "../../../store/useAuthStore";
import {
  loadInvoices,
  saveInvoice,
  type InvoiceRecord,
} from "../../../services/invoiceStorage";
import { formatApiUserMessage } from "../../../utils/apiErrors";
import type { InvoiceItem } from "../../../utils/invoiceTypes";
import {
  generateInvoicePdf,
  openInvoicePdf,
  shareInvoicePdf,
} from "../../../utils/pdfGenerator";
import { saveMitraUnitCsv } from "../../../utils/mitraUnitExport";

type DraftLine = {
  key: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

function formatCurrency(value: number, language: string) {
  return `₹${value.toLocaleString(`${language}-IN`, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatInvoiceDate(value: string, language: string) {
  return new Intl.DateTimeFormat(`${language}-IN`, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function money(value: number | string | null | undefined): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function newDraftLine(seed?: Partial<DraftLine>): DraftLine {
  return {
    key: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    description: seed?.description ?? "",
    quantity: seed?.quantity ?? "1",
    unitPrice: seed?.unitPrice ?? "",
  };
}

function parseDraftLines(lines: DraftLine[]): InvoiceItem[] | null {
  const items: InvoiceItem[] = [];
  for (const line of lines) {
    const description = line.description.trim();
    const quantity = Number(line.quantity);
    const unitPrice = Number(line.unitPrice);
    if (!description || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      return null;
    }
    items.push({ description, quantity, unitPrice });
  }
  return items.length ? items : null;
}

type LedgerModal = "invoices" | "sales" | "expenses";

type SaleEditDraft = {
  buyer: string;
  item: string;
  quantity: string;
  rate_inr: string;
  sale_date: string;
};

type ExpenseEditDraft = {
  supplier: string;
  category: string;
  description: string;
  amount_inr: string;
  expense_date: string;
};

export default function BillingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ unitId?: string }>();
  const { width } = useAppLayout();
  const { colors, isDark } = useAppTheme();
  const pageBg = pageToneColor("navy", isDark, colors.page);
  const { language, t } = useLanguage();
  const user = useAuthStore((state) => state.user);
  const demoMode = Boolean(user?.id?.startsWith("mock-"));
  const liveApi = useLiveMarketApiEnabled(!demoMode && user?.role !== "customer");
  const [customerName, setCustomerName] = useState(demoMode ? "Aarav Poultry Traders" : "");
  const [lines, setLines] = useState<DraftLine[]>([
    newDraftLine(
      demoMode
        ? { description: "Layer eggs · trays", quantity: "30", unitPrice: "180" }
        : { description: "", quantity: "1", unitPrice: "" },
    ),
  ]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [isLoadingInvoices, setIsLoadingInvoices] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [sharingInvoiceId, setSharingInvoiceId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(params.unitId ?? null);
  const contentWidth = Math.min(width - 36, 1120);
  const isWideLayout = width >= 900;
  /** Phone: icon-only settings so it never crowds the header row. */
  const showSettingsLabel = width >= 480;
  const isCustomer = user?.role === "customer";
  const invoiceTotal = lines.reduce((sum, line) => {
    const qty = Number(line.quantity) || 0;
    const price = Number(line.unitPrice) || 0;
    return sum + qty * price;
  }, 0);

  const unitsQuery = useMitraUnits(liveApi && !isCustomer);
  const billingQuery = useMitraBilling(selectedUnitId, liveApi && !isCustomer);
  const expensesQuery = useMitraExpenses(selectedUnitId, liveApi && !isCustomer);
  const profitQuery = useMitraProfit(selectedUnitId, liveApi && !isCustomer);
  const settingsQuery = useMitraBillingSettings(selectedUnitId, liveApi && !isCustomer);
  const gstSlabsQuery = useMitraGstSlabs(liveApi && !isCustomer);
  const createSale = useCreateMitraBilling(selectedUnitId);
  const updateSale = useUpdateMitraBilling(selectedUnitId);
  const deleteSale = useDeleteMitraBilling(selectedUnitId);
  const createExpense = useCreateMitraExpense(selectedUnitId);
  const updateExpense = useUpdateMitraExpense(selectedUnitId);
  const deleteExpense = useDeleteMitraExpense(selectedUnitId);
  const upsertSettings = useUpsertMitraBillingSettings(selectedUnitId);
  const createGstSlab = useCreateMitraGstSlab();
  const updateGstSlab = useUpdateMitraGstSlab();
  const deleteGstSlab = useDeleteMitraGstSlab();
  const exportUnit = useExportMitraUnit();

  const [gstRegistered, setGstRegistered] = useState(false);
  const [sellerGstin, setSellerGstin] = useState("");
  const [sellerStateCode, setSellerStateCode] = useState("");
  const [defaultGstRate, setDefaultGstRate] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [slabHsn, setSlabHsn] = useState("");
  const [slabLabel, setSlabLabel] = useState("");
  const [slabRate, setSlabRate] = useState("");
  const [addingSlab, setAddingSlab] = useState(false);
  const [editSlab, setEditSlab] = useState<GstRateSlab | null>(null);
  const [editSlabHsn, setEditSlabHsn] = useState("");
  const [editSlabLabel, setEditSlabLabel] = useState("");
  const [editSlabRate, setEditSlabRate] = useState("");
  const [editSlabActive, setEditSlabActive] = useState(true);
  const [savingSlab, setSavingSlab] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [editSale, setEditSale] = useState<BillingSale | null>(null);
  const [saleDraft, setSaleDraft] = useState<SaleEditDraft | null>(null);
  const [savingSale, setSavingSale] = useState(false);
  const [editExpense, setEditExpense] = useState<ExpenseItem | null>(null);
  const [expenseDraft, setExpenseDraft] = useState<ExpenseEditDraft | null>(null);
  const [expenseCreating, setExpenseCreating] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ledgerModal, setLedgerModal] = useState<LedgerModal | null>(null);

  const units = unitsQuery.data?.items ?? [];
  const salesRows = billingQuery.data?.items ?? [];
  const expenseRows = expensesQuery.data?.items ?? [];
  const gstSlabs = gstSlabsQuery.data?.items ?? [];

  useEffect(() => {
    if (!liveApi) return;
    if (selectedUnitId && units.some((unit) => unit.id === selectedUnitId)) return;
    const fromParam = params.unitId && units.find((unit) => unit.id === params.unitId)?.id;
    setSelectedUnitId(fromParam || units[0]?.id || null);
  }, [liveApi, units, params.unitId, selectedUnitId]);

  useEffect(() => {
    if (!settingsQuery.data) return;
    const settings = settingsQuery.data;
    setGstRegistered(settings.is_gst_registered);
    setSellerGstin(settings.seller_gstin ?? "");
    setSellerStateCode(settings.seller_state_code ?? "");
    setDefaultGstRate(
      settings.default_gst_rate_pct != null ? String(moneyNumber(settings.default_gst_rate_pct)) : "",
    );
  }, [settingsQuery.data]);

  useEffect(() => {
    if (liveApi) {
      setIsLoadingInvoices(billingQuery.isLoading || unitsQuery.isLoading);
      return;
    }
    if (!user?.id) {
      setInvoices([]);
      setIsLoadingInvoices(false);
      return;
    }

    let active = true;
    setIsLoadingInvoices(true);
    void loadInvoices(user.id)
      .then((savedInvoices) => {
        if (active) setInvoices(savedInvoices);
      })
      .catch((error: unknown) => {
        console.error("Could not load saved invoices.", error);
        if (active) {
          setMessage(t("Could not load your saved invoices. Please try again."));
          setMessageIsError(true);
        }
      })
      .finally(() => {
        if (active) setIsLoadingInvoices(false);
      });

    return () => {
      active = false;
    };
  }, [t, user?.id, liveApi, billingQuery.isLoading, unitsQuery.isLoading]);

  const liveInvoices = useMemo((): InvoiceRecord[] => {
    if (!liveApi || !billingQuery.data) return [];
    const grouped = new Map<string, InvoiceRecord>();
    for (const sale of billingQuery.data.items) {
      const existing = grouped.get(sale.invoice_no);
      const line = {
        description: sale.item,
        quantity: money(sale.quantity),
        unitPrice: money(sale.rate_inr),
      };
      if (existing) {
        existing.items.push(line);
        existing.total += money(sale.amount_inr);
        continue;
      }
      grouped.set(sale.invoice_no, {
        id: sale.invoice_no,
        userId: user?.id ?? "",
        invoiceNumber: sale.invoice_no,
        invoiceDate: formatInvoiceDate(sale.sale_date, language),
        createdAt: sale.created_at,
        customerName: sale.buyer,
        sellerName: user?.name || t("Poultry Farm"),
        sellerPhone: user?.phone,
        sellerEmail: user?.email,
        total: money(sale.amount_inr),
        pdfUri: "",
        items: [line],
      });
    }
    return [...grouped.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [liveApi, billingQuery.data, language, t, user]);

  const displayedInvoices = liveApi ? liveInvoices : invoices;

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };

  const addLine = () => {
    setLines((current) => [...current, newDraftLine()]);
  };

  const removeLine = (key: string) => {
    setLines((current) => (current.length <= 1 ? current : current.filter((line) => line.key !== key)));
  };

  const saveBillingSettings = async () => {
    if (!selectedUnitId) return;
    setSavingSettings(true);
    setMessage("");
    try {
      const rate = defaultGstRate.trim() ? Number(defaultGstRate) : null;
      await upsertSettings.mutateAsync({
        is_gst_registered: gstRegistered,
        seller_gstin: sellerGstin.trim() || null,
        seller_state_code: sellerStateCode.trim() || null,
        default_gst_rate_pct: rate != null && Number.isFinite(rate) ? rate : null,
      });
      setMessage(t("Billing settings saved."));
      setMessageIsError(false);
    } catch (error) {
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not save settings.") }));
      setMessageIsError(true);
    } finally {
      setSavingSettings(false);
    }
  };

  const addGstSlab = async () => {
    const hsn = slabHsn.trim();
    const label = slabLabel.trim();
    const rate = Number(slabRate);
    if (!hsn || !label || !Number.isFinite(rate)) {
      setMessage(t("Enter HSN/SAC, label, and GST rate for the slab."));
      setMessageIsError(true);
      return;
    }
    setAddingSlab(true);
    setMessage("");
    try {
      await createGstSlab.mutateAsync({ hsn_sac: hsn, label, gst_rate_pct: rate });
      setSlabHsn("");
      setSlabLabel("");
      setSlabRate("");
      setMessage(t("GST slab added."));
      setMessageIsError(false);
    } catch (error) {
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not add slab.") }));
      setMessageIsError(true);
    } finally {
      setAddingSlab(false);
    }
  };

  const handleExportCsv = async () => {
    if (!selectedUnitId) return;
    setExportingCsv(true);
    setMessage("");
    try {
      const blob = await exportUnit.mutateAsync({ unitId: selectedUnitId, format: "csv" });
      const unitName = units.find((unit) => unit.id === selectedUnitId)?.name ?? "farm-unit";
      const safeName = unitName.replace(/[^\w-]+/g, "_").slice(0, 40);
      await saveMitraUnitCsv(blob, `mitra-${safeName}-export.csv`);
      setMessage(t("CSV export ready."));
      setMessageIsError(false);
    } catch (error) {
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not export CSV.") }));
      setMessageIsError(true);
    } finally {
      setExportingCsv(false);
    }
  };

  const openEditSale = (sale: BillingSale) => {
    setEditSale(sale);
    setSaleDraft({
      buyer: sale.buyer,
      item: sale.item,
      quantity: String(moneyNumber(sale.quantity)),
      rate_inr: String(moneyNumber(sale.rate_inr)),
      sale_date: sale.sale_date.slice(0, 10),
    });
  };

  const saveEditedSale = async () => {
    if (!editSale || !saleDraft) return;
    const quantity = Number(saleDraft.quantity);
    const rate_inr = Number(saleDraft.rate_inr);
    if (!saleDraft.buyer.trim() || !saleDraft.item.trim() || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(rate_inr)) {
      setMessage(t("Enter valid sale details before saving."));
      setMessageIsError(true);
      return;
    }
    setSavingSale(true);
    setMessage("");
    try {
      const amount_inr = quantity * rate_inr;
      await updateSale.mutateAsync({
        saleId: editSale.id,
        body: {
          buyer: saleDraft.buyer.trim(),
          item: saleDraft.item.trim(),
          quantity,
          rate_inr,
          amount_inr,
          sale_date: saleDraft.sale_date,
        },
      });
      setEditSale(null);
      setSaleDraft(null);
      setMessage(t("Sale updated."));
      setMessageIsError(false);
    } catch (error) {
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not update sale.") }));
      setMessageIsError(true);
    } finally {
      setSavingSale(false);
    }
  };

  const removeSale = async (saleId: string) => {
    setMessage("");
    try {
      await deleteSale.mutateAsync(saleId);
      setMessage(t("Sale removed."));
      setMessageIsError(false);
    } catch (error) {
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not remove sale.") }));
      setMessageIsError(true);
    }
  };

  const openCreateExpense = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditExpense(null);
    setExpenseCreating(true);
    setExpenseDraft({
      supplier: "",
      category: "",
      description: "",
      amount_inr: "",
      expense_date: today,
    });
  };

  const openEditExpense = (expense: ExpenseItem) => {
    setExpenseCreating(false);
    setEditExpense(expense);
    setExpenseDraft({
      supplier: expense.supplier,
      category: expense.category,
      description: expense.description,
      amount_inr: String(moneyNumber(expense.amount_inr)),
      expense_date: expense.expense_date.slice(0, 10),
    });
  };

  const closeExpenseForm = () => {
    setEditExpense(null);
    setExpenseDraft(null);
    setExpenseCreating(false);
  };

  const saveExpenseForm = async () => {
    if (!expenseDraft) return;
    const amount_inr = Number(expenseDraft.amount_inr);
    if (
      !expenseDraft.supplier.trim() ||
      !expenseDraft.category.trim() ||
      !expenseDraft.description.trim() ||
      !Number.isFinite(amount_inr) ||
      amount_inr <= 0
    ) {
      setMessage(t("Enter valid expense details before saving."));
      setMessageIsError(true);
      return;
    }
    if (!selectedUnitId) {
      setMessage(t("Add a farm unit before creating invoices."));
      setMessageIsError(true);
      return;
    }
    setSavingExpense(true);
    setMessage("");
    try {
      if (expenseCreating || !editExpense) {
        await createExpense.mutateAsync({
          supplier: expenseDraft.supplier.trim(),
          category: expenseDraft.category.trim(),
          description: expenseDraft.description.trim(),
          amount_inr,
          expense_date: expenseDraft.expense_date,
        });
        setMessage(t("Expense added."));
      } else {
        await updateExpense.mutateAsync({
          expenseId: editExpense.id,
          body: {
            supplier: expenseDraft.supplier.trim(),
            category: expenseDraft.category.trim(),
            description: expenseDraft.description.trim(),
            amount_inr,
            expense_date: expenseDraft.expense_date,
          },
        });
        setMessage(t("Expense updated."));
      }
      closeExpenseForm();
      setMessageIsError(false);
    } catch (error) {
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not update expense.") }));
      setMessageIsError(true);
    } finally {
      setSavingExpense(false);
    }
  };

  const openEditGstSlab = (slab: GstRateSlab) => {
    setEditSlab(slab);
    setEditSlabHsn(slab.hsn_sac);
    setEditSlabLabel(slab.label);
    setEditSlabRate(String(moneyNumber(slab.gst_rate_pct)));
    setEditSlabActive(slab.is_active);
  };

  const saveEditedGstSlab = async () => {
    if (!editSlab) return;
    const rate = Number(editSlabRate);
    if (!editSlabHsn.trim() || !editSlabLabel.trim() || !Number.isFinite(rate)) {
      setMessage(t("Enter HSN/SAC, label, and GST rate for the slab."));
      setMessageIsError(true);
      return;
    }
    setSavingSlab(true);
    setMessage("");
    try {
      await updateGstSlab.mutateAsync({
        slabId: editSlab.id,
        body: {
          hsn_sac: editSlabHsn.trim(),
          label: editSlabLabel.trim(),
          gst_rate_pct: rate,
          is_active: editSlabActive,
        },
      });
      setEditSlab(null);
      setMessage(t("GST slab updated."));
      setMessageIsError(false);
    } catch (error) {
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not update slab.") }));
      setMessageIsError(true);
    } finally {
      setSavingSlab(false);
    }
  };

  const removeExpense = async (expenseId: string) => {
    setMessage("");
    try {
      await deleteExpense.mutateAsync(expenseId);
      setMessage(t("Expense removed."));
      setMessageIsError(false);
    } catch (error) {
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not remove expense.") }));
      setMessageIsError(true);
    }
  };

  const createInvoice = async () => {
    const items = parseDraftLines(lines);
    if (!user || !customerName.trim() || !items) {
      setMessage("Enter a customer and at least one valid item (name, quantity, price).");
      setMessageIsError(true);
      return;
    }

    if (liveApi && !selectedUnitId) {
      setMessage(t("Add a farm unit before creating invoices."));
      setMessageIsError(true);
      return;
    }

    setMessage("");
    setIsCreating(true);
    const now = new Date();
    const invoiceNumber = `PT-${now.getTime()}`;
    const total = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    try {
      const invoiceDetails = {
        invoiceNumber,
        invoiceDate: formatInvoiceDate(now.toISOString(), language),
        sellerName: user.name || t("Poultry Farm"),
        sellerPhone: user.phone,
        sellerEmail: user.email,
        customerName: customerName.trim(),
        items,
      };

      if (liveApi) {
        for (const item of items) {
          const lineTotal = item.quantity * item.unitPrice;
          await createSale.mutateAsync({
            invoice_no: invoiceNumber,
            sale_date: now.toISOString().slice(0, 10),
            buyer: customerName.trim(),
            item: item.description,
            quantity: item.quantity,
            qty_unit: "unit",
            rate_inr: item.unitPrice,
            amount_inr: lineTotal,
            received_inr: lineTotal,
            balance_inr: 0,
            pay_mode: "cash",
            invoice_kind: "receipt",
          });
        }
        try {
          await generateInvoicePdf(invoiceDetails);
        } catch {
          // PDF is optional when the sale is already stored on the server.
        }
      } else {
        const pdfUri = await generateInvoicePdf(invoiceDetails);
        const invoice: InvoiceRecord = {
          ...invoiceDetails,
          id: invoiceNumber,
          userId: user.id,
          createdAt: now.toISOString(),
          total,
          pdfUri,
        };
        await saveInvoice(invoice);
        setInvoices((current) => [invoice, ...current]);
      }

      setCustomerName("");
      setLines([newDraftLine({ description: "", quantity: "1", unitPrice: "" })]);
      setMessage(t("Invoice created and saved."));
      setMessageIsError(false);
    } catch (error) {
      console.error("Could not generate and save invoice.", error);
      setMessage(formatApiUserMessage(error, t, { fallback: t("Could not create the invoice. Please try again.") }));
      setMessageIsError(true);
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenInvoice = async (invoice: InvoiceRecord) => {
    setMessage("");
    try {
      if (liveApi && !invoice.pdfUri) {
        const pdfUri = await generateInvoicePdf({
          invoiceNumber: invoice.invoiceNumber,
          invoiceDate: invoice.invoiceDate,
          sellerName: invoice.sellerName,
          sellerPhone: invoice.sellerPhone,
          sellerEmail: invoice.sellerEmail,
          customerName: invoice.customerName,
          items: invoice.items,
        });
        await openInvoicePdf({ ...invoice, pdfUri });
        return;
      }
      await openInvoicePdf(invoice);
    } catch (error) {
      console.error("Could not open invoice PDF.", error);
      setMessage(
        formatApiUserMessage(error, t, { fallback: t("Could not open the invoice PDF. Please try sharing it instead.") }),
      );
      setMessageIsError(true);
    }
  };

  const handleShareInvoice = async (invoice: InvoiceRecord) => {
    setMessage("");
    setSharingInvoiceId(invoice.id);
    try {
      if (liveApi && !invoice.pdfUri) {
        const pdfUri = await generateInvoicePdf({
          invoiceNumber: invoice.invoiceNumber,
          invoiceDate: invoice.invoiceDate,
          sellerName: invoice.sellerName,
          sellerPhone: invoice.sellerPhone,
          sellerEmail: invoice.sellerEmail,
          customerName: invoice.customerName,
          items: invoice.items,
        });
        await shareInvoicePdf({ ...invoice, pdfUri });
        return;
      }
      await shareInvoicePdf(invoice);
    } catch (error) {
      console.error("Could not share invoice PDF.", error);
      setMessage(
        formatApiUserMessage(error, t, { fallback: t("Could not share the invoice. Please try again.") }),
      );
      setMessageIsError(true);
    } finally {
      setSharingInvoiceId(null);
    }
  };

  const fieldStyle = {
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: colors.cardSoft,
    paddingHorizontal: 14,
    color: colors.ink,
    fontFamily: "Poppins_400Regular",
    fontSize: 13,
  } as const;

  const profit = profitQuery.data;

  const ledgerShortcuts: {
    id: LedgerModal;
    label: string;
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
    liveOnly?: boolean;
  }[] = [
    {
      id: "invoices",
      label: "Saved invoices",
      subtitle: "Open or share PDF invoices",
      icon: "documents-outline",
    },
    {
      id: "sales",
      label: "Recent sales",
      subtitle: "Edit and review Mitra sales",
      icon: "trending-up-outline",
      liveOnly: true,
    },
    {
      id: "expenses",
      label: "Expenses",
      subtitle: "Track farm unit expenses",
      icon: "wallet-outline",
      liveOnly: true,
    },
  ];

  const feedbackBanner = message ? (
    <StatusBanner
      message={message}
      onDismiss={() => {
        setMessage("");
        setMessageIsError(false);
      }}
      variant={messageIsError ? "error" : "success"}
    />
  ) : null;

  const settingsPanel = (
    <View style={{ gap: 18 }}>
      {feedbackBanner}
      <View style={{ gap: 12 }}>
        <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("Unit GST details")}</Text>
        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12, lineHeight: 18 }}>
          {t("GST registration and default rate for this farm unit.")}
        </Text>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: gstRegistered }}
          onPress={() => setGstRegistered((current) => !current)}
          style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
        >
          <Ionicons color={gstRegistered ? "#1D4ED8" : colors.muted} name={gstRegistered ? "checkbox" : "square-outline"} size={22} />
          <Text style={{ color: colors.ink, fontFamily: "Poppins_500Medium", fontSize: 13 }}>{t("GST registered")}</Text>
        </Pressable>
        <View>
          <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>{t("GSTIN")}</Text>
          <TextInput
            autoCapitalize="characters"
            onChangeText={setSellerGstin}
            placeholder={t("GSTIN")}
            placeholderTextColor="#94A3B8"
            style={fieldStyle}
            value={sellerGstin}
          />
        </View>
        <View style={{ flexDirection: width < 420 ? "column" : "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
              {t("Seller state code")}
            </Text>
            <TextInput
              keyboardType="number-pad"
              maxLength={2}
              onChangeText={(value) => setSellerStateCode(value.replace(/[^\d]/g, ""))}
              placeholder="27"
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={sellerStateCode}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
              {t("Default GST rate %")}
            </Text>
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={(value) => setDefaultGstRate(value.replace(/[^\d.]/g, ""))}
              placeholder="5"
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={defaultGstRate}
            />
          </View>
        </View>
        <Button
          accessibilityLabel={t("Save settings")}
          label={t("Save settings")}
          loading={savingSettings}
          onPress={() => void saveBillingSettings()}
        />
      </View>

      <View style={{ height: 1, backgroundColor: colors.line }} />

      <View style={{ gap: 12 }}>
        <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("GST rate slabs")}</Text>
        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12, lineHeight: 18 }}>
          {t("HSN/SAC presets shared across all your farm units.")}
        </Text>
        <View style={{ flexDirection: width < 520 ? "column" : "row", gap: 8 }}>
          <TextInput
            onChangeText={setSlabHsn}
            placeholder={t("HSN/SAC")}
            placeholderTextColor="#94A3B8"
            style={{ ...fieldStyle, flex: 1, minHeight: 44 }}
            value={slabHsn}
          />
          <TextInput
            onChangeText={setSlabLabel}
            placeholder={t("Slab label")}
            placeholderTextColor="#94A3B8"
            style={{ ...fieldStyle, flex: 1.2, minHeight: 44 }}
            value={slabLabel}
          />
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={(value) => setSlabRate(value.replace(/[^\d.]/g, ""))}
            placeholder={t("GST rate %")}
            placeholderTextColor="#94A3B8"
            style={{ ...fieldStyle, flex: 0.7, minHeight: 44 }}
            value={slabRate}
          />
        </View>
        <Button accessibilityLabel={t("Add slab")} label={t("Add slab")} loading={addingSlab} onPress={() => void addGstSlab()} />
        {gstSlabsQuery.isLoading ? (
          <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Loading")}</Text>
        ) : gstSlabs.length ? (
          <View style={{ gap: 8 }}>
            {gstSlabs.map((slab) => (
              <View
                key={slab.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 12,
                  backgroundColor: colors.cardSoft,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  gap: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }} numberOfLines={1}>
                    {slab.label} · {slab.hsn_sac}
                  </Text>
                  <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                    {moneyNumber(slab.gst_rate_pct)}% {slab.is_active ? "" : `· ${t("Inactive")}`}
                  </Text>
                </View>
                <Pressable
                  accessibilityLabel={t("Edit")}
                  onPress={() => openEditGstSlab(slab)}
                  style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#EFF6FF" }}
                >
                  <Ionicons color="#1D4ED8" name="create-outline" size={17} />
                </Pressable>
                <Pressable
                  accessibilityLabel={t("Delete")}
                  onPress={() => void deleteGstSlab.mutateAsync(slab.id).catch(() => undefined)}
                  style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
                >
                  <Ionicons color="#B91C1C" name="trash-outline" size={18} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
            {t("No GST slabs yet. Add HSN/SAC presets above.")}
          </Text>
        )}
      </View>
    </View>
  );

  const savedInvoicesPanel = (
    <View style={{ gap: 10 }}>
      {isLoadingInvoices ? (
        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Loading invoices")}</Text>
      ) : displayedInvoices.length ? (
        displayedInvoices.map((invoice) => (
          <View
            key={invoice.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 18,
              backgroundColor: colors.cardSoft,
              padding: 14,
            }}
          >
            <Pressable
              accessibilityLabel={`${t("Open invoice PDF")} ${invoice.invoiceNumber}`}
              accessibilityRole="button"
              className="flex-1 cursor-pointer"
              onPress={() => void handleOpenInvoice(invoice)}
              style={{ minHeight: 52, flexDirection: "row", alignItems: "center" }}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 13,
                  backgroundColor: "#EAF8EC",
                }}
              >
                <Ionicons color="#14532D" name="document-text-outline" size={21} />
              </View>
              <View style={{ flex: 1, minWidth: 0, marginLeft: 11 }}>
                <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                  {invoice.invoiceNumber} · {invoice.customerName}
                </Text>
                <Text style={{ marginTop: 3, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                  {formatInvoiceDate(invoice.createdAt, language)} · {formatCurrency(invoice.total, language)}
                  {invoice.items.length > 1 ? ` · ${invoice.items.length} ${t("items")}` : ""}
                </Text>
              </View>
              <Text style={{ marginRight: 8, color: "#16A34A", fontFamily: "Poppins_600SemiBold", fontSize: 10 }}>
                {t("Open PDF")}
              </Text>
            </Pressable>
            <Pressable
              accessibilityLabel={`${t("Share invoice")} ${invoice.invoiceNumber}`}
              accessibilityRole="button"
              accessibilityState={{ busy: sharingInvoiceId === invoice.id }}
              className="cursor-pointer"
              disabled={sharingInvoiceId !== null}
              onPress={() => void handleShareInvoice(invoice)}
              style={{
                width: 42,
                height: 42,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 13,
                backgroundColor: "#EFF6FF",
                opacity: sharingInvoiceId === invoice.id ? 0.55 : 1,
              }}
            >
              <Ionicons color="#1D4ED8" name="share-outline" size={19} />
            </Pressable>
          </View>
        ))
      ) : (
        <EmptyState
          icon="receipt-outline"
          title="No invoices yet"
          description="Created invoices will be saved here so you can open or share them later."
        />
      )}
    </View>
  );

  const recentSalesPanel = (
    <View style={{ gap: 8 }}>
      {billingQuery.isLoading ? (
        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Loading invoices")}</Text>
      ) : salesRows.length ? (
        salesRows.slice(0, 25).map((sale) => (
          <View
            key={sale.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 12,
              backgroundColor: colors.cardSoft,
              padding: 10,
              gap: 8,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                {sale.item} · {sale.buyer}
              </Text>
              <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                {formatInvoiceDate(sale.sale_date, language)} · {formatCurrency(money(sale.amount_inr), language)}
              </Text>
            </View>
            <Pressable
              accessibilityLabel={t("Edit sale")}
              onPress={() => openEditSale(sale)}
              style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#EFF6FF" }}
            >
              <Ionicons color="#1D4ED8" name="create-outline" size={17} />
            </Pressable>
            <Pressable
              accessibilityLabel={t("Delete")}
              onPress={() => void removeSale(sale.id)}
              style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons color="#B91C1C" name="trash-outline" size={17} />
            </Pressable>
          </View>
        ))
      ) : (
        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("No invoices yet")}</Text>
      )}
    </View>
  );

  const expensesPanel = (
    <View style={{ gap: 8 }}>
      {liveApi && selectedUnitId ? (
        <View style={{ alignSelf: "flex-start", marginBottom: 4 }}>
          <Button accessibilityLabel={t("Add expense")} label={t("Add expense")} onPress={openCreateExpense} />
        </View>
      ) : null}
      {expensesQuery.isLoading ? (
        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Loading")}</Text>
      ) : expenseRows.length ? (
        expenseRows.slice(0, 25).map((expense) => (
          <View
            key={expense.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 12,
              backgroundColor: colors.cardSoft,
              padding: 10,
              gap: 8,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                {expense.description} · {expense.supplier}
              </Text>
              <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                {expense.category} · {formatCurrency(money(expense.amount_inr), language)}
              </Text>
            </View>
            <Pressable
              accessibilityLabel={t("Edit expense")}
              onPress={() => openEditExpense(expense)}
              style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#EFF6FF" }}
            >
              <Ionicons color="#1D4ED8" name="create-outline" size={17} />
            </Pressable>
            <Pressable
              accessibilityLabel={t("Delete")}
              onPress={() => void removeExpense(expense.id)}
              style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons color="#B91C1C" name="trash-outline" size={17} />
            </Pressable>
          </View>
        ))
      ) : (
        <EmptyState icon="wallet-outline" title="No expenses logged" description="Expenses recorded for this unit will appear here." />
      )}
    </View>
  );

  const showBillingSettings = liveApi && selectedUnitId && !isCustomer;

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 18,
          paddingTop: 16,
          paddingBottom: 28,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center" }}>
          {/*
            Action row separate from title:
            back never sits beside the title; settings never competes with the title on narrow screens.
          */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              marginBottom: 14,
              minHeight: 40,
            }}
          >
            <Pressable
              accessibilityLabel={t("Back to My Farm")}
              accessibilityRole="button"
              className="cursor-pointer"
              hitSlop={8}
              onPress={() => router.replace("/(tabs)/(farm)/records")}
              style={{
                width: 40,
                height: 40,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                backgroundColor: "#EAF8EC",
              }}
            >
              <Ionicons color="#14532D" name="arrow-back" size={18} />
            </Pressable>

            {showBillingSettings ? (
              <Pressable
                accessibilityLabel={t("Billing settings")}
                accessibilityRole="button"
                className="cursor-pointer"
                onPress={() => setSettingsOpen(true)}
                style={{
                  minHeight: 40,
                  minWidth: 40,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#1D4ED8",
                  backgroundColor: "#EFF6FF",
                  paddingHorizontal: showSettingsLabel ? 12 : 10,
                }}
              >
                <Ionicons color="#1D4ED8" name="settings-outline" size={16} />
                {showSettingsLabel ? (
                  <Text style={{ color: "#1D4ED8", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                    {t("Billing settings")}
                  </Text>
                ) : null}
              </Pressable>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </View>

          <ModuleHeader
            title="Billing software"
            subtitle="Add eggs, chicken, or other lines on one invoice, then share a watermarked PDF."
            tone="navy"
          />

          {isCustomer ? (
            <EmptyState
              icon="information-circle-outline"
              title="Billing is for Poultry Owner accounts"
              description="Use the marketplace or services sections to explore customer options."
            />
          ) : (
            <>
              {liveApi && units.length > 1 ? (
                <View style={{ marginBottom: 14 }}>
                  <Text
                    style={{
                      marginBottom: 8,
                      color: colors.muted,
                      fontFamily: "Poppins_500Medium",
                      fontSize: 11,
                      textTransform: "uppercase",
                    }}
                  >
                    {t("Farm unit for this bill")}
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {units.map((unit) => {
                        const active = unit.id === selectedUnitId;
                        return (
                          <Pressable
                            key={unit.id}
                            onPress={() => setSelectedUnitId(unit.id)}
                            style={{
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: active ? "#1D4ED8" : colors.line,
                              backgroundColor: active ? "#EFF6FF" : colors.card,
                              paddingHorizontal: 14,
                              paddingVertical: 10,
                            }}
                          >
                            <Text
                              style={{
                                color: active ? "#1D4ED8" : colors.ink,
                                fontFamily: "Poppins_600SemiBold",
                                fontSize: 12,
                              }}
                            >
                              {unit.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>
              ) : null}

              {liveApi && profit ? (
                <View
                  style={{
                    marginBottom: 16,
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 16,
                    backgroundColor: colors.card,
                    padding: 14,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  {[
                    { label: t("Income"), value: money(profit.income_inr) },
                    { label: t("Expenses"), value: money(profit.expenses_inr) },
                    { label: t("Profit"), value: money(profit.profit_inr) },
                  ].map((item) => (
                    <View key={item.label} style={{ minWidth: 110, flexGrow: 1 }}>
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                        {item.label}
                      </Text>
                      <Text style={{ marginTop: 2, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                        {formatCurrency(item.value, language)}
                      </Text>
                    </View>
                  ))}
                  {selectedUnitId ? (
                    <Pressable
                      accessibilityLabel={t("Export CSV")}
                      accessibilityRole="button"
                      accessibilityState={{ busy: exportingCsv }}
                      disabled={exportingCsv}
                      onPress={() => void handleExportCsv()}
                      style={{
                        minHeight: 40,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: "#1D4ED8",
                        backgroundColor: "#EFF6FF",
                        paddingHorizontal: 14,
                        opacity: exportingCsv ? 0.6 : 1,
                      }}
                    >
                      <Ionicons color="#1D4ED8" name="download-outline" size={18} />
                      <Text style={{ color: "#1D4ED8", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {exportingCsv ? t("Loading") : t("Export CSV")}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              <View
                style={{
                  flexDirection: isWideLayout ? "row" : "column",
                  alignItems: isWideLayout ? "flex-start" : "stretch",
                  gap: 14,
                }}
              >
              <View
                style={{
                  flex: isWideLayout ? 1.35 : undefined,
                  width: isWideLayout ? undefined : "100%",
                  minWidth: 0,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 22,
                  backgroundColor: colors.card,
                  padding: 20,
                }}
              >
                  <View style={{ marginBottom: 16, flexDirection: "row", alignItems: "center" }}>
                    <View
                      style={{
                        width: 42,
                        height: 42,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 14,
                        backgroundColor: "#EFF6FF",
                      }}
                    >
                      <Ionicons color="#1D4ED8" name="receipt-outline" size={20} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 11, minWidth: 0 }}>
                      <Text style={{ color: colors.primary, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                        {t("Create a bill")}
                      </Text>
                      <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                        {t("Add one or more items, then save a watermarked PDF invoice.")}
                      </Text>
                    </View>
                  </View>

                  <View style={{ gap: 14 }}>
                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Customer name")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Customer name")}
                        onChangeText={setCustomerName}
                        placeholder={t("Enter customer name")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={customerName}
                      />
                    </View>

                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Invoice items")}
                      </Text>
                      <Pressable
                        accessibilityLabel={t("Add item")}
                        onPress={addLine}
                        style={{
                          minHeight: 34,
                          flexDirection: "row",
                          alignItems: "center",
                          borderRadius: 10,
                          backgroundColor: "#EFF6FF",
                          paddingHorizontal: 10,
                          gap: 4,
                        }}
                      >
                        <Ionicons color="#1D4ED8" name="add" size={16} />
                        <Text style={{ color: "#1D4ED8", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                          {t("Add item")}
                        </Text>
                      </Pressable>
                    </View>

                    {lines.map((line, index) => (
                      <View
                        key={line.key}
                        style={{
                          borderWidth: 1,
                          borderColor: colors.line,
                          borderRadius: 16,
                          backgroundColor: colors.cardSoft,
                          padding: 12,
                          gap: 10,
                        }}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center" }}>
                          <Text style={{ flex: 1, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                            {t("Item")} {index + 1}
                          </Text>
                          {lines.length > 1 ? (
                            <Pressable accessibilityLabel={t("Remove item")} onPress={() => removeLine(line.key)}>
                              <Ionicons color="#B91C1C" name="trash-outline" size={18} />
                            </Pressable>
                          ) : null}
                        </View>
                        <TextInput
                          accessibilityLabel={`${t("Item")} ${index + 1}`}
                          onChangeText={(value) => updateLine(line.key, { description: value })}
                          placeholder={t("e.g. Eggs, chicken, feed")}
                          placeholderTextColor="#94A3B8"
                          style={fieldStyle}
                          value={line.description}
                        />
                        <View style={{ flexDirection: width < 420 ? "column" : "row", gap: 10 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                              {t("Quantity")}
                            </Text>
                            <TextInput
                              keyboardType="number-pad"
                              onChangeText={(value) =>
                                updateLine(line.key, { quantity: value.replace(/[^\d]/g, "") })
                              }
                              placeholder="1"
                              placeholderTextColor="#94A3B8"
                              style={fieldStyle}
                              value={line.quantity}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                              {t("Unit price (INR)")}
                            </Text>
                            <TextInput
                              keyboardType="decimal-pad"
                              onChangeText={(value) =>
                                updateLine(line.key, { unitPrice: value.replace(/[^\d.]/g, "") })
                              }
                              placeholder={t("Enter unit price")}
                              placeholderTextColor="#94A3B8"
                              style={fieldStyle}
                              value={line.unitPrice}
                            />
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>

                  <View
                    style={{
                      marginTop: 16,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderRadius: 14,
                      backgroundColor: colors.cardSoft,
                      padding: 14,
                    }}
                  >
                    <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                      {t("Invoice total")}
                    </Text>
                    <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 20 }}>
                      {formatCurrency(invoiceTotal, language)}
                    </Text>
                  </View>

                  {message ? (
                    <StatusBanner
                      message={message}
                      onDismiss={() => {
                        setMessage("");
                        setMessageIsError(false);
                      }}
                      style={{ marginTop: 12 }}
                      variant={messageIsError ? "error" : "success"}
                    />
                  ) : null}
                  <View style={{ marginTop: 18 }}>
                    <Button
                      accessibilityLabel={t("Create and save invoice")}
                      label={t("Create invoice")}
                      loading={isCreating}
                      onPress={() => void createInvoice()}
                    />
                  </View>
              </View>

              <View
                style={{
                  flex: isWideLayout ? 0.75 : undefined,
                  width: isWideLayout ? undefined : "100%",
                  minWidth: isWideLayout ? 220 : undefined,
                  maxWidth: isWideLayout ? 320 : undefined,
                  gap: 10,
                }}
              >
                {ledgerShortcuts
                  .filter((item) => !item.liveOnly || (liveApi && selectedUnitId))
                  .map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityLabel={t(item.label)}
                      accessibilityRole="button"
                      className="cursor-pointer"
                      onPress={() => setLedgerModal(item.id)}
                      style={{
                        minHeight: 88,
                        borderWidth: 1,
                        borderColor: colors.line,
                        borderRadius: 18,
                        backgroundColor: colors.card,
                        paddingHorizontal: 14,
                        paddingVertical: 14,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <View
                        style={{
                          width: 42,
                          height: 42,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 13,
                          backgroundColor: "#EFF6FF",
                        }}
                      >
                        <Ionicons color="#1D4ED8" name={item.icon} size={20} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 13 }}>
                          {t(item.label)}
                        </Text>
                        <Text
                          numberOfLines={2}
                          style={{ marginTop: 3, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11, lineHeight: 16 }}
                        >
                          {t(item.subtitle)}
                        </Text>
                      </View>
                      <Ionicons color={colors.muted} name="chevron-forward" size={18} />
                    </Pressable>
                  ))}
              </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <FormModal onClose={() => setSettingsOpen(false)} size="large" title="Billing settings" visible={settingsOpen}>
        {settingsPanel}
      </FormModal>

      <FormModal onClose={() => setLedgerModal(null)} size="large" title="Saved invoices" visible={ledgerModal === "invoices"}>
        {savedInvoicesPanel}
      </FormModal>

      <FormModal onClose={() => setLedgerModal(null)} size="large" title="Recent sales" visible={ledgerModal === "sales"}>
        {recentSalesPanel}
      </FormModal>

      <FormModal onClose={() => setLedgerModal(null)} size="large" title="Expenses" visible={ledgerModal === "expenses"}>
        {expensesPanel}
      </FormModal>

      <FormModal
        onClose={() => {
          setEditSale(null);
          setSaleDraft(null);
        }}
        title="Edit sale"
        visible={Boolean(editSale && saleDraft)}
      >
        {saleDraft ? (
          <View style={{ gap: 12 }}>
            {feedbackBanner}
            <TextInput
              onChangeText={(value) => setSaleDraft((current) => (current ? { ...current, buyer: value } : current))}
              placeholder={t("Customer name")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={saleDraft.buyer}
            />
            <TextInput
              onChangeText={(value) => setSaleDraft((current) => (current ? { ...current, item: value } : current))}
              placeholder={t("Item")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={saleDraft.item}
            />
            <TextInput
              keyboardType="number-pad"
              onChangeText={(value) =>
                setSaleDraft((current) => (current ? { ...current, quantity: value.replace(/[^\d.]/g, "") } : current))
              }
              placeholder={t("Quantity")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={saleDraft.quantity}
            />
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={(value) =>
                setSaleDraft((current) => (current ? { ...current, rate_inr: value.replace(/[^\d.]/g, "") } : current))
              }
              placeholder={t("Unit price (INR)")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={saleDraft.rate_inr}
            />
            <TextInput
              onChangeText={(value) => setSaleDraft((current) => (current ? { ...current, sale_date: value } : current))}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={saleDraft.sale_date}
            />
            <Button
              accessibilityLabel="Save changes"
              label={t("Save changes")}
              loading={savingSale}
              onPress={() => void saveEditedSale()}
            />
          </View>
        ) : null}
      </FormModal>

      <FormModal
        onClose={closeExpenseForm}
        title={expenseCreating ? t("Add expense") : t("Edit expense")}
        visible={Boolean(expenseDraft)}
      >
        {expenseDraft ? (
          <View style={{ gap: 12 }}>
            {feedbackBanner}
            <TextInput
              onChangeText={(value) => setExpenseDraft((current) => (current ? { ...current, supplier: value } : current))}
              placeholder={t("Supplier")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={expenseDraft.supplier}
            />
            <TextInput
              onChangeText={(value) => setExpenseDraft((current) => (current ? { ...current, category: value } : current))}
              placeholder={t("Category")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={expenseDraft.category}
            />
            <TextInput
              onChangeText={(value) =>
                setExpenseDraft((current) => (current ? { ...current, description: value } : current))
              }
              placeholder={t("Description")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={expenseDraft.description}
            />
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={(value) =>
                setExpenseDraft((current) => (current ? { ...current, amount_inr: value.replace(/[^\d.]/g, "") } : current))
              }
              placeholder={t("Amount (INR)")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={expenseDraft.amount_inr}
            />
            <TextInput
              onChangeText={(value) =>
                setExpenseDraft((current) => (current ? { ...current, expense_date: value } : current))
              }
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={expenseDraft.expense_date}
            />
            <Button
              accessibilityLabel={expenseCreating ? t("Add expense") : t("Save changes")}
              label={expenseCreating ? t("Add expense") : t("Save changes")}
              loading={savingExpense}
              onPress={() => void saveExpenseForm()}
            />
          </View>
        ) : null}
      </FormModal>

      <FormModal
        onClose={() => setEditSlab(null)}
        title={t("Edit GST slab")}
        visible={Boolean(editSlab)}
      >
        {editSlab ? (
          <View style={{ gap: 12 }}>
            {feedbackBanner}
            <TextInput
              onChangeText={setEditSlabHsn}
              placeholder={t("HSN/SAC")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={editSlabHsn}
            />
            <TextInput
              onChangeText={setEditSlabLabel}
              placeholder={t("Slab label")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={editSlabLabel}
            />
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={(value) => setEditSlabRate(value.replace(/[^\d.]/g, ""))}
              placeholder={t("GST rate %")}
              placeholderTextColor="#94A3B8"
              style={fieldStyle}
              value={editSlabRate}
            />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: editSlabActive }}
              onPress={() => setEditSlabActive((current) => !current)}
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <Ionicons
                color={editSlabActive ? "#1D4ED8" : colors.muted}
                name={editSlabActive ? "checkbox" : "square-outline"}
                size={22}
              />
              <Text style={{ color: colors.ink, fontFamily: "Poppins_500Medium", fontSize: 13 }}>
                {t("Active")}
              </Text>
            </Pressable>
            <Button
              accessibilityLabel={t("Save changes")}
              label={t("Save changes")}
              loading={savingSlab}
              onPress={() => void saveEditedGstSlab()}
            />
          </View>
        ) : null}
      </FormModal>
    </SafeAreaView>
  );
}
