/** Images pré-dessinées des pièces et des billes, halo compris. Créées à la première demande, gardées par taille de case. */
import { RAYON, RAYON_PORTAIL } from "../../constantes.ts";
import type { Forme } from "../../contrat.d.ts";
import { COULEUR_PIECE, FOND, melanger, transparent } from "../couleurs.ts";
import { allumer, CONTOURS, nouvelleToile, tracerPortion, verre } from "./neon.ts";
import type { Pinceau } from "./neon.ts";

/** Débord du halo autour de la case. */
export const DEBORD = 0.38;
/** Niveaux d'allumage distincts : assez pour paraître continus, peu d'images à garder. */
const PAS = 16;
/** Au-delà, on repart de zéro au tableau suivant : une image pèse environ 280 Ko. */
const IMAGES_MAX = 150;
/** Même règle en pleine partie sans fin, où les nombres défilent : surtout de petites images de 40 Ko. */
const IMAGES_MAX_PARTIE = 700;
const FORMES: readonly Forme[] = ["carre", "hg", "hd", "bd", "bg"];
export type TypeBrique = "simple" | "blindee" | "soigneuse" | "marcheuse";
const BRIQUES: readonly TypeBrique[] = ["simple", "blindee", "soigneuse", "marcheuse"];

/** Familles de clés numériques : aucune chaîne créée pendant une volée. */
const FAMILLE = { frappe: 10_000, mur: 11_000, portail: 12_000, bonus: 13_000, nombre: 100_000 } as const;
const POLICE = "'Vif Texte', sans-serif";

export class Sprites {
  readonly cellule: number;
  readonly densite: number;
  readonly cote: number;
  readonly largeurNombre: number;
  readonly hauteurNombre: number;
  private readonly cache = new Map<number, HTMLCanvasElement>();
  private readonly billes = new Map<string, HTMLCanvasElement>();

  constructor(cellule: number, densite: number) {
    this.cellule = cellule;
    this.densite = densite;
    this.cote = cellule * (1 + 2 * DEBORD);
    this.largeurNombre = Math.ceil(cellule * 0.96);
    this.hauteurNombre = Math.ceil(cellule * 0.56);
  }

  /** Entre deux tableaux : rend la mémoire si trop d'images se sont accumulées. */
  alleger(enPartie = false): void {
    if (this.cache.size > (enPartie ? IMAGES_MAX_PARTIE : IMAGES_MAX)) this.cache.clear();
  }

  /**
   * Crée d'avance les images que la prochaine volée peut demander, tant que « encore » le permet.
   * Rend true quand tout est prêt.
   */
  preparer(briques: readonly { type: string; forme: Forme; pv: number; pvMax: number; corps: number }[], encore: () => boolean): boolean {
    for (const b of briques) {
      const type = BRIQUES.find((t) => t === b.type);
      if (!type) continue;
      this.frappe(b.forme);
      for (let pv = b.pv; pv > 0; pv--) {
        if (!encore()) return false;
        this.brique(type, b.forme, pv / b.pvMax);
        this.nombre(pv, type, b.corps);
      }
    }
    return true;
  }

  /** Brique dont la part allumée du contour vaut « part » (0 à 1). */
  brique(type: TypeBrique, forme: Forme, part: number): HTMLCanvasElement {
    const pas = part >= 1 ? PAS : Math.max(0, Math.min(PAS - 1, Math.ceil(part * PAS)));
    const cle = BRIQUES.indexOf(type) * 1000 + FORMES.indexOf(forme) * 100 + pas;
    return this.cache.get(cle) ?? this.creer(cle, (ctx) => dessinerBrique(ctx, forme, COULEUR_PIECE[type], pas / PAS, this.cellule));
  }

  /** Éclair blanc posé un instant sur une brique touchée. */
  frappe(forme: Forme): HTMLCanvasElement {
    const cle = FAMILLE.frappe + FORMES.indexOf(forme);
    return this.cache.get(cle) ?? this.creer(cle, (ctx) => {
      const c = this.cellule;
      const chemin = (): void => tracerPortion(ctx, CONTOURS[forme], c, 0, 0, 0, 1);
      ctx.beginPath();
      chemin();
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fill();
      allumer(ctx, chemin, "#ffffff", c * 0.075);
    });
  }

  mur(forme: Forme): HTMLCanvasElement {
    const cle = FAMILLE.mur + FORMES.indexOf(forme);
    return this.cache.get(cle) ?? this.creer(cle, (ctx) => dessinerMur(ctx, forme, this.cellule));
  }

  portail(paire: 0 | 1): HTMLCanvasElement {
    const cle = FAMILLE.portail + paire;
    return this.cache.get(cle) ?? this.creer(cle, (ctx) => dessinerPortail(ctx, paire, this.cellule));
  }

  bonus(): HTMLCanvasElement {
    return this.cache.get(FAMILLE.bonus) ?? this.creer(FAMILLE.bonus, (ctx) => dessinerBonus(ctx, this.cellule));
  }

  /** Nombre de PV cerné de sombre ; corps en fraction de case. */
  nombre(pv: number, type: TypeBrique, corps: number): HTMLCanvasElement {
    const cle = FAMILLE.nombre + Math.min(pv, 9999) * 1000 + BRIQUES.indexOf(type) * 100 + Math.round(corps * 100);
    const existant = this.cache.get(cle);
    if (existant) return existant;
    const [toile, ctx] = nouvelleToile(this.largeurNombre * this.densite, this.hauteurNombre * this.densite);
    ctx.scale(this.densite, this.densite);
    const taille = corps * this.cellule * (pv >= 1000 ? 0.62 : pv >= 100 ? 0.8 : 1);
    const [x, y] = [this.largeurNombre / 2, this.hauteurNombre / 2 + taille * 0.345];
    ctx.font = `700 ${taille.toFixed(1)}px ${POLICE}`;
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = this.cellule * 0.075;
    ctx.strokeStyle = FOND;
    ctx.strokeText(String(pv), x, y);
    ctx.fillStyle = type === "simple" ? "#F1F4FF" : melanger(COULEUR_PIECE[type], "#ffffff", 0.8);
    ctx.fillText(String(pv), x, y);
    this.cache.set(cle, toile);
    return toile;
  }

  bille(couleur: string): HTMLCanvasElement {
    const existante = this.billes.get(couleur);
    if (existante) return existante;
    const [toile, ctx] = nouvelleToile(this.cote * this.densite, this.cote * this.densite);
    const [centre, rayon] = [(this.cote / 2) * this.densite, RAYON * this.cellule * this.densite];
    const halo = ctx.createRadialGradient(centre, centre, rayon * 0.6, centre, centre, rayon * 3.4);
    halo.addColorStop(0, transparent(couleur, 0.55));
    halo.addColorStop(0.35, transparent(couleur, 0.16));
    halo.addColorStop(1, transparent(couleur, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, toile.width, toile.height);
    ctx.beginPath();
    ctx.arc(centre, centre, rayon * 0.94, 0, Math.PI * 2);
    ctx.fillStyle = melanger(couleur, "#ffffff", 0.35);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(centre, centre, rayon * 0.66, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    this.billes.set(couleur, toile);
    return toile;
  }

  private creer(cle: number, dessin: (ctx: Pinceau) => void): HTMLCanvasElement {
    const [toile, ctx] = nouvelleToile(this.cote * this.densite, this.cote * this.densite);
    ctx.scale(this.densite, this.densite);
    ctx.translate(DEBORD * this.cellule, DEBORD * this.cellule);
    dessin(ctx);
    this.cache.set(cle, toile);
    return toile;
  }
}

/** part = 0 : tube entièrement éteint. */
export function dessinerBrique(ctx: Pinceau, forme: Forme, couleur: string, part: number, c: number): void {
  const contour = CONTOURS[forme];
  const entier = (): void => tracerPortion(ctx, contour, c, 0, 0, 0, 1);
  ctx.beginPath();
  entier();
  ctx.fillStyle = melanger(FOND, couleur, 0.05 + 0.06 * part);
  ctx.fill();
  verre(ctx, entier, couleur, c * 0.07);
  if (part <= 0) return;
  const demi = part >= 1 ? 0.5 : Math.max(0.045, part / 2);
  // Un tube presque vide s'affaiblit aussi en intensité : l'œil trie les briques fragiles sans lire les nombres.
  allumer(ctx, () => tracerPortion(ctx, contour, c, 0, 0, 0.5 - demi, 0.5 + demi), couleur, c * 0.07, 0.72 + 0.28 * part);
}

/** Plaque de métal mat, hachurée, sans lumière propre : tout le contraire d'une brique. */
export function dessinerMur(ctx: Pinceau, forme: Forme, c: number): void {
  const chemin = (): void => tracerPortion(ctx, CONTOURS[forme], c, 0, 0, 0, 1);
  ctx.save();
  ctx.beginPath();
  chemin();
  ctx.fillStyle = "#1B2133";
  ctx.fill();
  ctx.clip();
  ctx.beginPath();
  for (let i = -1; i < 1; i += 0.19) {
    ctx.moveTo(i * c, c);
    ctx.lineTo((i + 1) * c, 0);
  }
  ctx.lineWidth = c * 0.055;
  ctx.strokeStyle = COULEUR_PIECE.mur;
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  chemin();
  ctx.lineJoin = "miter";
  ctx.lineWidth = Math.max(1.5, c * 0.045);
  ctx.strokeStyle = "#68718F";
  ctx.stroke();
}

export function dessinerPortail(ctx: Pinceau, paire: 0 | 1, c: number): void {
  const couleur = COULEUR_PIECE.portail;
  const rayon = RAYON_PORTAIL * c;
  const anneau = (r: number) => (): void => { ctx.moveTo(c / 2 + r, c / 2); ctx.arc(c / 2, c / 2, r, 0, Math.PI * 2); };
  const fond = ctx.createRadialGradient(c / 2, c / 2, 0, c / 2, c / 2, rayon);
  fond.addColorStop(0, "#05060D");
  fond.addColorStop(1, melanger(FOND, couleur, 0.28));
  ctx.beginPath();
  anneau(rayon)();
  ctx.fillStyle = fond;
  ctx.fill();
  allumer(ctx, anneau(rayon), couleur, c * 0.06);
  if (paire === 1) {
    ctx.beginPath();
    anneau(rayon * 0.78)();
    ctx.lineWidth = c * 0.022;
    ctx.strokeStyle = couleur;
    ctx.stroke();
  }
  // Chiffre romain tracé, pour rester net à toutes les tailles.
  const [h, e] = [c * 0.115, c * 0.055];
  ctx.beginPath();
  for (const x of paire === 0 ? [0] : [-e, e]) {
    ctx.moveTo(c / 2 + x, c / 2 - h);
    ctx.lineTo(c / 2 + x, c / 2 + h);
  }
  const patte = paire === 0 ? c * 0.05 : c * 0.11;
  for (const y of [-h, h]) {
    ctx.moveTo(c / 2 - patte, c / 2 + y);
    ctx.lineTo(c / 2 + patte, c / 2 + y);
  }
  ctx.lineCap = "butt";
  ctx.lineWidth = c * 0.035;
  ctx.strokeStyle = "#EDE7FF";
  ctx.stroke();
}

/** Losange clair marqué « +1 » : ni la forme ni la couleur d'une brique. Ses pointes disent où la bille doit passer. */
export function dessinerBonus(ctx: Pinceau, c: number): void {
  const [m, r] = [c / 2, c * 0.38];
  const chemin = (): void => { ctx.moveTo(m, m - r); ctx.lineTo(m + r, m); ctx.lineTo(m, m + r); ctx.lineTo(m - r, m); ctx.closePath(); };
  ctx.beginPath();
  chemin();
  ctx.fillStyle = melanger(FOND, COULEUR_PIECE.bonus, 0.12);
  ctx.fill();
  allumer(ctx, chemin, COULEUR_PIECE.bonus, c * 0.05);
  const taille = c * 0.315;
  ctx.font = `700 ${taille.toFixed(1)}px ${POLICE}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("+1", m - c * 0.012, m + taille * 0.345);
}
