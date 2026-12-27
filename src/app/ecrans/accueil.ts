import type { ModeSansFin } from "../../contrat.d.ts";
import type { Application } from "../application.ts";
import { ACCENT_MONDE, COULEUR_PIECE } from "../couleurs.ts";
import { bouton, h } from "../dom.ts";
import { boutonSon } from "./communs.ts";
import { ICONES } from "../icones.ts";
import { chemin, tube } from "../lettrage.ts";
import { defiARenouveler, etatDefi } from "../partie/session.ts";
import { frontiere, idCampagne, mondeDe, MONDES, plusieursCrans, reperes, tableauConseille } from "../partie/progression.ts";
import { accorder, NB, NOM_CRAN, nomComplet } from "../textes.ts";

/** Tableau proposé par « Continuer » : la partie en cours, sinon le prochain à gagner. */
function reprise(app: Application): { readonly id: ReturnType<typeof tableauConseille>; readonly tirs: number | null } {
  const { resultats, parties: { campagne: partie } } = app.sauvegarde;
  const id = partie?.etat.tableau;
  if (id) return { id, tirs: partie.etat.issue.etat === "en-cours" && partie.etat.tirsJoues > 0 ? partie.etat.tirsRestants : null };
  return { id: tableauConseille(resultats), tirs: null };
}

/** L'enseigne ne s'amorce qu'au lancement : ensuite, elle est déjà allumée. */
let allumee = false;

export function ecranAccueil(app: Application): HTMLElement {
  const s = app.sauvegarde;
  const { id, tirs } = reprise(app);
  const accent = ACCENT_MONDE[mondeDe(id)];
  app.teinter(accent);

  const cran = reperes(id)?.cran ?? frontiere(s.resultats).cran;
  const gagnes = MONDES.reduce((n, monde) => {
    for (let k = 1; k <= 10; k++) if (s.resultats[idCampagne(cran, monde, k)]?.gagne) n++;
    return n;
  }, 0);
  const plusieurs = plusieursCrans(s.resultats);

  const sansFin = (mode: ModeSansFin): string => {
    const etat = s.parties[mode]?.etat;
    if (etat?.infini && etat.issue.etat === "en-cours" && etat.tirsJoues > 0) return `Vague${NB}${etat.infini.vague} en cours`;
    return s[mode].record > 0 ? `Record${NB}${s[mode].record}` : "";
  };
  const defiDuJour = s.defi.courant && !defiARenouveler(s, app.aujourdhui()) ? etatDefi(s) : "a-jouer";

  const amorcage = allumee ? "" : " amorcage";
  allumee = true;
  return h("div", { classe: "ecran accueil" },
    boutonSon(app),
    h("div", { classe: `enseigne-titre${amorcage}`, svg: enseigne(accent) }),
    h("nav", { classe: "menu" },
      bouton("Continuer", () => app.continuer(id), "plein", tirs === null ? nomComplet(id, plusieurs) : `${nomComplet(id, plusieurs)}, ${accorder(tirs, "tir")}`),
      entree("campagne", "Campagne", plusieurs ? `${NOM_CRAN[cran]}, ${gagnes} sur${NB}60` : `${gagnes} sur${NB}60`, () => app.aller("campagne")),
      entree("infini", "Infini", sansFin("infini"), () => app.jouerSansFin("infini", false)),
      entree("avalanche", "Avalanche", sansFin("avalanche"), () => app.jouerSansFin("avalanche", false)),
      entree("defi", "Défi du jour", { "a-jouer": "À jouer", "en-cours": "En cours", reussi: "Réussi", rate: "Raté" }[defiDuJour], () => app.aller("defi")),
      h("div", { classe: "menu-bas" },
        h("button", { clic: () => app.aller("statistiques"), svg: ICONES.statistiques }, "Statistiques"),
        h("button", { clic: () => app.aller("reglages"), svg: ICONES.reglages }, "Réglages"),
      ),
    ),
  );
}

function entree(icone: "campagne" | "infini" | "avalanche" | "defi", titre: string, detail: string, clic: () => void): HTMLElement {
  return h("button", { classe: "entree", clic, svg: ICONES[icone] },
    h("span", { classe: "titre-entree", texte: titre }), h("span", { classe: "detail", texte: detail }));
}

/** Le nom du jeu en deux tubes, et une bille qui dessine un angle vif sur le V. */
function enseigne(accent: string): string {
  const haut = chemin("ANGLE");
  const vif = chemin("VIF", haut.largeur - 10.1, 9.4);
  // Contact sur la branche gauche du V ; le retour suit la vraie loi du rebond.
  const [cx, cy] = [haut.largeur - 10.1 + 0.95 - 0.55, 12.25 + 0.15];
  const [dx, dy] = [0.8, -0.6];
  const [nx, ny] = [-0.9487, 0.3162];
  const p = dx * nx + dy * ny;
  const [rx, ry] = [dx - 2 * p * nx, dy - 2 * p * ny];
  const points = (x: number, y: number, ux: number, uy: number, n: number, r: number, couleur: string): string =>
    Array.from({ length: n }, (_, i) => `<circle cx="${(x + ux * (i + 1) * 0.95).toFixed(2)}" cy="${(y + uy * (i + 1) * 0.95).toFixed(2)}" r="${r}" fill="${couleur}"/>`).join("");
  return `<svg viewBox="-1.6 -1.6 ${haut.largeur + 3.2} 22" fill="none" stroke-miterlimit="6" role="img" aria-label="Angle vif">`
    + `<g class="mot">${tube(haut.d, COULEUR_PIECE.simple)}</g><g class="mot">${tube(vif.d, accent)}</g>`
    + points(cx, cy, -dx, -dy, 17, 0.17, "#ffffff") + points(cx, cy, rx, ry, 15, 0.12, accent)
    + `<circle cx="${cx}" cy="${cy}" r="1.1" fill="${accent}" opacity="0.18"/><circle cx="${cx}" cy="${cy}" r="0.5" fill="#fff"/></svg>`;
}
