import type { AuthUser } from "../store/useAuthStore";

export type OwnerPaymentFields = {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  upi: string;
};

export function paymentFieldsFromUser(user: AuthUser | null | undefined): OwnerPaymentFields {
  return {
    accountHolder: user?.paymentAccountHolder?.trim() ?? "",
    bankName: user?.paymentBankName?.trim() ?? "",
    accountNumber: user?.paymentAccountNumber?.trim() ?? "",
    ifsc: user?.paymentIfsc?.trim() ?? "",
    upi: user?.paymentUpiId?.trim() ?? "",
  };
}

export function paymentDetailsComplete(user: AuthUser | null | undefined): boolean {
  if (user?.paymentDetailsComplete === true) return true;
  const fields = paymentFieldsFromUser(user);
  if (!fields.accountHolder) return false;
  if (fields.upi) return true;
  return Boolean(fields.bankName && fields.accountNumber && fields.ifsc);
}