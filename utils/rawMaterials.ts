/** Client feed raw-material catalog. `price` is the sample ₹/kg until the rate API responds. */

export type RawMaterialGroupId = "energy" | "fiber" | "protein";

export type RawMaterial = {
  id: string;
  name: string;
  group: RawMaterialGroupId;
  /** Sample ₹ per kg shown until staff publish a rate. */
  price: number;
  unit: "kg";
};

export const RAW_MATERIAL_GROUPS: { id: RawMaterialGroupId; title: string }[] = [
  { id: "energy", title: "Energy" },
  { id: "fiber", title: "Fiber" },
  { id: "protein", title: "Protein sources" },
];

export const RAW_MATERIALS: RawMaterial[] = [
  { id: "maize", name: "Maize", group: "energy", price: 24, unit: "kg" },
  { id: "bajara", name: "Bajara", group: "energy", price: 22, unit: "kg" },
  { id: "jowari", name: "Jowari", group: "energy", price: 23, unit: "kg" },
  { id: "wheat", name: "Wheat", group: "energy", price: 26, unit: "kg" },
  { id: "broken-rice", name: "Broken Rice", group: "energy", price: 28, unit: "kg" },
  { id: "rice-polish", name: "Rice Polish", group: "energy", price: 16, unit: "kg" },
  { id: "dorb", name: "DORB", group: "fiber", price: 18, unit: "kg" },
  { id: "soya-doc", name: "Soya DOC", group: "protein", price: 48, unit: "kg" },
  { id: "full-fat-soya", name: "Full fat soya", group: "protein", price: 55, unit: "kg" },
  { id: "rapeseed-doc", name: "Rapeseed DOC", group: "protein", price: 42, unit: "kg" },
  { id: "mustard-doc", name: "Mustard DOC", group: "protein", price: 40, unit: "kg" },
  { id: "gne", name: "GNE", group: "protein", price: 36, unit: "kg" },
  { id: "ddgs", name: "DDGS", group: "protein", price: 22, unit: "kg" },
  { id: "sunflower-doc", name: "Sunflower DOC", group: "protein", price: 30, unit: "kg" },
  { id: "gnc", name: "GNC", group: "protein", price: 34, unit: "kg" },
  { id: "cotton-seed-meal", name: "Cotton seed meal", group: "protein", price: 32, unit: "kg" },
  { id: "fish-meal", name: "Fish meal", group: "protein", price: 85, unit: "kg" },
  { id: "mgm", name: "MGM", group: "protein", price: 38, unit: "kg" },
  { id: "rgm", name: "RGM", group: "protein", price: 28, unit: "kg" },
  { id: "guar-korma", name: "Guar korma", group: "protein", price: 33, unit: "kg" },
  { id: "soya-hi-pro", name: "Soya (Hi Pro)", group: "protein", price: 52, unit: "kg" },
  { id: "mbm", name: "MBM", group: "protein", price: 45, unit: "kg" },
];
