/** Plan feature flags → readable labels (mitra_purchased is a gate, not “you bought this”). */
export function planFeatureLabel(key: string, value?: unknown): string {
  if (typeof value === "string" && value.trim()) return value;
  const map: Record<string, string> = {
    mitra_purchased: "Farm Mitra access",
    priority_support: "Priority support",
  };
  return map[key] ?? key.replace(/_/g, " ");
}

export function planFeatureLines(features: Record<string, unknown> | null | undefined, limit = 5): string[] {
  if (!features) return [];
  return Object.entries(features)
    .filter(([, value]) => value === true || typeof value === "string")
    .map(([key, value]) => planFeatureLabel(key, value))
    .slice(0, limit);
}
