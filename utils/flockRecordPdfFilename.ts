/** Safe download name: `farm-name_shed-name.pdf` */
export function flockRecordPdfFilename(farmName: string, shedName: string): string {
  const slug = (value: string, fallback: string) => {
    const cleaned = value
      .trim()
      .replace(/[/\\?%*:|"<>]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[-_]+|[-_]+$/g, "")
      .slice(0, 56);
    return cleaned || fallback;
  };
  return `${slug(farmName, "farm")}_${slug(shedName, "shed")}.pdf`;
}

export type FlockRecordPdfNames = {
  farmName: string;
  shedName: string;
  dialogTitle?: string;
};