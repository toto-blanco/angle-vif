/**
 * Primitives du tube de néon : un verre éteint, une partie allumée, un cœur clair, et un halo fait de traits superposés.
 * Le halo n'utilise ni shadowBlur ni filter : mêmes pixels partout, coût connu, et tout finit dans des sprites.
 */
import type { Forme } from "../../contrat.d.ts";
import { melanger, transparent } from "../couleurs.ts";

export type Pinceau = CanvasRenderingContext2D;
type Sommet = readonly [number, number];

/** Retrait du tube par rapport au bord de la case. */
export const RETRAIT = 0.085;
const POINTE = RETRAIT * (1 + Math.SQRT2);
const [m, p, q, r] = [RETRAIT, 1 - RETRAIT, POINTE, 1 - POINTE];

/**
 * Contours fermés, en fraction de case. Chacun part de ses électrodes et y revient ; la partie allumée reste centrée
 * sur le point opposé : le haut d'un carré, l'hypoténuse d'un triangle (la face qui dévie les billes).
 */
export const CONTOURS: Readonly<Record<Forme, readonly Sommet[]>> = {
  carre: [[0.5, p], [m, p], [m, m], [p, m], [p, p], [0.5, p]],
  hg: [[m, m], [r, m], [m, r], [m, m]],
  hd: [[p, m], [p, r], [q, m], [p, m]],
  bd: [[p, p], [q, p], [p, q], [p, p]],
  bg: [[m, p], [m, q], [r, p], [m, p]],
};

/** Place du nombre : centre d'un carré, point le plus large d'un triangle. */
export const CENTRE_NOMBRE: Readonly<Record<Forme, Sommet>> = {
  carre: [0.5, 0.5], hg: [0.325, 0.295], hd: [0.675, 0.295], bd: [0.675, 0.705], bg: [0.325, 0.705],
};

/** Longueur du contour, en cases : sert à caler un pointillé sans raccord visible. */
export function perimetre(forme: Forme): number {
  const points = CONTOURS[forme];
  return points.reduce((total, p, i) => (i === 0 ? 0 : total + distance(points[i - 1]!, p)), 0);
}

/** Ajoute au chemin courant la portion [debut, fin] (de 0 à 1) d'une ligne brisée, agrandie de c et décalée. */
export function tracerPortion(
  ctx: Pinceau, points: readonly Sommet[], c: number, dx: number, dy: number, debut: number, fin: number,
): void {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1]!, points[i]!);
  let parcouru = 0;
  let commence = false;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const long = distance(points[i - 1]!, points[i]!) / total;
    const de = Math.max(0, (debut - parcouru) / long);
    const a = Math.min(1, (fin - parcouru) / long);
    parcouru += long;
    if (de >= 1 || a <= 0) continue;
    if (!commence) ctx.moveTo(dx + (ax + (bx - ax) * de) * c, dy + (ay + (by - ay) * de) * c);
    commence = true;
    ctx.lineTo(dx + (ax + (bx - ax) * a) * c, dy + (ay + (by - ay) * a) * c);
  }
  if (debut <= 0 && fin >= 1 && points[0]![0] === points[points.length - 1]![0]) ctx.closePath();
}

function distance(a: Sommet, b: Sommet): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
}

/** Largeurs et opacités du halo, en multiples de l'épaisseur du tube : quatorze couches, pour qu'aucun palier ne se voie. */
const HALO: readonly Sommet[] = Array.from({ length: 14 }, (_, i): Sommet => {
  const u = i / 13;
  return [1.5 + 8.7 * u ** 1.25, 0.012 + 0.05 * (1 - u) ** 1.6];
});

/** Trace le chemin fourni comme un tube allumé. Le chemin est redessiné à chaque couche. */
export function allumer(ctx: Pinceau, chemin: () => void, couleur: string, epaisseur: number, eclat = 1): void {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const [facteur, alpha] of HALO) {
    ctx.beginPath();
    chemin();
    ctx.lineWidth = epaisseur * facteur;
    ctx.strokeStyle = transparent(couleur, alpha * eclat);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";
  ctx.globalAlpha *= 0.35 + 0.65 * eclat;
  ctx.beginPath();
  chemin();
  ctx.lineWidth = epaisseur;
  ctx.strokeStyle = couleur;
  ctx.stroke();
  ctx.beginPath();
  chemin();
  ctx.lineWidth = epaisseur * 0.42;
  ctx.strokeStyle = melanger(couleur, "#ffffff", 0.78);
  ctx.stroke();
  ctx.restore();
}

/** Tube éteint : le verre reste visible, pour que la forme se lise jusqu'au dernier point de vie. */
export function verre(ctx: Pinceau, chemin: () => void, couleur: string, epaisseur: number): void {
  ctx.save();
  ctx.lineJoin = "miter";
  ctx.beginPath();
  chemin();
  ctx.lineWidth = epaisseur;
  ctx.strokeStyle = melanger(couleur, "#0B0E1A", 0.62);
  ctx.stroke();
  ctx.beginPath();
  chemin();
  ctx.lineWidth = epaisseur * 0.3;
  ctx.strokeStyle = melanger(couleur, "#0B0E1A", 0.35);
  ctx.stroke();
  ctx.restore();
}

export function nouvelleToile(largeur: number, hauteur: number): readonly [HTMLCanvasElement, Pinceau] {
  const toile = document.createElement("canvas");
  toile.width = Math.max(1, Math.ceil(largeur));
  toile.height = Math.max(1, Math.ceil(hauteur));
  return [toile, contexte(toile)];
}

export function contexte(toile: HTMLCanvasElement): Pinceau {
  const ctx = toile.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponible");
  return ctx;
}
