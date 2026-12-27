/** Lecture et écriture de la sauvegarde. Une donnée abîmée n'empêche jamais de jouer : elle est mise de côté. */
import { CLE_SAUVEGARDE, CLE_SECOURS } from "../../constantes.ts";
import type { EtatPartie, IdTableau, Mode, PartieSuspendue, ResultatTableau, Sauvegarde } from "../../contrat.d.ts";

export interface Magasin {
  lire(cle: string): string | null;
  ecrire(cle: string, valeur: string): void;
}

export function sauvegardeNeuve(signature: string, effets = true): Sauvegarde {
  return {
    version: 1, contenu: signature, reglages: { sons: true, vibrations: true, effets },
    resultats: {}, premiersEssais: [], nouveautesVues: [],
    defi: { courant: null, utilises: [], historique: {} },
    infini: { record: 0, parties: 0 },
    parties: { campagne: null, defi: null, infini: null },
  };
}

export function lireSauvegarde(magasin: Magasin, signature: string, effets = true): Sauvegarde {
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
  return adapterAuContenu(completer(brute, signature), signature);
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

type Objet = Record<string, unknown>;
const estObjet = (v: unknown): v is Objet => typeof v === "object" && v !== null && !Array.isArray(v);
const objet = (v: unknown): Objet => (estObjet(v) ? v : {});
const booleen = (v: unknown, defaut: boolean): boolean => (typeof v === "boolean" ? v : defaut);
const entier = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0);
const textes = <T extends string>(v: unknown): readonly T[] => (Array.isArray(v) ? v.filter((x): x is T => typeof x === "string") : []);

/** Reprend champ par champ : une partie abîmée est perdue, pas la progression. */
function completer(b: Objet, signature: string): Sauvegarde {
  const neuve = sauvegardeNeuve(signature);
  const [reglages, defi, infini, parties] = [objet(b["reglages"]), objet(b["defi"]), objet(b["infini"]), objet(b["parties"])];
  const courant = objet(defi["courant"]);
  const resultats: Partial<Record<IdTableau, ResultatTableau>> = {};
  for (const [id, v] of Object.entries(objet(b["resultats"]))) {
    if (!estObjet(v)) continue;
    const premier = v["premierEssai"];
    resultats[id as IdTableau] = {
      premierEssai: premier === "en-cours" || premier === "reussi" || premier === "rate" ? premier : "aucun",
      gagne: booleen(v["gagne"], false), essais: entier(v["essais"]),
      anglesPremierEssai: Array.isArray(v["anglesPremierEssai"]) ? v["anglesPremierEssai"].filter((a): a is number => typeof a === "number") : [],
    };
  }
  const historique: Record<string, "reussi" | "rate"> = {};
  for (const [date, v] of Object.entries(objet(defi["historique"]))) if (v === "reussi" || v === "rate") historique[date] = v;
  return {
    version: 1,
    contenu: typeof b["contenu"] === "string" ? b["contenu"] : signature,
    reglages: {
      sons: booleen(reglages["sons"], neuve.reglages.sons), vibrations: booleen(reglages["vibrations"], neuve.reglages.vibrations),
      effets: booleen(reglages["effets"], neuve.reglages.effets),
    },
    resultats, premiersEssais: textes(b["premiersEssais"]), nouveautesVues: textes(b["nouveautesVues"]),
    defi: {
      courant: typeof courant["date"] === "string" && typeof courant["tableau"] === "string"
        ? { date: courant["date"], tableau: courant["tableau"] as IdTableau } : null,
      utilises: textes(defi["utilises"]), historique,
    },
    infini: { record: entier(infini["record"]), parties: entier(infini["parties"]) },
    parties: { campagne: partie(parties["campagne"], "campagne"), defi: partie(parties["defi"], "defi"), infini: partie(parties["infini"], "infini") },
  };
}

function partie(v: unknown, mode: Mode): PartieSuspendue | null {
  const etat = objet(objet(v)["etat"]);
  const angles = objet(v)["angles"];
  const issue = objet(etat["issue"])["etat"];
  const saine = etat["mode"] === mode && Array.isArray(etat["pieces"]) && Array.isArray(angles)
    && typeof etat["tirX"] === "number" && typeof etat["billes"] === "number" && typeof etat["tirsJoues"] === "number"
    && estObjet(etat["compteurs"]) && (issue === "en-cours" || issue === "gagnee" || issue === "perdue")
    && (mode === "infini" ? estObjet(etat["infini"]) : typeof etat["tableau"] === "string" && typeof etat["tirsRestants"] === "number");
  return saine ? { etat: etat as unknown as EtatPartie, angles: angles as number[] } : null;
}
