/** Parties simulées et recherche de solutions. */
import type { EtatPartie, IndiceAngle, MesureJoueur, ProfilJoueur } from "../contrat.d.ts";
import { creerHasard, melanger } from "../moteur/hasard.ts";
import { borner, commencer, jouer, type Noeud, type Partie } from "./arbre.ts";
import { choisirExpert, classerAngles, retenirEspaces } from "./expert.ts";
import { choisirReference, erreurDe, REFERENCE } from "./reference.ts";

const VAGUES_MAX = 400;

/** Joue des parties depuis un même état ; l'arbre passé en argument peut servir à plusieurs mesures. */
export function mesurerJoueur(partie: Partie, profil: ProfilJoueur, parties: number, graine: number): MesureJoueur & { readonly echec: number } {
  let gagnees = 0, tirs = 0;
  // L'Expert ne tire rien au hasard : son choix ne dépend que de l'état.
  const choixExpert = new Map<Noeud, IndiceAngle>();
  for (let i = 0; i < parties; i++) {
    const hasard = creerHasard(melanger(graine, i));
    let n = partie.racine;
    while (!n.fin) {
      let vise: IndiceAngle;
      if (profil.nom === "reference") vise = choisirReference(partie, n, hasard);
      else {
        vise = choixExpert.get(n) ?? choisirExpert(partie, n);
        choixExpert.set(n, vise);
      }
      n = jouer(partie, n, borner(vise + erreurDe(profil, hasard)));
    }
    if (n.fin === "victoire") { gagnees++; tirs += n.tirsRestants!; }
  }
  return { parties, gagnees, resultatTypique: gagnees ? tirs / gagnees : 0, echec: (100 * (parties - gagnees)) / parties };
}

/** Vagues survécues par la Référence dans une partie sans fin, et billes à l'arrivée. */
export function jouerSansFin(depart: EtatPartie, graine: number, valeurBonus?: number): { readonly vagues: number; readonly billes: number } {
  const partie = commencer(depart, valeurBonus);
  const hasard = creerHasard(graine);
  let n = partie.racine;
  while (!n.fin && n.vague < VAGUES_MAX) {
    n = jouer(partie, n, borner(choisirReference(partie, n, hasard) + erreurDe(REFERENCE, hasard)));
  }
  return { vagues: n.vague, billes: n.billes };
}

/** Suite d'angles sans erreur qui gagne : celle de l'Expert, sinon une recherche en faisceau. null si rien ne gagne. */
export function chercherSolution(partie: Partie, largeur = 30): IndiceAngle[] | null {
  const angles: IndiceAngle[] = [];
  let n = partie.racine;
  while (!n.fin) {
    const a = choisirExpert(partie, n);
    angles.push(a);
    n = jouer(partie, n, a);
  }
  if (n.fin === "victoire") return angles;

  let faisceau: { n: Noeud; angles: IndiceAngle[] }[] = [{ n: partie.racine, angles: [] }];
  while (faisceau.length > 0) {
    const suivants: typeof faisceau = [];
    for (const f of faisceau) {
      for (const a of retenirEspaces(classerAngles(partie, f.n), 8, 2)) {
        const enfant = jouer(partie, f.n, a);
        const suite = [...f.angles, a];
        if (enfant.fin === "victoire") return suite;
        if (!enfant.fin) suivants.push({ n: enfant, angles: suite });
      }
    }
    suivants.sort((a, b) => a.n.valeur - b.n.valeur);
    faisceau = suivants.slice(0, largeur);
  }
  return null;
}
