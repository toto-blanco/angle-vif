/** Déroulé d'une partie à l'écran : visée, volée, phase des briques, fin. Les comptes sont tenus par partie/session.ts. */
import { CONTACTS_APERCU, RANGEES } from "../../constantes.ts";
import type { EtatPartie, Evenement, IdPiece, IndiceAngle, Mode, Nouveaute, Piece, Point, ResultatTour } from "../../contrat.d.ts";
import type { Application } from "../application.ts";
import { moteur } from "../branchement.ts";
import { accentDe } from "../couleurs.ts";
import { h } from "../dom.ts";
import { accorderBoutonSon, boutonSon } from "../ecrans/communs.ts";
import { ICONES } from "../icones.ts";
import { estSansFin, lacher } from "../partie/session.ts";
import { mondeDe, plusieursCrans, reperes } from "../partie/progression.ts";
import type { Habillage } from "../rendu/fond.ts";
import { calculerGeometrie, versPlateau } from "../rendu/geometrie.ts";
import { Scene } from "../rendu/scene.ts";
import { accorder, FINE, NB, nomCran, nomTableau } from "../textes.ts";
import { allerAuTableau, enseigneVictoire, ouverture, panneauDefaite, panneauVictoire } from "./fin.ts";
import type { ActionsFin } from "./fin.ts";
import { Geste } from "./geste.ts";
import { feuillePause } from "./pause.ts";

/** Les boutons de fin restent sourds un instant : un doigt qui accélérait ne doit pas les presser. */
const GARDE_FIN = 280;
/** Un appui posé si tôt après la fin d'un tour visait sans doute à l'accélérer. */
const APRES_TOUR = 600;

export class Jeu {
  private readonly app: Application;
  private readonly racine: HTMLElement;
  private readonly voile: HTMLElement;
  private readonly plateau: HTMLElement;
  private readonly scene: Scene;
  private readonly geste: Geste;
  private readonly entete: HTMLElement;
  private readonly son: HTMLButtonElement;
  private readonly nombre: HTMLElement;
  private readonly mot: HTMLElement;
  private readonly titre: HTMLElement;
  private readonly precision: HTMLElement;
  private readonly consigne: HTMLElement;

  private mode: Mode = "campagne";
  private etat: EtatPartie | null = null;
  private finAffichee = false;
  private aAtteintPlateau = false;
  private vagueMenacee = false;
  /** Instant où le dernier tour s'est terminé à l'écran. */
  private finTour = -Infinity;
  private enVeille = false;
  private readonly types = new Map<IdPiece, Piece["type"]>();

  constructor(app: Application, racine: HTMLElement, voile: HTMLElement) {
    this.app = app;
    this.racine = racine;
    this.voile = voile;
    this.nombre = h("span", { classe: "nombre" });
    this.mot = h("span", { classe: "mot" });
    this.titre = h("b");
    this.precision = h("span");
    this.consigne = h("p", { classe: "consigne" });
    const pause = h("button", { svg: ICONES.pause, clic: () => this.pause(), attributs: { "aria-label": "Pause" } });
    this.son = boutonSon(app);
    this.entete = h("header", { classe: "entete" },
      h("div", { classe: "tirs" }, this.nombre, this.mot), h("div", { classe: "titre" }, this.titre, this.precision),
      h("div", { classe: "commandes" }, this.son, pause));
    this.plateau = h("div", { classe: "plateau" }, this.consigne);
    this.racine.append(this.plateau, this.entete);
    this.scene = new Scene(this.plateau, {
      evenement: (e) => this.surEvenement(e),
      etape: (type) => app.sons.etape(type),
    });
    this.geste = new Geste(this.plateau, {
      accueil: () => this.accueilGeste(),
      pret: () => this.jouable && !this.scene.occupee,
      accelerer: (actif) => { this.scene.rapide = actif; },
      viser: (point) => this.viser(point),
      relacher: (angle) => this.relacher(angle),
    });
    window.addEventListener("resize", () => { if (!this.racine.hidden) this.redimensionner(); });
  }

  get visible(): boolean { return !this.racine.hidden; }
  get enPause(): boolean { return this.voile.childElementCount > 0; }
  get finie(): boolean { return this.finAffichee; }
  get modeCourant(): Mode { return this.mode; }
  /** La partie est à l'écran, sans panneau par-dessus, et n'est pas finie. */
  get jouable(): boolean {
    return this.visible && !this.enVeille && !this.enPause && !this.finAffichee && this.etat?.issue.etat === "en-cours";
  }

  /** Affiche la partie enregistrée de ce mode, où qu'elle en soit. fiches = false : on réessaie, rien ne doit retarder la visée. */
  ouvrir(mode: Mode, fiches: boolean): void {
    const partie = this.app.sauvegarde.parties[mode];
    if (!partie) return;
    this.mode = mode;
    this.etat = partie.etat;
    this.vagueMenacee = false;
    this.racine.hidden = false;
    accorderBoutonSon(this.son, this.app);
    this.scene.effetsActifs = this.app.sauvegarde.reglages.effets;
    this.app.teinter(this.habillage(partie.etat).accent);
    this.retirerFin();
    this.geste.oublier();
    this.scene.reprendre();
    this.redimensionner();
    if (partie.etat.issue.etat !== "en-cours") {
      this.afficher(partie.etat, false);
      this.montrerFin(partie.etat, false, null);
      return;
    }
    this.afficher(partie.etat, true, partie.angles[partie.angles.length - 1] ?? null);
    if (fiches) this.presenterNouveautes();
  }

  fermer(): void {
    this.geste.oublier();
    this.scene.pause();
    this.retirerFin();
    this.racine.hidden = true;
  }

  /** Met tout en attente quand l'application passe au second plan. */
  suspendre(): void {
    this.enVeille = true;
    this.geste.oublier();
    this.scene.pause();
    if (this.etat?.issue.etat === "en-cours" && !this.enPause) this.pause();
    this.app.signaler();
  }
  reprendre(): void {
    this.enVeille = false;
    if (!this.enPause) this.scene.reprendre();
    this.app.signaler();
  }

  pause(): void {
    if (!this.etat || this.finAffichee || this.enPause) return;
    this.geste.oublier();
    this.scene.pause();
    // L'état enregistré, pas l'affiché : le tir en vol compte déjà.
    const commence = (this.app.sauvegarde.parties[this.mode]?.etat.tirsJoues ?? 0) > 0;
    const tableau = this.etat.tableau;
    const premier = tableau && this.mode === "campagne" ? this.app.sauvegarde.resultats[tableau]?.premierEssai === "en-cours" : false;
    this.voile.replaceChildren(feuillePause(this.app, {
      mode: this.mode, titre: [this.cranJoue(), this.nomPartie()].filter(Boolean).join(", "),
      note: premier ? "Recommencer ou changer de tableau comptera cet essai comme raté." : null,
      reprendre: () => this.finPause(),
      recommencer: commence && this.mode !== "defi" ? () => { this.voile.replaceChildren(); this.recommencer(); } : null,
      quitter: () => {
        this.voile.replaceChildren();
        if (this.mode === "campagne" && tableau) allerAuTableau(this.app, tableau);
        else this.app.aller(this.mode === "defi" ? "defi" : "accueil");
      },
      regler: (cle, actif) => {
        this.app.enregistrer({ ...this.app.sauvegarde, reglages: { ...this.app.sauvegarde.reglages, [cle]: actif } });
        if (cle === "sons" && actif) this.app.sons.reveiller();
        accorderBoutonSon(this.son, this.app);
      },
      fiche: (piece) => this.app.fiche(piece, () => { this.voile.replaceChildren(); this.pause(); }),
    }));
    this.app.signaler();
  }

  /** Retire la pause ou la fiche et relance la scène, quelle que soit la raison qui l'avait arrêtée. */
  finPause(): void {
    this.voile.replaceChildren();
    this.scene.reprendre();
    this.app.signaler();
  }

  // ───────────── Affichage ─────────────

  private nomPartie(): string {
    if (estSansFin(this.mode)) return this.mode === "infini" ? "Infini" : "Avalanche";
    return this.mode === "defi" ? "Défi du jour" : nomTableau(this.etat!.tableau!);
  }

  /** « Cran 1 », ou rien tant qu'un seul cran est ouvert. */
  private cranJoue(): string {
    return this.mode === "campagne" ? nomCran(this.etat!.tableau!, plusieursCrans(this.app.sauvegarde.resultats)) : "";
  }

  private habillage(etat: EtatPartie): Habillage {
    const monde = etat.tableau ? mondeDe(etat.tableau) : null;
    return {
      accent: accentDe(etat.mode, monde), ligne: monde === null || monde === 6,
      tirs: etat.tirsRestants === null ? null : { restants: etat.tirsRestants, total: etat.tirsRestants + etat.tirsJoues },
    };
  }

  private redimensionner(): void {
    const g = calculerGeometrie(this.racine.clientWidth, this.racine.clientHeight, estSansFin(this.mode));
    this.scene.dimensionner(g);
    const hautEntete = g.haut - g.rangeesHautes * g.cellule;
    this.entete.style.height = `${hautEntete}px`;
    this.racine.classList.toggle("court", hautEntete < 74 || g.hauteur - g.sol < 110);
    if (this.finAffichee) this.cadrerFin();
  }

  private afficher(etat: EtatPartie, allumer: boolean, dernierAngle: IndiceAngle | null = null): void {
    this.etat = etat;
    this.types.clear();
    for (const p of etat.pieces) this.types.set(p.id, p.type);
    const coup = etat.issue.etat === "en-cours" ? moteur.prochainCoup(etat) : null;
    this.scene.montrer(etat, coup, this.habillage(etat), { allumer, dernierAngle });
    this.noter("repos");
    this.majEntete(etat);
    this.dire(this.consigneRepos(etat));
    const menace = (coup?.surLigne.length ?? 0) > 0;
    if (menace && !this.vagueMenacee) {
      this.app.sons.danger();
      this.app.vibrations.danger();
    }
    this.vagueMenacee = menace;
  }

  private majEntete(etat: EtatPartie): void {
    const tirs = etat.tirsRestants;
    this.titre.textContent = this.nomPartie();
    const record = estSansFin(this.mode) ? this.app.sauvegarde[this.mode].record : 0;
    const billes = accorder(etat.billes, "bille");
    // Écran étroit et nombres à trois chiffres : les billes comptent plus que le record, relu à la fin.
    const serre = this.racine.clientWidth < 380 && etat.billes >= 100;
    this.precision.textContent = record === 0 || (this.mode === "avalanche" && serre) ? [this.cranJoue(), billes].filter(Boolean).join(", ")
      : this.mode === "infini" ? `Record${NB}${record}` : `${billes}, record${NB}${record}`;
    if (tirs === null) {
      this.nombre.textContent = String(etat.infini?.vague ?? 0);
      this.mot.textContent = (etat.infini?.vague ?? 0) > 1 ? "vagues" : "vague";
    } else {
      this.nombre.textContent = String(tirs);
      this.mot.textContent = tirs === 1 ? "dernier tir" : tirs === 0 ? "tir" : "tirs";
    }
  }

  private dire(texte: string, ton: "" | "forte" | "annulation" = ""): void {
    this.consigne.textContent = texte;
    this.consigne.className = `consigne ${ton}`;
    if (!ton && texte === CONSIGNE_DEBUT) this.consigne.className = "consigne forte";
  }

  /** Une aide au tout premier tir, puis plus rien. */
  private consigneRepos(etat: EtatPartie): string {
    if (this.mode === "avalanche") return this.app.sauvegarde.avalanche.parties === 0 ? CONSIGNE_AVALANCHE : "";
    return this.app.sauvegarde.premiersEssais.length === 0 && this.mode === "campagne" && etat.tirsJoues === 0 ? CONSIGNE_DEBUT : "";
  }

  private presenterNouveautes(): void {
    const etat = this.etat!;
    // Premier lancement : on joue d'abord. La fiche du triangle attendra le tableau suivant.
    if (this.app.sauvegarde.premiersEssais.length === 0 && this.mode === "campagne") return;
    const presentes = nouveautesDe([...etat.pieces, ...(etat.infini?.rangeeSuivante ?? [])]);
    const inconnue = presentes.find((n) => !this.app.sauvegarde.nouveautesVues.includes(n));
    if (!inconnue) return;
    this.geste.oublier();
    this.app.fiche(inconnue, () => { this.finPause(); this.presenterNouveautes(); });
  }

  // ───────────── Tour ─────────────

  /** Lu par les tests : « repos », « tour » ou « fin ». */
  private noter(etat: "repos" | "tour" | "fin"): void {
    this.racine.dataset["etat"] = etat;
  }

  private accueilGeste(): "viser" | "enchainer" | "accelerer" | "rien" {
    this.app.sons.reveiller();
    if (!this.etat || this.finAffichee || this.enPause) return "rien";
    if (this.scene.enPhase) return "enchainer";
    if (this.scene.occupee) return "accelerer";
    if (this.etat.issue.etat !== "en-cours") return "rien";
    return performance.now() - this.finTour < APRES_TOUR ? "enchainer" : "viser";
  }

  private viser(doigt: Point): IndiceAngle | null {
    const etat = this.etat!;
    const angle = moteur.angleVers(etat.tirX, versPlateau(this.scene.geometrie, doigt.x, doigt.y));
    if (angle === null) {
      this.scene.viser(null);
      this.dire(this.aAtteintPlateau ? `Relâche${FINE}: rien ne part` : "Glisse vers le haut pour viser", "annulation");
      return null;
    }
    this.aAtteintPlateau = true;
    const ici = etat.tableau ? reperes(etat.tableau) : null;
    const { aide } = this.app.sauvegarde.reglages;
    this.scene.viser({ angle, doigt, apercu: aide ? moteur.apercu(etat, angle, ici ? CONTACTS_APERCU[ici.cran] : 2) : null });
    this.dire("Reviens sous la ligne pour annuler");
    return angle;
  }

  private relacher(angle: IndiceAngle | null): void {
    this.app.sons.reveiller(); // au toucher, seul le lever du doigt autorise le son dans un navigateur
    this.aAtteintPlateau = false;
    if (angle === null || !this.etat || this.scene.occupee) {
      this.scene.viser(null);
      if (this.etat && !this.scene.occupee) this.dire(this.consigneRepos(this.etat));
      return;
    }
    const avant = this.app.sauvegarde;
    const { sauvegarde, tour } = lacher(avant, moteur, this.mode, angle);
    this.app.enregistrer(sauvegarde);
    this.noter("tour");
    this.app.sons.debutVolee();
    this.app.vibrations.lacher();
    const total = (tour.apres.tirsRestants ?? 0) + tour.apres.tirsJoues;
    this.scene.jouer(tour, tour.apres.tirsRestants === null ? null : { restants: tour.apres.tirsRestants, total }, () => this.finirTour(tour, avant));
    this.dire(avant.premiersEssais.length < 2 && this.mode === "campagne" && tour.apres.tirsJoues <= 2 ? "Garde le doigt posé pour accélérer" : "");
    if (tour.apres.tirsRestants !== null) {
      this.nombre.textContent = String(tour.apres.tirsRestants);
      this.mot.textContent = tour.apres.tirsRestants > 1 ? "tirs" : "tir";
      const bloc = this.nombre.parentElement!;
      bloc.classList.remove("frappe");
      void bloc.offsetWidth; // relance l'animation
      bloc.classList.add("frappe");
    }
  }

  private finirTour(tour: ResultatTour, avant: Application["sauvegarde"]): void {
    const etat = tour.apres;
    this.finTour = performance.now();
    if (etat.issue.etat === "en-cours") {
      this.afficher(etat, false, tour.volee.angle);
      if (estSansFin(this.mode)) this.presenterNouveautes();
      return;
    }
    this.afficher(etat, false);
    this.montrerFin(etat, true, avant);
  }

  private surEvenement(e: Evenement): void {
    const { sons, vibrations } = this.app;
    if (e.type === "contact") {
      sons.contact(e, e.piece === null ? null : typeSonore(this.types.get(e.piece)));
      if (e.cible === "brique" && e.pv === 0) vibrations.casse();
    } else if (e.type === "portail") sons.portail();
    else if (e.type === "bonus") {
      sons.bonus();
      vibrations.casse();
    }
  }

  // ───────────── Fin ─────────────

  private montrerFin(etat: EtatPartie, enDirect: boolean, avant: Application["sauvegarde"] | null): void {
    const { sons, vibrations } = this.app;
    this.finAffichee = true;
    this.noter("fin");
    this.app.finVue(this.mode);
    this.app.signaler();
    this.geste.oublier();
    this.dire("");
    const tableau = etat.tableau;
    const actions: ActionsFin = {
      recommencer: () => this.recommencer(),
      premierEssai: this.mode === "campagne" && tableau !== null && this.app.sauvegarde.resultats[tableau]?.premierEssai === "reussi"
        && this.app.sauvegarde.resultats[tableau]?.essais === 1,
      ouverture: tableau && avant ? ouverture(this.app, tableau, avant.resultats[tableau]?.gagne === true) : null,
    };
    let panneau: HTMLElement;
    if (etat.issue.etat === "gagnee") {
      const g = this.scene.geometrie;
      const enseigne = enseigneVictoire(etat, actions, this.habillage(etat).accent, g.largeur - 60);
      this.plateau.append(enseigne);
      panneau = panneauVictoire(this.app, etat);
      this.scene.feter(enDirect);
      if (enDirect) {
        sons.victoire();
        vibrations.victoire();
      }
    } else {
      const cause = etat.issue.etat === "perdue" ? etat.issue.cause : null;
      if (cause?.type === "tirs-epuises") this.scene.eteindre(new Set(cause.briques), []);
      else if (cause) {
        this.scene.eteindre(new Set(cause.briques.map((b) => b.piece)), cause.briques.map((b) => b.trajet.map((c) => ({ x: c.colonne, y: c.rangee }))));
      }
      panneau = panneauDefaite(this.app, etat, actions);
      if (enDirect) {
        sons.defaite();
        vibrations.defaite();
      }
    }
    this.racine.append(panneau);
    setTimeout(() => panneau.classList.remove("gardee"), enDirect ? GARDE_FIN : 0);
    this.cadrerFin();
  }

  /** Remonte le plateau, et le réduit s'il le faut, pour qu'aucune rangée ne passe sous le panneau. */
  private cadrerFin(): void {
    const panneau = this.racine.querySelector<HTMLElement>(".fin");
    if (!panneau) return;
    const g = this.scene.geometrie;
    // On repart de la taille normale : la fenêtre a pu grandir depuis le dernier cadrage.
    this.plateau.style.transform = "";
    this.entete.style.visibility = "";
    const enseigne = this.plateau.querySelector<HTMLElement>(".enseigne");
    if (enseigne) enseigne.style.top = `${g.haut + g.cellule * RANGEES * 0.27}px`;
    const place = g.hauteur - panneau.offsetHeight - 8;
    const debord = g.sol - place;
    if (debord <= 0) return;
    const haut = g.haut - g.rangeesHautes * g.cellule - 8;
    const echelle = Math.min(1, place / (g.sol - haut));
    this.plateau.style.transform = `translateY(${-Math.min(debord, haut) * (echelle < 1 ? echelle : 1)}px) scale(${echelle})`;
    this.entete.style.visibility = "hidden";
  }

  private retirerFin(): void {
    this.finAffichee = false;
    this.plateau.style.transform = "";
    this.entete.style.visibility = "";
    for (const e of [...this.racine.querySelectorAll(".fin, .enseigne")]) e.remove();
  }

  private recommencer(): void {
    if (estSansFin(this.mode)) this.app.jouerSansFin(this.mode, true);
    else if (this.etat?.tableau) this.app.jouerTableau(this.etat.tableau, true);
  }
}

const CONSIGNE_DEBUT = "Glisse, vise, relâche";
const CONSIGNE_AVALANCHE = "Chaque +1 touché donne une bille de plus";

function typeSonore(type: Piece["type"] | undefined): "simple" | "blindee" | "soigneuse" | "marcheuse" | "mur" | null {
  return type === undefined || type === "portail" || type === "bonus" ? null : type;
}

/** Pièces nouvelles présentes, dans l'ordre des mondes. */
export function nouveautesDe(pieces: readonly Piece[]): readonly Nouveaute[] {
  const liste: Nouveaute[] = [];
  if (pieces.some((p) => p.type !== "portail" && p.type !== "bonus" && p.forme !== "carre")) liste.push("triangle");
  for (const type of ["mur", "portail", "blindee", "soigneuse", "marcheuse"] as const) if (pieces.some((p) => p.type === type)) liste.push(type);
  return liste;
}
