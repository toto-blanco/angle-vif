/** Table des 321 directions de tir : seul endroit du moteur où la trigonométrie est permise. */
import { ANGLE_VERTICAL, NB_ANGLES, SOL } from "../constantes.ts";
import type { IndiceAngle, Point } from "../contrat.d.ts";

/**
 * Arrondis à 1e-9 : cos et sin peuvent différer d'un bit d'un appareil à l'autre, la table non.
 * La moitié droite est recopiée en miroir, et la verticale est exacte.
 */
const arrondir = (v: number): number => Math.round(v * 1e9) / 1e9;

export const DX = new Float64Array(NB_ANGLES);
export const DY = new Float64Array(NB_ANGLES);
for (let i = 0; i < ANGLE_VERTICAL; i++) {
  const radians = ((10 + i / 2) * Math.PI) / 180;
  const c = arrondir(Math.cos(radians)), s = arrondir(Math.sin(radians));
  DX[i] = c;
  DY[i] = -s;
  DX[NB_ANGLES - 1 - i] = -c;
  DY[NB_ANGLES - 1 - i] = -s;
}
DX[ANGLE_VERTICAL] = 0;
DY[ANGLE_VERTICAL] = -1;

export function angleValide(angle: IndiceAngle): boolean {
  return Number.isInteger(angle) && angle >= 0 && angle < NB_ANGLES;
}

/** Direction de la table la plus proche du doigt = plus grand produit scalaire. null si le doigt est au sol ou dessous. */
export function angleVers(tirX: number, doigt: Point): IndiceAngle | null {
  if (!(doigt.y < SOL)) return null;
  const vx = doigt.x - tirX, vy = doigt.y - SOL;
  let meilleur = ANGLE_VERTICAL, produitMax = -vy;
  for (let i = 0; i < NB_ANGLES; i++) {
    const produit = DX[i]! * vx + DY[i]! * vy;
    if (produit > produitMax) {
      produitMax = produit;
      meilleur = i;
    }
  }
  return meilleur;
}
