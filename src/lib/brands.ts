export const BRANDS = ["Wrap'n Bowl", "Eugreeka!", "LEB+NOM", "Eugreeka! | LEB+NOM"] as const;
export type BrandName = typeof BRANDS[number];

export function canonicalBrand(label: string): BrandName | undefined {
  const key = label.toLowerCase().replace(/[\s'’!+|]/g, "");
  switch(key) {
    case "wrapnbowl": case "wrapnbowlco": case "wranbowlco":
    case "costco": case "clingfilm": case "generic": case "test": return BRANDS[0];
    case "eugreeka": return BRANDS[1];
    case "lebnom": return BRANDS[2];
    case "lebnomeugreeka": case "eugreekalebnom": return BRANDS[3];
  }
}
