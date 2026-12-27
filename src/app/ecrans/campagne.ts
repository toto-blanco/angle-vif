import type { Cran, IdTableau, Monde } from "../../contrat.d.ts";
import type { Application } from "../application.ts";
import { contenu } from "../branchement.ts";
import { ACCENT_MONDE } from "../couleurs.ts";
import { h } from "../dom.ts";
import { ICONES } from "../icones.ts";
import { lettrage } from "../lettrage.ts";
import { cranOuvert, CRANS, estEpreuve, mondeOuvert, MONDES } from "../partie/progression.ts";
import { NB, NOM_CRAN, NOM_MONDE, PHRASE_CRAN, PHRASE_MONDE } from "../textes.ts";
import { barre, miniature } from "./communs.ts";

/** Un monde à la fois : ses dix tableaux en vignettes, reconnaissables d'un coup d'œil. */
export function ecranCampagne(app: Application, cran: Cran, monde: Monde): HTMLElement {
  const { resultats } = app.sauvegarde;
  const accent = ACCENT_MONDE[monde];
  app.teinter(accent);
  const ouvert = mondeOuvert(resultats, cran, monde);
  const ids = tableauxDe(cran, monde);

  return h("div", { classe: "ecran campagne" },
    barre("Campagne", () => app.aller("accueil"), selecteurDeCran(app, cran)),
    h("div", { classe: "monde-titre" },
      h("div", { svg: lettrage(NOM_MONDE[monde], { hauteur: 34, couleur: accent, eteint: !ouvert }) }),
      h("p", { texte: PHRASE_MONDE[monde] }),
      cran > 0 ? h("p", { classe: "contrainte", texte: PHRASE_CRAN[cran] }) : null,
    ),
    ids.length === 0
      ? h("p", { classe: "vide", texte: "Ces tableaux ne sont pas dans cette version." })
      : h("div", { classe: "vignettes" }, ...ids.map((id, i) => vignette(app, id, i + 1, ouvert))),
    ouvert ? null : h("p", { classe: "ferme", texte: raisonFermeture(resultats, cran, monde) }),
    h("nav", { classe: "mondes" }, ...MONDES.map((n) => {
      const libre = mondeOuvert(resultats, cran, n);
      const onglet = h("button", {
        classe: `onglet${n === monde ? " choisi" : ""}${libre ? "" : " verrouille"}`,
        clic: () => app.allerAuMonde(cran, n), attributs: { "aria-label": `Monde ${n}, ${NOM_MONDE[n]}` },
      }, h("span", { classe: "numero", ...(libre ? { texte: String(n) } : { svg: ICONES.verrou }) }));
      onglet.style.setProperty("--teinte", ACCENT_MONDE[n]);
      return onglet;
    })),
  );
}

/** Vide si ce contenu n'est pas embarqué : l'écran le dit au lieu d'échouer. */
function tableauxDe(cran: Cran, monde: Monde): readonly IdTableau[] {
  try {
    const ids = contenu.campagne(cran, monde);
    ids.forEach((id) => contenu.tableau(id));
    return ids;
  } catch {
    return [];
  }
}

function raisonFermeture(r: Parameters<typeof cranOuvert>[0], cran: Cran, monde: Monde): string {
  if (!cranOuvert(r, cran)) return `Gagne les six Épreuves ${cran === 1 ? "du départ" : `du cran${NB}${cran - 1}`} pour ouvrir ces tableaux.`;
  return `Gagne l’Épreuve de ${NOM_MONDE[(monde - 1) as Monde]} pour ouvrir ce monde.`;
}

function selecteurDeCran(app: Application, choisi: Cran): HTMLElement | null {
  const r = app.sauvegarde.resultats;
  if (!cranOuvert(r, 1)) return null;
  return h("div", { classe: "crans" }, ...CRANS.map((c) => h("button", {
    classe: c === choisi ? "choisi" : "", texte: NOM_CRAN[c], clic: () => app.allerAuMonde(c, 1),
    attributs: cranOuvert(r, c) ? {} : { disabled: "" },
  })));
}

function vignette(app: Application, id: IdTableau, numero: number, ouvert: boolean): HTMLElement {
  const r = app.sauvegarde.resultats[id];
  const epreuve = estEpreuve(numero);
  const classes = ["vignette", epreuve ? "epreuve" : "", r?.gagne ? "gagnee" : "", ouvert ? "" : "fermee"].filter(Boolean).join(" ");
  const etat = r?.gagne ? (r.premierEssai === "reussi" ? "gagné au premier essai" : "gagné") : "à gagner";
  const e = h("button", {
    classe: classes, clic: () => app.jouerTableau(id),
    attributs: { "aria-label": `${epreuve ? "Épreuve" : `Tableau ${numero}`}, ${etat}`, ...(ouvert ? {} : { disabled: "" }) },
  },
  miniature(contenu.tableau(id).pieces, window.innerHeight < 740 ? 10 : epreuve ? 12 : 13, ouvert),
  h("span", { classe: "pied" },
    h("span", { classe: "numero", texte: epreuve ? "Épreuve" : String(numero) }),
    r?.gagne ? h("span", { classe: "marque", svg: r.premierEssai === "reussi" ? ICONES.anneau : ICONES.coche }) : null));
  return e;
}
