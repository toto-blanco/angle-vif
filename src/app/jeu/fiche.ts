/** Fiche d'une pièce : une phrase, et une démonstration jouée par le vrai moteur sur un petit bout de plateau. */
import { COLONNES, RAYON, SOL } from "../../constantes.ts";
import type { EtatPartie, IndiceAngle, Nouveaute, Piece } from "../../contrat.d.ts";
import { moteur } from "../branchement.ts";
import { COULEUR_PIECE } from "../couleurs.ts";
import { bouton, h } from "../dom.ts";
import type { Geometrie } from "../rendu/geometrie.ts";
import { Scene } from "../rendu/scene.ts";
import { NOM_PIECE, PHRASE_PIECE } from "../textes.ts";

interface Demo { readonly pieces: readonly Piece[]; readonly billes: number; readonly tirX: number; readonly angles: readonly IndiceAngle[] }

const simple = (id: number, colonne: number, rangee: number, pv: number, pvMax = pv): Piece => ({ type: "simple", id, colonne, rangee, pv, pvMax, forme: "carre" });
const VERTICAL = 160;

const DEMOS: Readonly<Record<Nouveaute, Demo>> = {
  triangle: {
    pieces: [{ type: "simple", id: 1, colonne: 2, rangee: 6, pv: 12, pvMax: 12, forme: "hg" }, simple(2, 5, 6, 8)],
    billes: 3, tirX: 2.4, angles: [VERTICAL, VERTICAL],
  },
  mur: {
    pieces: [{ type: "mur", id: 1, colonne: 3, rangee: 7, forme: "carre" }, { type: "mur", id: 2, colonne: 5, rangee: 7, forme: "bg" }, simple(3, 3, 6, 15)],
    billes: 3, tirX: 3.5, angles: [VERTICAL, 103],
  },
  portail: {
    pieces: [{ type: "portail", id: 1, colonne: 1, rangee: 7, paire: 0 }, { type: "portail", id: 2, colonne: 5, rangee: 8, paire: 0 },
      { type: "mur", id: 3, colonne: 1, rangee: 6, forme: "carre" }, simple(4, 5, 6, 10)],
    billes: 3, tirX: 1.5, angles: [VERTICAL, VERTICAL],
  },
  blindee: {
    pieces: [{ type: "blindee", id: 1, colonne: 3, rangee: 6, pv: 12, pvMax: 12, forme: "carre", face: 2 }],
    billes: 3, tirX: 3.5, angles: [VERTICAL, VERTICAL, VERTICAL],
  },
  soigneuse: {
    pieces: [{ type: "soigneuse", id: 1, colonne: 3, rangee: 6, pv: 6, pvMax: 6, forme: "carre" }, simple(2, 2, 6, 4, 12), simple(3, 4, 6, 9, 12)],
    billes: 3, tirX: 2.5, angles: [VERTICAL, VERTICAL],
  },
  marcheuse: {
    pieces: [{ type: "marcheuse", id: 1, colonne: 2, rangee: 7, pv: 9, pvMax: 9, forme: "carre", cap: 1 }, { type: "mur", id: 2, colonne: 5, rangee: 7, forme: "carre" }],
    billes: 2, tirX: 0.6, angles: [VERTICAL, VERTICAL, VERTICAL, VERTICAL],
  },
};

const HAUT_VISIBLE = 5.55;
/** Pause avant chaque tir : le temps de lire le prochain coup annoncé. */
const LECTURE = 850;

export interface Fiche { readonly element: HTMLElement; fermer(): void }

export function ouvrirFiche(piece: Nouveaute, compris: () => void): Fiche {
  const cadre = h("div", { classe: "demo", attributs: { "aria-hidden": "true" } });
  const lecteur = new LecteurDemo(cadre, DEMOS[piece], couleurDemo(piece));
  const element = h("div", { classe: "feuille fiche", attributs: { role: "dialog", "aria-label": NOM_PIECE[piece] } },
    h("h2", { texte: NOM_PIECE[piece] }), cadre, h("p", { texte: PHRASE_PIECE[piece] }), bouton("Compris", compris, "plein"));
  return { element, fermer: () => lecteur.arreter() };
}

const couleurDemo = (piece: Nouveaute): string => (piece === "mur" || piece === "triangle" ? "#FFD84A" : COULEUR_PIECE[piece] === "#22D3EE" ? "#C4F23C" : "#FFE6C7");

/** Joue les tirs de la démonstration en boucle, tant que la fiche est ouverte. */
class LecteurDemo {
  private readonly scene: Scene;
  private readonly demo: Demo;
  private readonly accent: string;
  private minuterie = 0;

  constructor(cadre: HTMLElement, demo: Demo, accent: string) {
    this.demo = demo;
    this.accent = accent;
    this.scene = new Scene(cadre, {}, { densiteMax: 3, instrument: true });
    const cellule = Math.min(50, Math.floor((window.innerWidth - 48) / COLONNES));
    const largeur = COLONNES * cellule + 16;
    const hauteur = Math.round((SOL + 0.62 - HAUT_VISIBLE) * cellule);
    const g: Geometrie = {
      largeur, hauteur, cellule, rangeesHautes: 0, gauche: 8, haut: Math.round(-HAUT_VISIBLE * cellule),
      sol: Math.round((SOL + RAYON - HAUT_VISIBLE) * cellule),
    };
    cadre.style.width = `${largeur}px`;
    cadre.style.height = `${hauteur}px`;
    this.scene.dimensionner(g);
    this.boucler();
  }

  private boucler(): void {
    const { pieces, billes, tirX, angles } = this.demo;
    const depart: EtatPartie = {
      mode: "campagne", tableau: "c0.1.1", billes, tirsRestants: angles.length + 1, tirsJoues: 0, tirX, pieces,
      compteurs: { degats: 0, pvSoignes: 0, coupsSurBlindage: 0 }, infini: null, issue: { etat: "en-cours" },
    };
    this.tirer(depart, 0);
  }

  private tirer(etat: EtatPartie, rang: number): void {
    const angle = this.demo.angles[rang];
    const fixe: EtatPartie = { ...etat, tirX: this.demo.tirX };
    this.scene.montrer(fixe, moteur.prochainCoup(fixe), { accent: this.accent, ligne: false, tirs: null }, { allumer: rang === 0 });
    this.minuterie = window.setTimeout(() => {
      if (angle === undefined || fixe.issue.etat !== "en-cours") return this.boucler();
      const tour = moteur.jouerTour(fixe, angle);
      this.scene.jouer(tour, null, () => this.tirer(tour.apres, rang + 1));
    }, LECTURE);
  }

  arreter(): void {
    clearTimeout(this.minuterie);
    this.scene.detruire();
  }
}
