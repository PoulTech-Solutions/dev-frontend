import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

export async function saveMitraUnitCsv(blob: Blob, filename: string) {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    return;
  }
  const text = await new Response(blob).text();
  const directory = FileSystem.documentDirectory;
  if (!directory) throw new Error("File storage is unavailable on this device.");
  const path = `${directory}${filename}`;
  await FileSystem.writeAsStringAsync(path, text, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(path, {
      mimeType: "text/csv",
      UTI: "public.comma-separated-values-text",
    });
  }
}