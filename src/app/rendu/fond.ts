/**
 * Décor fixe : le panneau sur lequel l'enseigne est montée, le cadre en tube, le plafond découpé en tirs restants,
 * et sous le sol le rapporteur d'angle. Redessiné seulement quand un tir part ou que l'écran change.
 */
import { COLONNES, RANGEES, RANGEE_LIGNE } from "../../constantes.ts";
import { DANGER, FOND, melanger, PANNEAU, transparent } from "../couleurs.ts";
import { versX, versY } from "./geometrie.ts";
import type { Geometrie } from "./geometrie.ts";
import { allumer, verre } from "./neon.ts";
import type { Pinceau } from "./neon.ts";

export interface Habillage {
  readonly accent: string;
  /** La ligne du bas n'existe que là où des briques peuvent l'atteindre. */
  readonly ligne: boolean;
  /** null en infini : plafond d'un seul tenant. */
  readonly tirs: { readonly restants: number; readonly total: number } | null;
}

export const RETRAIT_CADRE = 3;

export function dessinerFond(ctx: Pinceau, g: Geometrie, h: Habillage, allume: boolean): void {
  const c = g.cellule;
  const [x0, x1, y0, y1] = [g.gauche, g.gauche + COLONNES * c, g.haut, g.sol];
  ctx.clearRect(0, 0, g.largeur, g.hauteur);

  // Le panneau : une tôle peinte, à peine plus claire que le mur, avec sa tranche éclairée par le cadre.
  ctx.fillStyle = PANNEAU;
  ctx.fillRect(x0, y0 - g.rangeesHautes * c, x1 - x0, y1 - y0 + g.rangeesHautes * c);
  if (g.rangeesHautes > 0) {
    ctx.fillStyle = "rgba(5,7,15,0.55)";
    ctx.fillRect(x0, y0 - c, x1 - x0, c);
  }
  plots(ctx, g);
  if (h.ligne) ligneDuBas(ctx, g);

  const e = RETRAIT_CADRE;
  const epaisseur = 3.2;
  const montants = (): void => {
    ctx.moveTo(x0 - e, y1); ctx.lineTo(x0 - e, y0 - e + 1);
    ctx.moveTo(x1 + e, y1); ctx.lineTo(x1 + e, y0 - e + 1);
  };
  if (allume) allumer(ctx, montants, h.accent, epaisseur, 0.8);
  else verre(ctx, montants, h.accent, epaisseur);
  plafond(ctx, x0 - e - epaisseur / 2, x1 + e + epaisseur / 2, y0 - e, h, epaisseur, allume);

  // Le sol est ouvert : un simple trait gravé.
  ctx.strokeStyle = melanger(FOND, h.accent, allume ? 0.42 : 0.2);
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 6]);
  ctx.beginPath();
  ctx.moveTo(x0, Math.round(y1) + 0.5);
  ctx.lineTo(x1, Math.round(y1) + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Un segment allumé par tir restant ; les tirs joués laissent leur verre éteint. */
function plafond(
  ctx: Pinceau, x0: number, x1: number, y: number, h: Habillage, epaisseur: number, allume: boolean,
): void {
  const [total, restants] = h.tirs ? [h.tirs.total, h.tirs.restants] : [1, 1];
  const vide = total > 1 ? 13 : 0;
  const long = (x1 - x0 - vide * (total - 1)) / total;
  for (let i = 0; i < total; i++) {
    const a = x0 + i * (long + vide);
    const segment = (): void => { ctx.moveTo(a, y); ctx.lineTo(a + long, y); };
    if (allume && i < restants) allumer(ctx, segment, h.accent, epaisseur + (h.tirs ? 1.6 : 0));
    else verre(ctx, segment, h.accent, epaisseur + (h.tirs ? 1.6 : 0));
  }
}

/** Petites croix aux coins des cases : des repères pour l'œil, pas une grille. */
function plots(ctx: Pinceau, g: Geometrie): void {
  ctx.strokeStyle = "rgba(150,170,230,0.17)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let r = 1 - g.rangeesHautes; r < RANGEES; r++) {
    for (let k = 1; k < COLONNES; k++) {
      const [x, y] = [Math.round(versX(g, k)) + 0.5, Math.round(versY(g, r)) + 0.5];
      ctx.moveTo(x - 2.5, y); ctx.lineTo(x + 2.5, y);
      ctx.moveTo(x, y - 2.5); ctx.lineTo(x, y + 2.5);
    }
  }
  ctx.stroke();
}

function ligneDuBas(ctx: Pinceau, g: Geometrie): void {
  const [x0, x1, y] = [g.gauche, g.gauche + COLONNES * g.cellule, Math.round(versY(g, RANGEE_LIGNE)) + 0.5];
  ctx.fillStyle = transparent(DANGER, 0.045);
  ctx.fillRect(x0, y, x1 - x0, g.sol - y);
  ctx.strokeStyle = transparent(DANGER, 0.55);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  ctx.setLineDash([]);
}

// ───────────────────────── Lumière portée sur le panneau ─────────────────────────

/** Points par case de la carte de lumière : l'agrandissement par le navigateur finit de la flouter, gratuitement. */
const FINESSE = 6;
export const BORD_LUMIERE = 1;
export const LARGEUR_LUMIERE = (COLONNES + 2 * BORD_LUMIERE) * FINESSE;
export const HAUTEUR_LUMIERE = (RANGEES + 1 + 2 * BORD_LUMIERE) * FINESSE;
/** Portée de la lumière d'une brique, en cases. */
const PORTEE = 2.1;

export function dessinerLumiere(
  ctx: Pinceau, pieces: readonly { x: number; y: number; couleur: string; force: number }[],
): void {
  ctx.clearRect(0, 0, LARGEUR_LUMIERE, HAUTEUR_LUMIERE);
  ctx.globalCompositeOperation = "lighter";
  for (const p of pieces) {
    const [x, y, r] = [(p.x + BORD_LUMIERE + 0.5) * FINESSE, (p.y + 1.5 + BORD_LUMIERE) * FINESSE, PORTEE * FINESSE];
    const tache = ctx.createRadialGradient(x, y, 0, x, y, r);
    tache.addColorStop(0, transparent(p.couleur, 0.17 * p.force));
    tache.addColorStop(0.3, transparent(p.couleur, 0.115 * p.force));
    tache.addColorStop(0.65, transparent(p.couleur, 0.03 * p.force));
    tache.addColorStop(1, transparent(p.couleur, 0));
    ctx.fillStyle = tache;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  ctx.globalCompositeOperation = "source-over";
}

/** Les repères du panneau s'allument au passage d'un front de lumière. */
export function dessinerOnde(ctx: Pinceau, g: Geometrie, accent: string, x0: number, y0: number, rayon: number): void {
  const c = g.cellule;
  ctx.strokeStyle = accent;
  ctx.lineCap = "butt";
  for (let r = 0; r <= RANGEES; r++) {
    for (let k = 0; k <= COLONNES; k++) {
      const force = 1 - Math.abs(Math.hypot(k - x0, r - y0) - rayon) / 2.2;
      if (force <= 0) continue;
      const [x, y, l] = [versX(g, k), versY(g, r), c * (0.06 + 0.2 * force)];
      ctx.globalAlpha = force;
      ctx.lineWidth = 1 + 2 * force;
      ctx.beginPath();
      ctx.moveTo(x - l, y); ctx.lineTo(x + l, y);
      ctx.moveTo(x, y - l); ctx.lineTo(x, y + l);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
