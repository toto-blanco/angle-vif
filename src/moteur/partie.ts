/** Déroulé d'une partie, au format du contrat. Aucune fonction ne modifie l'état reçu. */
import { BILLES_AVALANCHE, BILLES_INFINI, BILLES_MAX, COLONNES, RANGEES_INFINI_DEPART } from "../constantes.ts";
import type {
  Apercu, Brique, BriqueSurLigne, Case, EtatInfini, EtatPartie, Graine, IndiceAngle, Issue, ModeSansFin, PhaseBriques, Piece,
  ResultatTour, Tableau,
} from "../contrat.d.ts";
import { angleValide, DX, DY } from "./angles.ts";
import { hacherTexte } from "./hasard.ts";
import { rangeeDe } from "./infini.ts";
import { decrirePhase } from "./phase.ts";
import { chargerPieces, creerPlateau, extrairePieces, type Plateau } from "./plateau.ts";
import { bilan, simulerVolee, type Trace } from "./volee.ts";

const plateau = creerPlateau();
const plateauEntree = creerPlateau();

const estBrique = (p: Piece): p is Brique => p.type !== "mur" && p.type !== "portail" && p.type !== "bonus";

export function creerPartie(tableau: Tableau, mode: "campagne" | "defi"): EtatPartie {
  if (!tableau.pieces.some(estBrique)) throw new Error(`Tableau ${tableau.id} sans brique`);
  return {
    mode, tableau: tableau.id, billes: tableau.billes, tirsRestants: tableau.tirs, tirsJoues: 0, tirX: COLONNES / 2,
    pieces: [...tableau.pieces].sort((a, b) => a.rangee - b.rangee || a.colonne - b.colonne),
    compteurs: { degats: 0, pvSoignes: 0, coupsSurBlindage: 0 }, infini: null, issue: { etat: "en-cours" },
  };
}

export const creerInfini = (graine: Graine): EtatPartie => creerSansFin("infini", graine, BILLES_INFINI);
export const creerAvalanche = (graine: Graine): EtatPartie => creerSansFin("avalanche", graine, BILLES_AVALANCHE);

function creerSansFin(mode: ModeSansFin, graine: Graine, billes: number): EtatPartie {
  const pieces: Piece[] = [];
  for (let rangee = 0; rangee < RANGEES_INFINI_DEPART; rangee++) {
    for (const p of rangeeDe(mode, graine, RANGEES_INFINI_DEPART - 1 - rangee)) pieces.push({ ...p, rangee });
  }
  return {
    mode, tableau: null, billes, tirsRestants: null, tirsJoues: 0, tirX: COLONNES / 2, pieces,
    compteurs: { degats: 0, pvSoignes: 0, coupsSurBlindage: 0 },
    infini: { graine, vague: 0, rangeeSuivante: rangeeDe(mode, graine, RANGEES_INFINI_DEPART) },
    issue: { etat: "en-cours" },
  };
}

/** Plateau de la rangée qui entre, ou null en campagne et au défi. */
function entreeDe(infini: EtatInfini | null): Plateau | null {
  if (!infini) return null;
  chargerPieces(plateauEntree, infini.rangeeSuivante);
  return plateauEntree;
}

/** Cases parcourues par une brique pendant la phase : départ, marche, descente. */
function trajetDe(piece: Piece, avant: ReadonlyMap<number, Piece>, phase: PhaseBriques): Case[] {
  const depart = avant.get(piece.id)!;
  const cases: Case[] = [{ colonne: depart.colonne, rangee: depart.rangee }];
  const marche = phase.deplacements.find((d) => d.piece === piece.id);
  if (marche) cases.push(marche.vers);
  if (phase.descente) cases.push({ colonne: piece.colonne, rangee: piece.rangee });
  return cases;
}

export function jouerTour(etat: EtatPartie, angle: IndiceAngle): ResultatTour {
  if (etat.issue.etat !== "en-cours") throw new Error("La partie est finie");
  if (!angleValide(angle)) throw new Error(`Angle invalide : ${angle}`);

  chargerPieces(plateau, etat.pieces);
  const trace: Trace = { trajets: [], evenements: [] };
  simulerVolee(plateau, etat.tirX, DX[angle]!, DY[angle]!, etat.billes, etat.infini !== null, trace);
  const { degats, coupsSurBlindage, bonus, tirX, duree, victoire } = bilan;
  const volee = { angle, trajets: trace.trajets, evenements: trace.evenements, duree };

  const tirsRestants = etat.tirsRestants === null ? null : etat.tirsRestants - 1;
  const suite = (pieces: readonly Piece[], pvSoignes: number, infini: EtatInfini | null, issue: Issue): EtatPartie => ({
    mode: etat.mode, tableau: etat.tableau, billes: Math.min(BILLES_MAX, etat.billes + bonus), tirsRestants, tirsJoues: etat.tirsJoues + 1, tirX, pieces,
    compteurs: {
      degats: etat.compteurs.degats + degats,
      pvSoignes: etat.compteurs.pvSoignes + pvSoignes,
      coupsSurBlindage: etat.compteurs.coupsSurBlindage + coupsSurBlindage,
    },
    infini, issue,
  });

  const pieces = extrairePieces(plateau);
  if (victoire) return { volee, phase: null, apres: suite(pieces, 0, null, { etat: "gagnee" }) };
  if (tirsRestants === 0) {
    const briques: number[] = [];
    let pvRestants = 0;
    for (const p of pieces) if (estBrique(p)) { briques.push(p.id); pvRestants += p.pv; }
    return { volee, phase: null, apres: suite(pieces, 0, null, { etat: "perdue", cause: { type: "tirs-epuises", briques, pvRestants } }) };
  }

  const phase = decrirePhase(plateau, entreeDe(etat.infini));
  const pvSoignes = phase.soins.reduce((somme, s) => somme + s.apres - s.avant, 0);
  const perdue = phase.surLigne.length > 0;
  let infini: EtatInfini | null = null;
  if (etat.infini) {
    const { graine, vague } = etat.infini;
    infini = {
      graine, vague: perdue ? vague : vague + 1,
      rangeeSuivante: rangeeDe(etat.mode as ModeSansFin, graine, etat.tirsJoues + 1 + RANGEES_INFINI_DEPART),
    };
  }
  let issue: Issue = { etat: "en-cours" };
  if (perdue) {
    const avant = new Map(pieces.map((p) => [p.id, p]));
    const apres = new Map(phase.piecesApres.map((p) => [p.id, p]));
    const briques = phase.surLigne.map((id): BriqueSurLigne => {
      const p = apres.get(id)!;
      if (!estBrique(p)) throw new Error("Seule une brique peut franchir la ligne");
      return { piece: id, type: p.type, colonne: p.colonne, trajet: trajetDe(p, avant, phase) };
    });
    issue = { etat: "perdue", cause: { type: "ligne-atteinte", briques } };
  }
  return { volee, phase, apres: suite(phase.piecesApres, pvSoignes, infini, issue) };
}

export function prochainCoup(etat: EtatPartie): PhaseBriques | null {
  if (etat.issue.etat !== "en-cours" || etat.tirsRestants === 1) return null;
  chargerPieces(plateau, etat.pieces);
  return decrirePhase(plateau, entreeDe(etat.infini));
}

/**
 * Début du vrai trajet de la première bille, toutes les billes en jeu : les suivantes peuvent casser une brique que la
 * première retrouve ensuite par un portail. La simulation s'arrête dès que ce début est connu.
 */
export function apercu(etat: EtatPartie, angle: IndiceAngle, contacts: 1 | 2): Apercu {
  if (!angleValide(angle)) throw new Error(`Angle invalide : ${angle}`);
  chargerPieces(plateau, etat.pieces);
  const trace: Trace = { trajets: [], evenements: [] };
  simulerVolee(plateau, etat.tirX, DX[angle]!, DY[angle]!, etat.billes, etat.infini !== null, trace, contacts);
  const vus: Apercu["contacts"][number][] = [];
  for (const e of trace.evenements) {
    if (e.type !== "contact" || e.bille !== 0) continue;
    vus.push({ x: e.x, y: e.y, cible: e.cible, piece: e.piece });
    if (vus.length < contacts) continue;
    // Couper après le point de ce contact : le premier du trajet qui a son instant et sa position.
    const trajet = trace.trajets[0]!;
    let k = 0;
    while (trajet[k] !== e.t || trajet[k + 1] !== e.x || trajet[k + 2] !== e.y) k += 3;
    return { trajet: trajet.slice(0, k + 3), contacts: vus };
  }
  return { trajet: trace.trajets[0]!, contacts: vus };
}

export function rejouer(depart: EtatPartie, angles: readonly IndiceAngle[]): EtatPartie {
  let etat = depart;
  for (const angle of angles) {
    if (etat.issue.etat !== "en-cours") break;
    etat = jouerTour(etat, angle).apres;
  }
  return etat;
}

function decrire(p: Piece): string {
  const place = `${p.id}@${p.colonne},${p.rangee}`;
  if (p.type === "portail") return `P${p.paire}${place}`;
  if (p.type === "bonus") return `+${place}`;
  if (p.type === "mur") return `#${p.forme}${place}`;
  const sens = p.type === "blindee" ? p.face : p.type === "marcheuse" ? p.cap : "";
  return `${p.type}${sens}${p.forme}${place}:${p.pv}/${p.pvMax}`;
}

/** Texte canonique haché : l'ordre des champs de l'état (après un aller-retour JSON, par exemple) n'y change rien. */
export function empreinte(etat: EtatPartie): string {
  const { compteurs: c, infini, issue } = etat;
  const cause = issue.etat !== "perdue" ? "" : issue.cause.type === "tirs-epuises"
    ? `${issue.cause.briques.join(",")}=${issue.cause.pvRestants}`
    : issue.cause.briques.map((b) => `${b.piece}>${b.trajet.map((k) => `${k.colonne},${k.rangee}`).join(">")}`).join(";");
  const texte = [
    etat.mode, etat.tableau, etat.billes, etat.tirsRestants, etat.tirsJoues, Math.round(etat.tirX * 1e6),
    etat.pieces.map(decrire).join(" "), c.degats, c.pvSoignes, c.coupsSurBlindage,
    infini ? `${infini.graine}/${infini.vague}/${infini.rangeeSuivante.map(decrire).join(" ")}` : "", issue.etat, cause,
  ].join("|");
  return hacherTexte(texte).toString(16).padStart(8, "0");
}
