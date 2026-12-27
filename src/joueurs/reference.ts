/** Référence : imite un humain qui envisage quelques angles et vise à 1° près. Sert à calibrer la difficulté. */
import { NB_ANGLES } from "../constantes.ts";
import type { IndiceAngle, ProfilJoueur } from "../contrat.d.ts";
import { entier, type Hasard } from "../moteur/hasard.ts";
import { evaluer, type Noeud, type Partie } from "./arbre.ts";

export const REFERENCE: ProfilJoueur = { nom: "reference", anglesEnvisages: 24, toursAnticipes: 1, erreurIndices: 2 };

/** Meilleur de n angles, un au hasard par secteur égal. L'erreur de visée s'ajoute ensuite. */
export function choisirReference(partie: Partie, n: Noeud, hasard: Hasard): IndiceAngle {
  const secteurs = REFERENCE.anglesEnvisages!;
  let meilleur = 0, valeurMin = Infinity;
  for (let i = 0; i < secteurs; i++) {
    const angle = Math.floor(((i + hasard()) * NB_ANGLES) / secteurs);
    const valeur = evaluer(partie, n, angle);
    if (valeur < valeurMin) { valeurMin = valeur; meilleur = angle; }
  }
  return meilleur;
}

export const erreurDe = (profil: ProfilJoueur, hasard: Hasard): number => entier(hasard, -profil.erreurIndices, profil.erreurIndices);
