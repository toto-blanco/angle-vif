/** Chaîne complète pour un tableau : composer, régler les PV, mesurer, prouver qu'il se gagne (architecture, § 5). */
import { ECHEC_SUPPLEMENT, ECHEC_VISE, ECHEC_VISE_DEFI } from "../src/constantes.ts";
import type { Cran, IdTableau, IndiceAngle, MesureInteret, MesureTableau, Monde, Piece, Tableau, TableauCompact } from "../src/contrat.d.ts";
import { decoder, empreinteDeLaSolution } from "../src/contenu/decoder.ts";
import { commencer } from "../src/joueurs/arbre.ts";
import { EXPERT } from "../src/joueurs/expert.ts";
import { chercherSolution, mesurerJoueur } from "../src/joueurs/mesures.ts";
import { REFERENCE } from "../src/joueurs/reference.ts";
import { choisir, creerHasard, entier, melanger, type Hasard } from "../src/moteur/hasard.ts";
import { moteur } from "../src/moteur/index.ts";
import { chiffrer, composer, distance, motifs, recette, silhouette, type Composition, type Motif, type Silhouette } from "./gabarits.ts";
import { examiner, utilite } from "./interet.ts";
import { contourDe, differenceExigee, differenceVisible, type Repere } from "./variete.ts";

export interface Commande {
  readonly id: IdTableau;
  readonly monde: Monde;
  /** null pour un défi. */
  readonly cran: Cran | null;
  readonly numero: number;
}

export interface Fabrique { readonly compact: TableauCompact; readonly mesure: MesureTableau }

/** Ce qui existe déjà autour du tableau à fabriquer. */
export interface Contexte {
  /** Tous les tableaux du monde, crans et défis confondus. */
  readonly monde: readonly Silhouette[];
  /** Tous les autres tableaux, tous mondes confondus. */
  readonly autres: readonly Repere[];
  /** Noms des motifs déjà pris, avec répétitions : dans ce monde, dans ce cran (ou parmi les défis), dans les deux à la fois. */
  readonly motifsDuMonde: readonly string[];
  readonly motifsDuCran: readonly string[];
  readonly motifsDuGroupe: readonly string[];
  /** Écart moyen (visé − mesuré) des tableaux déjà faits dans ce groupe, à compenser. */
  readonly derive: number;
}

export const AJUSTEMENT = [-8, -6, -4, -2, 0, 0, 2, 4, 6, 8];
export const DISTANCE_MIN = 0.4;
/** Trier, puis chiffrer avec une graine neuve (écart-type : 2 points). */
const PARTIES_TRI = 200, PARTIES_FINALES = 600;
const TOLERANCE_TRI = 9, TOLERANCE_FINALE = 6;
/** Marge autour des bornes de CA-09 (10 à 70 %), pour qu'une nouvelle mesure n'en sorte pas par hasard. */
const ECHEC_MIN = 14, ECHEC_MAX = 65;
const PARTIES_EXPERT = 200;
const ADMISSIBLES = 6, RETENUES = 2;

export function cibleDe(c: Commande): number {
  if (c.cran === null) return ECHEC_VISE_DEFI;
  return ECHEC_VISE[c.monde] + ECHEC_SUPPLEMENT[c.cran] + AJUSTEMENT[c.numero - 1]!;
}

/** Billes et tirs. Au cran 2, le tir en moins est déjà retiré. */
function dotation(c: Commande, hasard: Hasard): { billes: number; tirs: number } {
  const epreuve = c.numero === 10;
  const tirs = (epreuve ? 8 : c.numero <= 3 ? entier(hasard, 5, 6) : entier(hasard, 6, 7)) - (c.cran === 2 ? 1 : 0);
  return { billes: entier(hasard, 12, 18), tirs };
}

export const partieDe = (pieces: readonly Piece[], billes: number, tirs: number, id: IdTableau = "c0.1.1") =>
  commencer(moteur.creerPartie({
    id, monde: 1, billes, tirs, pieces, nouveautes: [], solution: [], echecReference: 0,
  } satisfies Tableau, "campagne"));

const echecDe = (pieces: readonly Piece[], billes: number, tirs: number, parties: number, graine: number): number =>
  mesurerJoueur(partieDe(pieces, billes, tirs), REFERENCE, parties, graine).echec;

/** Pente du logit de l'échec selon le logarithme des PV : 1,7 à 4,3 sur les tableaux d'exemple. */
const PENTE = 3.2;
const logit = (pourcent: number): number => { const p = Math.max(2, Math.min(98, pourcent)); return Math.log(p / (100 - p)); };

interface Reglage { readonly parties: number; readonly tours: number; readonly tolerance: number }
const GROSSIER: Reglage = { parties: 40, tours: 3, tolerance: 8 };
const FIN: Reglage = { parties: 150, tours: 4, tolerance: 4 };

/**
 * Échelle de PV qui approche la cible : pas proportionnel à l'écart, encadré par les mesures déjà faites.
 * Même graine à chaque tour, pour que l'échec varie avec les PV et non avec le hasard. null si l'écart reste trop grand.
 */
function regler(g: Composition, depart: number, billes: number, tirs: number, cible: number, r: Reglage, graine: number): number | null {
  let x = Math.log(depart), bas = -Infinity, haut = Infinity, choix = depart, ecartMin = Infinity;
  for (let i = 0; i < r.tours; i++) {
    const echec = echecDe(chiffrer(g, Math.exp(x)), billes, tirs, r.parties, graine), ecart = Math.abs(echec - cible);
    if (ecart < ecartMin) { ecartMin = ecart; choix = Math.exp(x); }
    if (ecart <= r.tolerance) break;
    if (echec > cible) haut = Math.min(haut, x);
    else bas = Math.max(bas, x);
    const suivant = x + Math.max(-0.8, Math.min(0.8, (logit(cible) - logit(echec)) / PENTE));
    x = suivant > bas && suivant < haut ? suivant : (bas + haut) / 2;
  }
  return ecartMin <= 2.5 * r.tolerance ? choix : null;
}

/** PV retirés par bille et par tir que la Référence encaisse à la cible, par monde ; apprise au fil des réglages. */
const densites = [0, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5];

export type Journal = Map<string, number>;
const noter = (journal: Journal | null, raison: string): null => { journal?.set(raison, (journal.get(raison) ?? 0) + 1); return null; };

const ESSAIS = 60;

/** null si rien ne convient après de nombreux essais : le générateur le signale au lieu de baisser ses exigences. */
export function fabriquer(c: Commande, contexte: Contexte, graine: number, journal: Journal | null = null): Fabrique | null {
  const cible = cibleDe(c);
  for (let essai = 0; essai < ESSAIS; essai++) {
    const fabrique = tenter(c, contexte, cible, creerHasard(melanger(graine, essai)), journal);
    if (fabrique) return fabrique;
  }
  return null;
}

function tenter(c: Commande, contexte: Contexte, cible: number, hasard: Hasard, journal: Journal | null): Fabrique | null {
  const recu = recette(c.monde, c.numero, hasard);
  const { billes, tirs } = dotation(c, hasard);
  // Dans un monde et un cran : jamais deux fois le même dessin, et deux fois au plus le même gabarit
  // (trois pour les défis, faits par lots de 15 et joués à des semaines d'écart).
  const permis = motifs.filter((m) => !contexte.motifsDuGroupe.includes(m.nom)
    && contexte.motifsDuGroupe.filter((nom) => nom.startsWith(`${m.gabarit} `)).length < (c.cran === null ? 3 : 2));
  // Ailleurs dans le monde ou dans le cran, un dessin déjà vu revient d'autant moins souvent.
  const usages = (liste: readonly string[], m: Motif): number => liste.filter((nom) => nom === m.nom).length;
  const chances = new Map(permis.map((m) => [m, 1 / ((1 + usages(contexte.motifsDuMonde, m)) * (1 + 2 * usages(contexte.motifsDuCran, m)))]));
  const piocher = (): Motif => {
    for (;;) { const m = choisir(hasard, permis); if (hasard() < chances.get(m)!) return m; }
  };
  const exigences = contexte.autres.map((autre) => ({ contour: autre.contour, seuil: differenceExigee(c.id, autre.id) })).filter((e) => e.seuil > 0);

  // Échelle provisoire, pour juger la composition : la densité moyenne des réglages précédents.
  const facteurs = (g: Composition): number => g.reduce((s, x) => s + (x ? x.facteur : 0), 0);
  const visee = cible + Math.max(-5, Math.min(5, contexte.derive));
  /** Pièces à cette échelle, si elles passent l'intérêt et si la nouveauté sert ; sinon la raison du rejet. */
  const juger = (g: Composition, echelle: number): { pieces: Piece[]; interet: MesureInteret } | string => {
    const pieces = chiffrer(g, echelle);
    const { mesure, defaut } = examiner(pieces, billes, true);
    if (defaut) return defaut;
    if (utilite(pieces, billes, tirs, recu.vedette) < 1) return "nouveauté décorative";
    return { pieces, interet: mesure };
  };

  const retenues: { g: Composition; gabarit: string; echelle: number; score: number }[] = [];
  for (let i = 0; i < 400 && retenues.length < ADMISSIBLES; i++) {
    const motif = piocher();
    const g = composer(motif, recu, hasard);
    if (!g) { noter(journal, "composition"); continue; }
    const forme = silhouette(chiffrer(g, 10)), contour = contourDe(chiffrer(g, 10));
    if (contexte.monde.some((autre) => distance(autre, forme) < DISTANCE_MIN)
      || exigences.some((e) => differenceVisible(e.contour, contour) < e.seuil)) { noter(journal, "trop proche"); continue; }
    // Un peu de jeu autour de la densité apprise : elle ne doit pas s'enfermer dans une valeur où plus rien ne passe.
    const provisoire = ((billes * tirs * densites[c.monde]!) / facteurs(g)) * (0.75 + 0.6 * hasard());
    const defaut = examiner(chiffrer(g, provisoire), billes, true).defaut;
    if (defaut) { noter(journal, defaut); continue; }
    // Les PV changent tout : juger à une échelle proche de la bonne, pas à la provisoire.
    const echelle = regler(g, provisoire, billes, tirs, visee, GROSSIER, entier(hasard, 0, 1e9));
    if (echelle === null) { noter(journal, "réglage impossible"); continue; }
    densites[c.monde]! += 0.1 * ((echelle * facteurs(g)) / (billes * tirs) - densites[c.monde]!);
    const avis = juger(g, echelle);
    if (typeof avis === "string") { noter(journal, `réglé : ${avis}`); continue; }
    retenues.push({ g, gabarit: motif.nom, echelle, score: avis.interet.score });
  }
  retenues.sort((a, b) => b.score - a.score);

  for (const { g, gabarit, echelle: approchee } of retenues.slice(0, RETENUES)) {
    const echelle = regler(g, approchee, billes, tirs, visee, FIN, entier(hasard, 0, 1e9));
    if (echelle === null) { noter(journal, "réglage impossible"); continue; }
    const avis = juger(g, echelle);
    if (typeof avis === "string") { noter(journal, `réglé fin : ${avis}`); continue; }
    const { pieces, interet } = avis;

    const partie = partieDe(pieces, billes, tirs);
    const tri = mesurerJoueur(partie, REFERENCE, PARTIES_TRI, entier(hasard, 0, 1e9)).echec;
    if (Math.abs(tri - visee) > TOLERANCE_TRI) { noter(journal, "échec hors cible"); continue; }
    const expert = mesurerJoueur(partie, EXPERT, PARTIES_EXPERT, entier(hasard, 0, 1e9));
    const succes = 100 - expert.echec;
    if (succes < 50) { noter(journal, "Expert sous 50 %"); continue; }
    const solution = chercherSolution(partie);
    if (!solution) { noter(journal, "sans solution"); continue; }
    if (solution.length < 3) { noter(journal, "solution trop courte"); continue; }
    const echec = mesurerJoueur(partie, REFERENCE, PARTIES_FINALES, entier(hasard, 0, 1e9)).echec;
    if (Math.abs(echec - visee) > TOLERANCE_FINALE || echec < ECHEC_MIN || echec > ECHEC_MAX) { noter(journal, "échec hors cible"); continue; }
    return conclure(c, pieces, billes, tirs, solution, { gabarit, echec, succes, interet });
  }
  return null;
}

function conclure(
  c: Commande, pieces: readonly Piece[], billes: number, tirs: number, solution: readonly IndiceAngle[],
  m: { gabarit: string; echec: number; succes: number; interet: MesureInteret },
): Fabrique {
  const echecReference = Math.round(m.echec);
  // Repartir du texte livré : c'est lui, et non l'état de travail, qui doit gagner au rejeu.
  const provisoire: TableauCompact = [c.id, billes, tirs, moteur.ecrireGrille(pieces), solution, echecReference, ""];
  const empreinte = empreinteDeLaSolution(decoder(provisoire));
  if (empreinte === null) throw new Error(`${c.id} : la solution ne gagne pas au rejeu`);
  return {
    compact: [...provisoire.slice(0, 6), empreinte] as unknown as TableauCompact,
    mesure: { id: c.id, gabarit: m.gabarit, echecReference, succesExpert: Math.round(m.succes), interet: m.interet },
  };
}
