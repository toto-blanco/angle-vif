/** Point d'entrée : charge la sauvegarde, relie les écrans, écoute le téléphone. */
import type { Cran, IdTableau, Mode, ModeSansFin, Monde, Nouveaute, Sauvegarde } from "../contrat.d.ts";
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
import { dateLocale, etatDefi, marquerVues, ouvrirDefi, ouvrirSansFin, ouvrirTableau, rangerFin, recommencer } from "./partie/session.ts";
import { magasin, signalerEnJeu, Vibrations } from "./pont.ts";
import { Sons } from "./sons.ts";
import { montrerLancement } from "./lancement.ts";
import { dateEnClair, FINE } from "./textes.ts";
import { garderLesBoutons } from "./toucher.ts";

const GARDE_FICHE = 280;
const JOUR_CHANGE = `Le jour a changé${FINE}: voici un nouveau défi.`;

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
    this.sauvegarde = lireSauvegarde(magasin, contenu, !calme);
    this.appliquerReglages();
    this.lieu = frontiere(this.sauvegarde.resultats);
    this.jeu = new Jeu(this, trouver("jeu"), this.voile);
  }

  demarrer(): void {
    const s = this.sauvegarde;
    // Premier lancement : droit au premier tableau, y compris si l'application a été quittée avant le premier tir.
    if (s.premiersEssais.length === 0 && Object.keys(s.resultats).length === 0 && s.infini.parties + s.avalanche.parties === 0 && !s.defi.courant) {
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

  aller(ecran: Ecran, avis: string | null = null): void {
    if (ecran === "defi") avis = this.preparerDefi().avis ?? avis;
    const page = ecran === "accueil" ? ecranAccueil(this)
      : ecran === "campagne" ? ecranCampagne(this, this.lieu.cran, this.lieu.monde)
        : ecran === "defi" ? ecranDefi(this, 0, avis)
          : ecran === "statistiques" ? ecranStatistiques(this) : ecranReglages(this);
    this.ecran = ecran;
    this.jeu.fermer();
    this.voile.replaceChildren();
    this.menus.replaceChildren(page);
    this.signaler();
  }

  signaler(): void {
    signalerEnJeu(this.ecran === "jeu" && this.jeu.jouable);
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
    this.signaler();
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

  jouerSansFin(mode: ModeSansFin, nouvelle: boolean): void {
    if (!nouvelle && this.finInedite(mode)) return this.montrerJeu(mode);
    const graine = Math.floor(Math.random() * 2 ** 32);
    this.enregistrer(ouvrirSansFin(this.sauvegarde, moteur, mode, graine, nouvelle));
    this.montrerJeu(mode);
  }

  /** Fige le défi du jour. « change » : ce n'est plus celui d'avant ; « avis » : à dire, car un défi commencé est perdu. */
  private preparerDefi(): { readonly change: boolean; readonly avis: string | null } {
    const avant = this.sauvegarde.defi.courant;
    const commence = etatDefi(this.sauvegarde) === "en-cours";
    try {
      const suite = ouvrirDefi(this.sauvegarde, moteur, contenu, this.aujourdhui());
      if (suite !== this.sauvegarde) this.enregistrer(suite);
    } catch {
      // Aucun défi embarqué ne convient aux pièces connues : l'écran le dira.
    }
    const change = avant !== null && this.sauvegarde.defi.courant?.date !== avant.date;
    return { change, avis: change && commence ? `${JOUR_CHANGE} Celui du ${dateEnClair(avant.date)} compte comme raté.` : null };
  }

  jouerDefi(): void {
    const { change, avis } = this.preparerDefi();
    // Le bouton touché parlait du défi d'un autre jour : on montre le nouveau, sans l'ouvrir d'office.
    if (change || !this.sauvegarde.parties.defi) this.aller("defi", avis ?? (change ? JOUR_CHANGE : null));
    else this.montrerJeu("defi");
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
    // Elle peut surgir au milieu d'un geste : ses boutons restent sourds un instant.
    fiche.element.classList.add("gardee");
    setTimeout(() => fiche.element.classList.remove("gardee"), GARDE_FICHE);
    this.voile.replaceChildren(fiche.element);
    this.signaler();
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

  redimensionner(): void {
    if (this.ecran === "campagne") this.aller("campagne");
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
  garderLesBoutons(() => {
    app.sons.reveiller();
    app.sons.bouton();
  });
  const app = new AngleVif();
  window.surPause = () => app.suspendre();
  window.surReprise = () => app.reprendre();
  window.surRetour = () => app.retour();
  // Dans un navigateur, ou si Android n'appelle pas surPause.
  document.addEventListener("visibilitychange", () => (document.hidden ? app.suspendre() : app.reprendre()));
  // La campagne range ses vignettes selon la hauteur de l'écran.
  window.addEventListener("resize", () => app.redimensionner());
  if (__ESSAI__) window.essai = { moteur, contenu };
  app.demarrer();
}

// Les tests ouvrent la page des centaines de fois : le logo n'y paraît que sur demande.
if (!__ESSAI__ || location.hash === "#lancement") montrerLancement();
// Les nombres sont dessinés dans des canevas : la police embarquée doit être prête avant le premier dessin.
Promise.all([document.fonts.load("700 20px 'Vif Texte'"), document.fonts.load("500 20px 'Vif Texte'")]).then(lancer, lancer);
