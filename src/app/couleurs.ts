/** Palette du jeu. La couleur d'une pièce dit son rôle ; celle d'un monde habille le cadre, le lanceur et les menus. */
import type { Mode, Monde, TypePiece } from "../contrat.d.ts";

export const FOND = "#0B0E1A";
export const PANNEAU = "#0E1222";
export const DANGER = "#FF3B4E";
export const TEXTE = "#E9EDFF";

export const COULEUR_PIECE: Readonly<Record<TypePiece, string>> = {
  simple: "#4F7BFF",
  mur: "#3A4157",
  portail: "#A78BFA",
  blindee: "#22D3EE",
  soigneuse: "#3DF07A",
  marcheuse: "#FF8A1F",
  /** Clair comme les billes : c'en est une de plus. */
  bonus: "#EAF0FF",
};

/** Jamais une couleur de brique du monde concerné : le cadre et les pièces ne doivent pas se confondre. */
export const ACCENT_MONDE: Readonly<Record<Monde, string>> = {
  1: "#FFD84A",
  2: "#FF7AD9",
  3: "#3FE9C4",
  4: "#C4F23C",
  5: "#D27BFF",
  6: "#FFE6C7",
};
export const ACCENT_INFINI = "#BFD4FF";
/** Vert libre dans ce mode : il n'a pas de soigneuse. */
export const ACCENT_AVALANCHE = "#9DFF5C";

export function accentDe(mode: Mode, monde: Monde | null): string {
  if (mode === "avalanche") return ACCENT_AVALANCHE;
  return mode === "infini" || monde === null ? ACCENT_INFINI : ACCENT_MONDE[monde];
}

function composantes(hexa: string): readonly [number, number, number] {
  const n = parseInt(hexa.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mélange deux couleurs hexadécimales ; part = proportion de la seconde. */
export function melanger(a: string, b: string, part: number): string {
  const [ra, va, ba] = composantes(a);
  const [rb, vb, bb] = composantes(b);
  const m = (x: number, y: number): number => Math.round(x + (y - x) * part);
  return `#${((1 << 24) | (m(ra, rb) << 16) | (m(va, vb) << 8) | m(ba, bb)).toString(16).slice(1)}`;
}

export function transparent(hexa: string, alpha: number): string {
  const [r, v, b] = composantes(hexa);
  return `rgba(${r},${v},${b},${alpha})`;
}
