/** Ce qui se déduit des résultats enregistrés : mondes et crans ouverts, tableau suivant, statistiques. Fonctions pures. */
import { ECHEC_SUPPLEMENT, ECHEC_VISE, TABLEAUX_PAR_MONDE } from "../../constantes.ts";
import type { Cran, IdTableau, Monde, Sauvegarde } from "../../contrat.d.ts";

export const MONDES: readonly Monde[] = [1, 2, 3, 4, 5, 6];
export const CRANS: readonly Cran[] = [0, 1, 2];

type Resultats = Sauvegarde["resultats"];
export interface Reperes { readonly cran: Cran; readonly monde: Monde; readonly numero: number }

export const idCampagne = (cran: Cran, monde: Monde, numero: number): IdTableau => `c${cran}.${monde}.${numero}`;

/** null pour un défi. */
export function reperes(id: IdTableau): Reperes | null {
  const m = /^c([0-2])\.([1-6])\.(\d+)$/.exec(id);
  return m ? { cran: Number(m[1]) as Cran, monde: Number(m[2]) as Monde, numero: Number(m[3]) } : null;
}
export const mondeDe = (id: IdTableau): Monde => Number(id.split(".")[1]) as Monde;
export const estEpreuve = (numero: number): boolean => numero === TABLEAUX_PAR_MONDE;

const gagne = (r: Resultats, id: IdTableau): boolean => r[id]?.gagne === true;

/** Les six Épreuves d'un cran ouvrent le suivant. */
export function cranOuvert(r: Resultats, cran: Cran): boolean {
  return cran === 0 || MONDES.every((monde) => gagne(r, idCampagne((cran - 1) as Cran, monde, TABLEAUX_PAR_MONDE)));
}
/** Dès qu'un second cran existe, « Arêtes 3 » ne suffit plus à désigner un tableau. */
export const plusieursCrans = (r: Resultats): boolean => cranOuvert(r, 1);
export function mondeOuvert(r: Resultats, cran: Cran, monde: Monde): boolean {
  if (!cranOuvert(r, cran)) return false;
  return monde === 1 || gagne(r, idCampagne(cran, (monde - 1) as Monde, TABLEAUX_PAR_MONDE));
}

/** Le monde ouvert le plus avancé. */
export function frontiere(r: Resultats): { readonly cran: Cran; readonly monde: Monde } {
  const cran = [...CRANS].reverse().find((n) => cranOuvert(r, n)) ?? 0;
  const monde = [...MONDES].reverse().find((n) => mondeOuvert(r, cran, n)) ?? 1;
  return { cran, monde };
}

function premierNonGagne(r: Resultats, cran: Cran, monde: Monde, depuis: number): IdTableau | null {
  for (let i = 0; i < TABLEAUX_PAR_MONDE; i++) {
    const id = idCampagne(cran, monde, ((depuis - 1 + i) % TABLEAUX_PAR_MONDE) + 1);
    if (!gagne(r, id)) return id;
  }
  return null;
}

/** Que jouer après ce tableau : la suite du monde, puis le premier tableau restant plus loin. */
export function tableauApres(r: Resultats, id: IdTableau): IdTableau {
  const ici = reperes(id);
  if (!ici) return tableauConseille(r);
  const { cran, monde, numero } = ici;
  if (estEpreuve(numero) && gagne(r, id)) {
    if (monde < 6) return premierNonGagne(r, cran, (monde + 1) as Monde, 1) ?? tableauConseille(r);
    if (cran < 2 && cranOuvert(r, (cran + 1) as Cran)) return premierNonGagne(r, (cran + 1) as Cran, 1, 1) ?? tableauConseille(r);
  }
  return premierNonGagne(r, cran, monde, numero) ?? tableauConseille(r);
}

/** Pour « Continuer » quand rien n'est en cours : premier tableau non gagné, en partant du monde le plus avancé. */
export function tableauConseille(r: Resultats): IdTableau {
  const { cran, monde } = frontiere(r);
  const ordre = [monde, ...MONDES.filter((n) => n !== monde && mondeOuvert(r, cran, n))];
  for (const n of ordre) {
    const id = premierNonGagne(r, cran, n, 1);
    if (id) return id;
  }
  return idCampagne(cran, monde, 1);
}

// ───────────────────────── Statistiques ─────────────────────────

export interface Mesure {
  readonly joues: number;
  readonly rates: number;
  /** Ratés attendus sur le même nombre de tableaux, d'après la cible de chaque monde. */
  readonly vises: number;
}

export const echecVise = (cran: Cran, monde: Monde): number => ECHEC_VISE[monde] + ECHEC_SUPPLEMENT[cran];

/** Premiers essais terminés, du plus ancien au plus récent. */
export function premiersTermines(s: Pick<Sauvegarde, "premiersEssais" | "resultats">): readonly { readonly id: IdTableau; readonly reussi: boolean }[] {
  return s.premiersEssais.flatMap((id) => {
    const issue = s.resultats[id]?.premierEssai;
    return issue === "reussi" || issue === "rate" ? [{ id, reussi: issue === "reussi" }] : [];
  });
}

export function mesurer(essais: readonly { readonly id: IdTableau; readonly reussi: boolean }[]): Mesure {
  let vises = 0;
  for (const { id } of essais) {
    const ici = reperes(id);
    if (ici) vises += echecVise(ici.cran, ici.monde) / 100;
  }
  return { joues: essais.length, rates: essais.filter((e) => !e.reussi).length, vises };
}
