import type { Piece } from "../../contrat.d.ts";
import type { Application } from "../application.ts";
import { h } from "../dom.ts";
import { ICONES } from "../icones.ts";
import { contexte } from "../rendu/neon.ts";
import { dessinerPiece, vueDe } from "../rendu/pieces.ts";
import { Sprites } from "../rendu/sprites.ts";

/** Barre du haut : retour, titre, complément à droite. */
export function barre(titre: string, retour: () => void, complement: HTMLElement | null = null): HTMLElement {
  return h("header", { classe: "barre" },
    h("button", { clic: retour, svg: ICONES.retour, attributs: { "aria-label": "Retour" } }),
    h("h1", { texte: titre }), complement);
}

export function interrupteur(titre: string, actif: boolean, changer: (actif: boolean) => void, precision?: string): HTMLButtonElement {
  let etat = actif;
  const e = h("button", { classe: "interrupteur", attributs: { role: "switch", "aria-checked": String(actif) } },
    h("span", {}, titre, precision ? h("small", { texte: precision }) : null), h("span", { classe: "tube" }));
  e.addEventListener("click", () => {
    etat = !etat;
    e.setAttribute("aria-checked", String(etat));
    changer(etat);
  });
  return e;
}

/** Haut-parleur à un seul toucher : même réglage que l'interrupteur « Sons », sans passer par un menu. */
export function boutonSon(app: Application): HTMLButtonElement {
  const e = h("button", { classe: "bouton-son", attributs: { "aria-label": "Sons" }, clic: () => {
    const actifs = !app.sauvegarde.reglages.sons;
    app.enregistrer({ ...app.sauvegarde, reglages: { ...app.sauvegarde.reglages, sons: actifs } });
    if (actifs) app.sons.reveiller();
    accorderBoutonSon(e, app);
  } });
  accorderBoutonSon(e, app);
  return e;
}
/** À rappeler si le réglage a pu changer ailleurs (pause, écran Réglages). */
export function accorderBoutonSon(e: HTMLButtonElement, app: Application): void {
  const { sons } = app.sauvegarde.reglages;
  e.setAttribute("aria-pressed", String(sons));
  e.innerHTML = sons ? ICONES.sonActif : ICONES.sonCoupe;
}

const jeux = new Map<number, Sprites>();

/** Le tableau en petit, sans nombres. */
export function miniature(pieces: readonly Piece[], cellule: number, allumee: boolean): HTMLCanvasElement {
  const densite = Math.min(3, window.devicePixelRatio || 1);
  const s = jeux.get(cellule) ?? new Sprites(cellule, densite);
  jeux.set(cellule, s);
  const [l, ht] = [7 * cellule + 8, 7 * cellule + 8];
  const toile = h("canvas", { attributs: { width: String(l * densite), height: String(ht * densite) } });
  toile.style.width = `${l}px`;
  toile.style.height = `${ht}px`;
  const ctx = contexte(toile);
  ctx.scale(densite, densite);
  for (const p of pieces) {
    const vue = vueDe(p);
    vue.intensite = allumee ? 1 : 0;
    dessinerPiece(ctx, s, vue, 4 + p.colonne * cellule, 4 + p.rangee * cellule, "nu");
  }
  return toile;
}
