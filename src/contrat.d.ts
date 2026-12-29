/**
 * Contrat entre le moteur (codeur A) et l'interface (codeur B). GELÉ : toute modification passe par l'architecte.
 * Types seulement ; les valeurs partagées sont dans constantes.ts. Règles et algorithmes : docs/02-architecture.md.
 *
 * REPÈRE. Unité de longueur : la case. x vers la droite, 0 (mur gauche) à 7 (mur droit).
 * y vers le BAS, 0 (plafond) à 10 (sol). Une pièce en (colonne c, rangee r) occupe [c, c+1] × [r, r+1].
 * Toute position de bille est celle de son CENTRE : x reste dans [0,14 ; 6,86], départ et retombée à y = 10.
 * INDICES. colonne 0 à 6 ; rangee 0 à 9 (10 possible seulement à une défaite en infini).
 * L'interface affiche colonne + 1 et rangee + 1.
 * TEMPS. Unité : la durée pour parcourir une case. secondes simulées = t / VITESSE. 0 = départ de la première bille.
 * PURETÉ. Aucune fonction du moteur ne modifie ses arguments ; aucun objet rendu ne sera modifié plus tard.
 */

// ───────────────────────── Vocabulaire de base ─────────────────────────

/** Identifiant d'une pièce : entier ≥ 1, unique et stable pendant toute la partie (déplacements compris). */
export type IdPiece = number;

/** Entier 0 à 320. Angle = 10° + indice / 2, mesuré depuis l'axe x vers le haut : 0 → 10° (droite), 160 → 90°, 320 → 170° (gauche). */
export type IndiceAngle = number;

/** Entier 0 à 2^32 - 1. */
export type Graine = number;

/** Côté ou direction, sens horaire : 0 haut, 1 droite, 2 bas, 3 gauche. Quart de tour horaire = (c + 1) % 4. */
export type Cote = 0 | 1 | 2 | 3;

/**
 * "carre", ou triangle nommé par le coin de son ANGLE DROIT (la moitié pleine) :
 * "hg" haut-gauche, "hd" haut-droite, "bd" bas-droite, "bg" bas-gauche. L'hypoténuse regarde le coin opposé.
 */
export type Forme = "carre" | "hg" | "hd" | "bd" | "bg";

export type Monde = 1 | 2 | 3 | 4 | 5 | 6;
/** 0 = première campagne ; 1 = aperçu court ; 2 = aperçu court et un tir de moins. */
export type Cran = 0 | 1 | 2;

/** Dans l'ordre des mondes 1 à 6. */
export type Nouveaute = "triangle" | "mur" | "portail" | "blindee" | "soigneuse" | "marcheuse";

/** Campagne « c<cran>.<monde>.<numero 1 à 10> » (10 = Épreuve) ; défi « d.<monde>.<numero 1 à 30> ». */
export type IdTableau = `c${Cran}.${Monde}.${number}` | `d.${Monde}.${number}`;

export interface Point { readonly x: number; readonly y: number }
export interface Case { readonly colonne: number; readonly rangee: number }

// ───────────────────────── Pièces ─────────────────────────

interface PieceBase extends Case { readonly id: IdPiece }
interface BriqueBase extends PieceBase {
  /** Entier ≥ 1 : une brique à 0 PV n'existe plus dans l'état. */
  readonly pv: number;
  /** PV de départ : plafond des soins et référence du contour néon. */
  readonly pvMax: number;
}
export interface BriqueSimple extends BriqueBase { readonly type: "simple"; readonly forme: Forme }
/** face = côté protégé en ce moment ; après la prochaine phase : (face + 1) % 4. */
export interface BriqueBlindee extends BriqueBase { readonly type: "blindee"; readonly forme: "carre"; readonly face: Cote }
export interface BriqueSoigneuse extends BriqueBase { readonly type: "soigneuse"; readonly forme: Forme }
export interface BriqueMarcheuse extends BriqueBase { readonly type: "marcheuse"; readonly forme: Forme; readonly cap: Cote }
export interface Mur extends PieceBase { readonly type: "mur"; readonly forme: Forme }
/** Exactement deux portails par paire. paire 0 s'affiche « I », paire 1 « II ». Disque centré dans la case. */
export interface Portail extends PieceBase { readonly type: "portail"; readonly paire: 0 | 1 }

/** « +1 », seulement en avalanche. La première bille qui le touche le ramasse sans dévier : une bille de plus dès le tir suivant. */
export interface Bonus extends PieceBase { readonly type: "bonus" }

export type Brique = BriqueSimple | BriqueBlindee | BriqueSoigneuse | BriqueMarcheuse;
export type Piece = Brique | Mur | Portail | Bonus;
export type TypePiece = Piece["type"];

// ───────────────────────── Tableaux et contenu ─────────────────────────

/** Tableau décodé, prêt à jouer. */
export interface Tableau {
  readonly id: IdTableau;
  readonly monde: Monde;
  readonly billes: number;
  /** Nombre de tirs réellement accordés (au cran 2, le tir en moins est déjà retiré). */
  readonly tirs: number;
  /** Rangées 0 à 6. id = rang dans la grille lue de haut en bas puis de gauche à droite, à partir de 1. */
  readonly pieces: readonly Piece[];
  /** Nouveautés réellement présentes, dans l'ordre des mondes. */
  readonly nouveautes: readonly Nouveaute[];
  /** Angles sans erreur qui gagnent au rejeu ; longueur ≤ tirs. Jamais montrés au joueur. */
  readonly solution: readonly IndiceAngle[];
  /** Taux d'échec mesuré de la Référence, en pour cent (entier). */
  readonly echecReference: number;
}

/**
 * Grille en texte. Rangées séparées par « / », cases par une espace, 7 cases par rangée, rangées vides finales omises.
 *   .            vide
 *   12   12a     brique simple de 12 PV, carrée ou triangulaire
 *   #    #a      mur carré ou triangulaire
 *   P1   P2      portail de la paire 0 ou 1
 *   +            bonus (tests seulement : aucun tableau n'en contient)
 *   B12>         blindée ; signe = face protégée
 *   S8   S8c     soigneuse
 *   M6v  M6av    marcheuse ; signe = cap
 * Lettres : a = hg, b = hd, c = bd, d = bg. Signes : ^ = 0, > = 1, v = 2, < = 3.
 */
export type GrilleTexte = string;

/** [id, billes, tirs, grille, solution, échec de la Référence en %, empreinte de l'état final de la solution] */
export type TableauCompact = readonly [
  id: IdTableau, billes: number, tirs: number, grille: GrilleTexte,
  solution: readonly IndiceAngle[], echec: number, empreinte: string,
];

/** src/contenu/tableaux.json, produit par outils/generer.ts et embarqué dans le bundle. */
export interface FichierContenu {
  readonly version: 1;
  /** Change dès qu'un tableau change ; recopiée dans la sauvegarde. */
  readonly signature: string;
  readonly versionMoteur: string;
  readonly tableaux: readonly TableauCompact[];
}

/** Exporté par src/contenu/index.ts sous le nom « contenu ». Propriétaire : A. */
export interface ApiContenu {
  readonly signature: string;
  /** Lève une erreur si l'identifiant est inconnu. */
  tableau(id: IdTableau): Tableau;
  /** Les 10 tableaux du monde, dans l'ordre ; le dernier est l'Épreuve. */
  campagne(cran: Cran, monde: Monde): readonly IdTableau[];
  /**
   * Tire le défi d'une date locale « AAAA-MM-JJ », parmi les défis dont toutes les nouveautés sont connues et non utilisés.
   * Réserve épuisée : retire parmi tous les défis admissibles et l'indique ; l'appelant vide alors sa liste « utilises ».
   * Déterministe. « connues » doit contenir au moins "triangle".
   */
  choisirDefi(date: string, connues: readonly Nouveaute[], utilises: readonly IdTableau[]):
    { readonly tableau: IdTableau; readonly reserveEpuisee: boolean };
  /** Rejoue toutes les solutions et compare les empreintes (CA-03 et CA-08) : pour les tests et les mesures. */
  verifier(): { readonly total: number; readonly echecs: readonly IdTableau[] };
}

// ───────────────────────── État d'une partie ─────────────────────────

export type Mode = "campagne" | "defi" | "infini" | "avalanche";
/** Tirs illimités, tout descend d'une rangée par tour. Avalanche : le nombre de billes grandit avec les bonus ramassés. */
export type ModeSansFin = "infini" | "avalanche";

/** Cumuls depuis le début de la partie. */
export interface Compteurs {
  readonly degats: number;
  /** PV réellement rendus par les soigneuses, après plafonnement. */
  readonly pvSoignes: number;
  readonly coupsSurBlindage: number;
}

export interface EtatInfini {
  readonly graine: Graine;
  /** Score : nombre de phases des briques survécues. */
  readonly vague: number;
  /** Prochaine rangée, affichée en transparence au-dessus du plateau : identifiants définitifs, rangee = 0. */
  readonly rangeeSuivante: readonly Piece[];
}

/** Sérialisable en JSON sans perte : c'est lui, tel quel, qui est sauvegardé. */
export interface EtatPartie {
  readonly mode: Mode;
  /** null sans fin (infini, avalanche). */
  readonly tableau: IdTableau | null;
  /** Billes du prochain tir. Constant, sauf en avalanche : + 1 par bonus ramassé, BILLES_MAX au plus. */
  readonly billes: number;
  /** null sans fin (illimités). */
  readonly tirsRestants: number | null;
  readonly tirsJoues: number;
  /** Abscisse du point de tir. */
  readonly tirX: number;
  /** Triées par rangee puis colonne. */
  readonly pieces: readonly Piece[];
  readonly compteurs: Compteurs;
  /** Non null si et seulement si mode = "infini" ou "avalanche". */
  readonly infini: EtatInfini | null;
  readonly issue: Issue;
}

export type Issue =
  | { readonly etat: "en-cours" }
  | { readonly etat: "gagnee" }
  | { readonly etat: "perdue"; readonly cause: CauseDefaite };

export type CauseDefaite =
  /** « Tirs épuisés : il restait N briques, M PV » ; briques à mettre en surbrillance. */
  | { readonly type: "tirs-epuises"; readonly briques: readonly IdPiece[]; readonly pvRestants: number }
  /** « Ligne atteinte : marcheuse, colonne 3 ». Triées de bas en haut puis de gauche à droite ; le texte cite la première. */
  | { readonly type: "ligne-atteinte"; readonly briques: readonly BriqueSurLigne[] };

export interface BriqueSurLigne {
  readonly piece: IdPiece;
  readonly type: Brique["type"];
  readonly colonne: number;
  /** Cases occupées pendant la dernière phase, départ et arrivée compris (2 ou 3 cases). */
  readonly trajet: readonly Case[];
}

// ───────────────────────── Volée ─────────────────────────

/**
 * Trajectoire d'une bille : suite plate de triplets [t, x, y, t, x, y, …], t croissant au sens large.
 * Mouvement rectiligne uniforme entre deux triplets. Deux triplets de même t et de positions différentes = passage de
 * portail : sauter, ne rien tracer entre les deux. Avant le premier t, la bille n'est pas partie ; après le dernier, elle
 * a disparu (au sol, ou en vol si la partie est gagnée).
 */
export type Trajet = readonly number[];

export type CibleContact = "brique" | "blindage" | "mur" | "bord";

/** Triés par t, puis par numéro de bille. bille = rang de lancer, à partir de 0. */
export type Evenement =
  | EvenementContact
  | { readonly type: "portail"; readonly t: number; readonly bille: number; readonly entree: IdPiece; readonly sortie: IdPiece }
  /** Première bille à toucher ce bonus : elle le ramasse et poursuit sa route. x, y = centre de la bille. */
  | { readonly type: "bonus"; readonly t: number; readonly bille: number; readonly piece: IdPiece; readonly x: number; readonly y: number }
  /** Bille piégée : à partir d'ici elle tombe droit sans rien toucher. */
  | { readonly type: "chute"; readonly t: number; readonly bille: number; readonly x: number; readonly y: number; readonly motif: "contacts" | "duree" }
  /** premiere = cette bille fixe le prochain point de tir. */
  | { readonly type: "sol"; readonly t: number; readonly bille: number; readonly x: number; readonly premiere: boolean }
  /** Toujours le dernier événement, au même t que le contact qui a cassé la dernière brique. */
  | { readonly type: "victoire"; readonly t: number };

export interface EvenementContact {
  readonly type: "contact";
  readonly t: number;
  readonly bille: number;
  /** Centre de la bille au contact, puis direction après rebond (norme 1). */
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  /** "brique" = 1 PV retiré ; "blindage" = coup ignoré ; "bord" = paroi latérale ou plafond. */
  readonly cible: CibleContact;
  /** null si cible = "bord". */
  readonly piece: IdPiece | null;
  /** PV restants après le contact ; 0 avec cible = "brique" : la brique casse à cet instant. 0 pour un mur ou un bord. */
  readonly pv: number;
}

export interface Volee {
  readonly angle: IndiceAngle;
  /** Un trajet par bille, dans l'ordre de lancer. */
  readonly trajets: readonly Trajet[];
  readonly evenements: readonly Evenement[];
  /** Instant de la dernière retombée, ou de la victoire. Au plus DUREE_MAX + SOL. */
  readonly duree: number;
}

// ───────────────────────── Phase des briques et prochain coup ─────────────────────────

/** Sert à la fois au prochain coup affiché et à la phase réelle. Les listes sont dans l'ordre d'exécution. */
export interface PhaseBriques {
  /** false si rien ne change (toujours en mondes 1 à 3) : ne rien afficher, ne rien animer. */
  readonly active: boolean;
  /** Étape 1. Tous les traits soigneuse → brique voisine, même si la voisine est déjà au maximum. */
  readonly liensSoin: readonly { readonly de: IdPiece; readonly vers: IdPiece }[];
  /** Étape 1. Seulement les briques dont les PV changent, soins additionnés et plafonnés. */
  readonly soins: readonly { readonly piece: IdPiece; readonly avant: number; readonly apres: number }[];
  /** Étape 2. */
  readonly rotations: readonly { readonly piece: IdPiece; readonly de: Cote; readonly vers: Cote }[];
  /** Étape 3. À animer ensemble. */
  readonly deplacements: readonly { readonly piece: IdPiece; readonly de: Case; readonly vers: Case }[];
  /** Étape 3. Marcheuses bloquées : elles restent sur place et prennent ce cap. */
  readonly demiTours: readonly { readonly piece: IdPiece; readonly vers: Cote }[];
  /** Étape 4. null en campagne et au défi. Toutes les pièces non effacées descendent d'une rangée. */
  readonly descente: { readonly effacees: readonly IdPiece[]; readonly entrees: readonly Piece[] } | null;
  /** Étape 5. Briques en rangee ≥ 9 après la phase. Prévision : danger, rangée rouge. Phase réelle : défaite. */
  readonly surLigne: readonly IdPiece[];
  /** Toutes les pièces après la phase. */
  readonly piecesApres: readonly Piece[];
}

export interface ResultatTour {
  readonly volee: Volee;
  /** null si la volée termine la partie (victoire ou plus de tir). */
  readonly phase: PhaseBriques | null;
  /** État après la volée ET la phase. À sauvegarder AVANT de lancer l'animation. */
  readonly apres: EtatPartie;
}

export interface Apercu {
  /** Même format qu'un trajet, portails compris, arrêté au n-ième contact ou au sol. */
  readonly trajet: Trajet;
  /** Rebonds rencontrés, au plus n. Un bord compte comme rebond, un portail non. */
  readonly contacts: readonly { readonly x: number; readonly y: number; readonly cible: CibleContact; readonly piece: IdPiece | null }[];
}

// ───────────────────────── API du moteur ─────────────────────────

/** Exporté par src/moteur/index.ts sous le nom « moteur ». Propriétaire : A. Toutes les fonctions sont pures et synchrones. */
export interface ApiMoteur {
  /** Change à chaque modification qui peut changer un résultat. */
  readonly version: string;
  creerPartie(tableau: Tableau, mode: "campagne" | "defi"): EtatPartie;
  /** Vague 0, 3 rangées déjà en place. La graine est fournie par l'interface. */
  creerInfini(graine: Graine): EtatPartie;
  /** Vague 0, 3 rangées en place, une seule bille de plus par bonus ramassé. */
  creerAvalanche(graine: Graine): EtatPartie;
  /** Joue une volée puis la phase des briques. Lève une erreur si la partie est finie ou l'angle hors de 0 à 320. */
  jouerTour(etat: EtatPartie, angle: IndiceAngle): ResultatTour;
  /** Résultat exact de la prochaine phase si la volée ne touchait rien. null si partie finie ou dernier tir (aucune phase ensuite). */
  prochainCoup(etat: EtatPartie): PhaseBriques | null;
  /** Trajet de la première bille seule. Assez rapide pour être appelé à chaque image. */
  apercu(etat: EtatPartie, angle: IndiceAngle, contacts: 1 | 2): Apercu;
  /** Angle autorisé le plus proche de la direction du doigt, borné à 0..320. null si doigt.y ≥ SOL : tir annulé. */
  angleVers(tirX: number, doigt: Point): IndiceAngle | null;
  /** Enchaîne les tours ; s'arrête à la fin de la partie. */
  rejouer(depart: EtatPartie, angles: readonly IndiceAngle[]): EtatPartie;
  /** 8 chiffres hexadécimaux, identiques pour deux états identiques. */
  empreinte(etat: EtatPartie): string;
  /** Lève une erreur précise (case fautive) si la grille est invalide. */
  lireGrille(grille: GrilleTexte): readonly Piece[];
  ecrireGrille(pieces: readonly Piece[]): GrilleTexte;
}

// ───────────────────────── Joueurs simulés (A seulement, jamais dans le bundle) ─────────────────────────

export interface ProfilJoueur {
  readonly nom: "reference" | "expert";
  /** Référence : un angle au hasard dans chacun des n secteurs égaux. Expert : null = balayage grossier puis fin. */
  readonly anglesEnvisages: number | null;
  /** 1 : ne voit que le tour en cours. 2 : tient compte du meilleur tir suivant. */
  readonly toursAnticipes: 1 | 2;
  /** Erreur de visée uniforme, entière, entre -n et +n indices (2 = ±1°, 1 = ±0,5°). */
  readonly erreurIndices: 1 | 2;
}

export interface MesureJoueur {
  readonly parties: number;
  readonly gagnees: number;
  /** Campagne et défi : tirs restants moyens des parties gagnées. Infini : vague médiane. */
  readonly resultatTypique: number;
}

export interface MesureInteret {
  /** Part des PV (+2 par brique) retirée au premier tour : meilleur angle, et écart avec l'angle médian. 0 à 1. */
  readonly meilleur: number;
  readonly ecart: number;
  /** Nombre de plages de bons angles, et largeur de la plus large, en indices. */
  readonly plages: number;
  readonly largeur: number;
  /** Écart de meilleur deuxième tir entre les 7 points de retombée testés. 0 à 1. */
  readonly retombee: number;
  /** Part des billes piégées, en moyenne sur les 321 premiers tirs. 0 à 1. */
  readonly piegees: number;
  /** 0 à 1. */
  readonly score: number;
}

/** Une ligne de contenu/mesures.json (non embarqué). */
export interface MesureTableau {
  readonly id: IdTableau;
  readonly gabarit: string;
  readonly echecReference: number;
  readonly succesExpert: number;
  readonly interet: MesureInteret;
}

// ───────────────────────── Sauvegarde (B) ─────────────────────────

/** Une seule clé, « sauvegarde », en JSON. Aucun champ optionnel. */
export interface Sauvegarde {
  readonly version: 1;
  /** Signature du contenu en vigueur à la dernière écriture. */
  readonly contenu: string;
  readonly reglages: {
    readonly sons: boolean;
    readonly vibrations: boolean;
    readonly effets: boolean;
    /** Trajectoire affichée pendant la visée. Absent des sauvegardes d'avant la version 1.4 : lu comme activé. */
    readonly aide: boolean;
  };
  /** Tableaux de campagne commencés. Mondes et crans ouverts s'en déduisent. */
  readonly resultats: Readonly<Partial<Record<IdTableau, ResultatTableau>>>;
  /** Tableaux de campagne dans l'ordre de leur premier lâcher (statistique sur les 20 derniers). */
  readonly premiersEssais: readonly IdTableau[];
  /** Pièces déjà rencontrées, tous modes : fiches vues et défis admissibles. */
  readonly nouveautesVues: readonly Nouveaute[];
  readonly defi: {
    /** Figé à la première ouverture du jour. */
    readonly courant: { readonly date: string; readonly tableau: IdTableau } | null;
    readonly utilises: readonly IdTableau[];
    readonly historique: Readonly<Record<string, "reussi" | "rate">>;
  };
  readonly infini: { readonly record: number; readonly parties: number };
  /** Absent des sauvegardes d'avant la version 1.2 : lu comme « jamais joué ». */
  readonly avalanche: { readonly record: number; readonly parties: number };
  /** Une partie suspendue par mode, au plus. */
  readonly parties: Readonly<Record<Mode, PartieSuspendue | null>>;
}

export interface ResultatTableau {
  /**
   * "en-cours" dès le premier lâcher ; "rate" si perdu, recommencé ou abandonné.
   * "aucun" seulement après un changement de contenu : le prochain essai comptera comme premier.
   */
  readonly premierEssai: "aucun" | "en-cours" | "reussi" | "rate";
  readonly gagne: boolean;
  readonly essais: number;
  /** Tirs du premier essai : sert à recalibrer la Référence sur le vrai joueur. */
  readonly anglesPremierEssai: readonly IndiceAngle[];
}

export interface PartieSuspendue {
  /** État « apres » du dernier tir lâché : suffit, seul, à reprendre. */
  readonly etat: EtatPartie;
  readonly angles: readonly IndiceAngle[];
}

// ───────────────────────── Pont Android (déjà écrit, voir android/) ─────────────────────────

export interface PontAndroid {
  /** 1 à 200 ms ; au-delà, ignoré sans erreur. */
  vibrer(ms: number): void;
  lire(cle: string): string | null;
  ecrire(cle: string, valeur: string): void;
  /** Facultatif. true : écran allumé et bords réservés à la visée ; false : menus, pause, fiches, écrans de fin. */
  enJeu?(actif: boolean): void;
}

declare global {
  /** Remplacé à la construction : true avec --essai, false dans l'application livrée. */
  const __ESSAI__: boolean;
  /** Version de l'application, lue dans android/projet.conf. */
  const __VERSION__: string;
  interface Window {
    /** Absent dans un navigateur : B se rabat sur localStorage. */
    Android?: PontAndroid;
    surPause?: () => void;
    surReprise?: () => void;
    /** Rend true si le jeu a traité le retour ; false met l'application en arrière-plan. */
    surRetour?: () => boolean;
    /** Présent seulement dans la version d'essai (npm run construire:essai), pour Playwright. */
    essai?: { readonly moteur: ApiMoteur; readonly contenu: ApiContenu };
  }
}
