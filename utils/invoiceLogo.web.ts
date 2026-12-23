import { Asset } from "expo-asset";

/** Poultech banner (logo + services) shown at the foot of every invoice, as a data URI. */
export async function loadInvoiceFooterImage(): Promise<string> {
  const asset = Asset.fromModule(require("../assets/images/invoice-footer.jpg"));
  const response = await fetch(asset.uri);
  if (!response.ok) throw new Error("The Poultech logo could not be loaded.");

  const image = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("The Poultech logo could not be converted."));
    };
    reader.onerror = () => reject(new Error("The Poultech logo could not be read."));
    reader.readAsDataURL(image);
  });
}
