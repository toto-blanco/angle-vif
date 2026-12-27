/** Moteur d'Angle vif : fonctions pures et synchrones, seul point d'entrée pour l'interface. */
import type { ApiMoteur } from "../contrat.d.ts";
import { angleVers } from "./angles.ts";
import { ecrireGrille, lireGrille } from "./grille.ts";
import { apercu, creerAvalanche, creerInfini, creerPartie, empreinte, jouerTour, prochainCoup, rejouer } from "./partie.ts";

export const moteur: ApiMoteur = {
  version: "1.0.0",
  creerPartie, creerInfini, creerAvalanche, jouerTour, prochainCoup, apercu, angleVers, rejouer, empreinte, lireGrille, ecrireGrille,
};
