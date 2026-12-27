/** Phase des briques : la même fonction sert à la phase réelle, au prochain coup affiché et aux joueurs simulés. */
import { COLONNES, RANGEE_LIGNE, RANGEES, SOIN } from "../constantes.ts";
import type { Case, Cote, IdPiece, PhaseBriques } from "../contrat.d.ts";
import {
  BLINDEE, coder, extrairePieces, formeDe, MARCHEUSE, NB_CASES, orientationDe, SIMPLE, SOIGNEUSE, typeDe, VIDE,
  type Plateau,
} from "./plateau.ts";

/** Déplacement en cases pour chaque côté : haut, droite, bas, gauche. */
const PAS_COLONNE = [0, 1, 0, -1];
const PAS_RANGEE = [-1, 0, 1, 0];

/** Case voisine, ou −1 hors du plateau. */
export function voisine(k: number, cote: number): number {
  const colonne = (k % COLONNES) + PAS_COLONNE[cote]!;
  const rangee = Math.floor(k / COLONNES) + PAS_RANGEE[cote]!;
  return colonne < 0 || colonne >= COLONNES || rangee < 0 || rangee >= RANGEES ? -1 : rangee * COLONNES + colonne;
}

const caseDe = (k: number): Case => ({ colonne: k % COLONNES, rangee: Math.floor(k / COLONNES) });

type Modifiable<T> = { -readonly [K in keyof T]: T[K] extends readonly (infer E)[] ? E[] : T[K] };
export type JournalPhase = Omit<Modifiable<PhaseBriques>, "piecesApres" | "descente"> & { effacees: IdPiece[] };

export function creerJournal(): JournalPhase {
  return { active: false, liensSoin: [], soins: [], rotations: [], deplacements: [], demiTours: [], surLigne: [], effacees: [] };
}

/** Résultat chiffré de la dernière phase appliquée. Objet réutilisé. */
export const bilanPhase = { pvSoignes: 0, surLigne: 0 };

const soigneuses = new Int32Array(NB_CASES);
const blindees = new Int32Array(NB_CASES);
const marcheuses = new Int32Array(NB_CASES);
const soins = new Int32Array(NB_CASES);

/**
 * Applique la phase à p. entree : sans fin, plateau dont la rangée 0 porte la rangée qui arrive ; null sinon.
 */
export function appliquerPhase(p: Plateau, entree: Plateau | null, journal: JournalPhase | null): void {
  let nbS = 0, nbB = 0, nbM = 0;
  for (let k = 0; k < NB_CASES; k++) {
    const type = p.code[k]! & 7;
    if (type === SOIGNEUSE) soigneuses[nbS++] = k;
    else if (type === BLINDEE) blindees[nbB++] = k;
  }
  // Ordre des marcheuses : de bas en haut, puis de gauche à droite.
  for (let r = RANGEES - 1; r >= 0; r--) {
    for (let c = 0; c < COLONNES; c++) if ((p.code[r * COLONNES + c]! & 7) === MARCHEUSE) marcheuses[nbM++] = r * COLONNES + c;
  }

  // 1. Soins simultanés : additionnés d'abord, plafonnés ensuite.
  bilanPhase.pvSoignes = 0;
  if (nbS > 0) {
    soins.fill(0);
    for (let i = 0; i < nbS; i++) {
      for (let cote = 0; cote < 4; cote++) {
        const v = voisine(soigneuses[i]!, cote);
        if (v < 0 || typeDe(p.code[v]!) < SIMPLE) continue;
        soins[v]! += SOIN;
        journal?.liensSoin.push({ de: p.id[soigneuses[i]!]!, vers: p.id[v]! });
      }
    }
    for (let k = 0; k < NB_CASES; k++) {
      if (soins[k] === 0) continue;
      const avant = p.pv[k]!, apres = Math.min(p.pvMax[k]!, avant + soins[k]!);
      if (apres === avant) continue;
      p.pv[k] = apres;
      bilanPhase.pvSoignes += apres - avant;
      journal?.soins.push({ piece: p.id[k]!, avant, apres });
    }
  }

  // 2. Rotation des blindées.
  for (let i = 0; i < nbB; i++) {
    const k = blindees[i]!, code = p.code[k]!, de = orientationDe(code) as Cote, vers = ((de + 1) % 4) as Cote;
    p.code[k] = coder(BLINDEE, formeDe(code), vers);
    journal?.rotations.push({ piece: p.id[k]!, de, vers });
  }

  // 3. Marcheuses : la première qui peut avancer avance, puis on reprend au début de l'ordre.
  for (let i = 0; i < nbM; i++) {
    const de = marcheuses[i]!;
    if (de < 0) continue;
    const code = p.code[de]!, vers = voisine(de, orientationDe(code));
    if (vers < 0 || p.code[vers] !== VIDE) continue;
    p.code[vers] = code; p.pv[vers] = p.pv[de]!; p.pvMax[vers] = p.pvMax[de]!; p.id[vers] = p.id[de]!;
    p.code[de] = VIDE; p.pv[de] = 0; p.pvMax[de] = 0; p.id[de] = 0;
    marcheuses[i] = -1;
    journal?.deplacements.push({ piece: p.id[vers]!, de: caseDe(de), vers: caseDe(vers) });
    i = -1;
  }
  for (let i = 0; i < nbM; i++) {
    const k = marcheuses[i]!;
    if (k < 0) continue;
    const code = p.code[k]!, vers = ((orientationDe(code) + 2) % 4) as Cote;
    p.code[k] = coder(MARCHEUSE, formeDe(code), vers);
    journal?.demiTours.push({ piece: p.id[k]!, vers });
  }

  // 4. Infini et avalanche : murs, portails et bonus s'effacent en arrivant sur la ligne, tout descend, une rangée entre.
  if (entree) {
    for (let k = (RANGEE_LIGNE - 1) * COLONNES; k < NB_CASES; k++) {
      const type = typeDe(p.code[k]!);
      if (type === VIDE || type >= SIMPLE) continue;
      journal?.effacees.push(p.id[k]!);
      p.code[k] = VIDE; p.id[k] = 0;
    }
    for (const champ of [p.code, p.pv, p.pvMax, p.id]) champ.copyWithin(COLONNES, 0, NB_CASES - COLONNES);
    for (let c = 0; c < COLONNES; c++) {
      p.code[c] = entree.code[c]!; p.pv[c] = entree.pv[c]!; p.pvMax[c] = entree.pvMax[c]!; p.id[c] = entree.id[c]!;
    }
  }

  // 5. Briques sur la ligne ou au-delà.
  bilanPhase.surLigne = 0;
  for (let r = RANGEES; r >= RANGEE_LIGNE; r--) {
    for (let k = r * COLONNES; k < (r + 1) * COLONNES; k++) {
      if (typeDe(p.code[k]!) < SIMPLE) continue;
      bilanPhase.surLigne++;
      journal?.surLigne.push(p.id[k]!);
    }
  }
}

/** Applique la phase à p et la décrit au format du contrat. */
export function decrirePhase(p: Plateau, entree: Plateau | null): PhaseBriques {
  const journal = creerJournal();
  appliquerPhase(p, entree, journal);
  const { effacees, ...listes } = journal;
  return {
    ...listes,
    // Un lien de soin compte comme une activité même si la voisine est déjà au maximum : il doit être montré.
    active: entree !== null
      || journal.liensSoin.length + journal.rotations.length + journal.deplacements.length + journal.demiTours.length > 0,
    descente: entree ? { effacees, entrees: extrairePieces(entree) } : null,
    piecesApres: extrairePieces(p),
  };
}
