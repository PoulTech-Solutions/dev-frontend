import { Asset } from "expo-asset";
import * as FileSystem from "expo-file-system/legacy";

/** Poultech banner (logo + services) shown at the foot of every invoice, as a data URI. */
export async function loadInvoiceFooterImage(): Promise<string> {
  const [asset] = await Asset.loadAsync(require("../assets/images/invoice-footer.jpg"));
  if (!asset.localUri) throw new Error("The Poultech logo could not be loaded.");

  const base64 = await FileSystem.readAsStringAsync(asset.localUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return `data:image/jpeg;base64,${base64}`;
}
