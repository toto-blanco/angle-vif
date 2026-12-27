/**
 * Règles de tenue des comptes : ouvrir, lâcher, recommencer, défi du jour. Chaque fonction rend une nouvelle sauvegarde.
 * Un tir lâché est enregistré avec son résultat avant toute animation : fermer l'application ne l'annule pas.
 */
import type {
  ApiContenu, ApiMoteur, EtatPartie, Graine, IdTableau, IndiceAngle, Mode, ModeSansFin, Nouveaute, PartieSuspendue, ResultatTableau, ResultatTour, Sauvegarde,
} from "../../contrat.d.ts";
import { tableauApres } from "./progression.ts";

export const estSansFin = (mode: Mode): mode is ModeSansFin => mode === "infini" || mode === "avalanche";
const enCours = (p: PartieSuspendue | null): p is PartieSuspendue => p !== null && p.etat.issue.etat === "en-cours";
const avecPartie = (s: Sauvegarde, mode: Mode, partie: PartieSuspendue | null): Sauvegarde =>
  ({ ...s, parties: { ...s.parties, [mode]: partie } });

function avecResultat(s: Sauvegarde, id: IdTableau, r: ResultatTableau): Sauvegarde {
  return { ...s, resultats: { ...s.resultats, [id]: r } };
}

/** Quitter une partie de campagne commencée compte comme un premier essai raté. */
function abandonner(s: Sauvegarde): Sauvegarde {
  const partie = s.parties.campagne;
  if (!enCours(partie) || partie.etat.tirsJoues === 0 || !partie.etat.tableau) return s;
  const r = s.resultats[partie.etat.tableau];
  return r?.premierEssai === "en-cours" ? avecResultat(s, partie.etat.tableau, { ...r, premierEssai: "rate" }) : s;
}

/** Reprend la partie de ce tableau si elle est en cours, sinon en commence une. */
export function ouvrirTableau(s: Sauvegarde, moteur: ApiMoteur, contenu: ApiContenu, id: IdTableau): Sauvegarde {
  const partie = s.parties.campagne;
  if (enCours(partie) && partie.etat.tableau === id) return s;
  return avecPartie(abandonner(s), "campagne", { etat: moteur.creerPartie(contenu.tableau(id), "campagne"), angles: [] });
}

export function recommencer(s: Sauvegarde, moteur: ApiMoteur, contenu: ApiContenu, id: IdTableau): Sauvegarde {
  return avecPartie(abandonner(s), "campagne", { etat: moteur.creerPartie(contenu.tableau(id), "campagne"), angles: [] });
}

export function ouvrirSansFin(s: Sauvegarde, moteur: ApiMoteur, mode: ModeSansFin, graine: Graine, nouvelle: boolean): Sauvegarde {
  if (!nouvelle && enCours(s.parties[mode])) return s;
  return avecPartie(s, mode, { etat: mode === "infini" ? moteur.creerInfini(graine) : moteur.creerAvalanche(graine), angles: [] });
}

/** Joue le tir et range tout ce qu'il change. */
export function lacher(s: Sauvegarde, moteur: ApiMoteur, mode: Mode, angle: IndiceAngle): { readonly sauvegarde: Sauvegarde; readonly tour: ResultatTour } {
  const partie = s.parties[mode];
  if (!partie) throw new Error(`Aucune partie en mode ${mode}`);
  const tour = moteur.jouerTour(partie.etat, angle);
  let suite = avecPartie(s, mode, { etat: tour.apres, angles: [...partie.angles, angle] });
  if (mode === "campagne") suite = compterEssai(suite, partie.etat, tour.apres, angle);
  else if (mode === "defi") suite = compterDefi(suite, tour.apres);
  else suite = compterVagues(suite, mode, partie.etat, tour.apres);
  return { sauvegarde: suite, tour };
}

function compterEssai(s: Sauvegarde, avant: EtatPartie, apres: EtatPartie, angle: IndiceAngle): Sauvegarde {
  const id = apres.tableau!;
  const connu = s.resultats[id];
  let r: ResultatTableau = connu ?? { premierEssai: "aucun", gagne: false, essais: 0, anglesPremierEssai: [] };
  let premiersEssais = s.premiersEssais;
  if (avant.tirsJoues === 0) {
    r = { ...r, essais: r.essais + 1 };
    if (r.premierEssai === "aucun") {
      r = { ...r, premierEssai: "en-cours", anglesPremierEssai: [] };
      if (!premiersEssais.includes(id)) premiersEssais = [...premiersEssais, id];
    }
  }
  if (r.premierEssai === "en-cours") {
    const issue = apres.issue.etat;
    r = {
      ...r, anglesPremierEssai: [...r.anglesPremierEssai, angle],
      premierEssai: issue === "gagnee" ? "reussi" : issue === "perdue" ? "rate" : "en-cours",
    };
  }
  if (apres.issue.etat === "gagnee") r = { ...r, gagne: true };
  return avecResultat({ ...s, premiersEssais }, id, r);
}

function compterVagues(s: Sauvegarde, mode: ModeSansFin, avant: EtatPartie, apres: EtatPartie): Sauvegarde {
  const { record, parties } = s[mode];
  return { ...s, [mode]: { record: Math.max(record, apres.infini?.vague ?? 0), parties: parties + (avant.tirsJoues === 0 ? 1 : 0) } };
}

function compterDefi(s: Sauvegarde, apres: EtatPartie): Sauvegarde {
  const issue = apres.issue.etat;
  const date = s.defi.courant?.date;
  if (issue === "en-cours" || !date) return s;
  return { ...s, defi: { ...s.defi, historique: { ...s.defi.historique, [date]: issue === "gagnee" ? "reussi" : "rate" } } };
}

/**
 * L'écran de fin a été montré : la place est préparée pour la suite, sans rien compter (aucun tir n'est joué).
 * Tant que ce n'est pas fait, une application tuée en pleine volée rouvre sur cette fin.
 */
export function rangerFin(s: Sauvegarde, moteur: ApiMoteur, contenu: ApiContenu, mode: Mode): Sauvegarde {
  const etat = s.parties[mode]?.etat;
  if (!etat || etat.issue.etat === "en-cours" || mode === "defi") return s;
  if (estSansFin(mode) || !etat.tableau) return avecPartie(s, mode, null);
  const suivant = etat.issue.etat === "gagnee" ? tableauApres(s.resultats, etat.tableau) : etat.tableau;
  try {
    return ouvrirTableau(s, moteur, contenu, suivant);
  } catch {
    return avecPartie(s, mode, null); // tableau absent de cette version
  }
}

export type EtatDefi = "a-jouer" | "en-cours" | "reussi" | "rate";
export function etatDefi(s: Sauvegarde): EtatDefi {
  const date = s.defi.courant?.date;
  if (!date) return "a-jouer";
  return s.defi.historique[date] ?? ((s.parties.defi?.etat.tirsJoues ?? 0) > 0 ? "en-cours" : "a-jouer");
}

/** Au-delà de cet écart, un défi daté du futur vient d'une horloge mal réglée, pas d'un voyage. */
const RECUL_MAX = 2;
const enJours = (date: string): number => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
export const jourSuivant = (date: string, n: number): string => new Date((enJours(date) + n) * 86_400_000).toISOString().slice(0, 10);

/**
 * Faut-il un autre défi à cette date ? Une date qui recule un peu garde le dernier ; un grand écart rend la main à la date réelle.
 * Jamais deux essais pour un même jour : une date déjà jouée n'ouvre rien.
 */
export function defiARenouveler(s: Sauvegarde, date: string): boolean {
  const courant = s.defi.courant;
  if (s.defi.historique[date]) return false;
  return !courant || date > courant.date || enJours(courant.date) - enJours(date) > RECUL_MAX;
}
/** Premier jour, après celui-ci, où un nouveau défi s'ouvrira. */
export function prochainDefi(s: Sauvegarde, date: string): string {
  let n = 1;
  while (n < 400 && !defiARenouveler(s, jourSuivant(date, n))) n++;
  return jourSuivant(date, n);
}

/** Fige le défi de la date au premier appel du jour. */
export function ouvrirDefi(s: Sauvegarde, moteur: ApiMoteur, contenu: ApiContenu, date: string): Sauvegarde {
  const courant = s.defi.courant;
  if (!defiARenouveler(s, date)) {
    // La partie manque ou est abîmée alors que rien n'est joué : la recréer, jamais en offrir une seconde.
    if (!courant || s.parties.defi || s.defi.historique[courant.date]) return s;
    return avecPartie(s, "defi", { etat: moteur.creerPartie(contenu.tableau(courant.tableau), "defi"), angles: [] });
  }
  const historique = courant && etatDefi(s) === "en-cours"
    ? { ...s.defi.historique, [courant.date]: "rate" as const } : s.defi.historique;
  const connues: readonly Nouveaute[] = s.nouveautesVues.includes("triangle") ? s.nouveautesVues : ["triangle", ...s.nouveautesVues];
  const { tableau, reserveEpuisee } = contenu.choisirDefi(date, connues, s.defi.utilises);
  const suite: Sauvegarde = {
    ...s, defi: { courant: { date, tableau }, utilises: reserveEpuisee ? [tableau] : [...s.defi.utilises, tableau], historique },
  };
  return avecPartie(suite, "defi", { etat: moteur.creerPartie(contenu.tableau(tableau), "defi"), angles: [] });
}

export function marquerVues(s: Sauvegarde, nouveautes: readonly Nouveaute[]): Sauvegarde {
  const manquantes = nouveautes.filter((n) => !s.nouveautesVues.includes(n));
  return manquantes.length > 0 ? { ...s, nouveautesVues: [...s.nouveautesVues, ...manquantes] } : s;
}

/** « AAAA-MM-JJ » à l'heure du téléphone. */
export function dateLocale(d: Date): string {
  const deux = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}
