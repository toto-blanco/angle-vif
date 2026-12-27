/**
 * Doublures de « moteur » et « contenu » pour que B avance avant la livraison de A. AUCUNE règle n'est appliquée ici :
 * chaque tir rejoue le même tour enregistré. Fichier à ne plus importer après l'assemblage.
 */
import { ANGLE_VERTICAL, COLONNES, NB_ANGLES, RAYON, SOL } from "../constantes.ts";
import type { ApiContenu, ApiMoteur, Cran, EtatPartie, IdTableau, Monde, PhaseBriques, Tableau } from "../contrat.d.ts";
import { tableauxExemples } from "./tableaux.ts";
import { etatExemple, tourExemple } from "./tour.ts";

const phaseVide = (etat: EtatPartie): PhaseBriques => ({
  active: false, liensSoin: [], soins: [], rotations: [], deplacements: [], demiTours: [],
  descente: null, surLigne: [], piecesApres: etat.pieces,
});

export const moteur: ApiMoteur = {
  version: "factice",
  creerPartie: (tableau: Tableau, mode) => ({
    mode, tableau: tableau.id, billes: tableau.billes, tirsRestants: tableau.tirs, tirsJoues: 0, tirX: COLONNES / 2,
    pieces: tableau.pieces, compteurs: { degats: 0, pvSoignes: 0, coupsSurBlindage: 0 }, infini: null,
    issue: { etat: "en-cours" },
  }),
  creerInfini: (graine) => ({
    ...etatExemple, mode: "infini", tableau: null, tirsRestants: null,
    infini: { graine, vague: 0, rangeeSuivante: [
      { type: "simple", id: 901, colonne: 1, rangee: 0, pv: 7, pvMax: 7, forme: "carre" },
      { type: "simple", id: 902, colonne: 4, rangee: 0, pv: 9, pvMax: 9, forme: "bg" },
    ] },
  }),
  creerAvalanche: (graine) => ({ ...moteur.creerInfini(graine), mode: "avalanche" }),
  jouerTour: () => tourExemple,
  prochainCoup: (etat) => (etat.tableau === etatExemple.tableau ? tourExemple.phase : phaseVide(etat)),
  apercu: (etat, angle) => {
    const a = ((10 + angle / 2) * Math.PI) / 180;
    const dx = Math.cos(a), dy = -Math.sin(a);
    const bord = dx > 0 ? COLONNES - RAYON : RAYON;
    const t = Math.min(dx === 0 ? Infinity : (bord - etat.tirX) / dx, (RAYON - SOL) / dy);
    const x = etat.tirX + t * dx, y = SOL + t * dy;
    return { trajet: [0, etat.tirX, SOL, t, x, y], contacts: [{ x, y, cible: "bord", piece: null }] };
  },
  angleVers: (tirX, doigt) => {
    if (doigt.y >= SOL) return null;
    const degres = (Math.atan2(SOL - doigt.y, doigt.x - tirX) * 180) / Math.PI;
    return Math.max(0, Math.min(NB_ANGLES - 1, Math.round((degres - 90) * 2) + ANGLE_VERTICAL));
  },
  rejouer: () => tourExemple.apres,
  empreinte: () => "00000000",
  lireGrille: () => etatExemple.pieces,
  ecrireGrille: () => ".",
};

const DIX = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export const contenu: ApiContenu = {
  signature: "factice",
  /** Tout identifiant rend l'exemple de son monde. */
  tableau: (id) => {
    const exemple = tableauxExemples.find((t) => t.monde === Number(id.split(".")[1]));
    if (!exemple) throw new Error(`Tableau inconnu : ${id}`);
    return { ...exemple, id };
  },
  campagne: (cran: Cran, monde: Monde) => DIX.map((n): IdTableau => `c${cran}.${monde}.${n}`),
  choisirDefi: () => ({ tableau: "d.2.1", reserveEpuisee: false }),
  verifier: () => ({ total: 0, echecs: [] }),
};
