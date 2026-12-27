/** Expert : balaie tous les angles et anticipe le tir suivant. Prouve qu'un tableau se gagne en réfléchissant. */
import { NB_ANGLES } from "../constantes.ts";
import type { IndiceAngle, ProfilJoueur } from "../contrat.d.ts";
import { borner, evaluer, jouer, type Noeud, type Partie } from "./arbre.ts";

export const EXPERT: ProfilJoueur = { nom: "expert", anglesEnvisages: null, toursAnticipes: 2, erreurIndices: 1 };

const PAS = 3;
const AFFINES = 4;
const CANDIDATS = 6;

/** Angles essayés, du meilleur au moins bon : un sur trois, puis ± 2 autour des meilleurs. */
export function classerAngles(partie: Partie, n: Noeud): IndiceAngle[] {
  const angles: IndiceAngle[] = [];
  for (let a = 0; a < NB_ANGLES; a += PAS) angles.push(a);
  const parValeur = (a: number, b: number): number => evaluer(partie, n, a) - evaluer(partie, n, b) || a - b;
  angles.sort(parValeur);
  const vus = new Set(angles);
  for (const centre of angles.slice(0, AFFINES)) {
    for (const ecart of [-2, -1, 1, 2]) vus.add(borner(centre + ecart));
  }
  return [...vus].sort(parValeur);
}

/** Les meilleurs angles, distants d'au moins « ecart » indices. */
export function retenirEspaces(classes: readonly IndiceAngle[], nombre: number, ecart: number): IndiceAngle[] {
  const retenus: IndiceAngle[] = [];
  for (const a of classes) {
    if (retenus.length === nombre) break;
    if (retenus.every((r) => Math.abs(r - a) >= ecart)) retenus.push(a);
  }
  return retenus;
}

/** Valeur d'un état en jouant au mieux un tir de plus. */
function valeurAnticipee(partie: Partie, n: Noeud): number {
  if (n.fin) return n.valeur;
  let mieux = Infinity;
  for (let a = 0; a < NB_ANGLES; a += PAS) mieux = Math.min(mieux, evaluer(partie, n, a));
  return mieux;
}

export function choisirExpert(partie: Partie, n: Noeud): IndiceAngle {
  const candidats = retenirEspaces(classerAngles(partie, n), CANDIDATS, PAS);
  let choix = candidats[0]!, valeurMin = Infinity;
  for (const angle of candidats) {
    let somme = 0;
    for (const erreur of [-1, 0, 1]) {
      const reel = borner(angle + erreur);
      somme += n.tirsRestants === 1 ? evaluer(partie, n, reel) : valeurAnticipee(partie, jouer(partie, n, reel));
    }
    if (somme < valeurMin) { valeurMin = somme; choix = angle; }
  }
  return choix;
}
