/**
 * États déjà atteints dans un tableau, partagés par toutes les parties simulées : une branche par angle joué,
 * et la valeur de chaque angle calculée une seule fois. C'est ce qui rend 200 parties abordables.
 */
import { BILLES_MAX, COLONNES, NB_ANGLES, RANGEES_INFINI_DEPART } from "../constantes.ts";
import type { EtatPartie, IndiceAngle, ModeSansFin } from "../contrat.d.ts";
import { DX, DY } from "../moteur/angles.ts";
import { rangeeDe } from "../moteur/infini.ts";
import { appliquerPhase, bilanPhase } from "../moteur/phase.ts";
import { chargerPieces, copierPlateau, creerPlateau, NB_CASES, SIMPLE, type Plateau } from "../moteur/plateau.ts";
import { bilan, simulerVolee } from "../moteur/volee.ts";

export const VALEUR_VICTOIRE = -1000;
export const VALEUR_LIGNE = 1e6;

export interface Noeud {
  readonly plateau: Plateau;
  readonly tirX: number;
  readonly billes: number;
  /** null sans fin. */
  readonly tirsRestants: number | null;
  readonly vague: number;
  readonly fin: "victoire" | "defaite" | null;
  /** Valeur de l'état lui-même s'il est final. */
  readonly valeur: number;
  /** Valeur de l'état obtenu par chaque angle ; NaN tant qu'il n'a pas été essayé. */
  readonly valeurs: Float64Array;
  readonly enfants: Map<IndiceAngle, Noeud>;
}

/** Ce qui ne change pas d'un tour à l'autre. */
export interface Partie {
  /** Mode et graine d'une partie sans fin, ou null. */
  readonly sansFin: { readonly mode: ModeSansFin; readonly graine: number } | null;
  /** Ce que vaut un bonus ramassé, en PV restants : quelques tours plus tard, une bille en retire bien plus d'un. */
  readonly valeurBonus: number;
  readonly racine: Noeud;
}

const essai = creerPlateau();
const entree = creerPlateau();
let entreeCle = "";

/** Rangée qui entrera à la prochaine phase, gardée d'un appel à l'autre. */
function entreeDe(partie: Partie, vague: number): Plateau | null {
  if (!partie.sansFin) return null;
  const { mode, graine } = partie.sansFin;
  const cle = `${mode}/${graine}/${vague}`;
  if (cle !== entreeCle) {
    chargerPieces(entree, rangeeDe(mode, graine, vague + RANGEES_INFINI_DEPART));
    entreeCle = cle;
  }
  return entree;
}

export function commencer(etat: EtatPartie, valeurBonus = 60): Partie {
  const plateau = creerPlateau();
  chargerPieces(plateau, etat.pieces);
  return {
    sansFin: etat.infini ? { mode: etat.mode as ModeSansFin, graine: etat.infini.graine } : null, valeurBonus,
    racine: noeud(plateau, etat.tirX, etat.billes, etat.tirsRestants, etat.infini?.vague ?? 0, null, 0),
  };
}

function noeud(
  plateau: Plateau, tirX: number, billes: number, tirsRestants: number | null, vague: number, fin: Noeud["fin"], valeur: number,
): Noeud {
  return { plateau, tirX, billes, tirsRestants, vague, fin, valeur, valeurs: new Float64Array(fin ? 0 : NB_ANGLES).fill(NaN), enfants: new Map() };
}

/** Ce qu'il reste à faire : PV + 2 par brique, pondéré par la hauteur en infini. À minimiser. */
export function reste(p: Plateau, infini: boolean): number {
  let somme = 0;
  for (let k = 0; k < NB_CASES; k++) {
    if ((p.code[k]! & 7) < SIMPLE) continue;
    somme += (p.pv[k]! + 2) * (infini ? 1 + Math.floor(k / COLONNES) / 3 : 1);
  }
  return somme;
}

let finEssai: Noeud["fin"] = null;

/** Joue un tour sur « essai » et rend sa valeur. */
function simuler(partie: Partie, n: Noeud, angle: IndiceAngle): number {
  copierPlateau(n.plateau, essai);
  simulerVolee(essai, n.tirX, DX[angle]!, DY[angle]!, n.billes, partie.sansFin !== null, null);
  finEssai = null;
  if (bilan.victoire) {
    finEssai = "victoire";
    return VALEUR_VICTOIRE - (n.tirsRestants! - 1);
  }
  if (n.tirsRestants === 1) {
    finEssai = "defaite";
    return reste(essai, false);
  }
  appliquerPhase(essai, entreeDe(partie, n.vague), null);
  if (bilanPhase.surLigne > 0) {
    finEssai = "defaite";
    return VALEUR_LIGNE;
  }
  return reste(essai, partie.sansFin !== null) - partie.valeurBonus * bilan.bonus;
}

export function evaluer(partie: Partie, n: Noeud, angle: IndiceAngle): number {
  let v = n.valeurs[angle]!;
  if (v !== v) n.valeurs[angle] = v = simuler(partie, n, angle);
  return v;
}

export function jouer(partie: Partie, n: Noeud, angle: IndiceAngle): Noeud {
  let enfant = n.enfants.get(angle);
  if (enfant) return enfant;
  const valeur = simuler(partie, n, angle);
  n.valeurs[angle] = valeur;
  const plateau = creerPlateau();
  copierPlateau(essai, plateau);
  const perdu = finEssai === "defaite";
  enfant = noeud(plateau, bilan.tirX, Math.min(BILLES_MAX, n.billes + bilan.bonus), n.tirsRestants === null ? null : n.tirsRestants - 1, n.vague + (perdu ? 0 : 1), finEssai, valeur);
  n.enfants.set(angle, enfant);
  return enfant;
}

export const borner = (angle: number): IndiceAngle => Math.max(0, Math.min(NB_ANGLES - 1, angle));
