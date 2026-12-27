/**
 * Représentation interne du plateau : une case = quatre entiers, dans un seul tampon facile à copier.
 * Sert au calcul ; les états publics (Piece[]) sont convertis à l'entrée et à la sortie.
 */
import { COLONNES, RANGEES } from "../constantes.ts";
import type { Cote, Forme, Piece } from "../contrat.d.ts";

/** Une rangée de plus que le plateau : la ligne franchie à une défaite sans fin. */
export const NB_CASES = COLONNES * (RANGEES + 1);

export const VIDE = 0;
export const MUR = 1;
export const PORTAIL = 2;
export const BONUS = 3;
/** À partir de ce type, la case contient une brique. */
export const SIMPLE = 4;
export const BLINDEE = 5;
export const SOIGNEUSE = 6;
export const MARCHEUSE = 7;

export const FORMES: readonly Forme[] = ["carre", "hg", "hd", "bd", "bg"];

export interface Plateau {
  readonly brut: Int32Array;
  /** type + 8 × forme + 64 × orientation (face protégée, cap ou numéro de paire). 0 = case vide. */
  readonly code: Int32Array;
  readonly pv: Int32Array;
  readonly pvMax: Int32Array;
  readonly id: Int32Array;
}

export const typeDe = (code: number): number => code & 7;
export const formeDe = (code: number): number => (code >> 3) & 7;
export const orientationDe = (code: number): number => code >> 6;
export const coder = (type: number, forme: number, orientation: number): number => type | (forme << 3) | (orientation << 6);

export function creerPlateau(): Plateau {
  const brut = new Int32Array(4 * NB_CASES);
  const partie = (i: number): Int32Array => brut.subarray(i * NB_CASES, (i + 1) * NB_CASES);
  return { brut, code: partie(0), pv: partie(1), pvMax: partie(2), id: partie(3) };
}

export function copierPlateau(source: Plateau, cible: Plateau): void {
  cible.brut.set(source.brut);
}

export function poserPiece(p: Plateau, piece: Piece): void {
  const k = piece.rangee * COLONNES + piece.colonne;
  if (!(piece.colonne >= 0 && piece.colonne < COLONNES && k >= 0 && k < NB_CASES)) {
    throw new Error(`Pièce ${piece.id} hors du plateau`);
  }
  if (p.code[k] !== VIDE) throw new Error(`Deux pièces en colonne ${piece.colonne}, rangée ${piece.rangee}`);
  p.id[k] = piece.id;
  if (piece.type === "portail") {
    p.code[k] = coder(PORTAIL, 0, piece.paire);
    return;
  }
  if (piece.type === "bonus") {
    p.code[k] = coder(BONUS, 0, 0);
    return;
  }
  const forme = FORMES.indexOf(piece.forme);
  if (piece.type === "mur") {
    p.code[k] = coder(MUR, forme, 0);
    return;
  }
  p.pv[k] = piece.pv;
  p.pvMax[k] = piece.pvMax;
  if (piece.type === "simple") p.code[k] = coder(SIMPLE, forme, 0);
  else if (piece.type === "blindee") p.code[k] = coder(BLINDEE, forme, piece.face);
  else if (piece.type === "soigneuse") p.code[k] = coder(SOIGNEUSE, forme, 0);
  else p.code[k] = coder(MARCHEUSE, forme, piece.cap);
}

export function chargerPieces(p: Plateau, pieces: readonly Piece[]): void {
  p.brut.fill(0);
  for (const piece of pieces) poserPiece(p, piece);
}

/** Pièces triées par rangée puis colonne. */
export function extrairePieces(p: Plateau): Piece[] {
  const pieces: Piece[] = [];
  for (let k = 0; k < NB_CASES; k++) {
    const code = p.code[k]!;
    if (code === VIDE) continue;
    const colonne = k % COLONNES, rangee = (k - colonne) / COLONNES;
    const id = p.id[k]!, forme = FORMES[formeDe(code)]!, orientation = orientationDe(code) as Cote;
    const pv = p.pv[k]!, pvMax = p.pvMax[k]!;
    switch (typeDe(code)) {
      case MUR: pieces.push({ type: "mur", id, colonne, rangee, forme }); break;
      case PORTAIL: pieces.push({ type: "portail", id, colonne, rangee, paire: orientation === 0 ? 0 : 1 }); break;
      case BONUS: pieces.push({ type: "bonus", id, colonne, rangee }); break;
      case SIMPLE: pieces.push({ type: "simple", id, colonne, rangee, pv, pvMax, forme }); break;
      case BLINDEE: pieces.push({ type: "blindee", id, colonne, rangee, pv, pvMax, forme: "carre", face: orientation }); break;
      case SOIGNEUSE: pieces.push({ type: "soigneuse", id, colonne, rangee, pv, pvMax, forme }); break;
      default: pieces.push({ type: "marcheuse", id, colonne, rangee, pv, pvMax, forme, cap: orientation });
    }
  }
  return pieces;
}
