/**
 * Alphabet du jeu : des lettres pliées dans un tube, en segments droits et à angles vifs, sans une seule courbe.
 * Réservé au nom du jeu et aux grands titres ; le texte courant reste en caractères ordinaires.
 */
import { melanger, transparent } from "./couleurs.ts";

/** Chaque lettre : largeur, puis lignes brisées sur une grille haute de 6. */
const LETTRES: Readonly<Record<string, readonly [number, string]>> = {
  A: [4, "0,6 2,0 4,6"],
  C: [3.7, "3.7,0.9 2.8,0 0.9,0 0,0.9 0,5.1 0.9,6 2.8,6 3.7,5.1"],
  D: [3.8, "0,0 2.4,0 3.8,1.4 3.8,4.6 2.4,6 0,6 0,0"],
  E: [3.1, "3.1,0 0,0 0,6 3.1,6|0,3 2.5,3"],
  F: [3.1, "3.1,0 0,0 0,6|0,3 2.5,3"],
  G: [3.9, "3.9,1 2.9,0 1,0 0,1 0,5 1,6 2.9,6 3.9,5 3.9,3.2 2.2,3.2"],
  I: [0, "0,0 0,6"],
  L: [2.9, "0,0 0,6 2.9,6"],
  M: [4.8, "0,6 0,0 2.4,3.4 4.8,0 4.8,6"],
  N: [3.8, "0,6 0,0 3.8,6 3.8,0"],
  O: [3.8, "1,0 2.8,0 3.8,1 3.8,5 2.8,6 1,6 0,5 0,1 1,0"],
  P: [3.6, "0,6 0,0 2.6,0 3.6,1 3.6,2.4 2.6,3.4 0,3.4"],
  Q: [3.8, "1,0 2.8,0 3.8,1 3.8,5 2.8,6 1,6 0,5 0,1 1,0|2.4,4.4 4,6.3"],
  R: [3.7, "0,6 0,0 2.7,0 3.7,1 3.7,2.3 2.7,3.3 0,3.3|1.7,3.3 3.7,6"],
  S: [3.5, "3.5,0.9 2.6,0 0.9,0 0,0.9 0,2.1 0.9,3 2.6,3 3.5,3.9 3.5,5.1 2.6,6 0.9,6 0,5.1"],
  T: [3.8, "0,0 3.8,0|1.9,0 1.9,6"],
  U: [3.8, "0,0 0,5 1,6 2.8,6 3.8,5 3.8,0"],
  V: [4, "0,0 2,6 4,0"],
  X: [3.8, "0,0 3.8,6|3.8,0 0,6"],
  " ": [1.6, ""],
};
const ACCENTS: Readonly<Record<string, readonly [string, string]>> = {
  É: ["E", "1,-0.9 2.2,-2"], È: ["E", "0.9,-2 2.1,-0.9"], Ê: ["E", "0.6,-0.9 1.6,-1.9 2.6,-0.9"],
};
const INTERLETTRE = 1.5;

export interface OptionsLettrage {
  readonly hauteur: number;
  readonly couleur: string;
  /** Tube éteint : seul le verre se voit. */
  readonly eteint?: boolean;
  readonly classe?: string;
}

/** Chemin SVG d'un mot, coin haut gauche en (x0, y0). */
export function chemin(mot: string, x0 = 0, y0 = 0): { readonly d: string; readonly largeur: number; readonly haut: number } {
  let x = x0;
  let haut = 0;
  const traits: string[] = [];
  const poser = (lignes: string): void => {
    for (const ligne of lignes.split("|")) {
      if (!ligne) continue;
      traits.push(`M${ligne.split(" ").map((p) => { const [a, b] = p.split(",").map(Number); return `${round(a! + x)} ${round(b! + y0)}`; }).join("L")}`);
    }
  };
  for (const signe of mot.toUpperCase()) {
    const [base, accent] = ACCENTS[signe] ?? [signe, ""];
    const lettre = LETTRES[base];
    if (!lettre) continue;
    poser(lettre[1]);
    if (accent) { poser(accent); haut = 2.2; }
    x += lettre[0] + INTERLETTRE;
  }
  return { d: traits.join(""), largeur: x - INTERLETTRE - x0, haut };
}

/** Un chemin, en tube allumé ou éteint : halo, verre, cœur. */
export function tube(d: string, couleur: string, eteint = false): string {
  const couche = (epaisseur: number, teinte: string): string => `<path d="${d}" stroke="${teinte}" stroke-width="${epaisseur}"/>`;
  const halo = eteint ? ""
    : `<g stroke-linejoin="round" stroke-linecap="round">${HALO.map(([l, a]) => couche(l, transparent(couleur, a))).join("")}</g>`;
  const verre = eteint ? melanger(couleur, "#0B0E1A", 0.74) : couleur;
  const coeur = eteint ? melanger(couleur, "#0B0E1A", 0.58) : melanger(couleur, "#ffffff", 0.75);
  return `${halo}${couche(0.56, verre)}${couche(0.2, coeur)}`;
}

/** Rend le balisage SVG d'un mot. Le texte reste lisible par un lecteur d'écran. */
export function lettrage(mot: string, o: OptionsLettrage): string {
  const { d, largeur: corps, haut } = chemin(mot);
  const marge = 2;
  const largeur = corps + 2 * marge;
  const total = 6 + haut + 2 * marge;
  const echelle = o.hauteur / 6;
  return `<svg class="lettrage ${o.classe ?? ""}" role="img" aria-label="${mot}" width="${round(largeur * echelle)}" height="${round(total * echelle)}"`
    + ` viewBox="${-marge} ${-marge - haut} ${round(largeur)} ${total}" style="margin:${round(-marge * echelle)}px" fill="none" stroke-miterlimit="6">`
    + `${tube(d, o.couleur, o.eteint)}</svg>`;
}

const HALO: readonly (readonly [number, number])[] = Array.from({ length: 9 }, (_, i) => {
  const u = i / 8;
  return [0.8 + 3.1 * u ** 1.2, 0.015 + 0.075 * (1 - u) ** 1.6] as const;
});
const round = (n: number): number => Math.round(n * 100) / 100;
