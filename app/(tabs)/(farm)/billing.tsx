import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BillBookOverlaySelect } from "../../../components/mitra/BillBookOverlaySelect";
import { TransactionStatusBadge } from "../../../components/mitra/TransactionStatusBadge";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { pageContentWidth, useAppLayout } from "../../../hooks/useAppLayout";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import {
  useBillingCustomers,
  useCreateMitraBilling,
  useFarmCustomerPriorBalance,
  useMitraBilling,
  useMitraBillingInventory,
  useMitraBillingSettings,
  useMitraFarms,
  useMitraProfit,
  useMitraUnits,
} from "../../../hooks/useMitra";
import { useLanguage } from "../../../utils/i18n";
import { useAuthStore } from "../../../store/useAuthStore";
import {
  loadInvoices,
  saveInvoice,
  type InvoiceRecord,
} from "../../../services/invoiceStorage";
import {
  listBillingSales,
  updateBillingSale,
  voidBillingInvoice,
  type BillingSale,
} from "../../../services/mitraService";
import { formatMitraUserMessage, getApiErrorMessage } from "../../../utils/apiErrors";
import { encodeInvoiceRemarks, parseInvoiceRemarks } from "../../../utils/invoiceBankRemarks";
import { canReadMitra, canWriteMitra } from "../../../utils/permissions";
import { paymentDetailsComplete, paymentFieldsFromUser } from "../../../utils/ownerPaymentDetails";
import type { InvoiceData, InvoiceItem } from "../../../utils/invoiceTypes";
import {
  PAYMENT_STATUS_OPTIONS,
  PENDING_PAY_MODE,
  RECEIVED_PAY_MODES,
  addonsExcluded,
  billAddonTotal,
  enrichLinesForPayment,
  goodsBalanceDueForInvoice,
  lineBillAmount,
  lineGoodsAmount,
  paymentUpdateBlockerForInvoice,
  resolvedIncludedPriorInr,
  TRANSACTION_FILTERS,
  TRANSACTION_PAY_MODE_FILTERS,
  allocatePayment,
  balanceDue,
  payModeLabel,
  receivedForStatus,
  statusColors,
  summarizeTransactions,
  transactionStatus,
  type BillLine,
  type PayMode,
  type PaymentStatus,
  type TransactionFilter,
  type TransactionSortKey,
} from "../../../utils/billTransactions";
import {
  BILL_BOOK_CATEGORIES,
  allowedQtyUnits,
  billCategory,
  billEffectiveUnitPrice,
  billPayableAmount,
  billUnitKey,
  stockUnitsInQty,
  EGGS_PER_TRAY,
  maxBillQuantity,
  TRAYS_PER_BOX,
  type BillBookKind,
} from "../../../utils/billBookCategories";
import {
  generateInvoicePdf,
  openInvoicePdf,
  shareInvoiceByEmail,
  shareInvoiceOnWhatsApp,
  shareInvoicePdf,
} from "../../../utils/pdfGenerator";

/** Rows in the "Recent transactions" list next to the Create bill form. */
const RECENT_TRANSACTION_LIMIT = 8;

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

function paise(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatCurrency(value: number, language: string) {
  return `₹${value.toLocaleString(`${language}-IN`, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatInvoiceDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function money(value: number | string | null | undefined): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function billLineFromSale(sale: BillingSale): BillLine {
  const line: BillLine = {
    saleId: sale.id,
    amountInr: money(sale.amount_inr),
    receivedInr: money(sale.received_inr),
    quantity: money(sale.quantity),
    rateInr: money(sale.rate_inr),
    hamaliInr: money(sale.hamali_inr),
    transportInr: money(sale.transport_inr),
    totalTaxInr: money(sale.total_tax_inr),
    gstRatePct: money(sale.gst_rate_pct),
    hsn: sale.hsn_sac || undefined,
    billKind: sale.bill_kind || undefined,
    qtyUnitKey: sale.qty_unit,
    item: sale.item,
    includedPriorInr: money(sale.included_prior_inr ?? 0) || undefined,
  };
  const prior = resolvedIncludedPriorInr(line, undefined, sale.remarks);
  if (prior > 0) line.includedPriorInr = prior;
  return line;
}

function placeLine(parts: Array<string | null | undefined>): string {
  return parts.map((part) => part?.trim()).filter(Boolean).join(", ");
}

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

/** Display / input format for Bill Book dates. */
function todayDisplay() {
  const now = new Date();
  return `${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()}`;
}

/** Accepts dd/mm/yyyy (or yy) and returns yyyy-mm-dd for the API, or null if invalid. */
function toIsoDate(value: string): string | null {
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function maskBillDate(raw: string) {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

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
  const [billKind, setBillKind] = useState<BillBookKind>("eggs");
  const category = billCategory(billKind);
  const [billDate, setBillDate] = useState(todayDisplay());
  const [customerName, setCustomerName] = useState(demoMode ? "Aarav Poultry Traders" : "");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [customerCodeInput, setCustomerCodeInput] = useState("");
  const [partyAddress, setPartyAddress] = useState("");
  const [partyContact, setPartyContact] = useState("");
  const [gstOn, setGstOn] = useState(false);
  const [gstRate, setGstRate] = useState("");
  const [sellerGstin, setSellerGstin] = useState("");
  const [buyerGstin, setBuyerGstin] = useState("");
  const [hsnCode, setHsnCode] = useState("");
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [rateUnit, setRateUnit] = useState(category.defaultRateUnit);
  const [qtyUnit, setQtyUnit] = useState(category.defaultQtyUnit);
  const [quantity, setQuantity] = useState(demoMode ? "30" : "1");
  const [unitPrice, setUnitPrice] = useState(demoMode ? "180" : "");
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [isLoadingInvoices, setIsLoadingInvoices] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [sharingInvoiceId, setSharingInvoiceId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  const initialUnitId =
    params.unitId && params.unitId !== "null" && params.unitId !== "undefined" ? params.unitId : null;
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(initialUnitId);
  const [hamaliInr, setHamaliInr] = useState("");
  const [transportInr, setTransportInr] = useState("");
  const [partyEmail, setPartyEmail] = useState("");
  const [amountReceived, setAmountReceived] = useState("");
  const [payStatus, setPayStatus] = useState<PaymentStatus>("pending");
  const [updateTo, setUpdateTo] = useState<"paid" | "partial">("paid");
  const [payMode, setPayMode] = useState<PayMode>("cash");
  const [txFilter, setTxFilter] = useState<TransactionFilter>("all");
  const [shedFilter, setShedFilter] = useState("all");
  const [modeFilter, setModeFilter] = useState("all");
  const [hoveredTxId, setHoveredTxId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<TransactionSortKey>("date");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [paymentInput, setPaymentInput] = useState("");
  const [paymentMode, setPaymentMode] = useState<PayMode>("cash");
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [detailFromCreate, setDetailFromCreate] = useState(false);
  /** Pending bill being edited: saving cancels it and issues a new bill with the form's details. */
  const [editing, setEditing] = useState<{
    invoiceNumber: string;
    customerName: string;
    unitId: string;
    billKind: BillBookKind;
    stockUnits: number;
    voided: boolean;
  } | null>(null);
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<"create" | "invoices">("create");
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const setUser = useAuthStore((state) => state.setUser);
  const accessToken = useAuthStore((state) => state.accessToken);
  const ownerPayment = useMemo(() => paymentFieldsFromUser(user), [user]);
  const hasOwnerPayment = useMemo(() => paymentDetailsComplete(user), [user]);
  const contentWidth = pageContentWidth(width);
  const isWideLayout = width >= 900;
  const isCustomer = user?.role === "customer";
  const mitraPurchased = user?.mitraPurchased !== false;
  const mitraRead = canReadMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const mitraWrite = canWriteMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const unitsQuery = useMitraUnits(liveApi && !isCustomer && mitraRead);
  const farmsQuery = useMitraFarms(liveApi && !isCustomer && mitraRead);
  const billingQuery = useMitraBilling(selectedUnitId, liveApi && !isCustomer && mitraRead);
  const inventoryQuery = useMitraBillingInventory(selectedUnitId, liveApi && !isCustomer && mitraRead);
  const shedInventory = inventoryQuery.data;
  // While editing, the old bill's stock comes back when it is cancelled on save, so count it as available.
  const editCredit = (kind: BillBookKind) =>
    editing && !editing.voided && editing.unitId === selectedUnitId && editing.billKind === kind ? editing.stockUnits : 0;
  const eggsStock = (shedInventory?.eggs_available ?? 0) + editCredit("eggs");
  const cullsStock = (shedInventory?.culls_stock ?? 0) + editCredit("culls");
  const eggsBillEnabled = !liveApi || eggsStock > 0;
  const cullsBillEnabled = !liveApi || cullsStock > 0;
  const qtyValue = Number(quantity) || 0;
  const priceValue = Number(unitPrice) || 0;
  const lineTotal = billPayableAmount({
    kind: billKind,
    quantity: qtyValue,
    rate: priceValue,
    rateUnit,
    qtyUnit,
  });
  const hamaliValue = Math.max(0, Number(hamaliInr) || 0);
  const transportValue = Math.max(0, Number(transportInr) || 0);
  const addonTotal = paise(hamaliValue + transportValue);
  const invoiceTotal = paise(lineTotal + addonTotal);
  const maxQtyForStock = useMemo(
    () =>
      maxBillQuantity({
        kind: billKind,
        qtyUnit,
        eggsAvailable: eggsStock,
        cullsStock,
      }),
    [billKind, qtyUnit, eggsStock, cullsStock],
  );
  const effectiveUnitPrice = billEffectiveUnitPrice({
    kind: billKind,
    rate: priceValue,
    rateUnit,
    qtyUnit,
  });
  const showEggConversionHint =
    billKind === "eggs" && lineTotal > 0 && Math.abs(lineTotal - qtyValue * priceValue) > 0.0001;
  const gstQuote = useMemo(() => {
    if (!gstOn || lineTotal <= 0) return null;
    const ratePct = Number(gstRate);
    const gstin = sellerGstin.trim().toUpperCase();
    if (!Number.isFinite(ratePct) || ratePct <= 0 || ratePct > 100 || !GSTIN_RE.test(gstin)) return null;
    const sellerState = gstin.slice(0, 2);
    const pos = (placeOfSupply.trim() || sellerState);
    if (!/^[0-9]{2}$/.test(pos)) return null;
    const buyer = buyerGstin.trim().toUpperCase();
    if (buyer && !GSTIN_RE.test(buyer)) return null;
    const taxable = paise(lineTotal);
    const tax = paise((taxable * ratePct) / 100);
    const sameState = sellerState === pos;
    const half = paise(tax / 2);
    return {
      ratePct,
      sellerGstin: gstin,
      buyerGstin: buyer || undefined,
      hsn: hsnCode.trim() || undefined,
      placeOfSupply: pos,
      taxable,
      cgst: sameState ? half : 0,
      sgst: sameState ? paise(tax - half) : 0,
      igst: sameState ? 0 : tax,
      totalTax: tax,
      grand: paise(taxable + tax + addonTotal),
    };
  }, [gstOn, lineTotal, addonTotal, gstRate, sellerGstin, buyerGstin, hsnCode, placeOfSupply]);
  const farmPriorQuery = useFarmCustomerPriorBalance(
    selectedFarmId,
    selectedCustomerId,
    liveApi && viewMode === "create" && Boolean(selectedFarmId) && Boolean(selectedCustomerId),
  );
  const farmPriorTotal = useMemo(
    () => (liveApi && farmPriorQuery.data ? money(farmPriorQuery.data.total_inr) : 0),
    [liveApi, farmPriorQuery.data],
  );
  const farmPriorItems = farmPriorQuery.data?.items ?? [];
  const payableTotal = paise((gstQuote?.grand ?? invoiceTotal) + farmPriorTotal);
  const previewReceived = useMemo(() => {
    if (payStatus === "partial") {
      const raw = Number(amountReceived.trim());
      return amountReceived.trim() && Number.isFinite(raw) ? paise(Math.max(0, raw)) : 0;
    }
    return payStatus === "paid" ? payableTotal : 0;
  }, [payStatus, amountReceived, payableTotal]);
  const previewBalanceDue = paise(Math.max(0, payableTotal - previewReceived));

  const profitQuery = useMitraProfit(selectedUnitId, liveApi && !isCustomer && mitraRead);
  const createSale = useCreateMitraBilling(selectedUnitId);
  const customerLookup = customerCodeInput.trim() || customerName;
  const customerSuggestQuery = useBillingCustomers(customerLookup, liveApi && viewMode === "create");

  useEffect(() => {
    if (!liveApi || selectedCustomerId || !customerCodeInput.trim()) return;
    const code = customerCodeInput.trim().toUpperCase();
    const match = customerSuggestQuery.data?.items.find((row) => row.customer_code.toUpperCase() === code);
    if (!match) return;
    setCustomerName(match.name);
    setSelectedCustomerId(match.id);
    if (match.address) setPartyAddress(match.address);
    if (match.contact_phone) setPartyContact(match.contact_phone);
    if (match.email) setPartyEmail(match.email);
  }, [liveApi, selectedCustomerId, customerCodeInput, customerSuggestQuery.data]);

  const refetchFarms = farmsQuery.refetch;
  const refetchUnits = unitsQuery.refetch;

  useFocusEffect(
    useCallback(() => {
      if (!liveApi || isCustomer || !mitraRead) return;
      void refetchFarms();
      void refetchUnits();
      void inventoryQuery.refetch();
      if (accessToken) {
        void import("../../../services/authService").then(({ fetchProfile }) =>
          fetchProfile(accessToken).then((fresh) => {
            const prev = useAuthStore.getState().user;
            if (!prev) return;
            void setUser({
              ...fresh,
              photoUri: prev.photoUri,
              role: prev.role ?? fresh.role,
              email: fresh.email ?? prev.email,
            });
          }),
        );
      }
    }, [liveApi, isCustomer, mitraRead, refetchFarms, refetchUnits, accessToken, setUser]),
  );

  const units = unitsQuery.data?.items ?? [];
  const farms = farmsQuery.data?.items ?? [];
  const selectedFarm = farms.find((farm) => farm.id === selectedFarmId) ?? null;
  const farmSheds = selectedFarm?.sheds ?? [];
  const selectedShed = farmsQuery.isSuccess
    ? (farmSheds.find((shed) => shed.id === selectedUnitId) ?? null)
    : (units.find((unit) => unit.id === selectedUnitId) ?? null);
  const accountAddress = placeLine([
    selectedShed?.address_line1 || selectedFarm?.address_line1,
    selectedShed?.village_city || selectedFarm?.village_city,
    selectedShed?.tehsil || selectedFarm?.tehsil,
    selectedShed?.district || selectedFarm?.district,
    selectedShed?.state || selectedFarm?.state,
    selectedShed?.pincode || selectedFarm?.pincode,
  ]);
  const accountPhone = selectedShed?.contact_phone || selectedFarm?.contact_phone || "";
  const accountName = selectedFarm?.name || "";
  const accountShed = selectedShed?.name || "";
  const accountProprietor = selectedShed?.proprietor?.trim() || "";

  useEffect(() => {
    if (!liveApi || !farmsQuery.isSuccess || farms.length === 0) return;
    const fromParamShed = params.unitId
      ? farms.find((farm) => farm.sheds.some((shed) => shed.id === params.unitId))
      : undefined;
    if (!selectedFarmId || !farms.some((farm) => farm.id === selectedFarmId)) {
      setSelectedFarmId(fromParamShed?.id || farms[0]!.id);
      return;
    }
  }, [liveApi, farmsQuery.isSuccess, farms, params.unitId, selectedFarmId]);

  useEffect(() => {
    if (!liveApi || !selectedFarm) return;
    const sheds = selectedFarm.sheds;
    if (selectedUnitId && sheds.some((shed) => shed.id === selectedUnitId)) return;
    const fromParam = params.unitId && sheds.find((shed) => shed.id === params.unitId)?.id;
    setSelectedUnitId(fromParam || sheds[0]?.id || null);
  }, [liveApi, selectedFarm, params.unitId, selectedUnitId]);

  const allShedIds = useMemo(() => farms.flatMap((farm) => farm.sheds.map((shed) => shed.id)), [farms]);
  const refreshShedInventoryCaches = useCallback(() => {
    const ids = new Set(allShedIds);
    if (selectedUnitId && selectedUnitId !== "null") ids.add(selectedUnitId);
    for (const id of ids) {
      void qc.invalidateQueries({ queryKey: ["mitra", "billing-inventory", id] });
    }
  }, [allShedIds, selectedUnitId, qc]);
  const allBillingQueries = useQueries({
    queries: allShedIds.map((unitId) => ({
      queryKey: ["mitra", "billing", unitId],
      queryFn: () => listBillingSales(unitId, { limit: 200 }),
      enabled: liveApi && !isCustomer && mitraRead && viewMode === "invoices" && Boolean(unitId),
      staleTime: 20_000,
    })),
  });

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

  const mapSalesToInvoices = useCallback(
    (
      sales: BillingSale[],
      meta?: { farmName?: string; shedName?: string; address?: string; phone?: string; proprietor?: string },
    ): InvoiceRecord[] => {
      const grouped = new Map<string, InvoiceRecord>();
      for (const sale of sales) {
        const qty = money(sale.quantity);
        const taxable = money(sale.taxable_value_inr);
        const lineAmount = taxable > 0 ? taxable : money(sale.amount_inr);
        const line = {
          description: sale.item,
          quantity: qty,
          unitPrice: qty > 0 ? lineAmount / qty : money(sale.rate_inr),
        };
        const parsedRemarks = parseInvoiceRemarks(sale.remarks);
        const tax = money(sale.total_tax_inr);
        const voidedLine = Boolean(sale.voided_at);
        const existing = grouped.get(sale.invoice_no);
        if (existing) {
          existing.items.push(line);
          existing.total = paise(existing.total + money(sale.amount_inr));
          existing.voided = Boolean(existing.voided && voidedLine);
          // A multi-item bill is several rows with one invoice number: add up every row.
          existing.balanceDueInr = paise((existing.balanceDueInr ?? 0) + money(sale.balance_inr));
          existing.receivedInr = paise((existing.receivedInr ?? 0) + money(sale.received_inr));
          existing.lines?.push(billLineFromSale(sale));
          if (existing.createdAt > sale.created_at) existing.createdAt = sale.created_at;
          continue;
        }
        grouped.set(sale.invoice_no, {
          id: sale.invoice_no,
          userId: user?.id ?? "",
          unitId: sale.unit_id,
          voided: voidedLine,
          invoiceNumber: sale.invoice_no,
          invoiceDate: formatInvoiceDate(sale.sale_date),
          createdAt: sale.created_at,
          customerName: sale.buyer,
          billingCustomerId: sale.billing_customer_id || undefined,
          customerCode: sale.customer_code || undefined,
          includedPriorInr: money(sale.included_prior_inr ?? 0) || undefined,
          priorIncludes: parsedRemarks.priorIncludes.length ? parsedRemarks.priorIncludes : undefined,
          rolledIntoInvoiceNo: parsedRemarks.rolledIntoInvoiceNo,
          hamaliInr: money(sale.hamali_inr),
          transportInr: money(sale.transport_inr),
          receivedInr: money(sale.received_inr),
          balanceDueInr: money(sale.balance_inr),
          sellerName: meta?.proprietor || accountProprietor || user?.name || t("Poultry Farm"),
          sellerPhone: meta?.phone || accountPhone || user?.phone,
          sellerEmail: user?.email,
          businessName: meta?.farmName || accountName || user?.farmName?.trim() || user?.name || t("Poultry Farm"),
          sellerShed: meta?.shedName || accountShed,
          sellerAddress: meta?.address || accountAddress,
          partyAddress: parsedRemarks.partyAddress,
          replacesInvoiceNo: parsedRemarks.replacesInvoiceNo,
          partyContact: parsedRemarks.partyContact,
          accountHolder: parsedRemarks.bank.accountHolder,
          bankName: parsedRemarks.bank.bankName,
          accountNumber: parsedRemarks.bank.accountNumber,
          ifsc: parsedRemarks.bank.ifsc,
          upi: parsedRemarks.bank.upi,
          total: money(sale.amount_inr),
          pdfUri: "",
          payMode: sale.pay_mode || undefined,
          lines: [billLineFromSale(sale)],
          items: [line],
          gst:
            tax > 0
              ? {
                  ratePct: money(sale.gst_rate_pct),
                  sellerGstin: "",
                  buyerGstin: sale.buyer_gstin || undefined,
                  hsn: sale.hsn_sac || undefined,
                  placeOfSupply: sale.place_of_supply_state || "",
                  taxable,
                  cgst: money(sale.cgst_inr),
                  sgst: money(sale.sgst_inr),
                  igst: money(sale.igst_inr),
                  totalTax: tax,
                  grand: money(sale.amount_inr),
                }
              : undefined,
        });
      }
      for (const record of grouped.values()) {
        record.addonsExcluded = addonsExcluded(record.lines);
      }
      return [...grouped.values()];
    },
    [t, user, accountProprietor, accountPhone, accountName, accountShed, accountAddress],
  );

  const liveInvoices = useMemo((): InvoiceRecord[] => {
    if (!liveApi || !billingQuery.data) return [];
    return mapSalesToInvoices(billingQuery.data.items).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [liveApi, billingQuery.data, mapSalesToInvoices]);

  /** Bills from every shed of every farm (live API), newest first. */
  const allShedInvoices = useMemo((): InvoiceRecord[] => {
    if (!liveApi) return invoices;
    const shedMeta = new Map(
      farms.flatMap((farm) =>
        farm.sheds.map((shed) => [
          shed.id,
          {
            farmName: farm.name,
            shedName: shed.name,
            address: placeLine([
              shed.address_line1 || farm.address_line1,
              shed.village_city || farm.village_city,
              shed.tehsil || farm.tehsil,
              shed.district || farm.district,
              shed.state || farm.state,
              shed.pincode || farm.pincode,
            ]),
            phone: shed.contact_phone || farm.contact_phone || "",
            proprietor: shed.proprietor?.trim() || "",
          },
        ]),
      ),
    );
    const merged = new Map<string, InvoiceRecord>();
    allBillingQueries.forEach((query, index) => {
      const unitId = allShedIds[index];
      if (!unitId || !query.data?.items) return;
      const meta = shedMeta.get(unitId);
      for (const invoice of mapSalesToInvoices(query.data.items, meta)) {
        const existing = merged.get(invoice.invoiceNumber);
        if (!existing || invoice.createdAt > existing.createdAt) merged.set(invoice.invoiceNumber, invoice);
      }
    });
    return [...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [liveApi, invoices, farms, allBillingQueries, allShedIds, mapSalesToInvoices]);

  const bookInvoices = useMemo((): InvoiceRecord[] => {
    if (!liveApi) return invoices;
    return viewMode === "invoices" ? allShedInvoices : liveInvoices;
  }, [liveApi, invoices, viewMode, allShedInvoices, liveInvoices]);

  const displayedInvoices = useMemo(() => {
    const source = viewMode === "invoices" ? bookInvoices : liveApi ? liveInvoices : invoices;
    if (viewMode !== "invoices") return source;
    return filterByPeriod(source);
  }, [viewMode, bookInvoices, liveApi, liveInvoices, invoices, invoiceSearch, filterDateFrom, filterDateTo]);

  /** Search + date filter, before the status tab, so summary cards match the period. */
  function filterByPeriod(source: InvoiceRecord[]): InvoiceRecord[] {
    const q = invoiceSearch.trim().toLowerCase();
    const fromIso = filterDateFrom.trim() ? toIsoDate(filterDateFrom.trim()) : null;
    const toIso = filterDateTo.trim() ? toIsoDate(filterDateTo.trim()) : fromIso;
    return source.filter((invoice) => {
      if (q) {
        const hay = `${invoice.invoiceNumber} ${invoice.customerName} ${invoice.customerCode ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (fromIso || toIso) {
        const createdIso = invoice.createdAt.slice(0, 10);
        const billIso = toIsoDate(invoice.invoiceDate) || createdIso;
        const day = billIso || createdIso;
        if (fromIso && day < fromIso) return false;
        if (toIso && day > toIso) return false;
      }
      return true;
    });
  }

  /** Shed + payment mode filters (summary box follows these and the date/search filter). */
  const scopedTransactions = useMemo(
    () =>
      displayedInvoices.filter(
        (invoice) =>
          (shedFilter === "all" || invoice.unitId === shedFilter) &&
          (modeFilter === "all" || (invoice.payMode ?? "").toLowerCase() === modeFilter),
      ),
    [displayedInvoices, shedFilter, modeFilter],
  );
  const transactionTotals = useMemo(() => summarizeTransactions(scopedTransactions), [scopedTransactions]);
  const filteredTransactions = useMemo(() => {
    const rows =
      txFilter === "all"
        ? [...scopedTransactions]
        : scopedTransactions.filter((invoice) => transactionStatus(invoice) === txFilter);
    const dateKey = (invoice: InvoiceRecord) => `${toIsoDate(invoice.invoiceDate) ?? ""}${invoice.createdAt}`;
    rows.sort((a, b) => {
      let diff = 0;
      if (sortKey === "date") diff = dateKey(a).localeCompare(dateKey(b));
      else if (sortKey === "party") diff = a.customerName.localeCompare(b.customerName);
      else if (sortKey === "amount") diff = a.total - b.total;
      else if (sortKey === "balance") diff = (a.voided ? 0 : balanceDue(a)) - (b.voided ? 0 : balanceDue(b));
      return sortAsc ? diff : -diff;
    });
    return rows;
  }, [scopedTransactions, txFilter, sortKey, sortAsc]);
  const activeFilterCount =
    (txFilter !== "all" ? 1 : 0) +
    (shedFilter !== "all" ? 1 : 0) +
    (modeFilter !== "all" ? 1 : 0) +
    (filterDateFrom.trim() || filterDateTo.trim() ? 1 : 0) +
    (invoiceSearch.trim() ? 1 : 0);
  const clearTransactionFilters = () => {
    setTxFilter("all");
    setShedFilter("all");
    setModeFilter("all");
    setFilterDateFrom("");
    setFilterDateTo("");
    setInvoiceSearch("");
  };
  const toggleSort = (key: TransactionSortKey) => {
    if (sortKey === key) {
      setSortAsc((current) => !current);
      return;
    }
    setSortKey(key);
    setSortAsc(key === "party");
  };
  const selectedTransaction = useMemo(
    () => (selectedTxId ? (bookInvoices.find((invoice) => invoice.id === selectedTxId) ?? null) : null),
    [bookInvoices, selectedTxId],
  );

  const txSettingsQuery = useMitraBillingSettings(
    selectedTransaction?.unitId ?? null,
    liveApi && mitraRead && Boolean(selectedTransaction?.unitId),
  );

  const isLoadingBookInvoices =
    viewMode === "invoices" && liveApi && allBillingQueries.some((query) => query.isLoading);

  const selectRateUnit = (unit: string) => {
    setRateUnit(unit);
    const allowed = allowedQtyUnits(billKind, unit);
    if (!allowed.includes(qtyUnit)) setQtyUnit(allowed[0] ?? qtyUnit);
  };

  const selectBillKind = (kind: BillBookKind) => {
    const next = billCategory(kind);
    setBillKind(kind);
    setRateUnit(next.defaultRateUnit);
    setQtyUnit(next.defaultQtyUnit);
    setMessage("");
  };

  useEffect(() => {
    if (!liveApi || inventoryQuery.isLoading) return;
    if (billKind === "eggs" && !eggsBillEnabled) selectBillKind("gunny");
    else if (billKind === "culls" && !cullsBillEnabled) selectBillKind("gunny");
  }, [liveApi, inventoryQuery.isLoading, billKind, eggsBillEnabled, cullsBillEnabled]);

  const createInvoice = async () => {
    const qty = Number(quantity);
    const rate = Number(unitPrice);
    if (!user || !customerName.trim() || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate <= 0) {
      setMessage(t("Enter party name, quantity, and rate to create this bill."));
      setMessageIsError(true);
      return;
    }

    if (partyContact.trim() && partyContact.trim().length !== 10) {
      setMessage(t("Enter a 10-digit contact number."));
      setMessageIsError(true);
      return;
    }

    if (liveApi && !mitraWrite) {
      setMessage(
        t("Your account can view Farm Mitra but cannot add units. Use a poultry owner account to register farms."),
      );
      setMessageIsError(true);
      return;
    }

    if (liveApi && (!selectedUnitId || !selectedShed)) {
      setMessage(t("Choose a shed that is still on the farm. A shed in Trash cannot take a new bill."));
      setMessageIsError(true);
      return;
    }

    if (liveApi && !hasOwnerPayment) {
      const goProfile = () => router.push("/(tabs)/profile" as const);
      if (Platform.OS === "web") {
        if (
          window.confirm(
            `${t("Payment details required")}\n\n${t(
              "Add your bank or UPI details in Profile before creating invoices. They print on every bill for your account.",
            )}\n\n${t("Open Profile now?")}`,
          )
        ) {
          goProfile();
        }
      } else {
        Alert.alert(
          t("Payment details required"),
          t(
            "Add your bank or UPI details in Profile before creating invoices. They print on every bill for your account.",
          ),
          [
            { text: t("Cancel"), style: "cancel" },
            { text: t("Open Profile"), onPress: goProfile },
          ],
        );
      }
      return;
    }

    const saleDate = toIsoDate(billDate.trim() || todayDisplay());
    if (!saleDate) {
      setMessage(t("Enter the date as dd/mm/yyyy."));
      setMessageIsError(true);
      return;
    }

    if (gstOn && !gstQuote) {
      setMessage(t("Enter a valid seller GSTIN and a GST rate between 0 and 100. Place of supply is the 2-digit state code."));
      setMessageIsError(true);
      return;
    }

    if (liveApi && billKind === "eggs" && !eggsBillEnabled) {
      setMessage(t("This shed has no sellable eggs in stock."));
      setMessageIsError(true);
      return;
    }
    if (liveApi && billKind === "culls" && !cullsBillEnabled) {
      setMessage(t("This shed has no culls in stock."));
      setMessageIsError(true);
      return;
    }
    if (liveApi && maxQtyForStock != null && qty > maxQtyForStock) {
      setMessage(t("Quantity exceeds sellable stock for this shed."));
      setMessageIsError(true);
      return;
    }

    const total = billPayableAmount({
      kind: billKind,
      quantity: qty,
      rate,
      rateUnit,
      qtyUnit,
    });
    const goodsGrand = paise(gstQuote?.grand ?? total + hamaliValue + transportValue);
    const billGrand = paise(goodsGrand + (liveApi && selectedCustomerId ? farmPriorTotal : 0));
    const received = receivedForStatus(payStatus, billGrand, amountReceived);
    if (received === null) {
      setMessage(t("For a partly paid bill, enter an amount received that is more than 0 and less than the total."));
      setMessageIsError(true);
      return;
    }
    const balance = paise(Math.max(0, billGrand - received));
    const savedPayMode: PayMode = payStatus === "pending" ? PENDING_PAY_MODE : payMode;
    const lineUnitPrice = billEffectiveUnitPrice({
      kind: billKind,
      rate,
      rateUnit,
      qtyUnit,
    });
    const description = [t(category.itemLabel), `${qty} ${t(qtyUnit)}`, `${t(rateUnit)} Rs.${rate}`].join(" - ");
    const items: InvoiceItem[] = [{ description, quantity: qty, unitPrice: lineUnitPrice }];

    setMessage("");
    setIsCreating(true);
    let editingVoidedNow = false;
    const now = new Date();
    const invoiceNumber = `PT-${now.getTime()}`;
    try {
      const farmLabel = accountName || user.farmName?.trim() || user.name || t("Poultry Farm");
      const invoiceDetails = {
        invoiceNumber,
        invoiceDate: formatInvoiceDate(`${saleDate}T12:00:00`),
        sellerName: accountProprietor || user.name || farmLabel,
        businessName: farmLabel,
        sellerPhone: accountPhone || user.phone,
        sellerEmail: user.email,
        sellerShed: accountShed,
        sellerAddress: accountAddress,
        partyAddress: partyAddress.trim() || undefined,
        partyContact: partyContact.trim() || undefined,
        hamaliInr: hamaliValue > 0 ? hamaliValue : undefined,
        transportInr: transportValue > 0 ? transportValue : undefined,
        receivedInr: received,
        balanceDueInr: balance > 0 ? balance : undefined,
        payMode: savedPayMode,
        accountHolder: ownerPayment.accountHolder || undefined,
        bankName: ownerPayment.bankName || undefined,
        accountNumber: ownerPayment.accountNumber || undefined,
        ifsc: ownerPayment.ifsc || undefined,
        upi: ownerPayment.upi || undefined,
        customerName: customerName.trim(),
        customerCode: customerCodeInput.trim() || undefined,
        billingCustomerId: selectedCustomerId || undefined,
        includedPriorInr: farmPriorTotal > 0 ? farmPriorTotal : undefined,
        priorIncludes: farmPriorItems.length
          ? farmPriorItems.map((item) => ({ invoiceNo: item.invoice_no, amountInr: money(item.balance_inr) }))
          : undefined,
        items,
        gst: gstQuote ?? undefined,
      };

      if (liveApi) {
        if (editing && !editing.voided) {
          await voidBillingInvoice(editing.unitId, editing.invoiceNumber);
          editingVoidedNow = true;
          setEditing({ ...editing, voided: true });
          void qc.invalidateQueries({ queryKey: ["mitra", "billing"] });
          refreshShedInventoryCaches();
        }
        const saved = await createSale.mutateAsync({
          invoice_no: invoiceNumber,
          sale_date: saleDate,
          buyer: customerName.trim(),
          item: description.slice(0, 120),
          quantity: qty,
          qty_unit: billUnitKey(qtyUnit),
          rate_inr: rate,
          amount_inr: total,
          hamali_inr: hamaliValue,
          transport_inr: transportValue,
          party_contact_phone: partyContact.trim() || null,
          party_address: partyAddress.trim() || null,
          party_email: partyEmail.trim() || null,
          billing_customer_id: selectedCustomerId,
          include_farm_prior_balance: Boolean(selectedCustomerId),
          bill_kind: billKind,
          rate_unit: billUnitKey(rateUnit),
          remarks: encodeInvoiceRemarks({
            partyAddress: partyAddress.trim() || undefined,
            partyContact: partyContact.trim() || undefined,
            bank: {
              accountHolder: ownerPayment.accountHolder || undefined,
              bankName: ownerPayment.bankName || undefined,
              accountNumber: ownerPayment.accountNumber || undefined,
              ifsc: ownerPayment.ifsc || undefined,
              upi: ownerPayment.upi || undefined,
            },
            replacesInvoiceNo: editing?.invoiceNumber,
          }),
          pay_mode: savedPayMode,
          invoice_kind: gstQuote ? "tax_invoice" : "receipt",
          ...(gstQuote
            ? {
                gst_rate_pct: gstQuote.ratePct,
                seller_gstin: gstQuote.sellerGstin,
                buyer_gstin: gstQuote.buyerGstin ?? null,
                hsn_sac: gstQuote.hsn ?? null,
                place_of_supply_state: gstQuote.placeOfSupply,
                received_inr: received,
                balance_inr: balance,
              }
            : { received_inr: received, balance_inr: balance }),
        });
        await inventoryQuery.refetch();
        const savedTax = Number(saved.total_tax_inr);
        const pdfDetails = savedTax > 0
          ? {
              ...invoiceDetails,
              gst: {
                ratePct: Number(saved.gst_rate_pct),
                sellerGstin: gstQuote?.sellerGstin ?? "",
                buyerGstin: saved.buyer_gstin || undefined,
                hsn: saved.hsn_sac || undefined,
                placeOfSupply: saved.place_of_supply_state || "",
                taxable: Number(saved.taxable_value_inr),
                cgst: Number(saved.cgst_inr),
                sgst: Number(saved.sgst_inr),
                igst: Number(saved.igst_inr),
                totalTax: savedTax,
                grand: Number(saved.amount_inr),
              },
            }
          : invoiceDetails;
        try {
          await generateInvoicePdf(pdfDetails);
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
          total: gstQuote?.grand ?? total,
          pdfUri,
        };
        await saveInvoice(invoice);
        setInvoices((current) => [invoice, ...current]);
      }

      setCustomerName("");
      setPartyAddress("");
      setPartyContact("");
      setPartyEmail("");
      setAmountReceived("");
      setPayStatus("pending");
      setHamaliInr("");
      setTransportInr("");
      setQuantity("1");
      setUnitPrice("");
      if (editing) {
        setMessage(
          `${t("Bill updated.")} ${editing.invoiceNumber} ${t("was cancelled and replaced by")} ${invoiceNumber}.`,
        );
        setEditing(null);
      } else {
        setMessage(t("Transaction saved. Open it from Transactions to view or share the invoice."));
      }
      setMessageIsError(false);
    } catch (error) {
      console.error("Could not generate and save invoice.", error);
      const reason =
        formatMitraUserMessage(error, t) ||
        getApiErrorMessage(error) ||
        t("Could not save the transaction. Please try again.");
      setMessage(
        editing && (editing.voided || editingVoidedNow)
          ? `${t("The old bill")} ${editing.invoiceNumber} ${t("is cancelled, but the new bill was not saved:")} ${reason} ${t("Your changes are still in the form. Fix them and press Save changes again.")}`
          : reason,
      );
      setMessageIsError(true);
    } finally {
      setIsCreating(false);
    }
  };

  const pdfFromInvoice = (invoice: InvoiceRecord): InvoiceData => ({
    invoiceNumber: invoice.invoiceNumber,
    invoiceDate: invoice.invoiceDate,
    sellerName: invoice.sellerName,
    businessName: invoice.businessName,
    sellerPhone: invoice.sellerPhone,
    sellerEmail: invoice.sellerEmail,
    sellerShed: invoice.sellerShed,
    sellerAddress: invoice.sellerAddress,
    partyAddress: invoice.partyAddress,
    partyContact: invoice.partyContact,
    accountHolder: invoice.accountHolder,
    bankName: invoice.bankName,
    accountNumber: invoice.accountNumber,
    ifsc: invoice.ifsc,
    upi: invoice.upi,
    customerName: invoice.customerName,
    items: invoice.items,
    gst: invoice.gst,
    // Not collected through this bill any more: keep the PDF total equal to the saved total.
    hamaliInr: invoice.addonsExcluded ? undefined : invoice.hamaliInr,
    transportInr: invoice.addonsExcluded ? undefined : invoice.transportInr,
    receivedInr: invoice.receivedInr,
    balanceDueInr: invoice.balanceDueInr,
    payMode: invoice.payMode,
    voided: invoice.voided,
    customerCode: invoice.customerCode,
    includedPriorInr: invoice.includedPriorInr,
    priorIncludes: invoice.priorIncludes,
    rolledIntoInvoiceNo: invoice.rolledIntoInvoiceNo,
  });

  const selectFarm = (farmId: string) => {
    setSelectedFarmId(farmId);
    const farm = farms.find((item) => item.id === farmId);
    const firstShed = farm?.sheds[0]?.id ?? null;
    setSelectedUnitId(firstShed);
    setMessage("");
  };

  const handleOpenInvoice = async (invoice: InvoiceRecord) => {
    setMessage("");
    try {
      if (liveApi && !invoice.pdfUri) {
        const pdfUri = await generateInvoicePdf(pdfFromInvoice(invoice));
        await openInvoicePdf({ ...invoice, pdfUri });
        return;
      }
      await openInvoicePdf(invoice);
    } catch (error) {
      console.error("Could not open invoice PDF.", error);
      setMessage(
        error instanceof Error
          ? error.message
          : t("Could not open the invoice PDF. Please try sharing it instead."),
      );
      setMessageIsError(true);
    }
  };

  const handleVoidInvoice = async (invoice: InvoiceRecord) => {
    if (!liveApi || !mitraWrite || !invoice.unitId || transactionStatus(invoice) !== "pending") return;
    const confirmVoid = async () => {
      await voidBillingInvoice(invoice.unitId!, invoice.invoiceNumber);
      void qc.invalidateQueries({ queryKey: ["mitra", "billing"] });
      refreshShedInventoryCaches();
      void qc.invalidateQueries({ queryKey: ["mitra", "profit"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "record-book"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farm-customer-prior"] });
      setMessage(t("Invoice cancelled. Sellable stock has been restored."));
      setMessageIsError(false);
    };
    const prompt = t("Cancel this invoice? Stock from this bill will be available to sell again.");
    if (Platform.OS === "web") {
      if (window.confirm(prompt)) await confirmVoid();
      return;
    }
    Alert.alert(t("Cancel invoice"), prompt, [
      { text: t("No"), style: "cancel" },
      { text: t("Yes, cancel"), style: "destructive", onPress: () => void confirmVoid() },
    ]);
  };

  const handleRecordPayment = async (invoice: InvoiceRecord) => {
    if (!liveApi || !mitraWrite || !invoice.unitId || invoice.voided) return;
    const blocker = paymentUpdateBlockerForInvoice(invoice, txSettingsQuery.data);
    if (blocker) {
      setMessage(t(blocker));
      setMessageIsError(true);
      return;
    }
    const payLines = enrichLinesForPayment(invoice.lines, invoice);
    const due = goodsBalanceDueForInvoice(invoice);
    const amount = updateTo === "paid" ? due : paise(Number(paymentInput.trim()));
    if (updateTo === "partial" && (!paymentInput.trim() || !Number.isFinite(amount) || amount <= 0 || amount >= due)) {
      setMessage(t("For a part payment, enter an amount more than 0 and less than the balance due."));
      setMessageIsError(true);
      return;
    }
    if (amount <= 0) return;
    const updates = allocatePayment(
      payLines.map((line) => ({ id: line.saleId, amount: lineBillAmount(line), received: line.receivedInr })),
      amount,
    );
    if (!updates.length) return;
    setIsRecordingPayment(true);
    setMessage("");
    try {
      // The server keeps quantity × rate as the new total (hamali/transport left out).
      const before = new Map(payLines.map((line) => [line.saleId, lineBillAmount(line)]));
      let totalChanged = false;
      for (const update of updates) {
        const saved = await updateBillingSale(invoice.unitId, update.id, {
          received_inr: update.received,
          pay_mode: paymentMode,
        });
        if (Math.abs(money(saved.amount_inr) - (before.get(update.id) ?? money(saved.amount_inr))) > 0.01) {
          totalChanged = true;
        }
      }
      void qc.invalidateQueries({ queryKey: ["mitra", "billing"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
      setPaymentInput("");
      setShowPayModal(false);
      if (totalChanged) {
        setMessage(t("Payment saved, but the server changed the bill total. Please check this bill."));
        setMessageIsError(true);
      } else {
        setMessage(updateTo === "paid" ? t("Marked as paid.") : t("Part payment recorded."));
        setMessageIsError(false);
      }
    } catch (error) {
      setMessage(
        formatMitraUserMessage(error, t) || getApiErrorMessage(error) || t("Could not record the payment. Please try again."),
      );
      setMessageIsError(true);
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const canEditTransaction = (invoice: InvoiceRecord) => {
    const line = invoice.lines?.[0];
    return Boolean(
      liveApi &&
        mitraWrite &&
        invoice.unitId &&
        transactionStatus(invoice) === "pending" &&
        invoice.lines?.length === 1 &&
        line?.billKind &&
        BILL_BOOK_CATEGORIES.some((item) => item.id === line.billKind),
    );
  };

  /** Edit = cancel and re-issue: fill the Create form with this bill; saving cancels it and creates a new one. */
  const startEditTransaction = (invoice: InvoiceRecord) => {
    const line = invoice.lines?.[0];
    if (!line || !invoice.unitId || !canEditTransaction(invoice)) return;
    const kind = line.billKind as BillBookKind;
    const cat = billCategory(kind);
    const qtyLabel = cat.qtyUnits.find((unit) => billUnitKey(unit) === line.qtyUnitKey) ?? cat.defaultQtyUnit;
    const item = line.item ?? "";
    const rateLabel =
      cat.rateUnits.find((unit) => item.includes(` - ${unit} Rs.`) || item.includes(` - ${t(unit)} Rs.`)) ??
      cat.rateUnits.find((unit) => allowedQtyUnits(kind, unit).includes(qtyLabel)) ??
      cat.defaultRateUnit;
    const farm = farms.find((entry) => entry.sheds.some((shed) => shed.id === invoice.unitId));
    if (farm) setSelectedFarmId(farm.id);
    setSelectedUnitId(invoice.unitId);
    setBillKind(kind);
    setRateUnit(rateLabel);
    setQtyUnit(qtyLabel);
    setQuantity(String(line.quantity));
    setUnitPrice(String(line.rateInr));
    setBillDate(invoice.invoiceDate);
    setCustomerName(invoice.customerName);
    setPartyAddress(invoice.partyAddress ?? "");
    setPartyContact(invoice.partyContact ?? "");
    setPartyEmail("");
    setHamaliInr(line.hamaliInr > 0 ? String(line.hamaliInr) : "");
    setTransportInr(line.transportInr > 0 ? String(line.transportInr) : "");
    if (invoice.gst) {
      setGstOn(true);
      setGstRate(String(invoice.gst.ratePct));
      setBuyerGstin(invoice.gst.buyerGstin ?? "");
      setHsnCode(invoice.gst.hsn ?? "");
      setPlaceOfSupply(invoice.gst.placeOfSupply ?? "");
    } else {
      setGstOn(false);
    }
    setPayStatus("pending");
    setAmountReceived("");
    setEditing({
      invoiceNumber: invoice.invoiceNumber,
      customerName: invoice.customerName,
      unitId: invoice.unitId,
      billKind: kind,
      stockUnits: stockUnitsInQty(kind, line.quantity, qtyLabel),
      voided: false,
    });
    setShowPayModal(false);
    setSelectedTxId(null);
    setDetailFromCreate(false);
    setViewMode("create");
    setMessage("");
  };

  const openTransaction = (invoice: InvoiceRecord) => {
    setDetailFromCreate(false);
    setMessage("");
    setPaymentInput("");
    setUpdateTo("paid");
    setShowPayModal(false);
    setSelectedTxId(invoice.id);
  };

  const handleShareInvoice = async (invoice: InvoiceRecord) => {
    setMessage("");
    setSharingInvoiceId(invoice.id);
    try {
      if (liveApi && !invoice.pdfUri) {
        const pdfUri = await generateInvoicePdf(pdfFromInvoice(invoice));
        await shareInvoicePdf({ ...invoice, pdfUri });
        return;
      }
      await shareInvoicePdf(invoice);
    } catch (error) {
      console.error("Could not share invoice PDF.", error);
      setMessage(
        error instanceof Error
          ? error.message
          : t("Could not share the invoice. Please try again."),
      );
      setMessageIsError(true);
    } finally {
      setSharingInvoiceId(null);
    }
  };

  const shareInvoiceByChannel = async (invoice: InvoiceRecord, channel: "whatsapp" | "email") => {
    setMessage("");
    setSharingInvoiceId(invoice.id);
    try {
      let ready = invoice;
      if (!invoice.pdfUri) {
        ready = { ...invoice, pdfUri: await generateInvoicePdf(pdfFromInvoice(invoice)) };
      }
      if (channel === "whatsapp") await shareInvoiceOnWhatsApp(ready);
      else await shareInvoiceByEmail(ready);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setMessage(error instanceof Error ? error.message : t("Could not share the invoice. Please try again."));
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
  const backLabel =
    viewMode === "invoices"
      ? selectedTxId
        ? detailFromCreate
          ? t("Back to create bill")
          : t("Back to transactions")
        : t("Back to create bill")
      : t("Back to dashboard");

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center" }}>
          <Pressable
            accessibilityLabel={backLabel}
            accessibilityRole="button"
            className="mb-4 self-start cursor-pointer"
            onPress={() => {
              setMessage("");
              if (viewMode === "invoices" && selectedTxId) {
                setSelectedTxId(null);
                if (detailFromCreate) {
                  setDetailFromCreate(false);
                  setViewMode("create");
                }
                return;
              }
              if (viewMode === "invoices") {
                setViewMode("create");
                return;
              }
              router.replace("/(tabs)/dashboard");
            }}
            style={{ minHeight: 40, flexDirection: "row", alignItems: "center", paddingRight: 12 }}
          >
            <Ionicons color="#14532D" name="arrow-back" size={18} />
            <Text style={{ marginLeft: 7, color: "#14532D", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
              {backLabel}
            </Text>
          </Pressable>

          <ModuleHeader
            title="Bill Book"
            subtitle={
              viewMode === "invoices"
                ? "Track paid, partly paid, and pending bills. Open a transaction to view or share its invoice."
                : "Create eggs, litter, culls, or gunny bag bills with their payment status. The invoice is saved inside each transaction."
            }
            tone="navy"
            trailing={
              viewMode === "create" ? (
                <Pressable
                  accessibilityLabel={t("Transactions")}
                  accessibilityRole="button"
                  className="cursor-pointer"
                  onPress={() => {
                    setMessage("");
                    setSelectedTxId(null);
                    setViewMode("invoices");
                  }}
                  style={{
                    minHeight: 40,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: "#1D4ED8",
                    backgroundColor: "#EFF6FF",
                    paddingHorizontal: 14,
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#1D4ED8", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{t("Transactions")}</Text>
                </Pressable>
              ) : undefined
            }
          />

          {isCustomer ? (
            <EmptyState
              icon="information-circle-outline"
              title="Billing is for Poultry Owner accounts"
              description="Use the marketplace or services sections to explore customer options."
            />
          ) : liveApi && !mitraRead ? (
            <EmptyState
              icon="lock-closed-outline"
              title="Farm Mitra access required"
              description="Farm Mitra needs owner access. Sign in as a poultry owner or ask support to enable mitra permissions."
            />
          ) : (
            <>
              {liveApi && profit && viewMode === "create" ? (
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
                </View>
              ) : null}

              {viewMode === "invoices" && selectedTransaction ? (
                <View style={{ gap: 14 }}>
                  {(() => {
                    const tx = selectedTransaction;
                    const status = transactionStatus(tx);
                    const due = balanceDue(tx);
                    const received = tx.receivedInr ?? tx.total;
                    const addons = billAddonTotal(tx.lines);
                    const goodsDue = goodsBalanceDueForInvoice(tx);
                    const goodsTotal = paise((tx.lines ?? []).reduce((sum, line) => sum + lineGoodsAmount(line), 0));
                    const notCollected = tx.addonsExcluded ? ` · ${t("not collected")}` : "";
                    const canUpdate = liveApi && mitraWrite && Boolean(tx.unitId) && !tx.voided && due > 0 && goodsDue > 0;
                    const updateBlocker = canUpdate ? paymentUpdateBlockerForInvoice(tx, txSettingsQuery.data) : null;
                    const busy = sharingInvoiceId !== null;
                    const rowText = { color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 12 } as const;
                    const labelText = { color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 } as const;
                    const actions: Array<{
                      key: string;
                      label: string;
                      icon: keyof typeof Ionicons.glyphMap;
                      fg: string;
                      bg: string;
                      onPress: () => void;
                    }> = [
                      { key: "open", label: "Open PDF", icon: "document-text-outline", fg: "#14532D", bg: "#EAF8EC", onPress: () => void handleOpenInvoice(tx) },
                      { key: "share", label: "Share", icon: "share-outline", fg: "#1D4ED8", bg: "#EFF6FF", onPress: () => void handleShareInvoice(tx) },
                      { key: "whatsapp", label: "WhatsApp", icon: "logo-whatsapp", fg: "#15803D", bg: "#DCFCE7", onPress: () => void shareInvoiceByChannel(tx, "whatsapp") },
                      { key: "email", label: "Email", icon: "mail-outline", fg: "#B45309", bg: "#FEF3C7", onPress: () => void shareInvoiceByChannel(tx, "email") },
                    ];
                    return (
                      <>
                        <View
                          style={{
                            borderWidth: 1,
                            borderColor: colors.line,
                            borderRadius: 18,
                            backgroundColor: colors.card,
                            padding: 16,
                            gap: 10,
                          }}
                        >
                          <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                                {tx.customerName}
                              </Text>
                              {tx.customerCode ? (
                                <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                                  {t("Customer ID")}: {tx.customerCode}
                                </Text>
                              ) : null}
                              <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                                {tx.invoiceNumber} · {tx.invoiceDate}
                                {tx.replacesInvoiceNo ? ` · ${t("replaces")} ${tx.replacesInvoiceNo}` : ""}
                                {tx.businessName ? ` · ${tx.businessName}` : ""}
                                {tx.sellerShed ? ` · ${tx.sellerShed}` : ""}
                              </Text>
                            </View>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                              {canUpdate ? (
                                <Pressable
                                  accessibilityLabel={`${t("Pay")} ${tx.invoiceNumber}`}
                                  accessibilityRole="button"
                                  className="cursor-pointer"
                                  onPress={() => {
                                    setMessage("");
                                    setPaymentInput("");
                                    setUpdateTo("paid");
                                    setShowPayModal(true);
                                  }}
                                  style={{
                                    minHeight: 36,
                                    flexDirection: "row",
                                    alignItems: "center",
                                    borderRadius: 10,
                                    backgroundColor: "#16A34A",
                                    paddingHorizontal: 14,
                                  }}
                                >
                                  <Ionicons color="#FFFFFF" name="wallet-outline" size={16} />
                                  <Text style={{ marginLeft: 6, color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                                    {t("Pay")}
                                  </Text>
                                </Pressable>
                              ) : null}
                              <TransactionStatusBadge status={status} />
                            </View>
                          </View>

                          <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, gap: 6 }}>
                            {tx.items.map((item, index) => (
                              <View key={`${item.description}-${index}`} style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
                                <Text style={[rowText, { flex: 1 }]}>{item.description}</Text>
                                <Text style={rowText}>{formatCurrency(paise(item.quantity * item.unitPrice), language)}</Text>
                              </View>
                            ))}
                            {tx.priorIncludes?.length ? (
                              <View style={{ marginTop: 4, gap: 4 }}>
                                <Text style={[labelText, { fontFamily: "Poppins_600SemiBold" }]}>{t("Prior balance (this farm)")}</Text>
                                <ScrollView nestedScrollEnabled style={{ maxHeight: tx.priorIncludes.length > 4 ? 120 : undefined }}>
                                  {tx.priorIncludes.map((ref) => (
                                    <Text key={ref.invoiceNo} style={rowText}>
                                      {ref.invoiceNo} — {formatCurrency(ref.amountInr, language)}
                                    </Text>
                                  ))}
                                </ScrollView>
                              </View>
                            ) : null}
                            {tx.rolledIntoInvoiceNo ? (
                              <Text style={[rowText, { color: colors.muted }]}>
                                {t("Included in")} {tx.rolledIntoInvoiceNo}
                              </Text>
                            ) : null}
                            {tx.hamaliInr ? (
                              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                <Text style={labelText}>
                                  {t("Hamali")}
                                  {notCollected}
                                </Text>
                                <Text style={rowText}>{formatCurrency(tx.hamaliInr, language)}</Text>
                              </View>
                            ) : null}
                            {tx.transportInr ? (
                              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                <Text style={labelText}>
                                  {t("Transport")}
                                  {notCollected}
                                </Text>
                                <Text style={rowText}>{formatCurrency(tx.transportInr, language)}</Text>
                              </View>
                            ) : null}
                            {tx.gst ? (
                              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                <Text style={labelText}>
                                  {t("GST")} {tx.gst.ratePct}%
                                </Text>
                                <Text style={rowText}>{formatCurrency(tx.gst.totalTax, language)}</Text>
                              </View>
                            ) : null}
                          </View>

                          <View style={{ borderRadius: 14, backgroundColor: colors.cardSoft, padding: 12, gap: 6 }}>
                            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                              <Text style={labelText}>{t("Bill total")}</Text>
                              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                                {formatCurrency(tx.total, language)}
                              </Text>
                            </View>
                            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                              <Text style={labelText}>{t("Received")}</Text>
                              <Text style={{ color: "#166534", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                                {formatCurrency(tx.voided ? 0 : received, language)}
                              </Text>
                            </View>
                            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                              <Text style={labelText}>{t("Balance due")}</Text>
                              <Text
                                style={{
                                  color: due > 0 && !tx.voided ? "#B91C1C" : colors.ink,
                                  fontFamily: "Poppins_600SemiBold",
                                  fontSize: 12,
                                }}
                              >
                                {formatCurrency(tx.voided ? 0 : due, language)}
                              </Text>
                            </View>
                            {payModeLabel(tx.payMode) ? (
                              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                <Text style={labelText}>{t("Payment mode")}</Text>
                                <Text style={rowText}>{t(payModeLabel(tx.payMode))}</Text>
                              </View>
                            ) : null}
                          </View>
                          {tx.addonsExcluded && addons > 0 ? (
                            <Text style={{ color: "#92400E", fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                              {t("Hamali and transport")} ({formatCurrency(addons, language)}){" "}
                              {t("were not collected with the payment and are not part of the bill total.")}
                            </Text>
                          ) : null}
                        </View>

                        <View
                          style={{
                            borderWidth: 1,
                            borderColor: colors.line,
                            borderRadius: 18,
                            backgroundColor: colors.card,
                            padding: 16,
                            gap: 10,
                          }}
                        >
                          <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t("Invoice")}</Text>
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                            {actions.map((action) => (
                              <Pressable
                                key={action.key}
                                accessibilityLabel={`${t(action.label)} ${tx.invoiceNumber}`}
                                accessibilityRole="button"
                                className="cursor-pointer"
                                disabled={busy}
                                onPress={action.onPress}
                                style={{
                                  minHeight: 40,
                                  flexDirection: "row",
                                  alignItems: "center",
                                  borderRadius: 12,
                                  backgroundColor: action.bg,
                                  paddingHorizontal: 12,
                                  opacity: busy ? 0.55 : 1,
                                }}
                              >
                                <Ionicons color={action.fg} name={action.icon} size={17} />
                                <Text style={{ marginLeft: 6, color: action.fg, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                                  {t(action.label)}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        </View>

                        {canUpdate ? (
                          <Modal
                            animationType="fade"
                            onRequestClose={() => setShowPayModal(false)}
                            transparent
                            visible={showPayModal}
                          >
                            <View
                              style={{
                                flex: 1,
                                backgroundColor: "rgba(15, 23, 42, 0.25)",
                                justifyContent: "center",
                                alignItems: isWideLayout ? "flex-start" : "center",
                                padding: 18,
                                paddingLeft: isWideLayout ? 48 : 18,
                              }}
                            >
                              <Pressable
                                accessibilityLabel={t("Close")}
                                onPress={() => setShowPayModal(false)}
                                style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
                              />
                              <View
                                style={{
                                  width: "100%",
                                  maxWidth: 460,
                                  borderRadius: 20,
                                  backgroundColor: colors.card,
                                  padding: 18,
                                  gap: 12,
                                  shadowColor: "#000",
                                  shadowOpacity: 0.18,
                                  shadowRadius: 24,
                                  elevation: 8,
                                }}
                              >
                                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                                  <View style={{ flex: 1, minWidth: 0 }}>
                                    <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 15 }}>
                                      {t("Record payment")}
                                    </Text>
                                    <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                                      {tx.customerName} · {tx.invoiceNumber}
                                    </Text>
                                  </View>
                                  <Pressable
                                    accessibilityLabel={t("Close")}
                                    accessibilityRole="button"
                                    className="cursor-pointer"
                                    onPress={() => setShowPayModal(false)}
                                    style={{ padding: 6 }}
                                  >
                                    <Ionicons color={colors.muted} name="close" size={20} />
                                  </Pressable>
                                </View>
                                <View style={{ borderRadius: 12, backgroundColor: colors.cardSoft, padding: 12, gap: 4 }}>
                                  {[
                                    { label: t("Bill total"), value: tx.total, color: colors.primary },
                                    { label: t("Received"), value: received, color: "#166534" },
                                    { label: t("Balance due"), value: due, color: "#B91C1C" },
                                  ].map((row) => (
                                    <View key={row.label} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                      <Text style={labelText}>{row.label}</Text>
                                      <Text style={{ color: row.color, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                                        {formatCurrency(row.value, language)}
                                      </Text>
                                    </View>
                                  ))}
                                </View>
                            {canUpdate && !updateBlocker ? (
                              <>
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                                  {(["paid", "partial"] as const).map((option) => {
                                    const active = option === updateTo;
                                    const tone = statusColors(option, isDark);
                                    return (
                                      <Pressable
                                        key={option}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                        className="cursor-pointer"
                                        onPress={() => {
                                          setUpdateTo(option);
                                          if (option === "paid") setPaymentInput("");
                                        }}
                                        style={{
                                          minHeight: 34,
                                          borderRadius: 999,
                                          borderWidth: 1,
                                          borderColor: active ? tone.border : colors.line,
                                          backgroundColor: active ? tone.bg : colors.card,
                                          paddingHorizontal: 14,
                                          justifyContent: "center",
                                        }}
                                      >
                                        <Text style={{ color: active ? tone.fg : colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                                          {option === "paid" ? t("Paid") : t("Partially paid")}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                                {updateTo === "partial" ? (
                                  <TextInput
                                    accessibilityLabel={t("Amount received now")}
                                    keyboardType="decimal-pad"
                                    onChangeText={(value) => setPaymentInput(value.replace(/[^\d.]/g, ""))}
                                    placeholder={`${t("Amount received now")} (${t("less than")} ${formatCurrency(goodsDue, language)})`}
                                    placeholderTextColor="#94A3B8"
                                    style={fieldStyle}
                                    value={paymentInput}
                                  />
                                ) : (
                                  <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                                    {t("Records the remaining")} {formatCurrency(goodsDue, language)} {t("as received.")}
                                  </Text>
                                )}
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                                  {RECEIVED_PAY_MODES.map((mode) => {
                                    const active = mode.id === paymentMode;
                                    return (
                                      <Pressable
                                        key={mode.id}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                        className="cursor-pointer"
                                        onPress={() => setPaymentMode(mode.id)}
                                        style={{
                                          minHeight: 32,
                                          borderRadius: 999,
                                          borderWidth: 1,
                                          borderColor: active ? "#1D4ED8" : colors.line,
                                          backgroundColor: active ? "#EFF6FF" : colors.card,
                                          paddingHorizontal: 12,
                                          justifyContent: "center",
                                        }}
                                      >
                                        <Text style={{ color: active ? "#1D4ED8" : colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 11 }}>
                                          {t(mode.label)}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                                {addons > 0 && !tx.addonsExcluded ? (
                                  <View
                                    style={{
                                      borderRadius: 12,
                                      borderWidth: 1,
                                      borderColor: "#FDE68A",
                                      backgroundColor: "#FFFBEB",
                                      padding: 10,
                                    }}
                                  >
                                    <Text style={{ color: "#92400E", fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                                      {t("Payment is taken for the goods amount")} {formatCurrency(goodsTotal, language)}{" "}
                                      {t("only. Hamali and transport")} ({formatCurrency(addons, language)}){" "}
                                      {t("are not collected through this bill, and the bill total becomes")}{" "}
                                      {formatCurrency(goodsTotal, language)}.
                                    </Text>
                                  </View>
                                ) : null}
                                <Button
                                  accessibilityLabel={t("Update status")}
                                  label={updateTo === "paid" ? t("Mark as paid") : t("Save part payment")}
                                  loading={isRecordingPayment}
                                  onPress={() => void handleRecordPayment(tx)}
                                />
                              </>
                            ) : (
                              <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                                {updateBlocker
                                  ? t(updateBlocker)
                                  : t("You can update the payment status here once you have write access to Farm Mitra.")}
                              </Text>
                            )}
                                {message && messageIsError ? (
                                  <Text style={{ color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t(message)}</Text>
                                ) : null}
                              </View>
                            </View>
                          </Modal>
                        ) : null}

                        {message ? (
                          <Text
                            accessibilityLiveRegion="polite"
                            style={{ color: messageIsError ? "#B91C1C" : "#166534", fontFamily: "Poppins_400Regular", fontSize: 12 }}
                          >
                            {t(message)}
                          </Text>
                        ) : null}

                        {liveApi && mitraWrite && tx.unitId && status === "pending" ? (
                          <View style={{ flexDirection: "row", gap: 10 }}>
                            {canEditTransaction(tx) ? (
                              <Pressable
                                accessibilityLabel={`${t("Edit bill")} ${tx.invoiceNumber}`}
                                accessibilityRole="button"
                                className="cursor-pointer"
                                onPress={() => startEditTransaction(tx)}
                                style={{
                                  flex: 1,
                                  minHeight: 44,
                                  flexDirection: "row",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  borderRadius: 12,
                                  borderWidth: 1,
                                  borderColor: "#93C5FD",
                                  backgroundColor: "#EFF6FF",
                                }}
                              >
                                <Ionicons color="#1D4ED8" name="create-outline" size={17} />
                                <Text style={{ marginLeft: 6, color: "#1D4ED8", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                                  {t("Edit bill")}
                                </Text>
                              </Pressable>
                            ) : null}
                          <Pressable
                            accessibilityLabel={`${t("Cancel invoice")} ${tx.invoiceNumber}`}
                            accessibilityRole="button"
                            className="cursor-pointer"
                            onPress={() => void handleVoidInvoice(tx)}
                            style={{
                              flex: 1,
                              minHeight: 44,
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: "#FCA5A5",
                              backgroundColor: "#FEF2F2",
                            }}
                          >
                            <Ionicons color="#B91C1C" name="close-circle-outline" size={17} />
                            <Text style={{ marginLeft: 6, color: "#B91C1C", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                              {t("Cancel invoice")}
                            </Text>
                          </Pressable>
                          </View>
                        ) : null}
                      </>
                    );
                  })()}
                </View>
              ) : viewMode === "invoices" ? (
                <View style={{ gap: 14 }}>
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.line,
                      borderRadius: 16,
                      backgroundColor: colors.card,
                      padding: 14,
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 12,
                    }}
                  >
                    {[
                      { key: "billed", label: t("Total billed"), value: transactionTotals.billed, color: colors.primary },
                      { key: "received", label: t("Received"), value: transactionTotals.received, color: "#166534" },
                      { key: "pending", label: t("Pending dues"), value: transactionTotals.pending, color: "#B91C1C" },
                    ].map((card) => (
                      <View key={card.key} style={{ minWidth: 110, flexGrow: 1 }}>
                        <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>{card.label}</Text>
                        <Text style={{ marginTop: 2, color: card.color, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                          {formatCurrency(card.value, language)}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.line,
                      borderRadius: 18,
                      backgroundColor: colors.card,
                      padding: 14,
                      gap: 12,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <TextInput
                        accessibilityLabel={t("Search transactions")}
                        onChangeText={setInvoiceSearch}
                        placeholder={t("Search invoice, party, or customer ID")}
                        placeholderTextColor="#94A3B8"
                        style={[fieldStyle, { flex: 1 }]}
                        value={invoiceSearch}
                      />
                    </View>

                    <View style={{ gap: 12 }}>
                        <View style={{ flexDirection: isWideLayout ? "row" : "column", gap: 10 }}>
                          <View style={{ flex: 1 }}>
                            <BillBookOverlaySelect
                              label={t("Status")}
                              value={txFilter}
                              options={TRANSACTION_FILTERS.map((item) => ({ id: item.id, label: t(item.label) }))}
                              placeholder={t("All statuses")}
                              onChange={(id) => setTxFilter(id as TransactionFilter)}
                            />
                          </View>
                          {liveApi && allShedIds.length > 1 ? (
                            <View style={{ flex: 1 }}>
                              <BillBookOverlaySelect
                                label={t("Shed")}
                                value={shedFilter}
                                options={[
                                  { id: "all", label: t("All sheds") },
                                  ...farms.flatMap((farm) =>
                                    farm.sheds.map((shed) => ({
                                      id: shed.id,
                                      label: farms.length > 1 ? `${farm.name} · ${shed.name}` : shed.name,
                                    })),
                                  ),
                                ]}
                                placeholder={t("All sheds")}
                                onChange={setShedFilter}
                              />
                            </View>
                          ) : null}
                          <View style={{ flex: 1 }}>
                            <BillBookOverlaySelect
                              label={t("Payment mode")}
                              value={modeFilter}
                              options={TRANSACTION_PAY_MODE_FILTERS.map((item) => ({ id: item.id, label: t(item.label) }))}
                              placeholder={t("All modes")}
                              onChange={setModeFilter}
                            />
                          </View>
                        </View>
                        <View style={{ flexDirection: isWideLayout ? "row" : "column", gap: 10 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ marginBottom: 6, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                              {t("From date")}
                            </Text>
                            <TextInput
                              accessibilityLabel={t("From date")}
                              keyboardType="number-pad"
                              onChangeText={(value) => setFilterDateFrom(maskBillDate(value))}
                              placeholder="dd/mm/yyyy"
                              placeholderTextColor="#94A3B8"
                              style={fieldStyle}
                              value={filterDateFrom}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ marginBottom: 6, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                              {t("To date")}
                            </Text>
                            <TextInput
                              accessibilityLabel={t("To date")}
                              keyboardType="number-pad"
                              onChangeText={(value) => setFilterDateTo(maskBillDate(value))}
                              placeholder="dd/mm/yyyy"
                              placeholderTextColor="#94A3B8"
                              style={fieldStyle}
                              value={filterDateTo}
                            />
                          </View>
                        </View>
                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                          <Text style={{ flex: 1, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                            {t("Leave To date empty to filter one day. Use both for a date range.")}
                          </Text>
                          <Pressable
                            accessibilityLabel={t("Clear filters")}
                            accessibilityRole="button"
                            className="cursor-pointer"
                            onPress={clearTransactionFilters}
                            style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 10 }}
                          >
                            <Text style={{ color: "#B91C1C", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                              {t("Clear filters")}
                            </Text>
                          </Pressable>
                        </View>
                    </View>
                  </View>

                  {message ? (
                    <Text
                      accessibilityLiveRegion="polite"
                      style={{ color: messageIsError ? "#B91C1C" : "#166534", fontFamily: "Poppins_400Regular", fontSize: 12 }}
                    >
                      {t(message)}
                    </Text>
                  ) : null}

                  {isLoadingInvoices || isLoadingBookInvoices ? (
                    <View style={{ alignItems: "center", padding: 24 }}>
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                        {t("Loading transactions")}
                      </Text>
                    </View>
                  ) : filteredTransactions.length ? (
                    (() => {
                      const showShed = liveApi && allShedIds.length > 1;
                      const columns: Array<{
                        key: string;
                        label: string;
                        width?: number;
                        flex?: number;
                        align?: "left" | "right";
                        sort?: TransactionSortKey;
                      }> = [
                        { key: "no", label: "#", width: 44 },
                        { key: "invoice", label: t("Invoice no"), width: 160 },
                        { key: "party", label: t("Party"), flex: 1, sort: "party" },
                        { key: "date", label: t("Date"), width: 100, sort: "date" },
                        ...(showShed ? [{ key: "shed", label: t("Shed"), width: 110 }] : []),
                        { key: "amount", label: t("Amount"), width: 115, align: "right" as const, sort: "amount" as const },
                        { key: "received", label: t("Received"), width: 115, align: "right" as const },
                        { key: "balance", label: t("Balance"), width: 115, align: "right" as const, sort: "balance" as const },
                        { key: "mode", label: t("Mode"), width: 80 },
                        { key: "status", label: t("Status"), width: 125 },
                      ];
                      const tableWidth = Math.max(contentWidth - 2, showShed ? 1100 : 990);
                      const cell = (column: (typeof columns)[number]) => ({
                        width: column.width,
                        flex: column.flex,
                        minWidth: column.flex ? 150 : undefined,
                        paddingHorizontal: 8,
                        alignItems: column.align === "right" ? ("flex-end" as const) : ("flex-start" as const),
                      });
                      const cellText = { color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 12 } as const;
                      return (
                        <View
                          style={{
                            borderWidth: 1,
                            borderColor: colors.line,
                            borderRadius: 16,
                            backgroundColor: colors.card,
                            overflow: "hidden",
                          }}
                        >
                          <ScrollView horizontal showsHorizontalScrollIndicator>
                            <View style={{ width: tableWidth }}>
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  minHeight: 44,
                                  backgroundColor: colors.cardSoft,
                                  borderBottomWidth: 1,
                                  borderBottomColor: colors.line,
                                  paddingHorizontal: 8,
                                }}
                              >
                                {columns.map((column) => {
                                  const active = column.sort && column.sort === sortKey;
                                  const label = (
                                    <Text style={{ color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 11 }}>
                                      {column.label.toUpperCase()}
                                      {active ? (sortAsc ? " ▲" : " ▼") : column.sort ? " ⇅" : ""}
                                    </Text>
                                  );
                                  return column.sort ? (
                                    <Pressable
                                      key={column.key}
                                      accessibilityLabel={`${t("Sort by")} ${column.label}`}
                                      accessibilityRole="button"
                                      className="cursor-pointer"
                                      onPress={() => toggleSort(column.sort!)}
                                      style={cell(column)}
                                    >
                                      {label}
                                    </Pressable>
                                  ) : (
                                    <View key={column.key} style={cell(column)}>
                                      {label}
                                    </View>
                                  );
                                })}
                              </View>
                              {filteredTransactions.map((invoice, index) => {
                                const status = transactionStatus(invoice);
                                const due = invoice.voided ? 0 : balanceDue(invoice);
                                const received = invoice.voided ? 0 : (invoice.receivedInr ?? invoice.total);
                                const values: Record<string, ReactNode> = {
                                  no: <Text style={[cellText, { color: colors.muted }]}>{index + 1}</Text>,
                                  invoice: (
                                    <Text numberOfLines={1} style={[cellText, { color: "#1D4ED8", fontFamily: "Poppins_500Medium" }]}>
                                      {invoice.invoiceNumber}
                                    </Text>
                                  ),
                                  party: (
                                    <Text numberOfLines={1} style={[cellText, { fontFamily: "Poppins_600SemiBold" }]}>
                                      {invoice.customerName}
                                      {invoice.customerCode ? (
                                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                                          {` · ${invoice.customerCode}`}
                                        </Text>
                                      ) : null}
                                      {invoice.items.length > 1 ? (
                                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                                          {`  ${invoice.items.length} ${t("items")}`}
                                        </Text>
                                      ) : null}
                                    </Text>
                                  ),
                                  date: <Text style={cellText}>{invoice.invoiceDate}</Text>,
                                  shed: (
                                    <Text numberOfLines={1} style={cellText}>
                                      {invoice.sellerShed || "—"}
                                    </Text>
                                  ),
                                  amount: (
                                    <Text style={[cellText, { fontFamily: "Poppins_600SemiBold" }]}>
                                      {formatCurrency(invoice.total, language)}
                                    </Text>
                                  ),
                                  received: <Text style={[cellText, { color: "#166534" }]}>{formatCurrency(received, language)}</Text>,
                                  balance: (
                                    <Text style={[cellText, { color: due > 0 ? "#B91C1C" : colors.muted }]}>
                                      {formatCurrency(due, language)}
                                    </Text>
                                  ),
                                  mode: <Text style={cellText}>{payModeLabel(invoice.payMode) ? t(payModeLabel(invoice.payMode)) : "—"}</Text>,
                                  status: <TransactionStatusBadge status={status} />,
                                };
                                return (
                                  <Pressable
                                    key={invoice.id}
                                    accessibilityLabel={`${t("Open transaction")} ${invoice.invoiceNumber}`}
                                    accessibilityRole="button"
                                    className="cursor-pointer"
                                    onPress={() => openTransaction(invoice)}
                                    onHoverIn={() => setHoveredTxId(invoice.id)}
                                    onHoverOut={() => setHoveredTxId((current) => (current === invoice.id ? null : current))}
                                    style={{
                                      flexDirection: "row",
                                      alignItems: "center",
                                      minHeight: 48,
                                      paddingHorizontal: 8,
                                      borderBottomWidth: index === filteredTransactions.length - 1 ? 0 : 1,
                                      borderBottomColor: colors.line,
                                      backgroundColor: hoveredTxId === invoice.id ? colors.cardSoft : colors.card,
                                      opacity: invoice.voided ? 0.6 : 1,
                                    }}
                                  >
                                    {columns.map((column) => (
                                      <View key={column.key} style={cell(column)}>
                                        {values[column.key]}
                                      </View>
                                    ))}
                                  </Pressable>
                                );
                              })}
                            </View>
                          </ScrollView>
                          <View
                            style={{
                              borderTopWidth: 1,
                              borderTopColor: colors.line,
                              paddingHorizontal: 14,
                              paddingVertical: 10,
                            }}
                          >
                            <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                              {filteredTransactions.length} {t("of")} {displayedInvoices.length} {t("transactions")}
                            </Text>
                          </View>
                        </View>
                      );
                    })()
                  ) : (
                    <EmptyState
                      icon="receipt-outline"
                      title={displayedInvoices.length ? "No transactions match these filters" : "No transactions yet"}
                      description="Saved bills appear here with their payment status. Open one to view or share its invoice."
                    />
                  )}
                </View>
              ) : (
              <View
                style={{
                  flexDirection: isWideLayout ? "row" : "column",
                  alignItems: isWideLayout ? "flex-start" : "stretch",
                  gap: 18,
                }}
              >
                <View
                  style={{
                    flex: isWideLayout ? 0.9 : undefined,
                    width: isWideLayout ? undefined : "100%",
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 22,
                    backgroundColor: colors.card,
                    padding: 20,
                  }}
                >
                  <View style={{ marginBottom: 14, flexDirection: "row", alignItems: "center" }}>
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
                    <View style={{ flex: 1, marginLeft: 11 }}>
                      <Text style={{ color: colors.primary, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                        {t("Create a bill")}
                      </Text>
                      <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                        {t("Pick a bill type, fill party and payment details, then save the transaction.")}
                      </Text>
                    </View>
                  </View>

                  {editing ? (
                    <View
                      style={{
                        marginBottom: 14,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: "#FDE68A",
                        backgroundColor: "#FFFBEB",
                        padding: 12,
                        gap: 6,
                      }}
                    >
                      <Text style={{ color: "#92400E", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Editing bill")} {editing.invoiceNumber} · {editing.customerName}
                      </Text>
                      <Text style={{ color: "#B45309", fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                        {editing.voided
                          ? t("The old bill is already cancelled. Save to create the new bill.")
                          : t("Saving cancels the old bill (its stock is returned) and creates a new bill with these details.")}
                      </Text>
                      {!editing.voided ? (
                        <Pressable
                          accessibilityLabel={t("Stop editing")}
                          accessibilityRole="button"
                          className="cursor-pointer"
                          onPress={() => {
                            setEditing(null);
                            setMessage("");
                          }}
                          style={{ alignSelf: "flex-start", paddingVertical: 2 }}
                        >
                          <Text style={{ color: "#B91C1C", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                            {t("Stop editing")}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                    {BILL_BOOK_CATEGORIES.map((item) => {
                      const active = item.id === billKind;
                      const disabled =
                        liveApi &&
                        ((item.id === "eggs" && !eggsBillEnabled) || (item.id === "culls" && !cullsBillEnabled));
                      return (
                        <Pressable
                          key={item.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active, disabled }}
                          disabled={disabled}
                          onPress={() => selectBillKind(item.id)}
                          style={{
                            minHeight: 36,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: active ? "#1D4ED8" : colors.line,
                            backgroundColor: disabled ? colors.cardSoft : active ? "#1D4ED8" : colors.cardSoft,
                            opacity: disabled ? 0.45 : 1,
                            paddingHorizontal: 14,
                            justifyContent: "center",
                          }}
                        >
                          <Text
                            style={{
                              color: active ? "#FFFFFF" : colors.ink,
                              fontFamily: "Poppins_600SemiBold",
                              fontSize: 12,
                            }}
                          >
                            {t(item.label)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {liveApi ? (
                    <View style={{ gap: 14, marginBottom: 14 }}>
                      <BillBookOverlaySelect
                        label={t("Farm")}
                        value={selectedFarmId}
                        options={farms.map((farm) => ({ id: farm.id, label: farm.name }))}
                        placeholder={t("Select farm")}
                        onChange={selectFarm}
                        disabled={farms.length <= 1}
                      />
                      <BillBookOverlaySelect
                        label={t("Shed")}
                        value={selectedUnitId}
                        options={farmSheds.map((shed) => ({ id: shed.id, label: shed.name }))}
                        placeholder={t("Select shed")}
                        onChange={setSelectedUnitId}
                        disabled={farmSheds.length <= 1}
                      />
                      {shedInventory ? (
                        <View
                          style={{
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: colors.line,
                            backgroundColor: colors.cardSoft,
                            padding: 12,
                          }}
                        >
                          <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                            {t("Sellable stock")}
                          </Text>
                          <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                            {t("Eggs")}: {eggsStock.toLocaleString(`${language}-IN`)} · {t("Culls")}:{" "}
                            {cullsStock.toLocaleString(`${language}-IN`)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={{ gap: 14 }}>
                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Date")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Date")}
                        keyboardType="number-pad"
                        onChangeText={(value) => setBillDate(maskBillDate(value))}
                        placeholder="dd/mm/yyyy"
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={billDate}
                      />
                    </View>

                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Customer / party name")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Customer / party name")}
                        // Server limits (buyer max 200 chars); longer text was rejected with a 422.
                        maxLength={200}
                        onChangeText={(value) => {
                          setCustomerName(value);
                          setSelectedCustomerId(null);
                          setCustomerCodeInput("");
                        }}
                        placeholder={t("Enter customer name")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={customerName}
                      />
                      <Text style={{ marginTop: 10, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                        {t("Customer ID")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Customer ID")}
                        autoCapitalize="characters"
                        onChangeText={(value) => {
                          setCustomerCodeInput(value.toUpperCase());
                          setSelectedCustomerId(null);
                        }}
                        placeholder={t("e.g. CUST-00001")}
                        placeholderTextColor="#94A3B8"
                        style={[fieldStyle, { marginTop: 4 }]}
                        value={customerCodeInput}
                      />
                      {liveApi && customerSuggestQuery.data?.items.length ? (
                        <View
                          style={{
                            marginTop: 6,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: colors.line,
                            backgroundColor: colors.card,
                            overflow: "hidden",
                          }}
                        >
                          {customerSuggestQuery.data.items.map((row) => (
                            <Pressable
                              key={row.id}
                              onPress={() => {
                                setCustomerName(row.name);
                                setSelectedCustomerId(row.id);
                                setCustomerCodeInput(row.customer_code);
                                if (row.address) setPartyAddress(row.address);
                                if (row.contact_phone) setPartyContact(row.contact_phone);
                                if (row.email) setPartyEmail(row.email);
                              }}
                              style={{ paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line }}
                            >
                              <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{row.name}</Text>
                              <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                                {row.customer_code}
                                {row.contact_phone ? ` · ${row.contact_phone}` : ""}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                    </View>

                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Address")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Address")}
                        maxLength={500}
                        onChangeText={setPartyAddress}
                        placeholder={t("Party address")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={partyAddress}
                      />
                    </View>

                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Contact")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Contact")}
                        keyboardType="number-pad"
                        maxLength={10}
                        onChangeText={(value) => setPartyContact(value.replace(/\D/g, "").slice(0, 10))}
                        placeholder={t("Party contact number")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={partyContact}
                      />
                    </View>

                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Email")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Email")}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        maxLength={254}
                        onChangeText={setPartyEmail}
                        placeholder={t("Party email (optional)")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={partyEmail}
                      />
                    </View>

                    {liveApi && !hasOwnerPayment ? (
                      <Pressable
                        onPress={() => router.push("/(tabs)/profile" as const)}
                        style={{
                          marginBottom: 4,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: "#FDE68A",
                          backgroundColor: "#FFFBEB",
                          padding: 12,
                        }}
                      >
                        <Text style={{ color: "#92400E", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                          {t("Payment details required")}
                        </Text>
                        <Text style={{ marginTop: 4, color: "#B45309", fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                          {t("Add bank or UPI in Profile before creating invoices. Tap here to open Profile.")}
                        </Text>
                      </Pressable>
                    ) : null}

                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Rate")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Rate")}
                        keyboardType="decimal-pad"
                        onChangeText={(value) => setUnitPrice(value.replace(/[^\d.]/g, ""))}
                        placeholder={t("Enter rate")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={unitPrice}
                      />
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                        {category.rateUnits.map((unit) => {
                          const active = unit === rateUnit;
                          return (
                            <Pressable
                              key={unit}
                              onPress={() => selectRateUnit(unit)}
                              style={{
                                minHeight: 32,
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: active ? "#1D4ED8" : colors.line,
                                backgroundColor: active ? "#EFF6FF" : colors.card,
                                paddingHorizontal: 12,
                                justifyContent: "center",
                              }}
                            >
                              <Text
                                style={{
                                  color: active ? "#1D4ED8" : colors.ink,
                                  fontFamily: "Poppins_600SemiBold",
                                  fontSize: 11,
                                }}
                              >
                                {t(unit)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Quantity")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Quantity")}
                        keyboardType="number-pad"
                        onChangeText={(value) => setQuantity(value.replace(/[^\d.]/g, ""))}
                        placeholder="1"
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={quantity}
                      />
                      {liveApi && maxQtyForStock != null && (billKind === "eggs" || billKind === "culls") ? (
                        <Text style={{ marginTop: 6, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                          {t("Max for this shed")}: {maxQtyForStock} {t(qtyUnit)}
                        </Text>
                      ) : null}
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                        {category.qtyUnits.map((unit) => {
                          const active = unit === qtyUnit;
                          const enabled = allowedQtyUnits(billKind, rateUnit).includes(unit);
                          return (
                            <Pressable
                              key={unit}
                              disabled={!enabled}
                              onPress={() => setQtyUnit(unit)}
                              style={{
                                minHeight: 32,
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: active ? "#15803D" : colors.line,
                                backgroundColor: active ? "#F0FDF4" : colors.card,
                                paddingHorizontal: 12,
                                justifyContent: "center",
                                opacity: enabled ? 1 : 0.35,
                              }}
                            >
                              <Text
                                style={{
                                  color: active ? "#15803D" : colors.ink,
                                  fontFamily: "Poppins_600SemiBold",
                                  fontSize: 11,
                                }}
                              >
                                {t(unit)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <View style={{ flexDirection: isWideLayout ? "row" : "column", gap: 14 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                          {t("Hamali (₹)")}
                        </Text>
                        <TextInput
                          accessibilityLabel={t("Hamali")}
                          keyboardType="decimal-pad"
                          onChangeText={(value) => setHamaliInr(value.replace(/[^\d.]/g, ""))}
                          placeholder="0"
                          placeholderTextColor="#94A3B8"
                          style={fieldStyle}
                          value={hamaliInr}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                          {t("Transport (₹)")}
                        </Text>
                        <TextInput
                          accessibilityLabel={t("Transport")}
                          keyboardType="decimal-pad"
                          onChangeText={(value) => setTransportInr(value.replace(/[^\d.]/g, ""))}
                          placeholder="0"
                          placeholderTextColor="#94A3B8"
                          style={fieldStyle}
                          value={transportInr}
                        />
                      </View>
                    </View>

                    {liveApi && selectedCustomerId && farmPriorTotal > 0 ? (
                      <View
                        style={{
                          borderWidth: 1,
                          borderColor: colors.line,
                          borderRadius: 14,
                          backgroundColor: colors.cardSoft,
                          padding: 12,
                          gap: 8,
                        }}
                      >
                        <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                          {t("Prior balance (this farm)")}
                        </Text>
                        <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 15 }}>
                          {formatCurrency(farmPriorTotal, language)}
                        </Text>
                        <ScrollView
                          nestedScrollEnabled
                          style={{ maxHeight: farmPriorItems.length > 3 ? 140 : undefined }}
                          showsVerticalScrollIndicator
                        >
                          {farmPriorItems.map((item) => (
                            <Text
                              key={`${item.unit_id}-${item.invoice_no}`}
                              style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11, marginBottom: 4 }}
                            >
                              {item.invoice_no} — {formatCurrency(money(item.balance_inr), language)}
                            </Text>
                          ))}
                        </ScrollView>
                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                          {t("Added to total payable. Older bills will show as included in this invoice.")}
                        </Text>
                      </View>
                    ) : null}

                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: colors.line,
                        borderRadius: 14,
                        backgroundColor: colors.cardSoft,
                        padding: 12,
                        gap: 10,
                      }}
                    >
                      <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{t("Payment")}</Text>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        {PAYMENT_STATUS_OPTIONS.map((option) => {
                          const active = option.id === payStatus;
                          const tone = statusColors(option.id, isDark);
                          return (
                            <Pressable
                              key={option.id}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              className="cursor-pointer"
                              onPress={() => {
                                setPayStatus(option.id);
                                if (option.id !== "partial") setAmountReceived("");
                              }}
                              style={{
                                minHeight: 34,
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: active ? tone.border : colors.line,
                                backgroundColor: active ? tone.bg : colors.card,
                                paddingHorizontal: 14,
                                justifyContent: "center",
                              }}
                            >
                              <Text
                                style={{
                                  color: active ? tone.fg : colors.ink,
                                  fontFamily: "Poppins_600SemiBold",
                                  fontSize: 12,
                                }}
                              >
                                {t(option.label)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      {payStatus === "partial" ? (
                        <TextInput
                          accessibilityLabel={t("Amount received")}
                          keyboardType="decimal-pad"
                          onChangeText={(value) => setAmountReceived(value.replace(/[^\d.]/g, ""))}
                          placeholder={t("Amount received (₹)")}
                          placeholderTextColor="#94A3B8"
                          style={fieldStyle}
                          value={amountReceived}
                        />
                      ) : null}
                      {payStatus !== "pending" ? (
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                          {RECEIVED_PAY_MODES.map((mode) => {
                            const active = mode.id === payMode;
                            return (
                              <Pressable
                                key={mode.id}
                                accessibilityRole="button"
                                accessibilityState={{ selected: active }}
                                className="cursor-pointer"
                                onPress={() => setPayMode(mode.id)}
                                style={{
                                  minHeight: 32,
                                  borderRadius: 999,
                                  borderWidth: 1,
                                  borderColor: active ? "#1D4ED8" : colors.line,
                                  backgroundColor: active ? "#EFF6FF" : colors.card,
                                  paddingHorizontal: 12,
                                  justifyContent: "center",
                                }}
                              >
                                <Text
                                  style={{
                                    color: active ? "#1D4ED8" : colors.ink,
                                    fontFamily: "Poppins_600SemiBold",
                                    fontSize: 11,
                                  }}
                                >
                                  {t(mode.label)}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : null}
                      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                          {t("Received")}: {formatCurrency(previewReceived, language)}
                        </Text>
                        <Text
                          style={{
                            color: previewBalanceDue > 0 ? "#B45309" : colors.muted,
                            fontFamily: "Poppins_500Medium",
                            fontSize: 11,
                          }}
                        >
                          {t("Balance due")}: {formatCurrency(previewBalanceDue, language)}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <Pressable
                    accessibilityRole="switch"
                    accessibilityState={{ checked: gstOn }}
                    onPress={() => setGstOn((current) => !current)}
                    style={{
                      marginTop: 16,
                      minHeight: 44,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: gstOn ? "#14532D" : colors.line,
                      backgroundColor: gstOn ? "#DCFCE7" : colors.card,
                      paddingHorizontal: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t("GST invoice")}</Text>
                    <Text style={{ color: gstOn ? "#14532D" : colors.muted, fontFamily: "Poppins_700Bold", fontSize: 12 }}>
                      {gstOn ? t("On") : t("Off")}
                    </Text>
                  </Pressable>
                  {gstOn ? (
                    <View style={{ marginTop: 10, gap: 10 }}>
                      <TextInput
                        accessibilityLabel={t("Seller GSTIN")}
                        autoCapitalize="characters"
                        onChangeText={setSellerGstin}
                        placeholder={t("Seller GSTIN")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={sellerGstin}
                      />
                      <TextInput
                        accessibilityLabel={t("GST rate percent")}
                        keyboardType="decimal-pad"
                        onChangeText={setGstRate}
                        placeholder={t("GST %")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={gstRate}
                      />
                      <TextInput
                        accessibilityLabel={t("Place of supply")}
                        keyboardType="number-pad"
                        maxLength={2}
                        onChangeText={setPlaceOfSupply}
                        placeholder={t("Place of supply state code")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={placeOfSupply}
                      />
                      <TextInput
                        accessibilityLabel={t("HSN")}
                        maxLength={12}
                        onChangeText={setHsnCode}
                        placeholder={t("HSN or SAC")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={hsnCode}
                      />
                      <TextInput
                        accessibilityLabel={t("Buyer GSTIN")}
                        autoCapitalize="characters"
                        onChangeText={setBuyerGstin}
                        placeholder={t("Buyer GSTIN, optional")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={buyerGstin}
                      />
                    </View>
                  ) : null}

                  <View
                    style={{
                      marginTop: 16,
                      borderRadius: 14,
                      backgroundColor: colors.cardSoft,
                      padding: 14,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                        {t("Total payable amount")}
                      </Text>
                      <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 20 }}>
                        {formatCurrency(payableTotal, language)}
                      </Text>
                    </View>
                    {showEggConversionHint ? (
                      <Text style={{ marginTop: 8, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                        {qtyUnit === "Box (10 tray)"
                          ? `1 ${t("Box")} = ${TRAYS_PER_BOX} ${t("Tray")} = ${EGGS_PER_TRAY * TRAYS_PER_BOX} ${t("Eggs")}`
                          : `1 ${t("Tray")} = ${EGGS_PER_TRAY} ${t("Eggs")}`}
                        {" · "}
                        {formatCurrency(effectiveUnitPrice, language)}/{t(qtyUnit)}
                      </Text>
                    ) : null}
                    {gstQuote ? (
                      <Text style={{ marginTop: 6, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                        {t("GST")} {gstQuote.ratePct}% · {formatCurrency(gstQuote.totalTax, language)} · {t("Total")}{" "}
                        {formatCurrency(gstQuote.grand, language)}
                      </Text>
                    ) : null}
                  </View>

                  {message ? (
                    <Text
                      accessibilityLiveRegion="polite"
                      style={{
                        marginTop: 12,
                        color: messageIsError ? "#B91C1C" : "#166534",
                        fontFamily: "Poppins_400Regular",
                        fontSize: 12,
                      }}
                    >
                      {t(message)}
                    </Text>
                  ) : null}
                  <View style={{ marginTop: 18 }}>
                    <Button
                      accessibilityLabel={editing ? t("Save changes") : t("Save transaction")}
                      label={editing ? t("Save changes") : t("Save transaction")}
                      loading={isCreating}
                      onPress={() => void createInvoice()}
                    />
                  </View>
                </View>

                <View
                  style={{
                    flex: isWideLayout ? 1.1 : undefined,
                    width: isWideLayout ? undefined : "100%",
                    minWidth: 0,
                    marginTop: isWideLayout ? 0 : 28,
                  }}
                >
                  <View
                    style={{
                      marginBottom: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                        {t("Recent transactions")}
                      </Text>
                      {accountName && accountShed ? (
                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                          {accountName} · {accountShed}
                        </Text>
                      ) : null}
                    </View>
                    {displayedInvoices.length ? (
                      <Pressable
                        accessibilityLabel={t("View all transactions")}
                        accessibilityRole="button"
                        className="cursor-pointer"
                        onPress={() => {
                          setMessage("");
                          setSelectedTxId(null);
                          setViewMode("invoices");
                        }}
                        style={{ minHeight: 32, justifyContent: "center", paddingHorizontal: 6 }}
                      >
                        <Text style={{ color: "#1D4ED8", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                          {t("View all")}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {isLoadingInvoices ? (
                    <View style={{ alignItems: "center", padding: 24 }}>
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                        {t("Loading transactions")}
                      </Text>
                    </View>
                  ) : displayedInvoices.length ? (
                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: colors.line,
                        borderRadius: 16,
                        backgroundColor: colors.card,
                        overflow: "hidden",
                      }}
                    >
                      {displayedInvoices.slice(0, RECENT_TRANSACTION_LIMIT).map((invoice, index, list) => {
                        const status = transactionStatus(invoice);
                        const due = invoice.voided ? 0 : balanceDue(invoice);
                        return (
                          <Pressable
                            key={invoice.id}
                            accessibilityLabel={`${t("Open transaction")} ${invoice.invoiceNumber}`}
                            accessibilityRole="button"
                            className="cursor-pointer"
                            onHoverIn={() => setHoveredTxId(invoice.id)}
                            onHoverOut={() => setHoveredTxId((current) => (current === invoice.id ? null : current))}
                            onPress={() => {
                              openTransaction(invoice);
                              setDetailFromCreate(true);
                              setViewMode("invoices");
                            }}
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 10,
                              paddingHorizontal: 14,
                              paddingVertical: 12,
                              borderBottomWidth: index === list.length - 1 ? 0 : 1,
                              borderBottomColor: colors.line,
                              backgroundColor: hoveredTxId === invoice.id ? colors.cardSoft : colors.card,
                              opacity: invoice.voided ? 0.65 : 1,
                            }}
                          >
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                                {invoice.customerName}
                                {invoice.items.length > 1 ? (
                                  <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                                    {`  ${invoice.items.length} ${t("items")}`}
                                  </Text>
                                ) : null}
                              </Text>
                              <Text numberOfLines={1} style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                                {invoice.invoiceNumber} · {invoice.invoiceDate}
                              </Text>
                            </View>
                            <View style={{ alignItems: "flex-end", gap: 4 }}>
                              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 13 }}>
                                {formatCurrency(invoice.total, language)}
                              </Text>
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                {due > 0 ? (
                                  <Text style={{ color: "#B91C1C", fontFamily: "Poppins_500Medium", fontSize: 10 }}>
                                    {t("Due")} {formatCurrency(due, language)}
                                  </Text>
                                ) : null}
                                <TransactionStatusBadge status={status} />
                              </View>
                            </View>
                            <Ionicons color={colors.muted} name="chevron-forward" size={16} />
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <EmptyState
                      icon="receipt-outline"
                      title="No transactions yet"
                      description="Saved bills appear here with their payment status. Open one to view or share its invoice."
                    />
                  )}
                </View>
              </View>
              )}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
