/** Display format: DD/MM/YYYY. Storage and API: YYYY-MM-DD. */

/**
 * YYYY-MM-DD for the device's local calendar day. `toISOString().slice(0, 10)` gives
 * the UTC day instead: in India local midnight is still the previous day in UTC.
 */
export function localIsoDate(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function digitsOnlyDate(value: string): string {
  return value.replace(/\D/g, "").slice(0, 8);
}

/** Mask typed digits as `20` → `20/` → `20/11/` → `20/11/2026`. */
export function formatDateTyping(raw: string): string {
  const digits = digitsOnlyDate(raw);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
}

export function isoToSlashDate(iso: string): string {
  const trimmed = iso.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
  return formatDateTyping(trimmed);
}

export function slashDateToIso(display: string): string | null {
  const digits = digitsOnlyDate(display);
  if (digits.length !== 8) return null;
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 8);
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(`${year}-${month}-${day}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getFullYear() !== y || date.getMonth() + 1 !== m || date.getDate() !== d) return null;
  return `${year}-${month}-${day}`;
}

export function isCompleteSlashDate(display: string): boolean {
  return slashDateToIso(display) != null;
}
