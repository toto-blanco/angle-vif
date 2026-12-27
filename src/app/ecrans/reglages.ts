import type { Application } from "../application.ts";
import { contenu, moteur } from "../branchement.ts";
import { bouton, h } from "../dom.ts";
import { imageLogo, PRODUCTION } from "../lancement.ts";
import { accorder, FINE, NB } from "../textes.ts";
import { barre, interrupteur } from "./communs.ts";

export function ecranReglages(app: Application): HTMLElement {
  const regler = (cle: "sons" | "vibrations" | "effets") => (actif: boolean): void => {
    app.enregistrer({ ...app.sauvegarde, reglages: { ...app.sauvegarde.reglages, [cle]: actif } });
    if (cle === "sons" && actif) { app.sons.reveiller(); app.sons.bouton(); }
    if (cle === "vibrations" && actif) app.vibrations.victoire();
  };
  const r = app.sauvegarde.reglages;
  const bilan = h("p", { classe: "bilan-verification", attributs: { role: "status" } });
  const verifier = bouton("Vérifier les tableaux", () => {
    verifier.disabled = true;
    bilan.textContent = "Vérification en cours…";
    // Deux images d'attente : le message s'affiche avant le calcul, qui occupe tout le fil.
    requestAnimationFrame(() => setTimeout(() => {
      bilan.textContent = verdict();
      verifier.disabled = false;
    }, 30));
  });

  return h("div", { classe: "ecran reglages" },
    barre("Réglages", () => app.aller("accueil")),
    interrupteur("Sons", r.sons, regler("sons")),
    interrupteur("Vibrations", r.vibrations, regler("vibrations")),
    interrupteur("Effets", r.effets, regler("effets"), "Éclats, traînées, secousses"),
    h("section", { classe: "bloc verification" },
      h("h2", { texte: "Contenu" }),
      h("p", { classe: "doux", texte: "Rejoue la solution de chaque tableau sur ce téléphone, pour confirmer que tous peuvent être gagnés." }),
      verifier, bilan),
    h("div", { classe: "production" }, imageLogo(), h("p", { classe: "doux" }, "Un jeu", h("br"), PRODUCTION)),
    h("p", { classe: "mentions" },
      `Angle vif${NB}${__VERSION__}, moteur ${moteur.version}, tableaux ${contenu.signature}.`, h("br"),
      "Hors ligne, sans publicité ni traceur.", h("br"),
      `Caractères${FINE}: dérivés de Saira Semi Condensed, © The Saira Project Authors, licence SIL${NB}OFL${NB}1.1.`),
  );
}

function verdict(): string {
  try {
    const { total, echecs } = contenu.verifier();
    if (echecs.length === 0) return `${accorder(total, "tableau vérifié", "tableaux vérifiés")}, aucun écart.`;
    return `${accorder(echecs.length, "écart")} sur ${total}${FINE}: ${echecs.slice(0, 6).join(", ")}${echecs.length > 6 ? "…" : ""}`;
  } catch (e) {
    return `Vérification interrompue${FINE}: ${e instanceof Error ? e.message : "erreur inconnue"}`;
  }
}
