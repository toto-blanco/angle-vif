/** Tous les textes composés. Espaces insécables à la française ; jamais de vocabulaire de combat (CA-19). */
import type { Brique, CauseDefaite, Compteurs, Cran, IdTableau, Monde, Nouveaute } from "../contrat.d.ts";
import { estEpreuve, mondeDe, reperes } from "./partie/progression.ts";

/** Insécable, et fine insécable devant ; : ! ? */
export const NB = "\u00A0";
export const FINE = "\u202F";

export const accorder = (n: number, singulier: string, pluriel = `${singulier}s`): string => `${n}${NB}${n > 1 ? pluriel : singulier}`;

export const NOM_MONDE: Readonly<Record<Monde, string>> = { 1: "Arêtes", 2: "Parois", 3: "Passages", 4: "Volte", 5: "Sève", 6: "Dérive" };
export const PHRASE_MONDE: Readonly<Record<Monde, string>> = {
  1: "Des triangles qui dévient les billes, et des tirs comptés.",
  2: "Des murs qu’on ne casse pas, mais qui renvoient.",
  3: "Des portails\u202F: entrer ici, ressortir là.",
  4: "Des briques protégées d’un côté, qui tournent après chaque tir.",
  5: "Des briques qui rendent des PV à leurs voisines.",
  6: "Des briques qui avancent. Aucune ne doit atteindre la ligne.",
};
export const NOM_CRAN: Readonly<Record<Cran, string>> = { 0: "Départ", 1: `Cran${NB}1`, 2: `Cran${NB}2` };
export const PHRASE_CRAN: Readonly<Record<Cran, string>> = {
  0: "", 1: "L’aperçu s’arrête au premier contact.", 2: "Aperçu court, et un tir de moins.",
};

export function nomTableau(id: IdTableau): string {
  const ici = reperes(id);
  if (!ici) return "Défi du jour";
  return `${NOM_MONDE[mondeDe(id)]}${NB}${estEpreuve(ici.numero) ? "Épreuve" : ici.numero}`;
}

/**
 * Cran d'un tableau de campagne, à dire partout où l'on nomme le tableau : les six mondes portent le même nom à chaque cran.
 * Chaîne vide pour un défi, et au départ tant qu'aucun autre cran n'est ouvert.
 */
export function nomCran(id: IdTableau, plusieurs: boolean): string {
  const ici = reperes(id);
  return ici && (ici.cran > 0 || plusieurs) ? NOM_CRAN[ici.cran] : "";
}
/** « Cran 1, Arêtes 3 ». */
export const nomComplet = (id: IdTableau, plusieurs: boolean): string => [nomCran(id, plusieurs), nomTableau(id)].filter(Boolean).join(", ");

const NOM_BRIQUE: Readonly<Record<Brique["type"], string>> = { simple: "brique", blindee: "blindée", soigneuse: "soigneuse", marcheuse: "marcheuse" };

/** Titre et suite de la phrase : « Tirs épuisés : il restait 2 briques, 14 PV ». */
export function texteCause(cause: CauseDefaite): readonly [string, string] {
  if (cause.type === "tirs-epuises") {
    return [`Tirs épuisés${FINE}:`, `il restait ${accorder(cause.briques.length, "brique")}, ${cause.pvRestants}${NB}PV.`];
  }
  const premiere = cause.briques[0]!;
  const autres = cause.briques.length - 1;
  const suite = autres > 0 ? `, et ${accorder(autres, "autre")}` : "";
  return [`Ligne atteinte${FINE}:`, `${NOM_BRIQUE[premiere.type]}, colonne${NB}${premiere.colonne + 1}${suite}.`];
}

/** Compteurs non nuls seulement ; chaîne vide s'il n'y a rien à dire. */
export function texteCompteurs(c: Compteurs): string {
  const morceaux = [
    c.pvSoignes > 0 ? `${c.pvSoignes}${NB}PV soignés` : "",
    c.coupsSurBlindage > 0 ? `${accorder(c.coupsSurBlindage, "coup")} sur blindage` : "",
  ].filter(Boolean);
  if (morceaux.length === 0) return "";
  return `${morceaux.join(", ")}.`;
}

export const NOM_PIECE: Readonly<Record<Nouveaute, string>> = {
  triangle: "Triangle", mur: "Mur", portail: "Portail", blindee: "Blindée", soigneuse: "Soigneuse", marcheuse: "Marcheuse",
};
export const PHRASE_PIECE: Readonly<Record<Nouveaute, string>> = {
  triangle: "Une brique en demi-case, dont le grand côté dévie les billes.",
  mur: "Il ne casse pas et ne compte pas\u202F: sers-t’en pour rebondir.",
  portail: "La bille entre dans l’un et sort de l’autre, sans changer de direction.",
  blindee: "Sa face épaisse ignore les coups, puis tourne d’un quart de tour après chaque tir. Le pointillé montre la suivante.",
  soigneuse: "Après chaque tir, elle rend 3\u00A0PV aux briques qui la touchent. Casse-la d’abord.",
  marcheuse: "Après chaque tir, elle avance d’une case. Bloquée, elle se retourne. Sur la ligne du bas, c’est perdu.",
};

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
export const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"] as const;

/** « dimanche 27 décembre » depuis « 2026-12-27 ». */
export function dateEnClair(date: string): string {
  const [a, m, j] = date.split("-").map(Number) as [number, number, number];
  const jour = new Date(a, m - 1, j).getDay();
  return `${JOURS[jour]} ${j === 1 ? "1er" : j}${NB}${MOIS[m - 1]}`;
}

/** Nombre décimal arrondi à la demi-unité, virgule française. */
export function demi(n: number): string {
  const arrondi = Math.round(n * 2) / 2;
  return Number.isInteger(arrondi) ? String(arrondi) : `${Math.floor(arrondi)},5`;
}
