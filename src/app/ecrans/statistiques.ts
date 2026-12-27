import type { Application } from "../application.ts";
import { ACCENT_MONDE } from "../couleurs.ts";
import { h } from "../dom.ts";
import { cranOuvert, CRANS, echecVise, mesurer, MONDES, premiersTermines, reperes } from "../partie/progression.ts";
import { accorder, demi, FINE, NB, NOM_CRAN, NOM_MONDE } from "../textes.ts";
import { barre } from "./communs.ts";

const DERNIERS = 20;

/** Une question : le jeu est-il à ton niveau ? Ratés au premier essai, face à la cible. */
export function ecranStatistiques(app: Application): HTMLElement {
  const essais = premiersTermines(app.sauvegarde);
  const derniers = essais.slice(-DERNIERS);
  const m = mesurer(derniers);
  const { defi, infini, avalanche } = app.sauvegarde;
  const sansFin = (m: typeof infini): string => (m.record > 0 ? `record ${m.record}, ${accorder(m.parties, "partie")}` : "pas encore joué");
  const defis = Object.values(defi.historique);

  return h("div", { classe: "ecran statistiques" },
    barre("Statistiques", () => app.aller("accueil")),
    h("section", { classe: "bloc" },
      h("h2", { texte: "Ratés au premier essai" }),
      m.joues === 0
        ? h("p", { classe: "doux", texte: "Termine un premier tableau de la campagne pour remplir cette page." })
        : h("div", {},
          h("p", { classe: "grand" }, h("b", { texte: String(m.rates) }), ` sur${NB}${m.joues}`,
            h("span", { classe: "cible", texte: `Cible${FINE}: ${demi(m.vises)}` })),
          // Un trait par tableau, du plus ancien au plus récent.
          h("div", { classe: "essais", attributs: { role: "img", "aria-label": `${m.rates} ratés sur ${m.joues}` } },
            ...derniers.map((e) => h("i", { classe: e.reussi ? "reussi" : "rate" })),
            ...Array.from({ length: DERNIERS - derniers.length }, () => h("i"))),
          h("p", { classe: "legende" }, h("i", { classe: "reussi" }), "réussi", h("i", { classe: "rate" }), "raté",
            h("span", { texte: `${DERNIERS} derniers tableaux distincts` })))),
    ...CRANS.filter((c) => cranOuvert(app.sauvegarde.resultats, c)).map((cran) => h("section", { classe: "bloc" },
      h("h2", { texte: cran === 0 ? "Par monde" : `Par monde, ${NOM_CRAN[cran].toLowerCase()}` }),
      h("div", { classe: "table-mondes" }, ...MONDES.map((monde) => {
        const mesure = mesurer(essais.filter((e) => { const r = reperes(e.id); return r?.cran === cran && r.monde === monde; }));
        const part = mesure.joues ? mesure.rates / mesure.joues : 0;
        const rangee = h("div", { classe: "rangee" },
          h("span", { classe: "nom", texte: NOM_MONDE[monde] }),
          h("span", { classe: "jauge" }, h("i"), h("b")),
          h("span", { classe: "valeur", texte: mesure.joues ? `${mesure.rates} sur${NB}${mesure.joues}` : "–" }));
        rangee.style.setProperty("--teinte", ACCENT_MONDE[monde]);
        rangee.style.setProperty("--part", `${part * 100}%`);
        rangee.style.setProperty("--cible", `${echecVise(cran, monde)}%`);
        return rangee;
      })),
      h("p", { classe: "legende" }, h("em"), "cible du monde"))),
    h("section", { classe: "bloc autres" },
      h("p", {}, "Infini", h("b", { texte: sansFin(infini) })),
      h("p", {}, "Avalanche", h("b", { texte: sansFin(avalanche) })),
      h("p", {}, "Défis", h("b", { texte: defis.length > 0 ? `${accorder(defis.filter((d) => d === "reussi").length, "réussi")} sur${NB}${defis.length}` : "pas encore joué" }))),
  );
}
