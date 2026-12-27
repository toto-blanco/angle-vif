/** Passage du format embarqué (texte compact) au tableau jouable. */
import { NOUVEAUTES } from "../constantes.ts";
import type { Monde, Nouveaute, Piece, Tableau, TableauCompact } from "../contrat.d.ts";
import { moteur } from "../moteur/index.ts";

/** Nouveautés présentes, dans l'ordre des mondes. */
export function nouveautesDe(pieces: readonly Piece[]): Nouveaute[] {
  const presentes = new Set<Nouveaute>();
  for (const p of pieces) {
    if (p.type === "bonus") continue; // propre à l'avalanche, jamais dans un tableau
    if (p.type !== "portail" && p.forme !== "carre") presentes.add("triangle");
    if (p.type !== "simple") presentes.add(p.type);
  }
  return NOUVEAUTES.filter((n) => presentes.has(n));
}

export function decoder([id, billes, tirs, grille, solution, echecReference]: TableauCompact): Tableau {
  const pieces = moteur.lireGrille(grille);
  return { id, monde: Number(id.split(".")[1]) as Monde, billes, tirs, pieces, nouveautes: nouveautesDe(pieces), solution, echecReference };
}

/** Rejoue la solution enregistrée ; null si elle ne gagne pas. */
export function empreinteDeLaSolution(t: Tableau): string | null {
  const fin = moteur.rejouer(moteur.creerPartie(t, t.id.startsWith("d.") ? "defi" : "campagne"), t.solution);
  return fin.issue.etat === "gagnee" ? moteur.empreinte(fin) : null;
}
