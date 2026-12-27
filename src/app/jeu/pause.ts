/** Pause : reprendre d'abord, puis le reste. Les fiches des pièces déjà rencontrées s'y relisent. */
import type { Mode, Nouveaute, Piece } from "../../contrat.d.ts";
import { NOUVEAUTES } from "../../constantes.ts";
import type { Application } from "../application.ts";
import { bouton, h } from "../dom.ts";
import { interrupteur } from "../ecrans/communs.ts";
import { contexte } from "../rendu/neon.ts";
import { dessinerPiece, vueDe } from "../rendu/pieces.ts";
import { Sprites } from "../rendu/sprites.ts";
import { estSansFin } from "../partie/session.ts";
import { NOM_PIECE } from "../textes.ts";

export interface ActionsPause {
  readonly mode: Mode;
  readonly titre: string;
  /** Avertissement si recommencer ou quitter a une conséquence. */
  readonly note: string | null;
  reprendre(): void;
  /** null quand la partie n'a pas commencé, ou au défi. */
  readonly recommencer: (() => void) | null;
  quitter(): void;
  regler(cle: "sons" | "vibrations", actif: boolean): void;
  fiche(piece: Nouveaute): void;
}

export function feuillePause(app: Application, a: ActionsPause): HTMLElement {
  const vues = NOUVEAUTES.filter((n) => app.sauvegarde.nouveautesVues.includes(n));
  const r = app.sauvegarde.reglages;
  return h("div", { classe: "feuille", attributs: { role: "dialog", "aria-label": "Pause" } },
    h("h2", { texte: a.titre }),
    vues.length > 0 ? h("div", { classe: "pieces-connues" }, ...vues.map((n) => h("button", {
      clic: () => a.fiche(n), attributs: { "aria-label": `Fiche : ${NOM_PIECE[n]}` },
    }, pictogramme(n), NOM_PIECE[n]))) : null,
    h("div", { classe: "deux-interrupteurs" },
      interrupteur("Sons", r.sons, (v) => a.regler("sons", v)),
      interrupteur("Vibrations", r.vibrations, (v) => a.regler("vibrations", v))),
    a.note ? h("p", { classe: "note", texte: a.note }) : null,
    h("div", { classe: "paire" },
      a.recommencer ? bouton(estSansFin(a.mode) ? "Nouvelle partie" : "Recommencer", a.recommencer) : null,
      bouton("Quitter", a.quitter)),
    bouton("Reprendre", a.reprendre, "plein"));
}

const EXEMPLES: Readonly<Record<Nouveaute, Piece>> = {
  triangle: { type: "simple", id: 1, colonne: 0, rangee: 0, pv: 1, pvMax: 1, forme: "bd" },
  mur: { type: "mur", id: 1, colonne: 0, rangee: 0, forme: "carre" },
  portail: { type: "portail", id: 1, colonne: 0, rangee: 0, paire: 0 },
  blindee: { type: "blindee", id: 1, colonne: 0, rangee: 0, pv: 1, pvMax: 1, forme: "carre", face: 2 },
  soigneuse: { type: "soigneuse", id: 1, colonne: 0, rangee: 0, pv: 1, pvMax: 1, forme: "carre" },
  marcheuse: { type: "marcheuse", id: 1, colonne: 0, rangee: 0, pv: 1, pvMax: 1, forme: "carre", cap: 1 },
};

/** La pièce telle qu'elle apparaît sur le plateau, pictogramme agrandi et sans nombre. */
function pictogramme(n: Nouveaute): HTMLCanvasElement {
  const densite = Math.min(3, window.devicePixelRatio || 1);
  const c = 26;
  const cote = 44;
  const toile = h("canvas", { attributs: { width: String(cote * densite), height: String(cote * densite) } });
  const ctx = contexte(toile);
  ctx.scale(densite, densite);
  const marge = (cote - c) / 2;
  dessinerPiece(ctx, new Sprites(c, densite), vueDe(EXEMPLES[n]), marge, marge, "picto");
  return toile;
}
