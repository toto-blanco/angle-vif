/** Fin de partie : l'enseigne « Gagné » dans le plateau vide, ou la cause de la défaite sous un plateau resté visible. */
import type { EtatPartie, IdTableau } from "../../contrat.d.ts";
import type { Application } from "../application.ts";
import { bouton, h } from "../dom.ts";
import { ICONES } from "../icones.ts";
import { lettrage } from "../lettrage.ts";
import { cranOuvert, estEpreuve, plusieursCrans, reperes, tableauApres } from "../partie/progression.ts";
import { estSansFin } from "../partie/session.ts";
import { accorder, FINE, NB, NOM_MONDE, nomComplet, texteCause, texteCompteurs } from "../textes.ts";

/** Actions que seule la partie connaît. */
export interface ActionsFin {
  recommencer(): void;
  /** Premier essai réussi de ce tableau, à l'instant. */
  readonly premierEssai: boolean;
  /** Monde ou cran que cette victoire vient d'ouvrir. */
  readonly ouverture: string | null;
}

export function enseigneVictoire(etat: EtatPartie, a: ActionsFin, accent: string, largeur: number): HTMLElement {
  const tirs = etat.tirsRestants ?? 0;
  return h("div", { classe: "enseigne" },
    h("div", { svg: lettrage("Gagné", { hauteur: Math.round(largeur * 0.185), couleur: accent }) }),
    h("p", { classe: "detail", texte: tirs === 0 ? "au dernier tir" : `${accorder(tirs, "tir restant", "tirs restants")}` }),
    a.premierEssai ? h("p", { classe: "detail", svg: ICONES.anneau }, "au premier essai") : null,
    a.ouverture ? h("p", { classe: "detail", texte: a.ouverture }) : null);
}

export function panneauVictoire(app: Application, etat: EtatPartie): HTMLElement {
  if (etat.mode === "defi") {
    return h("div", { classe: "fin nue gardee" }, h("div", { classe: "actions" }, bouton("Voir le calendrier", () => app.aller("defi"), "plein")));
  }
  const suivant = tableauApres(app.sauvegarde.resultats, etat.tableau!);
  return h("div", { classe: "fin nue gardee" },
    h("div", { classe: "actions" },
      bouton("Campagne", () => allerAuTableau(app, etat.tableau!)),
      bouton("Suivant", () => app.jouerTableau(suivant), "plein", nomComplet(suivant, plusieursCrans(app.sauvegarde.resultats)))));
}

export function panneauDefaite(app: Application, etat: EtatPartie, a: ActionsFin): HTMLElement {
  const issue = etat.issue;
  if (issue.etat !== "perdue") throw new Error("La partie n'est pas perdue");
  const [titre, suite] = texteCause(issue.cause);
  const compteurs = texteCompteurs(etat.compteurs);
  const infini = etat.infini;
  const record = estSansFin(etat.mode) ? app.sauvegarde[etat.mode].record : 0;
  return h("div", { classe: "fin gardee" },
    infini ? h("p", { classe: "score" }, h("b", { texte: accorder(infini.vague, "vague") }),
      etat.mode === "avalanche" ? h("span", { texte: accorder(etat.billes, "bille") }) : null,
      infini.vague >= record && record > 0 ? "Ton record" : `Record${FINE}: ${record}`) : null,
    h("p", { classe: "cause" }, h("b", { texte: titre }), ` ${suite}`),
    compteurs ? h("p", { classe: "compteurs", texte: compteurs }) : null,
    h("div", { classe: "actions" }, ...actionsDefaite(app, etat, a)));
}

function actionsDefaite(app: Application, etat: EtatPartie, a: ActionsFin): readonly HTMLElement[] {
  if (etat.mode === "defi") return [bouton("Voir le calendrier", () => app.aller("defi"), "plein")];
  if (estSansFin(etat.mode)) return [bouton("Accueil", () => app.aller("accueil")), bouton("Rejouer", a.recommencer, "plein")];
  return [bouton("Campagne", () => allerAuTableau(app, etat.tableau!)), bouton("Réessayer", a.recommencer, "plein")];
}

export function allerAuTableau(app: Application, id: IdTableau): void {
  const ici = reperes(id);
  if (ici) app.allerAuMonde(ici.cran, ici.monde);
  else app.aller("accueil");
}

/** À comparer avant et après la victoire : « Parois est ouvert ». */
export function ouverture(app: Application, id: IdTableau, dejaGagne: boolean): string | null {
  const ici = reperes(id);
  if (!ici || dejaGagne || !estEpreuve(ici.numero)) return null;
  const r = app.sauvegarde.resultats;
  if (ici.cran < 2 && cranOuvert(r, (ici.cran + 1) as 1 | 2)) return `Le cran${NB}${ici.cran + 1} est ouvert`;
  if (ici.monde === 6) return null;
  return `Nouveau monde${FINE}: ${NOM_MONDE[(ici.monde + 1) as 2]}`;
}
