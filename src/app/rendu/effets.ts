/** Éclats de tube, étincelles, ondes et billes qui regagnent le lanceur. Réserves fixes : rien n'est créé en cours de volée. */
import { SOL } from "../../constantes.ts";
import type { Forme } from "../../contrat.d.ts";
import { FOND, melanger } from "../couleurs.ts";
import type { Geometrie } from "./geometrie.ts";
import { CONTOURS, tracerPortion } from "./neon.ts";
import type { Pinceau } from "./neon.ts";
import type { Sprites } from "./sprites.ts";

const NB_ECLATS = 220;
const NB_ONDES = 14;
const NB_RETOURS = 32;
const NB_GAINS = 6;
const PESANTEUR = 26;

export class Effets {
  private readonly couleurs: string[] = [];
  private readonly coeurs: string[] = [];
  // Éclats : position, vitesse (cases/s), angle, rotation, longueur, vie restante, vie totale, couleur.
  private readonly ex = new Float32Array(NB_ECLATS);
  private readonly ey = new Float32Array(NB_ECLATS);
  private readonly evx = new Float32Array(NB_ECLATS);
  private readonly evy = new Float32Array(NB_ECLATS);
  private readonly ea = new Float32Array(NB_ECLATS);
  private readonly eva = new Float32Array(NB_ECLATS);
  private readonly el = new Float32Array(NB_ECLATS);
  private readonly evie = new Float32Array(NB_ECLATS);
  private readonly etot = new Float32Array(NB_ECLATS);
  private readonly ecoul = new Uint8Array(NB_ECLATS);
  private prochain = 0;
  // Ondes : contour de la brique cassée qui s'élargit.
  private readonly ox = new Float32Array(NB_ONDES);
  private readonly oy = new Float32Array(NB_ONDES);
  private readonly ovie = new Float32Array(NB_ONDES);
  private readonly ocoul = new Uint8Array(NB_ONDES);
  private readonly oforme: Forme[] = Array.from({ length: NB_ONDES }, (): Forme => "carre");
  private prochaineOnde = 0;
  // Retours : billes au sol qui glissent vers le prochain point de tir.
  private readonly rde = new Float32Array(NB_RETOURS);
  private readonly rvie = new Float32Array(NB_RETOURS);
  private prochainRetour = 0;
  versRetour = 0;
  // Gains : « +1 » qui monte de là où le bonus a été ramassé.
  private readonly gx = new Float32Array(NB_GAINS);
  private readonly gy = new Float32Array(NB_GAINS);
  private readonly gvie = new Float32Array(NB_GAINS);
  private prochainGain = 0;
  private actifs = false;

  private indice(couleur: string): number {
    const i = this.couleurs.indexOf(couleur);
    if (i >= 0) return i;
    this.coeurs.push(melanger(couleur, "#ffffff", 0.7));
    return this.couleurs.push(couleur) - 1;
  }

  vider(): void {
    this.evie.fill(0);
    this.ovie.fill(0);
    this.rvie.fill(0);
    this.gvie.fill(0);
    this.actifs = false;
  }

  private eclat(x: number, y: number, vx: number, vy: number, angle: number, rotation: number, longueur: number, vie: number, couleur: number): void {
    const i = this.prochain;
    this.prochain = (i + 1) % NB_ECLATS;
    this.ex[i] = x; this.ey[i] = y; this.evx[i] = vx; this.evy[i] = vy;
    this.ea[i] = angle; this.eva[i] = rotation; this.el[i] = longueur;
    this.evie[i] = vie; this.etot[i] = vie; this.ecoul[i] = couleur;
    this.actifs = true;
  }

  /** La brique se rompt : son contour part en morceaux, poussé dans le sens de la bille. */
  casser(forme: Forme, x: number, y: number, dx: number, dy: number, couleur: string): void {
    const ton = this.indice(couleur);
    const contour = CONTOURS[forme];
    for (let i = 1; i < contour.length; i++) {
      const [ax, ay] = contour[i - 1]!;
      const [bx, by] = contour[i]!;
      const long = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
      const morceaux = Math.max(1, Math.round(long / 0.27));
      const angle = Math.atan2(by - ay, bx - ax);
      for (let k = 0; k < morceaux; k++) {
        const u = (k + 0.5) / morceaux;
        const [mx, my] = [ax + (bx - ax) * u, ay + (by - ay) * u];
        const force = 2.4 + Math.random() * 3.2;
        this.eclat(
          x + mx, y + my, (mx - 0.5) * force * 2.2 - dx * 1.6, (my - 0.5) * force * 2.2 - dy * 1.6 - 1.2,
          angle, (Math.random() - 0.5) * 18, (long / morceaux) * (0.55 + Math.random() * 0.4), 0.42 + Math.random() * 0.3, ton,
        );
      }
    }
    const o = this.prochaineOnde;
    this.prochaineOnde = (o + 1) % NB_ONDES;
    this.ox[o] = x; this.oy[o] = y; this.ovie[o] = 1; this.ocoul[o] = ton; this.oforme[o] = forme;
  }

  /** Deux courtes étincelles au point de contact, dans le sens du rebond. */
  etincelle(x: number, y: number, dx: number, dy: number, couleur: string): void {
    const ton = this.indice(couleur);
    for (const ecart of ECARTS) {
      const vx = (dx - dy * ecart) * 5;
      const vy = (dy + dx * ecart) * 5;
      this.eclat(x, y, vx, vy, Math.atan2(vy, vx), 0, 0.13, 0.16, ton);
    }
  }

  /** Bonus ramassé en (colonne x, rangée y) : son losange éclate et le gain s'élève. */
  gagner(x: number, y: number, couleur: string, eclats: boolean): void {
    const i = this.prochainGain;
    this.prochainGain = (i + 1) % NB_GAINS;
    this.gx[i] = x + 0.5; this.gy[i] = y + 0.5; this.gvie[i] = 1;
    this.actifs = true;
    if (!eclats) return;
    const ton = this.indice(couleur);
    for (let k = 0; k < 8; k++) {
      const a = (k + 0.5) * (Math.PI / 4);
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      this.eclat(x + 0.5 + ux * 0.25, y + 0.5 + uy * 0.25, ux * 4.5, uy * 4.5, a, 0, 0.16, 0.26, ton);
    }
  }

  retour(x: number, vers: number): void {
    const i = this.prochainRetour;
    this.prochainRetour = (i + 1) % NB_RETOURS;
    this.rde[i] = x;
    this.rvie[i] = 1;
    this.versRetour = vers;
    this.actifs = true;
  }

  /** Rend true tant qu'il reste quelque chose à dessiner. */
  avancer(dt: number): boolean {
    if (!this.actifs) return false;
    let actifs = false;
    for (let i = 0; i < NB_ECLATS; i++) {
      if (this.evie[i]! <= 0) continue;
      this.evie[i]! -= dt;
      this.evy[i]! += PESANTEUR * dt * (this.eva[i] === 0 ? 0 : 0.55);
      this.ex[i]! += this.evx[i]! * dt;
      this.ey[i]! += this.evy[i]! * dt;
      this.ea[i]! += this.eva[i]! * dt;
      actifs = true;
    }
    for (let i = 0; i < NB_ONDES; i++) if (this.ovie[i]! > 0) { this.ovie[i]! -= dt * 4.2; actifs = true; }
    for (let i = 0; i < NB_RETOURS; i++) if (this.rvie[i]! > 0) { this.rvie[i]! -= dt * 6.5; actifs = true; }
    for (let i = 0; i < NB_GAINS; i++) if (this.gvie[i]! > 0) { this.gvie[i]! -= dt * 1.5; actifs = true; }
    this.actifs = actifs;
    return actifs;
  }

  dessiner(ctx: Pinceau, g: Geometrie, s: Sprites, accent: string): void {
    if (!this.actifs) return;
    const c = g.cellule;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "butt";
    for (let i = 0; i < NB_ONDES; i++) {
      const vie = this.ovie[i]!;
      if (vie <= 0) continue;
      const taille = c * (1.42 - 0.42 * vie);
      const decalage = (c - taille) / 2;
      ctx.beginPath();
      tracerPortion(ctx, CONTOURS[this.oforme[i]!], taille, g.gauche + this.ox[i]! * c + decalage, g.haut + this.oy[i]! * c + decalage, 0, 1);
      ctx.globalAlpha = vie * vie;
      ctx.lineWidth = 1 + 6 * vie;
      ctx.strokeStyle = this.couleurs[this.ocoul[i]!]!;
      ctx.stroke();
    }
    for (let i = 0; i < NB_ECLATS; i++) {
      const vie = this.evie[i]!;
      if (vie <= 0) continue;
      const u = vie / this.etot[i]!;
      const demi = (this.el[i]! * c) / 2;
      const ux = Math.cos(this.ea[i]!) * demi;
      const uy = Math.sin(this.ea[i]!) * demi;
      const x = g.gauche + this.ex[i]! * c;
      const y = g.haut + this.ey[i]! * c;
      ctx.beginPath();
      ctx.moveTo(x - ux, y - uy);
      ctx.lineTo(x + ux, y + uy);
      ctx.globalAlpha = 0.35 * u;
      ctx.lineWidth = c * 0.16;
      ctx.strokeStyle = this.couleurs[this.ecoul[i]!]!;
      ctx.stroke();
      ctx.globalAlpha = Math.min(1, u * 1.6);
      ctx.lineWidth = c * 0.05;
      ctx.strokeStyle = this.coeurs[this.ecoul[i]!]!;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
    const image = s.bille(accent);
    for (let i = 0; i < NB_RETOURS; i++) {
      const vie = this.rvie[i]!;
      if (vie <= 0) continue;
      const u = 1 - vie;
      const x = this.rde[i]! + (this.versRetour - this.rde[i]!) * u * u * (3 - 2 * u);
      ctx.globalAlpha = 0.35 + 0.65 * vie;
      ctx.drawImage(image, g.gauche + x * c - s.cote / 2, g.haut + SOL * c - s.cote / 2, s.cote, s.cote);
    }
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.font = `700 ${Math.round(c * 0.42)}px 'Vif Texte', sans-serif`;
    for (let i = 0; i < NB_GAINS; i++) {
      const vie = this.gvie[i]!;
      if (vie <= 0) continue;
      const x = g.gauche + this.gx[i]! * c;
      const y = g.haut + (this.gy[i]! + 0.14 - 0.75 * (1 - vie * vie)) * c;
      ctx.globalAlpha = Math.min(1, vie * 2.2);
      ctx.lineWidth = c * 0.1;
      ctx.strokeStyle = FOND;
      ctx.strokeText("+1", x, y);
      ctx.fillStyle = accent;
      ctx.fillText("+1", x, y);
    }
    ctx.globalAlpha = 1;
  }
}
const ECARTS: readonly number[] = [-0.7, 0.7];
