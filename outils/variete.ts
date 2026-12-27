/**
 * Ressemblance entre tableaux, telle qu'un joueur la voit : la silhouette seule, sans le type des pièces, et sans
 * distinguer un dessin de son miroir. Complète CA-10, qui compare les types à l'intérieur d'un monde.
 */
import { COLONNES, RANGEE_DEPART_MAX } from "../src/constantes.ts";
import type { Forme, Piece } from "../src/contrat.d.ts";

const CASES = COLONNES * (RANGEE_DEPART_MAX + 1);
const FORMES: readonly Forme[] = ["carre", "hg", "hd", "bd", "bg"];
/** Code de la forme vue dans un miroir : vide, carré, hg, hd, bd, bg, disque. */
const REFLET = [0, 1, 3, 2, 5, 4, 6];
const DISQUE = 6;

export interface Contour { readonly cases: Uint8Array; readonly miroir: Uint8Array }

export function contourDe(pieces: readonly Piece[]): Contour {
  const cases = new Uint8Array(CASES), miroir = new Uint8Array(CASES);
  for (const p of pieces) {
    const forme = p.type === "portail" || p.type === "bonus" ? DISQUE : 1 + FORMES.indexOf(p.forme), debut = p.rangee * COLONNES;
    cases[debut + p.colonne] = forme;
    miroir[debut + COLONNES - 1 - p.colonne] = REFLET[forme]!;
  }
  return { cases, miroir };
}

function ecart(a: Uint8Array, b: Uint8Array): number {
  let occupees = 0, differentes = 0;
  for (let k = 0; k < CASES; k++) {
    if (a[k] === 0 && b[k] === 0) continue;
    occupees++;
    if (a[k] !== b[k]) differentes++;
  }
  return occupees === 0 ? 0 : differentes / occupees;
}

/** Part des cases occupées par l'un ou l'autre dont la forme diffère ; la plus petite, miroir compris. */
export const differenceVisible = (a: Contour, b: Contour): number => Math.min(ecart(a.cases, b.cases), ecart(a.miroir, b.cases));

/** Différence exigée entre deux tableaux : 40 % dans un même cran, 30 % entre crans ; défis : 30 % entre eux et avec le cran 0. */
export function differenceExigee(a: string, b: string): number {
  const ga = a.slice(0, a.indexOf(".")), gb = b.slice(0, b.indexOf("."));
  if (ga === "d" || gb === "d") return ga === gb || ga === "c0" || gb === "c0" ? 0.3 : 0;
  return ga === gb ? 0.4 : 0.3;
}

export interface Repere { readonly id: string; readonly contour: Contour }
export interface PaireProche { readonly a: string; readonly b: string; readonly difference: number }

export function pairesTropProches(tableaux: readonly Repere[]): PaireProche[] {
  const paires: PaireProche[] = [];
  tableaux.forEach((a, i) => {
    for (let j = i + 1; j < tableaux.length; j++) {
      const b = tableaux[j]!, difference = differenceVisible(a.contour, b.contour);
      if (difference < differenceExigee(a.id, b.id)) paires.push({ a: a.id, b: b.id, difference });
    }
  });
  return paires;
}
