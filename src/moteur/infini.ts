/**
 * Rangées du mode infini : fonction pure de (graine, numéro d'entrée), aucun tirage conservé.
 * Rangées 0 à 2 : en place au départ (0 en bas). La rangée n ≥ 3 entre à la phase n − 2.
 */
import { COLONNES, NOUVEAUTES, RANGEES_INFINI_DEPART, VAGUES_PAR_NOUVEAUTE } from "../constantes.ts";
import type { Cote, Forme, Graine, Nouveaute, Piece } from "../contrat.d.ts";
import { battre, choisir, creerHasard, entier, melanger, type Hasard } from "./hasard.ts";

/** PV moyens d'une brique = PV_DEPART + PV_PAR_VAGUE × vague. Réglés avec outils/mesurer.ts (CA-15). */
export const PV_DEPART = 18;
export const PV_PAR_VAGUE = 0.8;

const TRIANGLES: readonly Forme[] = ["hg", "hd", "bd", "bg"];

/** Vague à laquelle la rangée entre ; 0 pour les rangées de départ. */
const vagueDe = (numero: number): number => Math.max(0, numero - (RANGEES_INFINI_DEPART - 1));

/** Colonnes de deux à cinq briques, en motif lisible : symétrique une fois sur deux, sinon groupé. */
function choisirColonnes(hasard: Hasard, nombre: number): number[] {
  if (hasard() < 0.5) {
    const colonnes = battre(hasard, [0, 1, 2]).slice(0, Math.floor(nombre / 2)).flatMap((c) => [c, COLONNES - 1 - c]);
    return nombre % 2 === 1 ? [...colonnes, 3] : colonnes;
  }
  return battre(hasard, [0, 1, 2, 3, 4, 5, 6]).slice(0, nombre);
}

export function rangeeInfinie(graine: Graine, numero: number): Piece[] {
  const hasard = creerHasard(melanger(graine, numero, 0x1f1));
  const vague = vagueDe(numero);
  const connues = Math.min(NOUVEAUTES.length, 1 + Math.floor(vague / VAGUES_PAR_NOUVEAUTE));
  // La première rangée d'un palier montre toujours sa nouveauté.
  const premiere = vague > 0 && vague % VAGUES_PAR_NOUVEAUTE === 0 && vague / VAGUES_PAR_NOUVEAUTE < NOUVEAUTES.length;
  const vedette = NOUVEAUTES[connues - 1]!;
  const connue = (n: Nouveaute): boolean => NOUVEAUTES.indexOf(n) < connues;
  const tirer = (n: Nouveaute, chance: number): boolean => connue(n) && ((premiere && vedette === n) || hasard() < chance);

  const nombre = entier(hasard, 2, 5);
  const colonnes = choisirColonnes(hasard, nombre);
  const libres = battre(hasard, [0, 1, 2, 3, 4, 5, 6].filter((c) => !colonnes.includes(c)));
  const id = (colonne: number): number => 1 + colonne + COLONNES * numero;
  const pieces: Piece[] = [];

  // Portails : toujours par deux sur la même rangée. Une paire vit 9 phases : la même revient toutes les 10.
  const phasePortail = (vague - 2 * VAGUES_PAR_NOUVEAUTE) % 10;
  if (connue("portail") && (phasePortail === 0 || phasePortail === 6) && libres.length >= 2) {
    const paire = phasePortail === 0 ? 0 : 1;
    for (const colonne of libres.splice(0, 2)) pieces.push({ type: "portail", id: id(colonne), colonne, rangee: 0, paire });
  }
  if (libres.length > (premiere && vedette === "mur" ? 1 : 2) && tirer("mur", 0.35)) {
    const colonne = libres.shift()!;
    pieces.push({ type: "mur", id: id(colonne), colonne, rangee: 0, forme: hasard() < 0.5 ? "carre" : choisir(hasard, TRIANGLES) });
  }

  // De la plus récente à la plus ancienne : la nouveauté du palier ne manque jamais de brique.
  const speciales: Nouveaute[] = [];
  for (const n of ["marcheuse", "soigneuse", "blindee"] as const) if (tirer(n, 0.4)) speciales.push(n);
  let triangles = tirer("triangle", 0.55) ? entier(hasard, 1, 2) : 0;

  // Une seule valeur de PV par rangée, plus haute s'il y a peu de briques ; parfois une brique épaisse, à contourner.
  const moyenne = (PV_DEPART + PV_PAR_VAGUE * vague) * (1.45 - 0.12 * nombre) * (0.9 + 0.2 * hasard());
  let epaisse = hasard() < 0.25;
  for (const colonne of battre(hasard, colonnes)) {
    const base = { id: id(colonne), colonne, rangee: 0 };
    const role = speciales.shift();
    const pv = Math.max(1, Math.round(moyenne * (role === "soigneuse" ? 0.6 : !role && epaisse ? 1.6 : 1)));
    if (!role) epaisse = false;
    const brique = { ...base, pv, pvMax: pv };
    if (role === "blindee") pieces.push({ ...brique, type: "blindee", forme: "carre", face: entier(hasard, 0, 3) as Cote });
    else if (role === "soigneuse") pieces.push({ ...brique, type: "soigneuse", forme: "carre" });
    // Jamais vers le haut : elle buterait contre le plafond en entrant.
    else if (role === "marcheuse") pieces.push({ ...brique, type: "marcheuse", forme: "carre", cap: entier(hasard, 1, 3) as Cote });
    else if (triangles > 0) { triangles--; pieces.push({ ...brique, type: "simple", forme: choisir(hasard, TRIANGLES) }); }
    else pieces.push({ ...brique, type: "simple", forme: "carre" });
  }
  return pieces.sort((a, b) => a.colonne - b.colonne);
}
