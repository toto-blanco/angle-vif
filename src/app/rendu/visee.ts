/** Aperçu du tir : le trajet exact rendu par le moteur, en points, avec ses points d'impact. */
import { RAYON, SOL } from "../../constantes.ts";
import type { Apercu, IndiceAngle, Point } from "../../contrat.d.ts";
import { PANNEAU, transparent } from "../couleurs.ts";
import { versX, versY } from "./geometrie.ts";
import type { Geometrie } from "./geometrie.ts";
import { enRadians } from "./lanceur.ts";
import { contexte } from "./neon.ts";
import type { Pinceau } from "./neon.ts";
import type { PieceVue } from "./pieces.ts";
import { DEBORD } from "./sprites.ts";
import type { Sprites } from "./sprites.ts";

/** Écart entre deux points, en cases. */
const PAS = 0.3;

export function dessinerApercu(
  ctx: Pinceau, g: Geometrie, s: Sprites, a: Apercu, accent: string, vues: ReadonlyMap<number, PieceVue>,
): void {
  const c = g.cellule;
  const premier = a.contacts[0];
  // La brique visée s'éclaire tout entière : elle dépasse du doigt même quand il est posé dessus.
  a.contacts.forEach((contact, i) => {
    const vue = contact.piece === null ? undefined : vues.get(contact.piece);
    if (!vue || contact.cible === "bord") return;
    ctx.globalAlpha = i === 0 ? 0.75 : 0.32;
    ctx.drawImage(s.frappe(vue.forme), versX(g, vue.x) - DEBORD * c, versY(g, vue.y) - DEBORD * c, s.cote, s.cote);
    ctx.globalAlpha = 1;
  });
  let apresImpact = false;
  let reste = PAS * 1.6;
  const t = a.trajet;
  ctx.fillStyle = "#ffffff";
  for (let i = 3; i < t.length; i += 3) {
    const [ax, ay, bx, by] = [t[i - 2]!, t[i - 1]!, t[i + 1]!, t[i + 2]!];
    if (t[i] === t[i - 3]) { // passage de portail : on saute, et le pointillé reprend à la sortie
      reste = PAS;
      continue;
    }
    const long = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
    ctx.beginPath();
    for (; reste < long; reste += PAS) {
      const u = reste / long;
      const [x, y] = [versX(g, ax + (bx - ax) * u), versY(g, ay + (by - ay) * u)];
      const r = c * (apresImpact ? 0.036 : 0.052);
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    reste -= long;
    ctx.fillStyle = apresImpact ? transparent(accent, 0.85) : "#ffffff";
    ctx.fill();
    if (!apresImpact && premier && Math.abs(bx - premier.x) < 1e-6 && Math.abs(by - premier.y) < 1e-6) {
      apresImpact = true;
      reste = PAS;
    }
  }
  a.contacts.forEach((contact, i) => fantome(ctx, g, contact, accent, i === 0));
}

/**
 * Début et fin du trait de direction, en cases depuis le centre de la bille. Moins d'une case : il reste dans la rangée 10,
 * où aucune pièce ne se trouve pendant la visée. Il ne dit donc rien de ce que la bille va toucher.
 */
const TRAIT = [0.32, 0.95] as const;

/** Sans l'aide au lancer : un petit trait devant la bille, toujours de la même longueur. */
export function dessinerDirection(ctx: Pinceau, g: Geometrie, tirX: number, angle: IndiceAngle): void {
  const a = enRadians(angle);
  const [de, vers] = TRAIT;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(versX(g, tirX + Math.cos(a) * de), versY(g, SOL - Math.sin(a) * de));
  ctx.lineTo(versX(g, tirX + Math.cos(a) * vers), versY(g, SOL - Math.sin(a) * vers));
  ctx.lineWidth = g.cellule * 0.075;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.restore();
}

/** Silhouette de la bille à l'instant du contact. */
function fantome(ctx: Pinceau, g: Geometrie, p: Point, accent: string, plein: boolean): void {
  ctx.beginPath();
  ctx.arc(versX(g, p.x), versY(g, p.y), RAYON * g.cellule * (plein ? 1 : 0.8), 0, Math.PI * 2);
  ctx.fillStyle = plein ? transparent(accent, 0.45) : "rgba(0,0,0,0)";
  ctx.fill();
  ctx.lineWidth = plein ? 2 : 1.5;
  ctx.strokeStyle = plein ? "#ffffff" : transparent(accent, 0.9);
  ctx.stroke();
}

const RAYON_LOUPE = 46;
/** Demi-côté de la zone que le doigt masque. */
const DOIGT = 40;

/**
 * Loupe : si le doigt cache le premier impact, ses environs sont recopiés au-dessus du doigt, dans un cadre à coins coupés.
 * « calques » : canevas déjà dessinés, du fond vers l'avant.
 */
export function dessinerLoupe(
  ctx: Pinceau, g: Geometrie, a: Apercu, doigt: Point, accent: string, vues: ReadonlyMap<number, PieceVue>,
  calques: readonly HTMLCanvasElement[],
): void {
  const impact = a.contacts[0];
  if (!impact || impact.cible === "bord") return;
  const [ix, iy] = [versX(g, impact.x), versY(g, impact.y)];
  if (Math.abs(ix - doigt.x) > DOIGT || Math.abs(iy - doigt.y) > DOIGT) return;
  // Cadrage à mi-chemin entre l'impact et le centre de la pièce : on lit la face touchée et son nombre.
  const vue = impact.piece === null ? undefined : vues.get(impact.piece);
  const mx = vue ? (ix + versX(g, vue.x + 0.5)) / 2 : ix;
  const my = vue ? (iy + versY(g, vue.y + 0.5)) / 2 : iy;
  const r = RAYON_LOUPE;
  const x = Math.max(r + 6, Math.min(g.largeur - r - 6, doigt.x));
  const dessus = doigt.y - 104;
  const y = dessus > r + 6 ? dessus : doigt.y + 112;
  const coupe = r * 0.42;
  const cadre = (): void => {
    ctx.beginPath();
    ctx.moveTo(x - r, y - r); ctx.lineTo(x + r - coupe, y - r); ctx.lineTo(x + r, y - r + coupe);
    ctx.lineTo(x + r, y + r); ctx.lineTo(x - r + coupe, y + r); ctx.lineTo(x - r, y + r - coupe);
    ctx.closePath();
  };
  const source = r / 1.15;
  const echelle = calques[calques.length - 1]!.width / g.largeur;
  const image = agrandir(calques, g.largeur, mx - source, my - source, 2 * source, Math.round(2 * r * echelle));
  ctx.save();
  cadre();
  ctx.clip();
  ctx.drawImage(image, x - r, y - r, 2 * r, 2 * r);
  ctx.restore();
  cadre();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.stroke();
}

let tampon: HTMLCanvasElement | null = null;

/** Copie à part : la loupe se dessine sur l'un des calques qu'elle agrandit, et peut chevaucher la zone copiée. */
function agrandir(calques: readonly HTMLCanvasElement[], largeur: number, x: number, y: number, cote: number, pixels: number): HTMLCanvasElement {
  tampon ??= document.createElement("canvas");
  if (tampon.width !== pixels) tampon.width = tampon.height = pixels;
  const ctx = contexte(tampon);
  ctx.fillStyle = PANNEAU;
  ctx.fillRect(0, 0, pixels, pixels);
  for (const calque of calques) {
    const d = calque.width / largeur;
    ctx.drawImage(calque, x * d, y * d, cote * d, cote * d, 0, 0, pixels, pixels);
  }
  return tampon;
}
