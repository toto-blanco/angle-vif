/** Lecture d'une volée calculée d'avance : un curseur par bille dans son trajet. Aucune allocation par image. */
import { ACCELERATIONS, BILLES_MAX, FACTEUR_DOIGT, RAYON, VITESSE } from "../../constantes.ts";
import type { Evenement, Volee } from "../../contrat.d.ts";
import { versX, versY } from "./geometrie.ts";
import type { Geometrie } from "./geometrie.ts";
import type { Pinceau } from "./neon.ts";
import type { Sprites } from "./sprites.ts";

/** Cases parcourues par seconde à l'instant simulé t. */
export function facteur(t: number, rapide: boolean): number {
  if (rapide) return FACTEUR_DOIGT;
  let f: number = 1;
  for (const palier of ACCELERATIONS) if (t >= palier.des) f = palier.facteur;
  return f;
}

/** Durée réelle d'une volée, en secondes, accélérations comprises (CA-07). */
export function dureeReelle(duree: number, rapide: boolean): number {
  if (rapide) return duree / (VITESSE * FACTEUR_DOIGT);
  let secondes = 0;
  ACCELERATIONS.forEach((palier, i) => {
    const fin = ACCELERATIONS[i + 1]?.des ?? Infinity;
    const portion = Math.max(0, Math.min(duree, fin) - palier.des);
    secondes += portion / (VITESSE * palier.facteur);
  });
  return secondes;
}

export class LecteurVolee {
  volee: Volee | null = null;
  t = 0;
  /** Position de la dernière bille lue par lire(). */
  x = 0;
  y = 0;
  private suivant = 0;
  private readonly curseurs = new Int32Array(BILLES_MAX);

  charger(volee: Volee): void {
    this.volee = volee;
    this.t = 0;
    this.suivant = 0;
    this.curseurs.fill(0);
  }

  get nombre(): number {
    return this.volee ? this.volee.trajets.length : 0;
  }

  /** Avance et signale chaque événement franchi, dans l'ordre. Rend true une fois la volée terminée. */
  avancer(cases: number, signaler: (e: Evenement) => void): boolean {
    const volee = this.volee;
    if (!volee) return true;
    this.t = Math.min(volee.duree, this.t + cases);
    const liste = volee.evenements;
    while (this.suivant < liste.length && liste[this.suivant]!.t <= this.t) signaler(liste[this.suivant++]!);
    if (this.t < volee.duree) return false;
    while (this.suivant < liste.length) signaler(liste[this.suivant++]!);
    return true;
  }

  /** Place x et y sur la bille ; false si elle n'est pas en vol. */
  lire(bille: number): boolean {
    const trajet = this.volee!.trajets[bille]!;
    const dernier = trajet.length - 3;
    if (this.t < trajet[0]! || this.t >= trajet[dernier]!) return false;
    let i = this.curseurs[bille]!;
    while (i < dernier && trajet[i + 3]! <= this.t) i += 3;
    this.curseurs[bille] = i;
    const duree = trajet[i + 3]! - trajet[i]!;
    const u = duree > 0 ? (this.t - trajet[i]!) / duree : 0;
    this.x = trajet[i + 1]! + (trajet[i + 4]! - trajet[i + 1]!) * u;
    this.y = trajet[i + 2]! + (trajet[i + 5]! - trajet[i + 2]!) * u;
    return true;
  }

  /** Ajoute au chemin la traînée exacte de la bille lue, angles compris, sur « longueur » cases en arrière. */
  tracerTrainee(ctx: Pinceau, g: Geometrie, bille: number, longueur: number): void {
    const trajet = this.volee!.trajets[bille]!;
    let i = this.curseurs[bille]!;
    let reste = longueur;
    let x = this.x;
    let y = this.y;
    const c = g.cellule;
    ctx.moveTo(g.gauche + x * c, g.haut + y * c);
    let t = this.t;
    while (reste > 0 && i >= 0) {
      const ta = trajet[i]!;
      const ax = trajet[i + 1]!;
      const ay = trajet[i + 2]!;
      const long = t - ta;
      if (long <= 1e-9) { // saut de portail : la traînée reprend de l'autre côté
        ctx.moveTo(g.gauche + ax * c, g.haut + ay * c);
      } else {
        const u = Math.min(1, reste / long);
        ctx.lineTo(g.gauche + (x + (ax - x) * u) * c, g.haut + (y + (ay - y) * u) * c);
        reste -= long;
      }
      x = ax;
      y = ay;
      t = ta;
      i -= 3;
    }
  }
}

/** Passes superposées, [longueur, opacité, largeur] : la traînée s'affine et pâlit sans marche visible. */
type Passes = readonly (readonly [number, number, number])[];
const TRAINEE_FINE: Passes = [[1, 0.07, 0.24], [0.8, 0.08, 0.38], [0.6, 0.1, 0.52], [0.42, 0.13, 0.66], [0.24, 0.18, 0.8]];
/** Au-delà de 32 billes (avalanche), les traînées se confondent : deux passes suffisent et coûtent moitié moins. */
const TRAINEE_SIMPLE: Passes = [[0.8, 0.14, 0.34], [0.35, 0.24, 0.7]];
const BILLES_TRAINEE_FINE = 32;

/** vitesse = facteur en cours, qui allonge les traînées ; 0 : sans traînée. */
export function dessinerBilles(ctx: Pinceau, g: Geometrie, lecteur: LecteurVolee, s: Sprites, accent: string, vitesse: number): void {
  const n = Math.min(lecteur.nombre, BILLES_MAX);
  if (vitesse > 0) {
    const longueur = 0.8 + 0.4 * vitesse;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = accent;
    for (const [part, opacite, largeur] of n > BILLES_TRAINEE_FINE ? TRAINEE_SIMPLE : TRAINEE_FINE) {
      ctx.beginPath();
      for (let b = 0; b < n; b++) if (lecteur.lire(b)) lecteur.tracerTrainee(ctx, g, b, longueur * part);
      ctx.globalAlpha = opacite;
      ctx.lineWidth = RAYON * 2 * g.cellule * largeur;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  const image = s.bille(accent);
  for (let b = 0; b < n; b++) {
    if (lecteur.lire(b)) ctx.drawImage(image, versX(g, lecteur.x) - s.cote / 2, versY(g, lecteur.y) - s.cote / 2, s.cote, s.cote);
  }
}
