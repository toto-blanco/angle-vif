import type { Application } from "../application.ts";
import { contenu } from "../branchement.ts";
import { ACCENT_MONDE } from "../couleurs.ts";
import { bouton, h } from "../dom.ts";
import { ICONES } from "../icones.ts";
import { etatDefi, jourSuivant, prochainDefi } from "../partie/session.ts";
import { mondeDe } from "../partie/progression.ts";
import { accorder, dateEnClair, FINE, MOIS } from "../textes.ts";
import { barre, miniature } from "./communs.ts";

/** Le défi est normalement déjà figé pour la journée quand cet écran s'affiche. mois = 0 : mois du défi ; -1 : le précédent… */
export function ecranDefi(app: Application, mois = 0, avis: string | null = null): HTMLElement {
  const { defi } = app.sauvegarde;
  const courant = defi.courant;
  const aujourdhui = app.aujourdhui();
  const prochain = prochainDefi(app.sauvegarde, aujourdhui);
  const annonceProchain = `Le prochain arrive ${prochain === jourSuivant(aujourdhui, 1) ? "demain" : dateEnClair(prochain)}.`;
  if (!courant) {
    return h("div", { classe: "ecran defi" }, barre("Défi du jour", () => app.aller("accueil")),
      h("p", { classe: "vide", texte: defi.historique[aujourdhui] ? `Le défi du jour est déjà joué. ${annonceProchain}`
        : "Aucun défi ne convient encore aux pièces que tu connais. Avance dans la campagne pour en ouvrir." }));
  }
  const etat = etatDefi(app.sauvegarde);
  app.teinter(ACCENT_MONDE[mondeDe(courant.tableau)]);
  const tableau = contenu.tableau(courant.tableau);
  const clair = dateEnClair(courant.date);
  const resultats = Object.values(defi.historique);
  const reussis = resultats.filter((r) => r === "reussi").length;

  const annonce = etat === "reussi" ? `Réussi. ${annonceProchain}`
    : etat === "rate" ? `Raté. ${annonceProchain}`
      : etat === "en-cours" ? `${accorder(app.sauvegarde.parties.defi?.etat.tirsRestants ?? 0, "tir restant", "tirs restants")}. Un seul essai.`
        : `${accorder(tableau.tirs, "tir")}, ${accorder(tableau.billes, "bille")}. Un seul essai.`;

  const page = h("div", { classe: "ecran defi" },
    barre("Défi du jour", () => app.aller("accueil")),
    avis ? h("p", { classe: "avis", texte: avis, attributs: { role: "status" } }) : null,
    h("div", { classe: "defi-tete" },
      h("h2", { texte: clair.charAt(0).toUpperCase() + clair.slice(1) }),
      h("p", { texte: annonce })),
    calendrier(courant.date, defi.historique, mois, (n) => page.replaceWith(ecranDefi(app, n))),
    h("p", { classe: "bilan", texte: resultats.length === 0 ? "" : `Réussis${FINE}: ${reussis} sur ${resultats.length}` }),
    // Le tableau du jour occupe la hauteur libre ; il disparaît sur les petits écrans.
    h("div", { classe: "apercu-defi", attributs: { "aria-hidden": "true" } }, miniature(tableau.pieces, 21, etat !== "reussi")),
    h("div", { classe: "bas-ecran" },
      etat === "a-jouer" ? bouton("Jouer le défi", () => app.jouerDefi(), "plein")
        : etat === "en-cours" ? bouton("Reprendre le défi", () => app.jouerDefi(), "plein")
          : app.sauvegarde.parties.defi ? bouton("Revoir le plateau", () => app.jouerDefi(), "contour") : null),
  );
  return page;
}

function calendrier(jour: string, historique: Readonly<Record<string, "reussi" | "rate">>, decalage: number, changer: (n: number) => void): HTMLElement {
  const [a, m] = jour.split("-").map(Number) as [number, number];
  const premier = new Date(a, m - 1 + decalage, 1);
  const [annee, mois] = [premier.getFullYear(), premier.getMonth()];
  const nombre = new Date(annee, mois + 1, 0).getDate();
  const vides = (premier.getDay() + 6) % 7;
  const cases: HTMLElement[] = Array.from({ length: vides }, () => h("span"));
  for (let j = 1; j <= nombre; j++) {
    const cle = `${annee}-${String(mois + 1).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
    const r = historique[cle];
    cases.push(h("span", {
      classe: ["jour", r ?? "", cle === jour ? "courant" : ""].filter(Boolean).join(" "),
      attributs: r ? { "aria-label": `${j}, ${r === "reussi" ? "réussi" : "raté"}` } : {},
    }, h("i", { texte: String(j) }), r ? h("b", { svg: r === "reussi" ? ICONES.coche : ICONES.croix }) : null));
  }
  const nom = MOIS[mois]!;
  return h("section", { classe: "calendrier" },
    h("header", {},
      h("button", { svg: ICONES.retour, clic: () => changer(decalage - 1), attributs: { "aria-label": "Mois précédent" } }),
      h("h3", { texte: `${nom.charAt(0).toUpperCase()}${nom.slice(1)} ${annee}` }),
      h("button", { svg: ICONES.suite, clic: () => changer(decalage + 1), attributs: { "aria-label": "Mois suivant", ...(decalage >= 0 ? { disabled: "" } : {}) } })),
    h("div", { classe: "semaine" }, ...["L", "M", "M", "J", "V", "S", "D"].map((t) => h("span", { texte: t }))),
    h("div", { classe: "jours" }, ...cases));
}
