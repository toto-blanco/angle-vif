/** Lecture et écriture de la sauvegarde. Une donnée abîmée n'empêche jamais de jouer : elle est mise de côté. */
import { CLE_SAUVEGARDE, CLE_SECOURS, NB_ANGLES, NOUVEAUTES, TABLEAUX_PAR_MONDE } from "../../constantes.ts";
import type { ApiContenu, IdTableau, ResultatTableau, Sauvegarde } from "../../contrat.d.ts";
import { controlerPartie, entre, estObjet, objet, tableauConnu } from "./controle.ts";
import type { Objet } from "./controle.ts";
import { reperes } from "./progression.ts";

export interface Magasin {
  lire(cle: string): string | null;
  ecrire(cle: string, valeur: string): void;
}

export function sauvegardeNeuve(signature: string, effets = true): Sauvegarde {
  return {
    version: 1, contenu: signature, reglages: { sons: true, vibrations: true, effets, aide: true },
    resultats: {}, premiersEssais: [], nouveautesVues: [],
    defi: { courant: null, utilises: [], historique: {} },
    infini: { record: 0, parties: 0 },
    avalanche: { record: 0, parties: 0 },
    parties: { campagne: null, defi: null, infini: null, avalanche: null },
  };
}

export function lireSauvegarde(magasin: Magasin, contenu: Pick<ApiContenu, "signature" | "tableau">, effets = true): Sauvegarde {
  const { signature } = contenu;
  const texte = magasin.lire(CLE_SAUVEGARDE);
  if (texte === null) return sauvegardeNeuve(signature, effets);
  let brute: unknown = null;
  try {
    brute = JSON.parse(texte);
  } catch {
    // Illisible : traité comme une version inconnue.
  }
  if (!estObjet(brute) || brute["version"] !== 1) {
    magasin.ecrire(CLE_SECOURS, texte);
    return sauvegardeNeuve(signature, effets);
  }
  return adapterAuContenu(completer(brute, signature, tableauConnu(contenu.tableau)), signature);
}

export function ecrireSauvegarde(magasin: Magasin, s: Sauvegarde): void {
  magasin.ecrire(CLE_SAUVEGARDE, JSON.stringify(s));
}

/** Les tableaux ont changé : les victoires restent, les premiers essais recommencent à compter. */
function adapterAuContenu(s: Sauvegarde, signature: string): Sauvegarde {
  if (s.contenu === signature) return s;
  const resultats: Partial<Record<IdTableau, ResultatTableau>> = {};
  for (const [id, r] of Object.entries(s.resultats)) {
    if (r) resultats[id as IdTableau] = { ...r, premierEssai: "aucun", anglesPremierEssai: [] };
  }
  return { ...s, contenu: signature, resultats, premiersEssais: [] };
}

const booleen = (v: unknown, defaut: boolean): boolean => (typeof v === "boolean" ? v : defaut);
const entier = (v: unknown): number => (entre(v, 0, Number.MAX_SAFE_INTEGER) ? v : 0);
const textes = <T extends string>(v: unknown, garder: (t: string) => boolean): readonly T[] =>
  (Array.isArray(v) ? v.filter((x): x is T => typeof x === "string" && garder(x)) : []);
const estDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const estCampagne = (id: string): boolean => entre(reperes(id as IdTableau)?.numero, 1, TABLEAUX_PAR_MONDE);

/** Reprend champ par champ : une partie abîmée est perdue, pas la progression. */
function completer(b: Objet, signature: string, connu: (id: string) => boolean): Sauvegarde {
  const neuve = sauvegardeNeuve(signature);
  const [reglages, defi, parties] = [objet(b["reglages"]), objet(b["defi"]), objet(b["parties"])];
  const [infini, avalanche] = [objet(b["infini"]), objet(b["avalanche"])];
  const courant = objet(defi["courant"]);
  const resultats: Partial<Record<IdTableau, ResultatTableau>> = {};
  for (const [id, v] of Object.entries(objet(b["resultats"]))) {
    if (!estObjet(v) || !estCampagne(id)) continue;
    const premier = v["premierEssai"];
    resultats[id as IdTableau] = {
      premierEssai: premier === "en-cours" || premier === "reussi" || premier === "rate" ? premier : "aucun",
      gagne: booleen(v["gagne"], false), essais: entier(v["essais"]),
      anglesPremierEssai: Array.isArray(v["anglesPremierEssai"]) ? v["anglesPremierEssai"].filter((a): a is number => entre(a, 0, NB_ANGLES - 1)) : [],
    };
  }
  const defiCourant = estDate(courant["date"]) && typeof courant["tableau"] === "string" && connu(courant["tableau"])
    ? { date: courant["date"], tableau: courant["tableau"] as IdTableau } : null;
  const historique: Record<string, "reussi" | "rate"> = {};
  for (const [date, v] of Object.entries(objet(defi["historique"]))) if (estDate(date) && (v === "reussi" || v === "rate")) historique[date] = v;
  return {
    version: 1,
    contenu: typeof b["contenu"] === "string" ? b["contenu"] : signature,
    reglages: {
      sons: booleen(reglages["sons"], neuve.reglages.sons), vibrations: booleen(reglages["vibrations"], neuve.reglages.vibrations),
      effets: booleen(reglages["effets"], neuve.reglages.effets), aide: booleen(reglages["aide"], neuve.reglages.aide),
    },
    resultats, premiersEssais: textes(b["premiersEssais"], estCampagne),
    nouveautesVues: textes(b["nouveautesVues"], (n) => NOUVEAUTES.some((connue) => connue === n)),
    defi: { courant: defiCourant, utilises: textes(defi["utilises"], (id) => id.startsWith("d.")), historique },
    infini: { record: entier(infini["record"]), parties: entier(infini["parties"]) },
    avalanche: { record: entier(avalanche["record"]), parties: entier(avalanche["parties"]) },
    parties: {
      campagne: controlerPartie(parties["campagne"], "campagne", connu),
      defi: controlerPartie(parties["defi"], "defi", (id) => id === defiCourant?.tableau),
      infini: controlerPartie(parties["infini"], "infini", connu),
      avalanche: controlerPartie(parties["avalanche"], "avalanche", connu),
    },
  };
}
