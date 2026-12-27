/** Dessin des pièces : sprite du tube, attribut du rôle (barre, croix, flèche), nombre de PV. */
import type { Forme, IdPiece, Piece } from "../../contrat.d.ts";
import { COULEUR_PIECE, FOND } from "../couleurs.ts";
import { CENTRE_NOMBRE } from "./neon.ts";
import type { Pinceau } from "./neon.ts";
import { DEBORD } from "./sprites.ts";
import type { Sprites } from "./sprites.ts";

/** Copie modifiable d'une pièce, pour l'animation. Positions décimales, en cases. */
export interface PieceVue {
  readonly id: IdPiece;
  readonly type: Piece["type"];
  readonly forme: Forme;
  readonly paire: 0 | 1;
  readonly pvMax: number;
  pv: number;
  x: number;
  y: number;
  /** Côté protégé (blindée) ou cap (marcheuse), en quarts de tour, décimal pendant une rotation. */
  quart: number;
  /** Corps du nombre, en fraction de case. */
  readonly corps: number;
  cassee: boolean;
  /** Éclair de frappe, de 1 à 0. */
  eclair: number;
  /** Intensité générale : allumage du plateau, extinction en défaite, transparence de la rangée suivante. */
  intensite: number;
}

export function vueDe(p: Piece): PieceVue {
  const brique = p.type !== "mur" && p.type !== "portail" && p.type !== "bonus";
  const forme = p.type === "portail" || p.type === "bonus" ? "carre" : p.forme;
  return {
    id: p.id, type: p.type, forme, paire: p.type === "portail" ? p.paire : 0,
    pvMax: brique ? p.pvMax : 0, pv: brique ? p.pv : 0, x: p.colonne, y: p.rangee,
    quart: p.type === "blindee" ? p.face : p.type === "marcheuse" ? p.cap : 0,
    corps: forme !== "carre" ? 0.285 : p.type === "soigneuse" || p.type === "marcheuse" ? 0.37 : 0.42,
    cassee: false, eclair: 0, intensite: 1,
  };
}

/** "complet" : sur le plateau ; "nu" : vignettes ; "picto" : pictogramme seul, au centre, pour les fiches. */
export type Detail = "complet" | "nu" | "picto";

/** (px, py) = coin de la case à l'écran. */
export function dessinerPiece(ctx: Pinceau, s: Sprites, p: PieceVue, px: number, py: number, detail: Detail): void {
  const c = s.cellule;
  const sx = px - DEBORD * c;
  const sy = py - DEBORD * c;
  const alpha = ctx.globalAlpha;
  if (p.type === "mur") {
    ctx.globalAlpha = alpha * (0.45 + 0.55 * p.intensite);
    ctx.drawImage(s.mur(p.forme), sx, sy, s.cote, s.cote);
  } else if (p.type === "portail") {
    ctx.globalAlpha = alpha * (0.25 + 0.75 * p.intensite);
    ctx.drawImage(s.portail(p.paire), sx, sy, s.cote, s.cote);
  } else if (p.type === "bonus") {
    ctx.globalAlpha = alpha * (0.25 + 0.75 * p.intensite);
    ctx.drawImage(s.bonus(), sx, sy, s.cote, s.cote);
  } else {
    if (p.intensite < 1) ctx.drawImage(s.brique(p.type, p.forme, 0), sx, sy, s.cote, s.cote);
    ctx.globalAlpha = alpha * p.intensite;
    ctx.drawImage(s.brique(p.type, p.forme, p.pv / p.pvMax), sx, sy, s.cote, s.cote);
    ctx.globalAlpha = alpha * (0.35 + 0.65 * p.intensite);
    if (p.type === "blindee") barre(ctx, px + c / 2, py + c / 2, c, p.quart);
    else if (detail === "picto") {
      if (p.type === "soigneuse") tracerCroix(ctx, px + c / 2, py + c / 2, c * 0.22);
      if (p.type === "marcheuse") tracerFleche(ctx, px + c / 2, py + c / 2, c * 0.24, p.quart, COULEUR_PIECE.marcheuse);
    } else if (detail === "complet" && p.type === "soigneuse") croix(ctx, px, py, c, p.forme);
    else if (detail === "complet" && p.type === "marcheuse") flecheDeCap(ctx, px, py, c, p.forme, p.quart);
    if (detail === "complet") ecrirePv(ctx, s, p, px, py);
    if (p.eclair > 0) {
      ctx.globalAlpha = alpha * p.eclair;
      ctx.drawImage(s.frappe(p.forme), sx, sy, s.cote, s.cote);
    }
  }
  ctx.globalAlpha = alpha;
}

function ecrirePv(ctx: Pinceau, s: Sprites, p: PieceVue, px: number, py: number): void {
  if (p.type === "mur" || p.type === "portail" || p.type === "bonus") return;
  const c = s.cellule;
  const centre = CENTRE_NOMBRE[p.forme];
  const attribut = p.type === "soigneuse" || p.type === "marcheuse";
  const image = s.nombre(p.pv, p.type, p.corps);
  const decalage = DECALAGE_NOMBRE[p.forme];
  const cx = px + (centre[0] + (attribut ? decalage[0] : 0)) * c;
  const cy = py + (centre[1] + (attribut ? decalage[1] : 0)) * c;
  ctx.drawImage(image, cx - s.largeurNombre / 2, cy - s.hauteurNombre / 2, s.largeurNombre, s.hauteurNombre);
}

/** Quand un pictogramme partage la case, le nombre lui laisse la place. */
const DECALAGE_NOMBRE: Readonly<Record<Forme, readonly [number, number]>> = {
  carre: [0, 0.13], hg: [0.055, -0.045], hd: [-0.055, -0.045], bd: [-0.055, 0.045], bg: [0.055, 0.045],
};
const PLACE_PICTO: Readonly<Record<Forme, readonly [number, number, number]>> = {
  carre: [0.5, 0.27, 0.115], hg: [0.205, 0.54, 0.075], hd: [0.795, 0.54, 0.075], bd: [0.795, 0.46, 0.075], bg: [0.205, 0.46, 0.075],
};

function croix(ctx: Pinceau, px: number, py: number, c: number, forme: Forme): void {
  const [x, y, r] = PLACE_PICTO[forme];
  tracerCroix(ctx, px + x * c, py + y * c, r * c);
}

export function tracerCroix(ctx: Pinceau, x: number, y: number, r: number): void {
  ctx.fillStyle = COULEUR_PIECE.soigneuse;
  ctx.fillRect(x - r, y - r * 0.36, r * 2, r * 0.72);
  ctx.fillRect(x - r * 0.36, y - r, r * 0.72, r * 2);
}

function flecheDeCap(ctx: Pinceau, px: number, py: number, c: number, forme: Forme, quart: number): void {
  const [x, y, r] = PLACE_PICTO[forme];
  tracerFleche(ctx, px + x * c, py + y * c, r * c * 1.15, quart, COULEUR_PIECE.marcheuse);
}

/** Flèche pleine à fût court ; quart = 0 vers le haut, sens horaire. */
export function tracerFleche(ctx: Pinceau, x: number, y: number, r: number, quart: number, couleur: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((quart * Math.PI) / 2);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.95, r * 0.05);
  ctx.lineTo(r * 0.36, r * 0.05);
  ctx.lineTo(r * 0.36, r);
  ctx.lineTo(-r * 0.36, r);
  ctx.lineTo(-r * 0.36, r * 0.05);
  ctx.lineTo(-r * 0.95, r * 0.05);
  ctx.closePath();
  ctx.fillStyle = couleur;
  ctx.fill();
  ctx.restore();
}

/** Barre du blindage, posée à cheval sur la face protégée. */
function barre(ctx: Pinceau, cx: number, cy: number, c: number, quart: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((quart * Math.PI) / 2);
  const [l, h, y] = [c * 0.43, c * 0.15, -c * 0.485];
  ctx.fillStyle = FOND;
  ctx.fillRect(-l - c * 0.03, y - c * 0.02, (l + c * 0.03) * 2, h + c * 0.055);
  ctx.fillStyle = COULEUR_PIECE.blindee;
  ctx.fillRect(-l, y, l * 2, h);
  ctx.fillStyle = "#D8FAFF";
  ctx.fillRect(-l, y + h * 0.3, l * 2, h * 0.28);
  ctx.restore();
}
