/** Point d'entrée : charge la sauvegarde, relie les écrans, écoute le téléphone. */
import type { Cran, IdTableau, Mode, Monde, Nouveaute, Sauvegarde } from "../contrat.d.ts";
import type { Application, Ecran } from "./application.ts";
import { contenu, moteur } from "./branchement.ts";
import { FOND, melanger } from "./couleurs.ts";
import { trouver } from "./dom.ts";
import { ecranAccueil } from "./ecrans/accueil.ts";
import { ecranCampagne } from "./ecrans/campagne.ts";
import { ecranDefi } from "./ecrans/defi.ts";
import { ecranReglages } from "./ecrans/reglages.ts";
import { ecranStatistiques } from "./ecrans/statistiques.ts";
import { ouvrirFiche } from "./jeu/fiche.ts";
import type { Fiche } from "./jeu/fiche.ts";
import { Jeu } from "./jeu/jeu.ts";
import { frontiere, idCampagne, reperes } from "./partie/progression.ts";
import { ecrireSauvegarde, lireSauvegarde } from "./partie/sauvegarde.ts";
import { dateLocale, marquerVues, ouvrirDefi, ouvrirInfini, ouvrirTableau, rangerFin, recommencer } from "./partie/session.ts";
import { magasin, Vibrations } from "./pont.ts";
import { Sons } from "./sons.ts";

class AngleVif implements Application {
  sauvegarde: Sauvegarde;
  readonly sons = new Sons();
  readonly vibrations = new Vibrations();
  private readonly menus = trouver("menus");
  private readonly voile = trouver("voile");
  private readonly jeu: Jeu;
  private ecran: Ecran | "jeu" = "accueil";
  private lieu: { cran: Cran; monde: Monde };
  private ficheOuverte: { readonly fiche: Fiche; readonly fermer: () => void } | null = null;

  constructor() {
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.sauvegarde = lireSauvegarde(magasin, contenu.signature, !calme);
    this.appliquerReglages();
    this.lieu = frontiere(this.sauvegarde.resultats);
    this.jeu = new Jeu(this, trouver("jeu"), this.voile);
  }

  demarrer(): void {
    const s = this.sauvegarde;
    // Premier lancement : droit au premier tableau, y compris si l'application a été quittée avant le premier tir.
    if (s.premiersEssais.length === 0 && Object.keys(s.resultats).length === 0 && s.infini.parties === 0 && !s.defi.courant) {
      this.jouerTableau(idCampagne(0, 1, 1));
    } else this.aller("accueil");
  }

  enregistrer(s: Sauvegarde): void {
    this.sauvegarde = s;
    this.appliquerReglages();
    ecrireSauvegarde(magasin, s);
  }

  private appliquerReglages(): void {
    const { sons, vibrations } = this.sauvegarde.reglages;
    this.sons.actifs = sons;
    this.vibrations.actives = vibrations;
    if (!sons) this.sons.endormir();
  }

  aller(ecran: Ecran): void {
    if (ecran === "defi") this.preparerDefi();
    const page = ecran === "accueil" ? ecranAccueil(this)
      : ecran === "campagne" ? ecranCampagne(this, this.lieu.cran, this.lieu.monde)
        : ecran === "defi" ? ecranDefi(this)
          : ecran === "statistiques" ? ecranStatistiques(this) : ecranReglages(this);
    this.ecran = ecran;
    this.jeu.fermer();
    this.voile.replaceChildren();
    this.menus.replaceChildren(page);
  }

  allerAuMonde(cran: Cran, monde: Monde): void {
    this.lieu = { cran, monde };
    this.aller("campagne");
  }

  private montrerJeu(mode: Mode, fiches = true): void {
    this.ecran = "jeu";
    this.menus.replaceChildren();
    this.voile.replaceChildren();
    this.jeu.ouvrir(mode, fiches);
  }

  jouerTableau(id: IdTableau, depuisZero = false): void {
    const ici = reperes(id);
    if (ici) this.lieu = { cran: ici.cran, monde: ici.monde };
    try {
      this.enregistrer((depuisZero ? recommencer : ouvrirTableau)(this.sauvegarde, moteur, contenu, id));
    } catch {
      this.aller("campagne"); // tableau absent de cette version : l'écran de campagne l'explique
      return;
    }
    this.montrerJeu("campagne", !depuisZero);
  }

  private finInedite(mode: Mode): boolean {
    const partie = this.sauvegarde.parties[mode];
    return partie !== null && partie.etat.issue.etat !== "en-cours";
  }
  finVue(mode: Mode): void {
    this.enregistrer(rangerFin(this.sauvegarde, moteur, contenu, mode));
  }

  continuer(id: IdTableau): void {
    if (this.finInedite("campagne")) this.montrerJeu("campagne");
    else this.jouerTableau(id);
  }

  jouerInfini(nouvelle: boolean): void {
    if (!nouvelle && this.finInedite("infini")) return this.montrerJeu("infini");
    const graine = Math.floor(Math.random() * 2 ** 32);
    this.enregistrer(ouvrirInfini(this.sauvegarde, moteur, graine, nouvelle));
    this.montrerJeu("infini");
  }

  private preparerDefi(): void {
    try {
      const suite = ouvrirDefi(this.sauvegarde, moteur, contenu, this.aujourdhui());
      if (suite !== this.sauvegarde) this.enregistrer(suite);
    } catch {
      // Aucun défi embarqué ne convient aux pièces connues : l'écran le dira.
    }
  }

  jouerDefi(): void {
    this.preparerDefi();
    this.montrerJeu("defi");
  }

  fiche(piece: Nouveaute, fermer: () => void): void {
    const terminer = (): void => {
      if (this.ficheOuverte?.fiche !== fiche) return;
      this.ficheOuverte = null;
      fiche.fermer();
      this.enregistrer(marquerVues(this.sauvegarde, [piece]));
      fermer();
    };
    const fiche = ouvrirFiche(piece, terminer);
    this.ficheOuverte = { fiche, fermer: terminer };
    this.voile.replaceChildren(fiche.element);
  }

  teinter(accent: string): void {
    const style = document.documentElement.style;
    style.setProperty("--accent", accent);
    style.setProperty("--accent-sourd", melanger(FOND, accent, 0.42));
  }

  aujourdhui(): string {
    return dateLocale(new Date());
  }

  suspendre(): void {
    this.sons.endormir();
    if (this.ecran === "jeu") this.jeu.suspendre();
  }
  reprendre(): void {
    if (this.ecran === "jeu") this.jeu.reprendre();
    else if (this.ecran === "accueil" || this.ecran === "defi") this.aller(this.ecran); // la date a pu changer
  }

  /** false seulement à l'accueil : l'application passe alors en arrière-plan. */
  retour(): boolean {
    if (this.ficheOuverte) this.ficheOuverte.fermer();
    else if (this.ecran === "jeu") {
      if (this.jeu.enPause) this.jeu.finPause();
      else if (!this.jeu.finie) this.jeu.pause();
      else this.aller(this.jeu.modeCourant === "campagne" ? "campagne" : this.jeu.modeCourant === "defi" ? "defi" : "accueil");
    } else if (this.ecran === "accueil") return false;
    else this.aller("accueil");
    return true;
  }
}

function lancer(): void {
  const app = new AngleVif();
  window.surPause = () => app.suspendre();
  window.surReprise = () => app.reprendre();
  window.surRetour = () => app.retour();
  // Dans un navigateur, ou si Android n'appelle pas surPause.
  document.addEventListener("visibilitychange", () => (document.hidden ? app.suspendre() : app.reprendre()));
  document.addEventListener("click", (e) => {
    if (!(e.target instanceof Element) || !e.target.closest("button")) return;
    app.sons.reveiller();
    app.sons.bouton();
  }, true);
  if (__ESSAI__) window.essai = { moteur, contenu };
  app.demarrer();
}

// Les nombres sont dessinés dans des canevas : la police embarquée doit être prête avant le premier dessin.
Promise.all([document.fonts.load("700 20px 'Vif Texte'"), document.fonts.load("500 20px 'Vif Texte'")]).then(lancer, lancer);
