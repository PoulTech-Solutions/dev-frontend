import { create } from "zustand";
import { fetchRawMaterialRates, updateRawMaterialRate, type RawMaterialRateItem } from "../services/marketService";
import { RAW_MATERIALS, type RawMaterial } from "../utils/rawMaterials";

type RawMaterialRateState = {
  items: RawMaterial[];
  load: () => Promise<void>;
  updateRate: (id: string, price: number) => Promise<void>;
};

function priceFromServer(item: RawMaterialRateItem | undefined, fallback: number): number {
  if (!item) return fallback;
  const price = Number(item.price);
  return Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : fallback;
}

function mergeServer(items: RawMaterialRateItem[]): RawMaterial[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return RAW_MATERIALS.map((local) => {
    const remote = byId.get(local.id);
    const group = remote?.group;
    return {
      ...local,
      name: remote?.name || local.name,
      group: group === "energy" || group === "fiber" || group === "protein" ? group : local.group,
      price: priceFromServer(remote, local.price),
    };
  });
}

/** Shared ₹/kg rates. Sample catalog prices show until the server list loads. */
export const useRawMaterialRateStore = create<RawMaterialRateState>((set, get) => ({
  items: RAW_MATERIALS.map((item) => ({ ...item })),
  load: async () => {
    const data = await fetchRawMaterialRates();
    set({ items: mergeServer(data.items) });
  },
  updateRate: async (id, price) => {
    if (!Number.isFinite(price) || price < 0) return;
    const rounded = Math.round(price * 100) / 100;
    const previous = get().items.find((item) => item.id === id)?.price;
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? { ...item, price: rounded } : item)),
    }));
    try {
      const saved = await updateRawMaterialRate(id, rounded);
      const next = priceFromServer(saved, rounded);
      set((state) => ({
        items: state.items.map((item) => (item.id === id ? { ...item, price: next } : item)),
      }));
    } catch (error) {
      if (previous != null) {
        set((state) => ({
          items: state.items.map((item) => (item.id === id ? { ...item, price: previous } : item)),
        }));
      }
      throw error;
    }
  },
}));
