/** Fabrique d'états pour les tests du moteur. */
import type { Cote, EtatPartie, Forme, Piece } from "../../src/contrat.d.ts";
import { choisir, entier, type Hasard } from "../../src/moteur/hasard.ts";
import { moteur } from "../../src/moteur/index.ts";
import { creerInfini } from "../../src/moteur/partie.ts";

export interface Options { billes?: number; tirs?: number; tirX?: number; infini?: boolean }

export function etatAvec(pieces: readonly Piece[], o: Options = {}): EtatPartie {
  return {
    mode: o.infini ? "infini" : "campagne", tableau: o.infini ? null : "c0.1.1", billes: o.billes ?? 12,
    tirsRestants: o.infini ? null : (o.tirs ?? 5), tirsJoues: 0, tirX: o.tirX ?? 3.5, pieces,
    compteurs: { degats: 0, pvSoignes: 0, coupsSurBlindage: 0 }, infini: o.infini ? creerInfini(7).infini : null,
    issue: { etat: "en-cours" },
  };
}

export const etatDe = (grille: string, o: Options = {}): EtatPartie => etatAvec(moteur.lireGrille(grille), o);

/** Pièce occupant une case, ou undefined. */
export const enCase = (pieces: readonly Piece[], colonne: number, rangee: number): Piece | undefined =>
  pieces.find((p) => p.colonne === colonne && p.rangee === rangee);

const FORMES: readonly Forme[] = ["carre", "carre", "hg", "hd", "bd", "bg"];

/** Plateau quelconque : toutes les pièces, rangées 0 à 8, sans souci d'équilibre. */
export function etatAuHasard(hasard: Hasard, densite: number, pvMaximum: number, infini = false): EtatPartie {
  const pieces: Piece[] = [];
  const libres: { colonne: number; rangee: number }[] = [];
  for (let rangee = 0; rangee <= 8; rangee++) {
    for (let colonne = 0; colonne < 7; colonne++) {
      if (hasard() >= densite) { libres.push({ colonne, rangee }); continue; }
      const id = 1000 + rangee * 7 + colonne;
      const pvMax = entier(hasard, 1, pvMaximum), pv = entier(hasard, 1, pvMax);
      const base = { id, colonne, rangee }, forme = choisir(hasard, FORMES), cote = entier(hasard, 0, 3) as Cote;
      const tirage = hasard();
      if (tirage < 0.35) pieces.push({ ...base, type: "simple", pv, pvMax, forme });
      else if (tirage < 0.55) pieces.push({ ...base, type: "mur", forme });
      else if (tirage < 0.7) pieces.push({ ...base, type: "blindee", pv, pvMax, forme: "carre", face: cote });
      else if (tirage < 0.85) pieces.push({ ...base, type: "soigneuse", pv, pvMax, forme });
      else pieces.push({ ...base, type: "marcheuse", pv, pvMax, forme, cap: cote });
    }
  }
  for (const paire of [0, 1] as const) {
    if (hasard() < 0.5 || libres.length < 2) continue;
    for (let i = 0; i < 2; i++) {
      const [place] = libres.splice(Math.floor(hasard() * libres.length), 1);
      pieces.push({ type: "portail", id: 2000 + 2 * paire + i, ...place!, paire });
    }
  }
  if (!pieces.some((p) => "pv" in p) && libres.length > 0) {
    pieces.push({ type: "simple", id: 3000, ...libres[0]!, pv: 5, pvMax: 5, forme: "carre" });
  }
  pieces.sort((a, b) => a.rangee - b.rangee || a.colonne - b.colonne);
  return etatAvec(pieces, { billes: entier(hasard, 12, 20), tirX: 0.14 + hasard() * 6.72, infini });
}
