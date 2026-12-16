import { Alert, Platform } from "react-native";

type ConfirmOpts = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
};

/** Neutral confirm (purchase, apply, etc.) — web + native. */
export function confirmAction(opts: ConfirmOpts): Promise<boolean> {
  const confirmLabel = opts.confirmLabel ?? "OK";
  const cancelLabel = opts.cancelLabel ?? "Cancel";

  if (Platform.OS === "web") {
    return Promise.resolve(window.confirm(`${opts.title}\n\n${opts.message}`));
  }

  return new Promise((resolve) => {
    Alert.alert(opts.title, opts.message, [
      { text: cancelLabel, style: "cancel", onPress: () => resolve(false) },
      { text: confirmLabel, onPress: () => resolve(true) },
    ]);
  });
}

/** Works on web (window.confirm) and native (Alert). Never deletes in one tap without user OK. */
export function confirmDestructive(opts: ConfirmOpts): Promise<boolean> {
  const confirmLabel = opts.confirmLabel ?? "Remove";
  const cancelLabel = opts.cancelLabel ?? "Cancel";
  const body = `${opts.title}\n\n${opts.message}`;

  if (Platform.OS === "web") {
    return Promise.resolve(window.confirm(`${body}\n\nPress OK to ${confirmLabel.toLowerCase()}, or Cancel to go back.`));
  }

  return new Promise((resolve) => {
    Alert.alert(opts.title, opts.message, [
      { text: cancelLabel, style: "cancel", onPress: () => resolve(false) },
      { text: confirmLabel, style: "destructive", onPress: () => resolve(true) },
    ]);
  });
}

export type PurgeShedExportChoice = "cancel" | "pdf" | "delete";

type PurgeShedExportOpts = ConfirmOpts & {
  pdfLabel?: string;
  deleteLabel?: string;
};

/** Offer full flock-book PDF before permanent shed purge (user may skip export). */
export function confirmPurgeShedExportOffer(opts: PurgeShedExportOpts): Promise<PurgeShedExportChoice> {
  const pdfLabel = opts.pdfLabel ?? "Download PDF";
  const deleteLabel = opts.deleteLabel ?? "Delete forever";
  const body = `${opts.title}\n\n${opts.message}`;

  if (Platform.OS === "web") {
    const download = window.confirm(
      `${body}\n\nClick OK to ${pdfLabel}.\nClick Cancel if you want to ${deleteLabel.toLowerCase()} instead.`,
    );
    if (download) return Promise.resolve("pdf");
    const del = window.confirm(`${body}\n\nClick OK to ${deleteLabel}. Click Cancel to abort.`);
    if (del) return Promise.resolve("delete");
    return Promise.resolve("cancel");
  }

  return new Promise((resolve) => {
    Alert.alert(opts.title, opts.message, [
      { text: opts.cancelLabel ?? "Cancel", style: "cancel", onPress: () => resolve("cancel") },
      { text: pdfLabel, onPress: () => resolve("pdf") },
      { text: deleteLabel, style: "destructive", onPress: () => resolve("delete") },
    ]);
  });
}

/** Two-step confirm before hard delete (cannot be undone). */
export async function confirmPermanentDelete(opts: ConfirmOpts): Promise<boolean> {
  const first = await confirmDestructive({
    ...opts,
    title: opts.title || "Delete permanently?",
    confirmLabel: opts.confirmLabel ?? "Continue",
  });
  if (!first) return false;

  const finalTitle = "Final confirmation";
  const finalMessage =
    "This permanently erases the farm unit, daily records, and billing for this unit. You cannot restore it.";

  if (Platform.OS === "web") {
    return window.confirm(`${finalTitle}\n\n${finalMessage}\n\nPress OK only if you are sure.`);
  }

  return new Promise((resolve) => {
    Alert.alert(finalTitle, finalMessage, [
      { text: opts.cancelLabel ?? "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: opts.confirmLabel ?? "Delete forever", style: "destructive", onPress: () => resolve(true) },
    ]);
  });
}