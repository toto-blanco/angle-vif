import type { Application } from "../application.ts";
import { contenu, moteur } from "../branchement.ts";
import { h } from "../dom.ts";
import { imageLogo, PRODUCTION } from "../lancement.ts";
import { FINE, NB } from "../textes.ts";
import { barre, interrupteur } from "./communs.ts";

export function ecranReglages(app: Application): HTMLElement {
  const regler = (cle: "sons" | "vibrations" | "effets" | "aide") => (actif: boolean): void => {
    app.enregistrer({ ...app.sauvegarde, reglages: { ...app.sauvegarde.reglages, [cle]: actif } });
    if (cle === "sons" && actif) { app.sons.reveiller(); app.sons.bouton(); }
    if (cle === "vibrations" && actif) app.vibrations.victoire();
  };
  const r = app.sauvegarde.reglages;

  return h("div", { classe: "ecran reglages" },
    barre("Réglages", () => app.aller("accueil")),
    interrupteur("Sons", r.sons, regler("sons")),
    interrupteur("Vibrations", r.vibrations, regler("vibrations")),
    interrupteur("Effets", r.effets, regler("effets"), "Éclats, traînées, secousses"),
    interrupteur("Aide au lancer", r.aide, regler("aide"), "Trajectoire affichée pendant la visée"),
    h("div", { classe: "production" }, imageLogo(), h("p", { classe: "doux" }, "Un jeu", h("br"), PRODUCTION)),
    h("p", { classe: "mentions" },
      `Angle vif${NB}${__VERSION__}, moteur ${moteur.version}, tableaux ${contenu.signature}.`, h("br"),
      "Hors ligne, sans publicité ni traceur.", h("br"),
      `Caractères${FINE}: dérivés de Saira Semi Condensed, © The Saira Project Authors, licence SIL${NB}OFL${NB}1.1.`),
  );
}
