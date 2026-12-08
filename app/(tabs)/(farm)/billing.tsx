import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { useAppLayout } from "../../../hooks/useAppLayout";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import {
  useCreateMitraBilling,
  useMitraBilling,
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
import { formatMitraUserMessage, getApiErrorMessage } from "../../../utils/apiErrors";
import { canReadMitra, canWriteMitra } from "../../../utils/permissions";
import type { InvoiceData, InvoiceItem } from "../../../utils/invoiceTypes";
import {
  BILL_BOOK_CATEGORIES,
  allowedQtyUnits,
  billCategory,
  billEffectiveUnitPrice,
  billPayableAmount,
  billUnitKey,
  EGGS_PER_TRAY,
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
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(params.unitId ?? null);
  const contentWidth = Math.min(width - 36, 1120);
  const isWideLayout = width >= 900;
  const isCustomer = user?.role === "customer";
  const mitraPurchased = user?.mitraPurchased !== false;
  const mitraRead = canReadMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const mitraWrite = canWriteMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const qtyValue = Number(quantity) || 0;
  const priceValue = Number(unitPrice) || 0;
  const invoiceTotal = billPayableAmount({
    kind: billKind,
    quantity: qtyValue,
    rate: priceValue,
    rateUnit,
    qtyUnit,
  });
  const effectiveUnitPrice = billEffectiveUnitPrice({
    kind: billKind,
    rate: priceValue,
    rateUnit,
    qtyUnit,
  });
  const showEggConversionHint =
    billKind === "eggs" && invoiceTotal > 0 && Math.abs(invoiceTotal - qtyValue * priceValue) > 0.0001;
  const gstQuote = useMemo(() => {
    if (!gstOn || invoiceTotal <= 0) return null;
    const ratePct = Number(gstRate);
    const gstin = sellerGstin.trim().toUpperCase();
    if (!Number.isFinite(ratePct) || ratePct <= 0 || ratePct > 100 || !GSTIN_RE.test(gstin)) return null;
    const sellerState = gstin.slice(0, 2);
    const pos = (placeOfSupply.trim() || sellerState);
    if (!/^[0-9]{2}$/.test(pos)) return null;
    const buyer = buyerGstin.trim().toUpperCase();
    if (buyer && !GSTIN_RE.test(buyer)) return null;
    const taxable = paise(invoiceTotal);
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
      grand: paise(taxable + tax),
    };
  }, [gstOn, invoiceTotal, gstRate, sellerGstin, buyerGstin, hsnCode, placeOfSupply]);
  const payableTotal = gstQuote?.grand ?? invoiceTotal;

  const unitsQuery = useMitraUnits(liveApi && !isCustomer && mitraRead);
  const farmsQuery = useMitraFarms(liveApi && !isCustomer && mitraRead);
  const billingQuery = useMitraBilling(selectedUnitId, liveApi && !isCustomer && mitraRead);
  const profitQuery = useMitraProfit(selectedUnitId, liveApi && !isCustomer && mitraRead);
  const createSale = useCreateMitraBilling(selectedUnitId);
  const refetchFarms = farmsQuery.refetch;
  const refetchUnits = unitsQuery.refetch;

  useFocusEffect(
    useCallback(() => {
      if (!liveApi || isCustomer || !mitraRead) return;
      void refetchFarms();
      void refetchUnits();
    }, [liveApi, isCustomer, mitraRead, refetchFarms, refetchUnits]),
  );

  const units = unitsQuery.data?.items ?? [];
  const farms = farmsQuery.data?.items ?? [];
  const activeSheds = useMemo(() => farms.flatMap((farm) => farm.sheds), [farms]);
  const selectedFarm = farms.find((farm) => farm.sheds.some((shed) => shed.id === selectedUnitId)) ?? null;
  const selectedShed = farmsQuery.isSuccess
    ? (activeSheds.find((shed) => shed.id === selectedUnitId) ?? null)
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
    if (!liveApi || !farmsQuery.isSuccess) return;
    if (selectedUnitId && activeSheds.some((shed) => shed.id === selectedUnitId)) return;
    const fromParam = params.unitId ? activeSheds.find((shed) => shed.id === params.unitId)?.id : undefined;
    setSelectedUnitId(fromParam || activeSheds[0]?.id || null);
  }, [liveApi, farmsQuery.isSuccess, activeSheds, params.unitId, selectedUnitId]);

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
      const qty = money(sale.quantity);
      const taxable = money(sale.taxable_value_inr);
      const lineAmount = taxable > 0 ? taxable : money(sale.amount_inr);
      const line = {
        description: sale.item,
        quantity: qty,
        unitPrice: qty > 0 ? lineAmount / qty : money(sale.rate_inr),
      };
      const remarkParts = (sale.remarks ?? "").split(" · ").map((part) => part.trim()).filter(Boolean);
      const tax = money(sale.total_tax_inr);
      const existing = grouped.get(sale.invoice_no);
      if (existing) {
        existing.items.push(line);
        existing.total += money(sale.amount_inr);
        continue;
      }
      grouped.set(sale.invoice_no, {
        id: sale.invoice_no,
        userId: user?.id ?? "",
        invoiceNumber: sale.invoice_no,
        invoiceDate: formatInvoiceDate(sale.sale_date),
        createdAt: sale.created_at,
        customerName: sale.buyer,
        sellerName: accountProprietor || user?.name || t("Poultry Farm"),
        sellerPhone: accountPhone || user?.phone,
        sellerEmail: user?.email,
        businessName: accountName || user?.farmName?.trim() || user?.name || t("Poultry Farm"),
        sellerShed: accountShed,
        sellerAddress: accountAddress,
        partyAddress: remarkParts[0],
        partyContact: remarkParts[1],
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
    return [...grouped.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [liveApi, billingQuery.data, t, user, accountProprietor, accountPhone, accountName, accountShed, accountAddress]);

  const displayedInvoices = liveApi ? liveInvoices : invoices;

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

    const total = billPayableAmount({
      kind: billKind,
      quantity: qty,
      rate,
      rateUnit,
      qtyUnit,
    });
    const lineUnitPrice = billEffectiveUnitPrice({
      kind: billKind,
      rate,
      rateUnit,
      qtyUnit,
    });
    const description = [
      t(category.itemLabel),
      `${qty} ${t(qtyUnit)}`,
      `${t(rateUnit)} ₹${rate}`,
      billKind === "eggs" && (qtyUnit === "Tray" || qtyUnit === "Box (10 tray)")
        ? `1 ${t("Tray")} = ${EGGS_PER_TRAY} ${t("Eggs")}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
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
          bill_kind: billKind,
          rate_unit: billUnitKey(rateUnit),
          remarks: [partyAddress.trim(), partyContact.trim()].filter(Boolean).join(" · ") || null,
          pay_mode: "cash",
          invoice_kind: gstQuote ? "tax_invoice" : "receipt",
          ...(gstQuote
            ? {
                gst_rate_pct: gstQuote.ratePct,
                seller_gstin: gstQuote.sellerGstin,
                buyer_gstin: gstQuote.buyerGstin ?? null,
                hsn_sac: gstQuote.hsn ?? null,
                place_of_supply_state: gstQuote.placeOfSupply,
              }
            : { received_inr: total, balance_inr: 0 }),
        });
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
    customerName: invoice.customerName,
    items: invoice.items,
    gst: invoice.gst,
  });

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
            accessibilityLabel={t("Back to dashboard")}
            accessibilityRole="button"
            className="mb-4 self-start cursor-pointer"
            onPress={() => router.replace("/(tabs)/dashboard")}
            style={{ minHeight: 40, flexDirection: "row", alignItems: "center", paddingRight: 12 }}
          >
            <Ionicons color="#14532D" name="arrow-back" size={18} />
            <Text style={{ marginLeft: 7, color: "#14532D", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
              {t("Back to dashboard")}
            </Text>
          </Pressable>

          <ModuleHeader
            title="Bill Book"
            subtitle="Create eggs, litter, culls, or gunny bag bills, then share a watermarked PDF."
            tone="navy"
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

              {liveApi && farms.length ? (
                <View style={{ marginBottom: 16, gap: 12 }}>
                  <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                    {t("Bill history")}
                  </Text>
                  {farms.map((farm) => (
                    <View key={farm.id} style={{ gap: 8 }}>
                      <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{farm.name}</Text>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        {farm.sheds.map((shed) => {
                          const active = shed.id === selectedUnitId;
                          return (
                            <Pressable
                              key={shed.id}
                              onPress={() => setSelectedUnitId(shed.id)}
                              style={{
                                minHeight: 34,
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: active ? "#14532D" : colors.line,
                                backgroundColor: active ? "#DCFCE7" : colors.card,
                                paddingHorizontal: 12,
                                justifyContent: "center",
                              }}
                            >
                              <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{shed.name}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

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
                      return (
                        <Pressable
                          key={item.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => selectBillKind(item.id)}
                          style={{
                            minHeight: 36,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: active ? "#1D4ED8" : colors.line,
                            backgroundColor: active ? "#1D4ED8" : colors.cardSoft,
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

                  {liveApi && (accountName || accountShed) ? (
                    <View style={{ marginBottom: 14, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {[
                        {
                          title: t("Farm"),
                          lines: [accountName, accountShed, accountProprietor, accountAddress, accountPhone],
                        },
                        {
                          title: t("Account details"),
                          lines: [accountName, accountShed, accountAddress, accountPhone],
                        },
                        {
                          title: t("Stamp and sign"),
                          lines: [accountProprietor || accountName, t("Authorised signatory")],
                        },
                      ].map((box) => (
                        <View
                          key={box.title}
                          style={{
                            flexGrow: 1,
                            flexBasis: 180,
                            minHeight: 96,
                            borderWidth: 1.5,
                            borderColor: "#14532D",
                            borderRadius: 12,
                            backgroundColor: colors.card,
                            padding: 10,
                            gap: 2,
                          }}
                        >
                          <Text style={{ color: "#14532D", fontFamily: "Poppins_700Bold", fontSize: 10, textTransform: "uppercase" }}>
                            {box.title}
                          </Text>
                          {box.lines.filter(Boolean).map((line, index) => (
                            <Text key={`${box.title}-${index}`} style={{ color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                              {line}
                            </Text>
                          ))}
                        </View>
                      ))}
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
                    {accountName && accountShed ? `${accountName} · ${accountShed}` : t("Saved invoices")}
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
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
