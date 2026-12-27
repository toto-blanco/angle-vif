/** Une partie enregistrée est-elle jouable ? Vérifie tout ce dont le moteur et l'écran ont besoin, sans rien corriger. */
import { BILLES_MAX, COLONNES, NB_ANGLES, RANGEES, RAYON } from "../../constantes.ts";
import type { EtatPartie, Forme, IdTableau, Mode, PartieSuspendue } from "../../contrat.d.ts";

export type Objet = Record<string, unknown>;
export const estObjet = (v: unknown): v is Objet => typeof v === "object" && v !== null && !Array.isArray(v);
export const objet = (v: unknown): Objet => (estObjet(v) ? v : {});
export const entre = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

const FORMES: readonly Forme[] = ["carre", "hg", "hd", "bd", "bg"];
const GRAND = 1e9;

function pieceSaine(p: Objet): boolean {
  if (!entre(p["id"], 1, GRAND) || !entre(p["colonne"], 0, COLONNES - 1) || !entre(p["rangee"], 0, RANGEES)) return false;
  if (p["type"] === "bonus") return true;
  if (p["type"] === "portail") return entre(p["paire"], 0, 1);
  if (!FORMES.some((f) => f === p["forme"])) return false;
  if (p["type"] === "mur") return true;
  if (!entre(p["pv"], 1, GRAND) || !entre(p["pvMax"], p["pv"], GRAND)) return false;
  if (p["type"] === "blindee") return p["forme"] === "carre" && entre(p["face"], 0, 3);
  if (p["type"] === "marcheuse") return entre(p["cap"], 0, 3);
  return p["type"] === "simple" || p["type"] === "soigneuse";
}

/** Pièces valides, une par case, identifiants distincts, portails par deux. */
function piecesSaines(v: unknown): boolean {
  if (!Array.isArray(v) || !v.every((p) => estObjet(p) && pieceSaine(p))) return false;
  const pieces = v as Objet[];
  const distincts = (cle: (p: Objet) => unknown): boolean => new Set(pieces.map(cle)).size === pieces.length;
  const portails = (paire: number): number => pieces.filter((p) => p["type"] === "portail" && p["paire"] === paire).length;
  return distincts((p) => p["id"]) && distincts((p) => `${p["colonne"]},${p["rangee"]}`)
    && [0, 1].every((paire) => portails(paire) === 0 || portails(paire) === 2);
}

function issueSaine(v: unknown): boolean {
  const issue = objet(v);
  if (issue["etat"] === "en-cours" || issue["etat"] === "gagnee") return true;
  const cause = objet(issue["cause"]);
  const briques = cause["briques"];
  if (issue["etat"] !== "perdue" || !Array.isArray(briques) || briques.length === 0) return false;
  if (cause["type"] === "tirs-epuises") return entre(cause["pvRestants"], 1, GRAND) && briques.every((id) => entre(id, 1, GRAND));
  return cause["type"] === "ligne-atteinte" && briques.every((b) => estObjet(b) && entre(b["piece"], 1, GRAND) && entre(b["colonne"], 0, COLONNES - 1)
    && typeof b["type"] === "string" && Array.isArray(b["trajet"]) && b["trajet"].every((c) => estObjet(c) && entre(c["colonne"], 0, COLONNES - 1) && entre(c["rangee"], 0, RANGEES)));
}

function modeSain(etat: Objet, mode: Mode, connu: (id: string) => boolean): boolean {
  if (mode === "infini" || mode === "avalanche") {
    const infini = objet(etat["infini"]);
    return etat["tableau"] === null && etat["tirsRestants"] === null
      && entre(infini["graine"], 0, 2 ** 32 - 1) && entre(infini["vague"], 0, GRAND) && piecesSaines(infini["rangeeSuivante"]);
  }
  const tableau = etat["tableau"];
  return etat["infini"] === null && entre(etat["tirsRestants"], objet(etat["issue"])["etat"] === "en-cours" ? 1 : 0, 99)
    && typeof tableau === "string" && tableau.startsWith(mode === "defi" ? "d." : "c") && connu(tableau);
}

/** null si la moindre incohérence rend la partie injouable. « connu » : ce tableau existe dans cette version. */
export function controlerPartie(v: unknown, mode: Mode, connu: (id: string) => boolean): PartieSuspendue | null {
  const etat = objet(objet(v)["etat"]);
  const angles = objet(v)["angles"];
  const compteurs = objet(etat["compteurs"]);
  const tirX = etat["tirX"];
  const saine = etat["mode"] === mode && Array.isArray(angles) && angles.every((a) => entre(a, 0, NB_ANGLES - 1))
    && typeof tirX === "number" && tirX >= RAYON - 1e-6 && tirX <= COLONNES - RAYON + 1e-6
    && entre(etat["billes"], 1, BILLES_MAX) && entre(etat["tirsJoues"], 0, GRAND)
    && ["degats", "pvSoignes", "coupsSurBlindage"].every((c) => entre(compteurs[c], 0, GRAND))
    && piecesSaines(etat["pieces"]) && issueSaine(etat["issue"]) && modeSain(etat, mode, connu);
  return saine ? { etat: etat as unknown as EtatPartie, angles: angles as number[] } : null;
}

export function tableauConnu(tableau: (id: IdTableau) => unknown): (id: string) => boolean {
  return (id) => {
    try {
      return Boolean(tableau(id as IdTableau));
    } catch {
      return false;
    }
  };
}
