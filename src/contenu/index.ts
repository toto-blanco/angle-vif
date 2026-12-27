/** Tableaux embarqués : campagne, crans et réserve de défis. */
import { TABLEAUX_PAR_MONDE } from "../constantes.ts";
import type { ApiContenu, FichierContenu, IdTableau, Tableau, TableauCompact } from "../contrat.d.ts";
import { hacherTexte, melanger } from "../moteur/hasard.ts";
import { decoder, empreinteDeLaSolution } from "./decoder.ts";
import donnees from "./tableaux.json" with { type: "json" };

const fichier = donnees as unknown as FichierContenu;
const compacts = new Map<IdTableau, TableauCompact>(fichier.tableaux.map((t) => [t[0], t]));
const decodes = new Map<IdTableau, Tableau>();

function tableau(id: IdTableau): Tableau {
  let t = decodes.get(id);
  if (!t) {
    const compact = compacts.get(id);
    if (!compact) throw new Error(`Tableau inconnu : ${id}`);
    t = decoder(compact);
    decodes.set(id, t);
  }
  return t;
}

export const contenu: ApiContenu = {
  signature: fichier.signature,
  tableau,
  campagne: (cran, monde) => Array.from({ length: TABLEAUX_PAR_MONDE }, (_, i): IdTableau => `c${cran}.${monde}.${i + 1}`),
  choisirDefi(date, connues, utilises) {
    const admissibles = [...compacts.keys()].filter((id) => id.startsWith("d.") && tableau(id).nouveautes.every((n) => connues.includes(n)));
    if (admissibles.length === 0) throw new Error("Aucun défi admissible : « connues » doit contenir au moins « triangle »");
    const dejaVus = new Set(utilises);
    const neufs = admissibles.filter((id) => !dejaVus.has(id));
    const reserveEpuisee = neufs.length === 0;
    const choix = reserveEpuisee ? admissibles : neufs;
    return { tableau: choix[melanger(hacherTexte(date)) % choix.length]!, reserveEpuisee };
  },
  verifier() {
    const echecs: IdTableau[] = [];
    for (const [id, compact] of compacts) if (empreinteDeLaSolution(decoder(compact)) !== compact[6]) echecs.push(id);
    return { total: compacts.size, echecs };
  },
};
