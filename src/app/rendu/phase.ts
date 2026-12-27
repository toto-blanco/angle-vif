/** Phase des briques à l'écran : une étape à la fois, dans l'ordre des règles, une seconde au plus au total (CA-07). */
import type { IdPiece, PhaseBriques } from "../../contrat.d.ts";
import type { PieceVue } from "./pieces.ts";

type Descente = NonNullable<PhaseBriques["descente"]>;
export type Etape =
  | { readonly type: "soins"; readonly duree: number; readonly soins: PhaseBriques["soins"] }
  | { readonly type: "rotations"; readonly duree: number; readonly rotations: PhaseBriques["rotations"] }
  | {
    readonly type: "deplacements"; readonly duree: number;
    readonly deplacements: PhaseBriques["deplacements"]; readonly demiTours: PhaseBriques["demiTours"];
  }
  | { readonly type: "descente"; readonly duree: number; readonly descente: Descente; preparer(vues: readonly PieceVue[]): void; readonly departs: Map<IdPiece, number> };

/** Secondes par étape. Somme ≤ 1 s. */
export const DUREES = { soins: 0.26, rotations: 0.2, deplacements: 0.26, descente: 0.24 } as const;

export function etapesDe(phase: PhaseBriques): readonly Etape[] {
  const etapes: Etape[] = [];
  if (phase.soins.length > 0) etapes.push({ type: "soins", duree: DUREES.soins, soins: phase.soins });
  if (phase.rotations.length > 0) etapes.push({ type: "rotations", duree: DUREES.rotations, rotations: phase.rotations });
  if (phase.deplacements.length > 0 || phase.demiTours.length > 0) {
    etapes.push({ type: "deplacements", duree: DUREES.deplacements, deplacements: phase.deplacements, demiTours: phase.demiTours });
  }
  if (phase.descente) {
    const departs = new Map<IdPiece, number>();
    etapes.push({
      type: "descente", duree: DUREES.descente, descente: phase.descente, departs,
      preparer: (vues) => { for (const v of vues) departs.set(v.id, v.y); },
    });
  }
  return etapes;
}

const adoucir = (u: number): number => u * u * (3 - 2 * u);

/** Place les pièces à l'avancement u (0 à 1) de l'étape. */
export function interpoler(etape: Etape, vues: ReadonlyMap<IdPiece, PieceVue>, u: number): void {
  const e = adoucir(u);
  switch (etape.type) {
    case "soins":
      for (const s of etape.soins) {
        const vue = vues.get(s.piece);
        if (vue) vue.pv = Math.round(s.avant + (s.apres - s.avant) * e);
      }
      break;
    case "rotations":
      for (const r of etape.rotations) {
        const vue = vues.get(r.piece);
        if (vue) vue.quart = u >= 1 ? r.vers : r.de + e;
      }
      break;
    case "deplacements":
      for (const d of etape.deplacements) {
        const vue = vues.get(d.piece);
        if (!vue) continue;
        vue.x = d.de.colonne + (d.vers.colonne - d.de.colonne) * e;
        vue.y = d.de.rangee + (d.vers.rangee - d.de.rangee) * e;
      }
      for (const demi of etape.demiTours) {
        const vue = vues.get(demi.piece);
        if (vue) vue.quart = u >= 1 ? demi.vers : demi.vers + 2 * (1 - e);
      }
      break;
    case "descente":
      for (const [id, depart] of etape.departs) {
        const vue = vues.get(id);
        if (!vue) continue;
        vue.y = depart + e;
        vue.intensite = Math.max(vue.intensite, u);
      }
      break;
  }
}
