/** Prochain coup des briques, affiché avant le tir : traits de soin, face suivante, case visée, demi-tour, ligne menacée. */
import { RANGEE_LIGNE } from "../../constantes.ts";
import type { Cote, Forme, PhaseBriques, Point } from "../../contrat.d.ts";
import { COULEUR_PIECE, DANGER, FOND, melanger, transparent } from "../couleurs.ts";
import { versX, versY } from "./geometrie.ts";
import type { Geometrie } from "./geometrie.ts";
import { CONTOURS, perimetre, tracerPortion } from "./neon.ts";
import type { Pinceau } from "./neon.ts";
import { tracerFleche } from "./pieces.ts";
import type { PieceVue } from "./pieces.ts";

const POLICE = "'Vif Texte', sans-serif";
const VERT = COULEUR_PIECE.soigneuse;
const ORANGE = COULEUR_PIECE.marcheuse;

/** Coin libre de la case, pour les petites mentions. */
const COIN: Readonly<Record<Forme, readonly [number, number]>> = {
  carre: [0.79, 0.23], hg: [0.74, 0.8], hd: [0.26, 0.8], bd: [0.26, 0.2], bg: [0.74, 0.2],
};

export function dessinerCoup(ctx: Pinceau, g: Geometrie, coup: PhaseBriques, vues: ReadonlyMap<number, PieceVue>): void {
  const c = g.cellule;
  for (const d of coup.deplacements) {
    const vue = vues.get(d.piece);
    if (vue) caseVisee(ctx, g, vue, d.vers.colonne, d.vers.rangee);
  }
  for (const r of coup.rotations) {
    const vue = vues.get(r.piece);
    if (vue) faceSuivante(ctx, versX(g, vue.x + 0.5), versY(g, vue.y + 0.5), c, r.vers);
  }
  for (const lien of coup.liensSoin) {
    const [de, vers] = [vues.get(lien.de), vues.get(lien.vers)];
    if (de && vers) traitDeSoin(ctx, g, de, vers, coup.soins.some((s) => s.piece === lien.vers));
  }
  for (const soin of coup.soins) {
    const vue = vues.get(soin.piece);
    if (vue) mention(ctx, g, vue, `+${soin.apres - soin.avant}`, VERT);
  }
  for (const demi of coup.demiTours) {
    const vue = vues.get(demi.piece);
    if (vue) demiTour(ctx, g, vue, demi.vers);
  }
  for (const id of coup.surLigne) {
    const vue = vues.get(id);
    if (vue) encadrer(ctx, g, vue, DANGER);
  }
}

/** Même place et même taille que la barre du blindage, mais en creux et en pointillé. */
function faceSuivante(ctx: Pinceau, cx: number, cy: number, c: number, cote: Cote): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((cote * Math.PI) / 2);
  const [l, h, y] = [c * 0.36, c * 0.12, -c * 0.485];
  ctx.fillStyle = FOND;
  ctx.fillRect(-l - 1, y - 1, 2 * l + 2, h + c * 0.05);
  ctx.fillStyle = COULEUR_PIECE.blindee;
  const pas = (2 * l) / 9;
  for (let i = 0; i < 9; i += 2) ctx.fillRect(-l + i * pas, y + h * 0.15, pas, h * 0.62);
  ctx.restore();
}

function traitDeSoin(ctx: Pinceau, g: Geometrie, de: PieceVue, vers: PieceVue, utile: boolean): void {
  const c = g.cellule;
  const [ux, uy] = [vers.x - de.x, vers.y - de.y];
  const [mx, my] = [versX(g, (de.x + vers.x) / 2 + 0.5), versY(g, (de.y + vers.y) / 2 + 0.5)];
  const [avant, arriere, aile] = [c * (utile ? 0.15 : 0.08), c * (utile ? 0.13 : 0.08), c * (utile ? 0.095 : 0)];
  ctx.save();
  ctx.lineCap = "butt";
  for (const [largeur, couleur] of [[c * 0.15, FOND], [c * 0.07, utile ? VERT : melanger(VERT, FOND, 0.55)]] as const) {
    ctx.lineWidth = largeur;
    ctx.strokeStyle = couleur;
    ctx.beginPath();
    ctx.moveTo(mx - ux * arriere, my - uy * arriere);
    ctx.lineTo(mx + ux * avant, my + uy * avant);
    ctx.moveTo(mx + ux * (avant - aile) - uy * aile, my + uy * (avant - aile) + ux * aile);
    ctx.lineTo(mx + ux * avant * 1.12, my + uy * avant * 1.12);
    ctx.lineTo(mx + ux * (avant - aile) + uy * aile, my + uy * (avant - aile) - ux * aile);
    ctx.stroke();
  }
  ctx.restore();
}

function mention(ctx: Pinceau, g: Geometrie, vue: PieceVue, texte: string, couleur: string): void {
  const [fx, fy] = COIN[vue.forme];
  const corps = Math.max(12, g.cellule * 0.235);
  ctx.font = `700 ${corps}px ${POLICE}`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = FOND;
  const [x, y] = [versX(g, vue.x + fx), versY(g, vue.y + fy) + corps * 0.35];
  ctx.strokeText(texte, x, y);
  ctx.fillStyle = couleur;
  ctx.fillText(texte, x, y);
}

/** Silhouette en pointillé dans la case d'arrivée, flèche à cheval sur les deux cases. */
function caseVisee(ctx: Pinceau, g: Geometrie, vue: PieceVue, colonne: number, rangee: number): void {
  const c = g.cellule;
  const couleur = rangee >= RANGEE_LIGNE ? DANGER : ORANGE;
  const [px, py] = [versX(g, colonne), versY(g, rangee)];
  ctx.save();
  ctx.beginPath();
  tracerPortion(ctx, CONTOURS[vue.forme], c, px, py, 0, 1);
  ctx.fillStyle = transparent(couleur, 0.09);
  ctx.fill();
  const pas = (perimetre(vue.forme) * c) / Math.round(perimetre(vue.forme) / 0.17);
  ctx.setLineDash([pas * 0.54, pas * 0.46]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = transparent(couleur, 0.9);
  ctx.stroke();
  ctx.restore();
  const quart = colonne > vue.x ? 1 : colonne < vue.x ? 3 : rangee > vue.y ? 2 : 0;
  const [ux, uy] = [colonne - vue.x, rangee - vue.y];
  const [x, y] = [versX(g, vue.x + 0.5 + ux * 0.72), versY(g, vue.y + 0.5 + uy * 0.72)];
  tracerFleche(ctx, x, y, c * 0.13, quart, couleur);
}

/** Marcheuse bloquée : à côté de la flèche pleine d'aujourd'hui, la flèche creuse du prochain cap. */
function demiTour(ctx: Pinceau, g: Geometrie, vue: PieceVue, vers: Cote): void {
  const c = g.cellule;
  const [fx, fy] = COIN[vue.forme];
  const [x, y] = [versX(g, vue.x + fx), versY(g, vue.y + fy + (vue.forme === "carre" ? 0.04 : 0))];
  tracerFleche(ctx, x, y, c * 0.17, vers, FOND);
  tracerFleche(ctx, x, y, c * 0.125, vers, melanger(ORANGE, "#ffffff", 0.35));
  tracerFleche(ctx, x, y, c * 0.07, vers, FOND);
}

/** Quatre équerres autour d'une brique : elle est en cause, sans masquer son dessin. */
export function encadrer(ctx: Pinceau, g: Geometrie, vue: PieceVue, couleur: string): void {
  const c = g.cellule;
  const [x0, y0, x1, y1] = [versX(g, vue.x) + 1, versY(g, vue.y) + 1, versX(g, vue.x + 1) - 1, versY(g, vue.y + 1) - 1];
  const l = c * 0.16;
  ctx.beginPath();
  for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]] as const) {
    ctx.moveTo(x + sx * l, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * l);
  }
  ctx.lineJoin = "miter";
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = couleur;
  ctx.stroke();
}

/** Chemin suivi par les briques qui ont atteint la ligne ; à dessiner sous les pièces. */
export function dessinerTrajets(ctx: Pinceau, g: Geometrie, trajets: readonly (readonly Point[])[]): void {
  ctx.lineWidth = 3;
  ctx.strokeStyle = transparent(DANGER, 0.9);
  ctx.fillStyle = DANGER;
  for (const trajet of trajets) {
    const depart = trajet[0];
    if (!depart) continue;
    ctx.beginPath();
    for (const p of trajet) ctx.lineTo(versX(g, p.x + 0.5), versY(g, p.y + 0.5));
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(versX(g, depart.x + 0.5), versY(g, depart.y + 0.5), 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
