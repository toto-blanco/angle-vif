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

/** Sous cette hauteur, quatre vignettes par rangée : l'Épreuve doit rester visible sans défiler. */
const HAUTEUR_COMPACTE = 815;
/** Tout ce qui n'est pas une vignette, en pixels : barre, titre du monde, onglets, marges. */
const AUTOUR = { depart: 286, cran: 312 } as const;

/** Taille d'une case des miniatures, d'après la place réelle. */
function mesurer(cran: Cran): { readonly compacte: boolean; readonly cellule: number; readonly epreuve: number } {
  const [l, ht] = [window.innerWidth, window.innerHeight];
  if (ht >= HAUTEUR_COMPACTE) return { compacte: false, cellule: 13, epreuve: 12 };
  const parLargeur = ((l - 40 - 3 * 8) / 4 - 8) / 7;
  const parHauteur = ((ht - (cran > 0 ? AUTOUR.cran : AUTOUR.depart) - 2 * 8) / 3 - 44) / 7;
  const cellule = Math.max(6, Math.min(13, Math.floor(Math.min(parLargeur, parHauteur))));
  return { compacte: true, cellule, epreuve: cellule };
}

/** Un monde à la fois : ses dix tableaux en vignettes, reconnaissables d'un coup d'œil. */
export function ecranCampagne(app: Application, cran: Cran, monde: Monde): HTMLElement {
  const { resultats } = app.sauvegarde;
  const accent = ACCENT_MONDE[monde];
  app.teinter(accent);
  const ouvert = mondeOuvert(resultats, cran, monde);
  const ids = tableauxDe(cran, monde);
  const taille = mesurer(cran);

  return h("div", { classe: `ecran campagne${taille.compacte ? " compacte" : ""}` },
    barre("Campagne", () => app.aller("accueil"), selecteurDeCran(app, cran)),
    h("div", { classe: "monde-titre" },
      h("div", { svg: lettrage(NOM_MONDE[monde], { hauteur: taille.compacte ? 28 : 34, couleur: accent, eteint: !ouvert }) }),
      h("p", { texte: PHRASE_MONDE[monde] }),
      cran > 0 ? h("p", { classe: "contrainte", texte: PHRASE_CRAN[cran] }) : null,
    ),
    ids.length === 0
      ? h("p", { classe: "vide", texte: "Ces tableaux ne sont pas dans cette version." })
      : h("div", { classe: "vignettes" }, ...ids.map((id, i) => vignette(app, id, i + 1, ouvert, taille))),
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

function vignette(app: Application, id: IdTableau, numero: number, ouvert: boolean, taille: ReturnType<typeof mesurer>): HTMLElement {
  const r = app.sauvegarde.resultats[id];
  const epreuve = estEpreuve(numero);
  const classes = ["vignette", epreuve ? "epreuve" : "", r?.gagne ? "gagnee" : "", ouvert ? "" : "fermee"].filter(Boolean).join(" ");
  const etat = r?.gagne ? (r.premierEssai === "reussi" ? "gagné au premier essai" : "gagné") : "à gagner";
  const e = h("button", {
    classe: classes, clic: () => app.jouerTableau(id),
    attributs: { "aria-label": `${epreuve ? "Épreuve" : `Tableau ${numero}`}, ${etat}`, ...(ouvert ? {} : { disabled: "" }) },
  },
  miniature(contenu.tableau(id).pieces, epreuve ? taille.epreuve : taille.cellule, ouvert),
  h("span", { classe: "pied" },
    h("span", { classe: "numero", texte: epreuve ? "Épreuve" : String(numero) }),
    r?.gagne ? h("span", { classe: "marque", svg: r.premierEssai === "reussi" ? ICONES.anneau : ICONES.coche }) : null));
  return e;
}
