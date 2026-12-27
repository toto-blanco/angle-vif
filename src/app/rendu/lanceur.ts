/** Lanceur et rapporteur d'angle : l'instrument de la visée, sous le sol. */
import { RAYON, SOL } from "../../constantes.ts";
import type { IndiceAngle } from "../../contrat.d.ts";
import { FOND, melanger } from "../couleurs.ts";
import { versX, versY } from "./geometrie.ts";
import type { Geometrie } from "./geometrie.ts";
import { allumer } from "./neon.ts";
import type { Pinceau } from "./neon.ts";
import type { Sprites } from "./sprites.ts";

const POLICE = "'Vif Texte', sans-serif";

export const enRadians = (angle: IndiceAngle): number => ((10 + angle / 2) * Math.PI) / 180;
export function texteAngle(angle: IndiceAngle): string {
  const degres = 10 + angle / 2;
  return `${Number.isInteger(degres) ? degres : degres.toFixed(1).replace(".", ",")}°`;
}

/** Rayon du rapporteur : ce que la bande de tir permet. */
export function rayonRapporteur(g: Geometrie): number {
  const place = g.hauteur - versY(g, SOL);
  return Math.min(140, place - (place > 130 ? 42 : 27));
}

/**
 * Graduations de 10° à 170°, en miroir sous le sol : l'aiguille prolonge le tir vers l'arrière, là où le doigt ne cache rien.
 * Le repère du dernier angle joué permet de corriger d'un demi-degré.
 */
export function dessinerRapporteur(
  ctx: Pinceau, g: Geometrie, tirX: number, accent: string, dernier: IndiceAngle | null,
): void {
  const [cx, cy, r] = [versX(g, tirX), versY(g, SOL), rayonRapporteur(g)];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, g.sol + 3, g.largeur, g.hauteur);
  ctx.clip();
  for (const pas of [5, 15, 45] as const) {
    ctx.beginPath();
    for (let d = 10; d <= 170; d += 5) {
      const niveau = d % 45 === 0 ? 45 : d % 15 === 0 ? 15 : 5;
      if (niveau !== pas) continue;
      const a = (d * Math.PI) / 180;
      const long = pas === 45 ? 13 : pas === 15 ? 8 : 4.5;
      ctx.moveTo(cx - Math.cos(a) * (r - long), cy + Math.sin(a) * (r - long));
      ctx.lineTo(cx - Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.lineWidth = pas === 45 ? 2 : 1.2;
    ctx.strokeStyle = melanger(FOND, accent, pas === 45 ? 0.62 : pas === 15 ? 0.4 : 0.27);
    ctx.stroke();
  }
  if (dernier !== null) {
    const a = enRadians(dernier);
    const [x, y] = [cx - Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7)];
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 2 - a);
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(4.5, 3.5);
    ctx.lineTo(-4.5, 3.5);
    ctx.closePath();
    ctx.fillStyle = melanger(FOND, accent, 0.6);
    ctx.fill();
  }
  ctx.restore();
}

/** Berceau en chevron : un angle, comme tout le reste. Il s'oriente vers le tir. */
export function dessinerLanceur(
  ctx: Pinceau, g: Geometrie, s: Sprites, x: number, accent: string, angle: IndiceAngle | null, billes: number, charge: boolean,
): void {
  const c = g.cellule;
  const [cx, cy] = [versX(g, x), versY(g, SOL)];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle === null ? 0 : Math.PI / 2 - enRadians(angle));
  const [l, h] = [c * 0.34, c * 0.3];
  const chevron = (): void => { ctx.moveTo(-l, h * 0.25); ctx.lineTo(0, h * 1.25); ctx.lineTo(l, h * 0.25); };
  allumer(ctx, chevron, accent, 3.4, charge ? 1 : 0.35);
  ctx.restore();
  if (charge) ctx.drawImage(s.bille(accent), cx - s.cote / 2, cy - s.cote / 2, s.cote, s.cote);
  if (billes > 0) {
    ctx.font = `700 ${Math.round(c * 0.3)}px ${POLICE}`;
    ctx.textAlign = "center";
    ctx.fillStyle = melanger(accent, "#ffffff", 0.45);
    ctx.fillText(TEXTES_BILLES[billes] ?? "", cx, cy + c * 0.86);
  }
}
const TEXTES_BILLES: readonly string[] = Array.from({ length: 100 }, (_, i) => `×${i}`);

/** Aiguille et lecture de l'angle pendant la visée. */
export function dessinerAiguille(ctx: Pinceau, g: Geometrie, tirX: number, accent: string, angle: IndiceAngle): void {
  const [cx, cy, r] = [versX(g, tirX), versY(g, SOL), rayonRapporteur(g)];
  const a = enRadians(angle);
  const [ux, uy] = [-Math.cos(a), Math.sin(a)];
  const depart = Math.max(g.cellule * 0.95, (g.sol + 4 - cy) / Math.max(0.17, uy));
  if (depart < r - 4) {
    ctx.beginPath();
    ctx.moveTo(cx + ux * depart, cy + uy * depart);
    ctx.lineTo(cx + ux * (r + 2), cy + uy * (r + 2));
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();
  }
  mention(ctx, g, tirX, accent, texteAngle(angle));
}

const TEXTE_VITESSE: readonly string[] = ["", "", "×2", "×3", "×4"];
/** Rappel de l'accélération en cours, à la place qu'occupait l'angle. */
export function dessinerVitesse(ctx: Pinceau, g: Geometrie, tirX: number, accent: string, facteur: number): void {
  const texte = TEXTE_VITESSE[facteur];
  if (texte) mention(ctx, g, tirX, accent, texte);
}

/** Se place à gauche, où la main droite ne cache rien, sauf si le lanceur y est déjà ; jamais sur les graduations. */
function mention(ctx: Pinceau, g: Geometrie, tirX: number, accent: string, texte: string): void {
  const cx = versX(g, tirX);
  const cote = tirX < 2.4 ? 1 : -1;
  const x = Math.max(44, Math.min(g.largeur - 44, cx + cote * (rayonRapporteur(g) + 46)));
  const y = g.hauteur - g.sol > 120 ? g.hauteur - 58 : g.sol + 36;
  ctx.textAlign = "center";
  ctx.font = `700 26px ${POLICE}`;
  ctx.fillStyle = melanger(accent, "#ffffff", 0.55);
  ctx.fillText(texte, x, y);
}

/** Traînées et billes en vol se partagent cette largeur. */
export const largeurBille = (g: Geometrie): number => RAYON * 2 * g.cellule;
