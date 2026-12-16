import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BillBookOverlaySelect } from "../../../components/mitra/BillBookOverlaySelect";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { useAppLayout } from "../../../hooks/useAppLayout";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import {
  useBillingCustomers,
  useCreateMitraBilling,
  useMitraBilling,
  useMitraBillingInventory,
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
import { listBillingSales, voidBillingInvoice, type BillingSale } from "../../../services/mitraService";
import { formatMitraUserMessage, getApiErrorMessage } from "../../../utils/apiErrors";
import { encodeInvoiceRemarks, parseInvoiceRemarks } from "../../../utils/invoiceBankRemarks";
import { canReadMitra, canWriteMitra } from "../../../utils/permissions";
import { paymentDetailsComplete, paymentFieldsFromUser } from "../../../utils/ownerPaymentDetails";
import type { InvoiceData, InvoiceItem } from "../../../utils/invoiceTypes";
import {
  BILL_BOOK_CATEGORIES,
  allowedQtyUnits,
  billCategory,
  billEffectiveUnitPrice,
  billPayableAmount,
  billUnitKey,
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
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(params.unitId ?? null);
  const [hamaliInr, setHamaliInr] = useState("");
  const [transportInr, setTransportInr] = useState("");
  const [partyEmail, setPartyEmail] = useState("");
  const [amountReceived, setAmountReceived] = useState("");
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<"create" | "invoices">("create");
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const setUser = useAuthStore((state) => state.setUser);
  const accessToken = useAuthStore((state) => state.accessToken);
  const ownerPayment = useMemo(() => paymentFieldsFromUser(user), [user]);
  const hasOwnerPayment = useMemo(() => paymentDetailsComplete(user), [user]);
  const contentWidth = Math.min(width - 36, 1120);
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
  const eggsStock = shedInventory?.eggs_available ?? 0;
  const cullsStock = shedInventory?.culls_stock ?? 0;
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
  const payableTotal = gstQuote?.grand ?? invoiceTotal;
  const previewBalanceDue = useMemo(() => {
    const raw = amountReceived.trim();
    if (!raw || !Number.isFinite(Number(raw))) return 0;
    return paise(Math.max(0, payableTotal - Number(raw)));
  }, [amountReceived, payableTotal]);

  const profitQuery = useMitraProfit(selectedUnitId, liveApi && !isCustomer && mitraRead);
  const createSale = useCreateMitraBilling(selectedUnitId);
  const customerSuggestQuery = useBillingCustomers(customerName, liveApi && viewMode === "create");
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
          existing.total += money(sale.amount_inr);
          existing.voided = Boolean(existing.voided && voidedLine);
          existing.balanceDueInr = money(sale.balance_inr);
          existing.receivedInr = money(sale.received_inr);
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
          partyContact: parsedRemarks.partyContact,
          accountHolder: parsedRemarks.bank.accountHolder,
          bankName: parsedRemarks.bank.bankName,
          accountNumber: parsedRemarks.bank.accountNumber,
          ifsc: parsedRemarks.bank.ifsc,
          upi: parsedRemarks.bank.upi,
          total: money(sale.amount_inr),
          pdfUri: "",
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
      return [...grouped.values()];
    },
    [t, user, accountProprietor, accountPhone, accountName, accountShed, accountAddress],
  );

  const liveInvoices = useMemo((): InvoiceRecord[] => {
    if (!liveApi || !billingQuery.data) return [];
    return mapSalesToInvoices(billingQuery.data.items).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [liveApi, billingQuery.data, mapSalesToInvoices]);

  const bookInvoices = useMemo((): InvoiceRecord[] => {
    if (!liveApi) return invoices;
    if (viewMode !== "invoices") return liveInvoices;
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
  }, [liveApi, invoices, viewMode, liveInvoices, farms, allBillingQueries, allShedIds, mapSalesToInvoices]);

  const displayedInvoices = useMemo(() => {
    const source = viewMode === "invoices" ? bookInvoices : liveApi ? liveInvoices : invoices;
    if (viewMode !== "invoices") return source;
    const q = invoiceSearch.trim().toLowerCase();
    const fromIso = filterDateFrom.trim() ? toIsoDate(filterDateFrom.trim()) : null;
    const toIso = filterDateTo.trim() ? toIsoDate(filterDateTo.trim()) : fromIso;
    return source.filter((invoice) => {
      if (q) {
        const hay = `${invoice.invoiceNumber} ${invoice.customerName}`.toLowerCase();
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
  }, [viewMode, bookInvoices, liveApi, liveInvoices, invoices, invoiceSearch, filterDateFrom, filterDateTo]);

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
    const billGrand = paise(gstQuote?.grand ?? total + hamaliValue + transportValue);
    const receivedInput = amountReceived.trim();
    const received =
      receivedInput && Number.isFinite(Number(receivedInput))
        ? paise(Number(receivedInput))
        : billGrand;
    const balance = paise(Math.max(0, billGrand - received));
    if (received > billGrand) {
      setMessage(t("Amount received cannot exceed the bill total."));
      setMessageIsError(true);
      return;
    }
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
        accountHolder: ownerPayment.accountHolder || undefined,
        bankName: ownerPayment.bankName || undefined,
        accountNumber: ownerPayment.accountNumber || undefined,
        ifsc: ownerPayment.ifsc || undefined,
        upi: ownerPayment.upi || undefined,
        customerName: customerName.trim(),
        items,
        gst: gstQuote ?? undefined,
      };

      if (liveApi) {
        const saved = await createSale.mutateAsync({
          invoice_no: invoiceNumber,
          sale_date: saleDate,
          buyer: customerName.trim(),
          item: description,
          quantity: qty,
          qty_unit: billUnitKey(qtyUnit),
          rate_inr: rate,
          amount_inr: total,
          hamali_inr: hamaliValue,
          transport_inr: transportValue,
          party_contact_phone: partyContact.trim() || null,
          party_address: partyAddress.trim() || null,
          party_email: partyEmail.trim() || null,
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
          }),
          pay_mode: "cash",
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
      setHamaliInr("");
      setTransportInr("");
      setQuantity("1");
      setUnitPrice("");
      setMessage(t("Invoice created and saved."));
      setMessageIsError(false);
    } catch (error) {
      console.error("Could not generate and save invoice.", error);
      setMessage(
        formatMitraUserMessage(error, t) ||
          getApiErrorMessage(error) ||
          t("Could not create the invoice. Please try again."),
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
    hamaliInr: invoice.hamaliInr,
    transportInr: invoice.transportInr,
    receivedInr: invoice.receivedInr,
    balanceDueInr: invoice.balanceDueInr,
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
    if (!liveApi || !mitraWrite || !invoice.unitId || invoice.voided) return;
    const confirmVoid = async () => {
      await voidBillingInvoice(invoice.unitId!, invoice.invoiceNumber);
      void qc.invalidateQueries({ queryKey: ["mitra", "billing"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "billing-inventory"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "record-book"] });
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

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center" }}>
          <Pressable
            accessibilityLabel={viewMode === "invoices" ? t("Back to create bill") : t("Back to dashboard")}
            accessibilityRole="button"
            className="mb-4 self-start cursor-pointer"
            onPress={() => {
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
              {viewMode === "invoices" ? t("Back to create bill") : t("Back to dashboard")}
            </Text>
          </Pressable>

          <ModuleHeader
            title="Bill Book"
            subtitle={
              viewMode === "invoices"
                ? "Search and open saved invoices by party or date."
                : "Create eggs, litter, culls, or gunny bag bills, then share a watermarked PDF."
            }
            tone="navy"
            trailing={
              viewMode === "create" ? (
                <Pressable
                  accessibilityLabel={t("Invoices")}
                  accessibilityRole="button"
                  onPress={() => setViewMode("invoices")}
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
                  <Text style={{ color: "#1D4ED8", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{t("Invoices")}</Text>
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

              {viewMode === "invoices" ? (
                <View style={{ gap: 14 }}>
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
                    <TextInput
                      accessibilityLabel={t("Search invoices")}
                      onChangeText={setInvoiceSearch}
                      placeholder={t("Search invoice or party")}
                      placeholderTextColor="#94A3B8"
                      style={fieldStyle}
                      value={invoiceSearch}
                    />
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
                    <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                      {t("Leave To date empty to filter one day. Use both for a date range.")}
                    </Text>
                  </View>

                  {isLoadingInvoices || isLoadingBookInvoices ? (
                    <View style={{ alignItems: "center", padding: 24 }}>
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                        {t("Loading invoices")}
                      </Text>
                    </View>
                  ) : displayedInvoices.length ? (
                    <View style={{ gap: 10 }}>
                      {displayedInvoices.map((invoice) => (
                        <View
                          key={invoice.id}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            borderWidth: 1,
                            borderColor: colors.line,
                            borderRadius: 18,
                            backgroundColor: colors.card,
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
                              <Text
                                numberOfLines={1}
                                style={{ color: colors.primary, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}
                              >
                                {invoice.invoiceNumber} · {invoice.customerName}
                              </Text>
                              <Text style={{ marginTop: 3, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                                {formatInvoiceDate(invoice.createdAt)} · {formatCurrency(invoice.total, language)}
                                {invoice.businessName ? ` · ${invoice.businessName}` : ""}
                              </Text>
                            </View>
                            <Text style={{ marginRight: 8, color: "#16A34A", fontFamily: "Poppins_600SemiBold", fontSize: 10 }}>
                              {t("Open PDF")}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityLabel={`${t("Share invoice")} ${invoice.invoiceNumber}`}
                            accessibilityRole="button"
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
                            }}
                          >
                            <Ionicons color="#1D4ED8" name="share-outline" size={19} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <EmptyState
                      icon="receipt-outline"
                      title="No invoices yet"
                      description="Created invoices will be saved here so you can open or share them later."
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
                        {t("Pick a bill type, fill party details, then save the invoice.")}
                      </Text>
                    </View>
                  </View>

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
                        onChangeText={setCustomerName}
                        placeholder={t("Enter customer name")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={customerName}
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
                                if (row.address) setPartyAddress(row.address);
                                if (row.contact_phone) setPartyContact(row.contact_phone);
                                if (row.email) setPartyEmail(row.email);
                              }}
                              style={{ paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line }}
                            >
                              <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{row.name}</Text>
                              {row.contact_phone ? (
                                <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>{row.contact_phone}</Text>
                              ) : null}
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

                    <View>
                      <Text style={{ marginBottom: 7, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                        {t("Amount received (₹)")}
                      </Text>
                      <TextInput
                        accessibilityLabel={t("Amount received")}
                        keyboardType="decimal-pad"
                        onChangeText={(value) => setAmountReceived(value.replace(/[^\d.]/g, ""))}
                        placeholder={t("Leave blank for full payment")}
                        placeholderTextColor="#94A3B8"
                        style={fieldStyle}
                        value={amountReceived}
                      />
                      {previewBalanceDue > 0 ? (
                        <Text style={{ marginTop: 6, color: "#B45309", fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                          {t("Balance due")}: {formatCurrency(previewBalanceDue, language)}
                        </Text>
                      ) : null}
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
                      accessibilityLabel={t("Create and save invoice")}
                      label={t("Create invoice")}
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
                  <Text style={{ marginBottom: 12, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                    {accountName && accountShed ? `${accountName} · ${accountShed}` : t("Recent invoices")}
                  </Text>
                  {isLoadingInvoices ? (
                    <View style={{ alignItems: "center", padding: 24 }}>
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                        {t("Loading invoices")}
                      </Text>
                    </View>
                  ) : displayedInvoices.length ? (
                    <View style={{ gap: 10 }}>
                      {displayedInvoices.map((invoice) => (
                        <View
                          key={invoice.id}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            borderWidth: 1,
                            borderColor: colors.line,
                            borderRadius: 18,
                            backgroundColor: colors.card,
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
                              <Text
                                numberOfLines={1}
                                style={{ color: colors.primary, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}
                              >
                                {invoice.invoiceNumber} · {invoice.customerName}
                              </Text>
                              <Text style={{ marginTop: 3, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                                {formatInvoiceDate(invoice.createdAt)} ·{" "}
                                {formatCurrency(invoice.total, language)}
                                {invoice.items.length > 1 ? ` · ${invoice.items.length} ${t("items")}` : ""}
                                {invoice.voided ? ` · ${t("Cancelled")}` : ""}
                                {invoice.balanceDueInr && invoice.balanceDueInr > 0
                                  ? ` · ${t("Due")} ${formatCurrency(invoice.balanceDueInr, language)}`
                                  : ""}
                              </Text>
                            </View>
                            <Text style={{ marginRight: 8, color: "#16A34A", fontFamily: "Poppins_600SemiBold", fontSize: 10 }}>
                              {t("Open PDF")}
                            </Text>
                          </Pressable>
                          {liveApi && mitraWrite && invoice.unitId && !invoice.voided ? (
                            <Pressable
                              accessibilityLabel={`${t("Cancel invoice")} ${invoice.invoiceNumber}`}
                              accessibilityRole="button"
                              onPress={() => void handleVoidInvoice(invoice)}
                              style={{
                                width: 42,
                                height: 42,
                                alignItems: "center",
                                justifyContent: "center",
                                borderRadius: 13,
                                backgroundColor: "#FEE2E2",
                              }}
                            >
                              <Ionicons color="#B91C1C" name="close-circle-outline" size={19} />
                            </Pressable>
                          ) : null}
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
                          <Pressable
                            accessibilityLabel={`${t("WhatsApp")} ${invoice.invoiceNumber}`}
                            accessibilityRole="button"
                            className="cursor-pointer"
                            disabled={sharingInvoiceId !== null}
                            onPress={() => void shareInvoiceByChannel(invoice, "whatsapp")}
                            style={{
                              width: 42,
                              height: 42,
                              marginLeft: 6,
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: 13,
                              backgroundColor: "#DCFCE7",
                            }}
                          >
                            <Ionicons color="#15803D" name="logo-whatsapp" size={19} />
                          </Pressable>
                          <Pressable
                            accessibilityLabel={`${t("Email")} ${invoice.invoiceNumber}`}
                            accessibilityRole="button"
                            className="cursor-pointer"
                            disabled={sharingInvoiceId !== null}
                            onPress={() => void shareInvoiceByChannel(invoice, "email")}
                            style={{
                              width: 42,
                              height: 42,
                              marginLeft: 6,
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: 13,
                              backgroundColor: "#FEF3C7",
                            }}
                          >
                            <Ionicons color="#B45309" name="mail-outline" size={19} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <EmptyState
                      icon="receipt-outline"
                      title="No invoices yet"
                      description="Created invoices will be saved here so you can open or share them later."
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
