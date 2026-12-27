/** Intérêt d'un tableau : viser compte-t-il, y a-t-il plusieurs idées, la nouveauté sert-elle ? (architecture, § 5) */
import { ANGLE_VERTICAL, COLONNES, NB_ANGLES, RAYON } from "../src/constantes.ts";
import type { MesureInteret, Nouveaute, Piece } from "../src/contrat.d.ts";
import { commencer } from "../src/joueurs/arbre.ts";
import { mesurerJoueur } from "../src/joueurs/mesures.ts";
import { REFERENCE } from "../src/joueurs/reference.ts";
import { DX, DY } from "../src/moteur/angles.ts";
import { moteur } from "../src/moteur/index.ts";
import { appliquerPhase, bilanPhase } from "../src/moteur/phase.ts";
import { chargerPieces, copierPlateau, creerPlateau, NB_CASES, SIMPLE, type Plateau } from "../src/moteur/plateau.ts";
import { bilan, simulerVolee } from "../src/moteur/volee.ts";

const essai = creerPlateau();
const DEPARTS = 7;
/** Un angle sur quatre au deuxième tir. */
const PAS_DEUXIEME = 4;

/** PV + 2 par brique. */
function poids(p: Plateau): number {
  let somme = 0;
  for (let k = 0; k < NB_CASES; k++) if ((p.code[k]! & 7) >= SIMPLE) somme += p.pv[k]! + 2;
  return somme;
}

/** Tire sur une copie de « source » laissée dans « essai » ; rend la part du poids total retirée. */
function tirer(source: Plateau, tirX: number, angle: number, billes: number, total: number): number {
  copierPlateau(source, essai);
  const avant = poids(source);
  simulerVolee(essai, tirX, DX[angle]!, DY[angle]!, billes, false, null);
  return (avant - poids(essai)) / total;
}

interface Suite { readonly part: number; readonly plateau: Plateau; readonly tirX: number; readonly soignes: number }

/** Volée puis phase des briques. */
function apresTir(source: Plateau, tirX: number, angle: number, billes: number, total: number): Suite {
  const part = tirer(source, tirX, angle, billes, total), retombee = bilan.tirX;
  const plateau = creerPlateau();
  copierPlateau(essai, plateau);
  appliquerPhase(plateau, null, null);
  return { part, plateau, tirX: retombee, soignes: bilanPhase.pvSoignes };
}

function meilleurTour(source: Plateau, tirX: number, billes: number, total: number, pas: number): Suite {
  let meilleur = -1, angle = ANGLE_VERTICAL;
  for (let a = 0; a < NB_ANGLES; a += pas) {
    const part = tirer(source, tirX, a, billes, total);
    if (part > meilleur) { meilleur = part; angle = a; }
  }
  return apresTir(source, tirX, angle, billes, total);
}

export interface Examen {
  readonly mesure: MesureInteret;
  /** Raison du rejet, ou null si le tableau est assez intéressant. */
  readonly defaut: string | null;
}

/** Ordre d'essai des angles : d'abord très espacés, pour écarter vite les tableaux à tir miracle. */
const ORDRE = [6, 3, 2, 1].flatMap((pas, i, tous) =>
  Array.from({ length: Math.ceil(NB_ANGLES / pas) }, (_, k) => k * pas).filter((a) => tous.slice(0, i).every((p) => a % p !== 0)));

/** Mesure l'intérêt et le compare aux seuils. presse : s'arrêter au premier défaut, mesure alors incomplète. */
export function examiner(pieces: readonly Piece[], billes: number, presse: boolean): Examen {
  const m = { meilleur: 0, ecart: 0, plages: 0, largeur: 0, retombee: 0, piegees: 0, score: 0 };
  let defaut: string | null = null;
  const rejeter = (raison: string): boolean => { defaut ??= raison; return presse; };

  const depart = creerPlateau();
  chargerPieces(depart, pieces);
  const total = poids(depart);
  const parts = new Float64Array(NB_ANGLES);
  let angleMax = ANGLE_VERTICAL;
  for (const a of ORDRE) {
    parts[a] = tirer(depart, COLONNES / 2, a, billes, total);
    m.piegees += bilan.piegees / billes / NB_ANGLES;
    if (parts[a]! > m.meilleur || (parts[a] === m.meilleur && a < angleMax)) { m.meilleur = parts[a]!; angleMax = a; }
    if (m.meilleur > 0.65 && rejeter("tir miracle")) return { mesure: m, defaut };
  }
  const mediane = [...parts].sort((a, b) => a - b)[NB_ANGLES >> 1]!;
  m.ecart = m.meilleur - mediane;
  if (m.ecart < 0.25 && rejeter("viser ne compte pas")) return { mesure: m, defaut };

  // Plages d'angles proches du meilleur : autant d'idées différentes, plus ou moins faciles à viser.
  const seuil = mediane + 0.7 * m.ecart;
  let suite = 0;
  for (let a = 0; a < NB_ANGLES; a++) {
    if (parts[a]! < seuil) { suite = 0; continue; }
    if (suite === 0) m.plages++;
    m.largeur = Math.max(m.largeur, ++suite);
  }
  if (m.largeur < 3 && rejeter("coup de chance")) return { mesure: m, defaut };
  if ((m.plages < 2 || m.plages > 6) && rejeter("nombre d'idées")) return { mesure: m, defaut };
  if (m.piegees > 0.05 && rejeter("billes piégées")) return { mesure: m, defaut };

  // Le point de retombée change-t-il ce qu'on peut faire ensuite ?
  const suiteDuMeilleur = apresTir(depart, COLONNES / 2, angleMax, billes, total).plateau;
  let haut = 0, bas = Infinity;
  for (let i = 0; i < DEPARTS; i++) {
    const x = RAYON + (i * (COLONNES - 2 * RAYON)) / (DEPARTS - 1);
    let mieux = 0;
    for (let a = 0; a < NB_ANGLES; a += PAS_DEUXIEME) mieux = Math.max(mieux, tirer(suiteDuMeilleur, x, a, billes, total));
    haut = Math.max(haut, mieux);
    bas = Math.min(bas, mieux);
  }
  m.retombee = haut - bas;
  if (m.retombee < 0.05) rejeter("retombée sans effet");
  m.score = 0.35 * Math.min(1, m.ecart / 0.6) + 0.25 * Math.min(1, m.largeur / 6)
    + (m.plages >= 2 && m.plages <= 6 ? 0.2 : 0) + 0.2 * Math.min(1, m.retombee / 0.2);
  return { mesure: m, defaut };
}

/** Même tableau, nouveauté neutralisée : triangles rendus carrés, briques rendues simples, murs et portails ôtés. */
export function sansNouveaute(pieces: readonly Piece[], nouveaute: Nouveaute): Piece[] {
  return pieces.flatMap((p): Piece[] => {
    switch (nouveaute) {
      case "triangle": return p.type === "portail" || p.type === "bonus" || p.forme === "carre" ? [p] : [{ ...p, forme: "carre" } as Piece];
      case "mur": case "portail": return p.type === nouveaute ? [] : [p];
      default:
        return p.type === nouveaute
          ? [{ type: "simple", id: p.id, colonne: p.colonne, rangee: p.rangee, pv: p.pv, pvMax: p.pvMax, forme: p.forme }] : [p];
    }
  });
}

/** Écart minimal en part des PV retirée, et en points d'échec de la Référence. */
const EFFET_MIN = 0.05, ECHEC_MIN = 10;

/**
 * Ce que la nouveauté change, rapporté au seuil : 1 ou plus = elle sert. Trois lectures, la plus favorable compte :
 * le meilleur premier tir, le bilan des deux premiers tours, et l'échec de la Référence sur la partie entière
 * (une soigneuse ou une marcheuse pèse surtout dans la durée).
 */
export function utilite(pieces: readonly Piece[], billes: number, tirs: number, nouveaute: Nouveaute): number {
  const versions = [pieces, sansNouveaute(pieces, nouveaute)];
  const bilans = versions.map((version) => {
    const plateau = creerPlateau();
    chargerPieces(plateau, version);
    const total = poids(plateau);
    const un = meilleurTour(plateau, COLONNES / 2, billes, total, 1);
    const deux = meilleurTour(un.plateau, un.tirX, billes, total, 2);
    return { un: un.part, deux: un.part + deux.part - (un.soignes + deux.soignes) / total };
  });
  const effet = Math.max(Math.abs(bilans[0]!.un - bilans[1]!.un), Math.abs(bilans[0]!.deux - bilans[1]!.deux)) / EFFET_MIN;
  if (effet >= 1) return effet;
  const [avec, sans] = versions.map((version) => mesurerJoueur(
    commencer(moteur.creerPartie({ id: "c0.1.1", monde: 1, billes, tirs, pieces: version, nouveautes: [], solution: [], echecReference: 0 }, "campagne")),
    REFERENCE, 100, 1).echec);
  return Math.max(effet, Math.abs(avec! - sans!) / ECHEC_MIN);
}
