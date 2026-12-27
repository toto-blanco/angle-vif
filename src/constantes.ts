/** Valeurs partagées par le moteur et l'interface. GELÉ comme contrat.d.ts. Longueurs en cases, temps en cases parcourues. */
import type { Cran, Monde, Nouveaute } from "./contrat.d.ts";

// Plateau
export const COLONNES = 7;
export const RANGEES = 10;
/** Dernière rangée de départ d'un tableau (indice). */
export const RANGEE_DEPART_MAX = 6;
/** Une brique à cet indice ou au-delà après la phase : défaite. */
export const RANGEE_LIGNE = 9;
/** Ordonnée du centre des billes au départ et à la retombée. Le trait du sol se dessine en SOL + RAYON. */
export const SOL = 10;
/** 0,14 + RAYON_PORTAIL < 0,5 : un disque de portail ne touche jamais la zone de contact d'une pièce voisine. */
export const RAYON = 0.14;
export const RAYON_PORTAIL = 0.35;
/** Distance entre centres à laquelle une bille ramasse un bonus. Même limite que les portails, pour la même raison. */
export const RAYON_BONUS = 0.35;

// Tir
export const NB_ANGLES = 321;
export const ANGLE_VERTICAL = 160;
/** Intervalle entre deux départs de billes. */
export const ESPACEMENT = 0.5;
/** Plafond en avalanche : au-delà, la dernière bille partirait trop près de DUREE_MAX. */
export const BILLES_MAX = 300;

// Bille piégée
export const CONTACTS_SANS_DEGAT_MAX = 25;
/** 15 s simulées à 14 cases/s. Fait partie des règles : ne suit pas VITESSE si celle-ci est réglée. */
export const DUREE_MAX = 210;

// Briques
export const SOIN = 3;

// Infini
export const BILLES_INFINI = 20;
export const RANGEES_INFINI_DEPART = 3;
export const VAGUES_PAR_NOUVEAUTE = 5;

// Avalanche
export const BILLES_AVALANCHE = 10;
export const VAGUES_PAR_NOUVEAUTE_AVALANCHE = 10;

// Animation (sans aucun effet sur le résultat)
/** Cases par seconde. */
export const VITESSE = 14;
/** Facteur appliqué à partir de l'instant simulé « des » (3 s et 6 s simulées). */
export const ACCELERATIONS = [
  { des: 0, facteur: 1 },
  { des: 42, facteur: 2 },
  { des: 84, facteur: 3 },
] as const;
/** Doigt posé : remplace le facteur ci-dessus, ne le multiplie pas. */
export const FACTEUR_DOIGT = 4;

// Campagne
export const TABLEAUX_PAR_MONDE = 10;
/** Contacts montrés par l'aperçu, par cran. Défi et infini : 2. */
export const CONTACTS_APERCU: Readonly<Record<Cran, 1 | 2>> = { 0: 2, 1: 1, 2: 1 };
/** Échec visé de la Référence, en %, au cran 0. */
export const ECHEC_VISE: Readonly<Record<Monde, number>> = { 1: 25, 2: 30, 3: 35, 4: 35, 5: 40, 6: 45 };
/** Points ajoutés à ECHEC_VISE dans chaque monde du cran. */
export const ECHEC_SUPPLEMENT: Readonly<Record<Cran, number>> = { 0: 0, 1: 5, 2: 10 };
export const ECHEC_VISE_DEFI = 40;
export const NOUVEAUTES: readonly Nouveaute[] = ["triangle", "mur", "portail", "blindee", "soigneuse", "marcheuse"];

export const CLE_SAUVEGARDE = "sauvegarde";
export const CLE_SECOURS = "sauvegarde.secours";
