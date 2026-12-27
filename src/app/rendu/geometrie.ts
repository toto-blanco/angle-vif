/** Mise en place du plateau dans l'écran, en pixels CSS. Une case est toujours carrée et entière. */
import { COLONNES, RANGEES, RAYON, SOL } from "../../constantes.ts";
import type { Point } from "../../contrat.d.ts";

export interface Geometrie {
  readonly largeur: number;
  readonly hauteur: number;
  readonly cellule: number;
  /** Coin haut gauche de la case (0, 0). */
  readonly gauche: number;
  readonly haut: number;
  /** Trait du sol, sous le centre des billes. */
  readonly sol: number;
  /** Rangées réservées au-dessus du plateau : 1 sans fin, pour la rangée suivante. */
  readonly rangeesHautes: 0 | 1;
}

/** Hauteurs minimales de la ligne d'informations et de la bande de tir. */
const ENTETE_MIN = 54;
const BANDE_MIN = 78;
const MARGE_COTE = 5;

export function calculerGeometrie(largeur: number, hauteur: number, sansFin: boolean): Geometrie {
  const rangeesHautes = sansFin ? 1 : 0;
  const cases = RANGEES + rangeesHautes + RAYON;
  const cellule = Math.floor(Math.min(
    (largeur - 2 * MARGE_COTE) / COLONNES,
    (hauteur - ENTETE_MIN - BANDE_MIN) / cases,
  ));
  const reste = Math.max(0, hauteur - ENTETE_MIN - BANDE_MIN - cases * cellule);
  // Le surplus de hauteur va surtout sous le sol : la main s'y repose et le rapporteur y respire.
  const entete = Math.round(ENTETE_MIN + Math.min(48, reste * 0.34));
  const haut = entete + rangeesHautes * cellule;
  return {
    largeur, hauteur, cellule, rangeesHautes, haut,
    gauche: Math.round((largeur - COLONNES * cellule) / 2),
    sol: haut + (SOL + RAYON) * cellule,
  };
}

export const versX = (g: Geometrie, x: number): number => g.gauche + x * g.cellule;
export const versY = (g: Geometrie, y: number): number => g.haut + y * g.cellule;
export const versPlateau = (g: Geometrie, x: number, y: number): Point =>
  ({ x: (x - g.gauche) / g.cellule, y: (y - g.haut) / g.cellule });
