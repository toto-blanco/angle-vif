/** Les quatre canevas superposés d'une scène, du panneau aux billes, et la bande d'alerte animée par CSS. */
import { COLONNES, RANGEE_LIGNE } from "../../constantes.ts";
import { BORD_LUMIERE, HAUTEUR_LUMIERE, LARGEUR_LUMIERE } from "./fond.ts";
import { versY } from "./geometrie.ts";
import type { Geometrie } from "./geometrie.ts";
import { contexte } from "./neon.ts";
import type { Pinceau } from "./neon.ts";

export class Calques {
  readonly fond = document.createElement("canvas");
  readonly lumiere = document.createElement("canvas");
  readonly pieces = document.createElement("canvas");
  readonly dessus = document.createElement("canvas");
  readonly pFond: Pinceau = contexte(this.fond);
  readonly pLumiere: Pinceau = contexte(this.lumiere);
  readonly pPieces: Pinceau = contexte(this.pieces);
  readonly pDessus: Pinceau = contexte(this.dessus);
  private readonly racine = document.createElement("div");
  private readonly alerte = document.createElement("div");
  /** Force de la secousse, de 1 à 0. */
  private secousse = 0;

  constructor(conteneur: HTMLElement) {
    this.racine.className = "calques";
    this.alerte.className = "alerte-ligne";
    this.lumiere.width = LARGEUR_LUMIERE;
    this.lumiere.height = HAUTEUR_LUMIERE;
    this.racine.append(this.fond, this.lumiere, this.alerte, this.pieces, this.dessus);
    conteneur.prepend(this.racine);
  }

  /** « fine » pour les nombres, « moyenne » pour ce qui bouge ou reste flou. */
  dimensionner(g: Geometrie, fine: number, moyenne: number): void {
    for (const [toile, d] of [[this.fond, moyenne], [this.pieces, fine], [this.dessus, moyenne]] as const) {
      toile.width = Math.round(g.largeur * d);
      toile.height = Math.round(g.hauteur * d);
      contexte(toile).setTransform(toile.width / g.largeur, 0, 0, toile.height / g.hauteur, 0, 0);
    }
    const c = g.cellule;
    const largeur = (COLONNES + 2 * BORD_LUMIERE) * c;
    // La lumière tombe un peu sous les tubes : ils sont montés devant le panneau, pas dessus.
    Object.assign(this.lumiere.style, {
      left: `${g.gauche - BORD_LUMIERE * c}px`, top: `${g.haut - (1 + BORD_LUMIERE) * c + c * 0.16}px`,
      width: `${largeur}px`, height: `${(HAUTEUR_LUMIERE / LARGEUR_LUMIERE) * largeur}px`,
    });
    const y = versY(g, RANGEE_LIGNE);
    Object.assign(this.alerte.style, { left: `${g.gauche}px`, top: `${y}px`, width: `${COLONNES * c}px`, height: `${g.sol - y}px` });
  }

  alerter(active: boolean): void {
    this.alerte.classList.toggle("active", active);
  }

  /** Une seule secousse à la fois : une série de casses ne fait pas trembler l'écran en continu. */
  secouer(): void {
    if (this.secousse <= 0) this.secousse = 1;
  }

  /** true tant que l'écran tremble. */
  avancer(dt: number): boolean {
    if (this.secousse <= 0) return false;
    this.secousse = Math.max(0, this.secousse - dt * 7);
    const force = this.secousse * this.secousse * 2.6;
    const phase = this.secousse * 24;
    this.racine.style.transform = this.secousse > 0
      ? `translate(${(Math.sin(phase) * force).toFixed(2)}px,${(Math.cos(phase * 0.8) * force).toFixed(2)}px)` : "";
    return true;
  }

  detruire(): void {
    this.racine.remove();
  }
}
