/**
 * Une scène = quatre calques et une boucle qui ne tourne que si quelque chose bouge.
 * Sert au jeu comme aux fiches de pièces. Ne connaît ni la sauvegarde ni les sons : elle signale les événements.
 */
import { ESPACEMENT, SOL, VITESSE } from "../../constantes.ts";
import type { Apercu, EtatPartie, Evenement, IdPiece, IndiceAngle, PhaseBriques, Point, ResultatTour } from "../../contrat.d.ts";
import { COULEUR_PIECE, DANGER, FOND, melanger } from "../couleurs.ts";
import { dessinerBilles, facteur, LecteurVolee } from "./billes.ts";
import { Calques } from "./calques.ts";
import { dessinerCoup, dessinerTrajets, encadrer } from "./coup.ts";
import { Effets } from "./effets.ts";
import { dessinerFond, dessinerLumiere, dessinerOnde } from "./fond.ts";
import type { Habillage } from "./fond.ts";
import { calculerGeometrie, versX, versY } from "./geometrie.ts";
import type { Geometrie } from "./geometrie.ts";
import { dessinerAiguille, dessinerLanceur, dessinerRapporteur, dessinerVitesse } from "./lanceur.ts";
import { etapesDe, interpoler } from "./phase.ts";
import type { Etape } from "./phase.ts";
import { dessinerPiece, vueDe } from "./pieces.ts";
import type { PieceVue } from "./pieces.ts";
import { Sprites } from "./sprites.ts";
import { dessinerApercu, dessinerDirection, dessinerLoupe } from "./visee.ts";

export interface EcouteurScene {
  evenement?(e: Evenement, t: number): void;
  etape?(e: Etape["type"]): void;
}

/** apercu null : aide au lancer désactivée, on ne montre que la direction. */
interface Visee { readonly angle: IndiceAngle; readonly apercu: Apercu | null; readonly doigt: Point }

const DUREE_ALLUMAGE = 0.42;
const DUREE_EXTINCTION = 0.6;
const DUREE_EFFACEMENT = 0.35;

export class Scene {
  geometrie: Geometrie = calculerGeometrie(360, 640, false);
  /** Doigt posé : tout va quatre fois plus vite. */
  rapide = false;
  effetsActifs = true;
  private readonly calques: Calques;
  private readonly ecouteur: EcouteurScene;
  private readonly densiteMax: number;
  private readonly avecInstrument: boolean;

  private sprites = new Sprites(50, 1);
  private habillage: Habillage = { accent: "#ffffff", ligne: false, tirs: null };
  private etat: EtatPartie | null = null;
  private coup: PhaseBriques | null = null;
  private vues: PieceVue[] = [];
  private readonly parId = new Map<IdPiece, PieceVue>();
  private suivantes: PieceVue[] = [];
  private dernierAngle: IndiceAngle | null = null;

  private visee: Visee | null = null;
  private readonly lecteur = new LecteurVolee();
  private readonly effets = new Effets();
  private tour: ResultatTour | null = null;
  private finTour: (() => void) | null = null;
  private etapes: readonly Etape[] = [];
  private etapeT = 0;
  private mode: "repos" | "volee" | "phase" = "repos";
  private lanceurX = 3.5;
  private lanceurDe = 3.5;
  private lanceurVers = 3.5;
  private lanceurT = 1;
  private premiereAuSol: number | null = null;
  private restantes = 0;
  private allumage = 1;
  private extinction = -1;
  /** 1 : pièces visibles ; 0 : effacées, l'enseigne de victoire prend la place. */
  private presence = 1;
  private presenceVisee = 1;
  private surbrillance: ReadonlySet<IdPiece> = new Set();
  private trajetsFin: readonly (readonly Point[])[] = [];
  /** Rayon de l'onde de victoire, en cases ; négatif : aucune. */
  private onde = -1;
  private ondeX = 3.5;
  private ondeY = 5;

  private image = 0;
  private preparation = 0;
  private avant = 0;
  private enPause = false;
  private piecesSales = true;
  private lumiereSale = true;
  private dessusSale = true;
  private readonly surEvenement = (e: Evenement): void => this.appliquer(e);

  constructor(conteneur: HTMLElement, ecouteur: EcouteurScene, options: { densiteMax?: number; instrument?: boolean } = {}) {
    this.ecouteur = ecouteur;
    this.densiteMax = options.densiteMax ?? 3;
    this.avecInstrument = options.instrument ?? true;
    this.calques = new Calques(conteneur);
  }

  get occupee(): boolean {
    return this.mode !== "repos";
  }
  get enPhase(): boolean {
    return this.mode === "phase";
  }

  /** Une géométrie toute faite (fiches) ou calculée depuis la taille de l'écran. */
  dimensionner(g: Geometrie): void {
    this.geometrie = g;
    const ratio = window.devicePixelRatio || 1;
    const fine = Math.min(ratio, this.densiteMax);
    this.calques.dimensionner(g, fine, Math.min(ratio, 2));
    if (this.sprites.cellule !== g.cellule || this.sprites.densite !== fine) this.sprites = new Sprites(g.cellule, fine);
    this.toutRedessiner();
  }

  /** Affiche un état au repos. « allumer » joue la mise sous tension du plateau. */
  montrer(etat: EtatPartie, coup: PhaseBriques | null, habillage: Habillage, options: { allumer?: boolean; dernierAngle?: IndiceAngle | null } = {}): void {
    this.arreterTour();
    this.etat = etat;
    this.coup = coup && coup.active ? coup : null;
    this.habillage = habillage;
    this.dernierAngle = options.dernierAngle ?? null;
    this.vues = etat.pieces.map(vueDe);
    this.suivantes = (etat.infini?.rangeeSuivante ?? []).map((p) => ({ ...vueDe(p), y: -1, intensite: 0.5 }));
    this.reindexer();
    this.lanceurX = this.lanceurDe = this.lanceurVers = etat.tirX;
    this.lanceurT = 1;
    this.restantes = etat.billes;
    this.extinction = -1;
    this.presence = this.presenceVisee = 1;
    this.surbrillance = new Set();
    this.trajetsFin = [];
    this.onde = -1;
    this.allumage = options.allumer && this.effetsActifs ? 0 : 1;
    if (options.allumer) this.effets.vider();
    this.sprites.alleger(!options.allumer);
    this.calques.alerter(etat.issue.etat === "en-cours" && (coup?.surLigne.length ?? 0) > 0);
    this.toutRedessiner();
    if (etat.issue.etat === "en-cours") this.preparer();
  }

  /** Pendant que le joueur réfléchit : la volée n'aura plus d'image à fabriquer. */
  private preparer(): void {
    if (typeof window.requestIdleCallback !== "function") return;
    if (this.preparation) cancelIdleCallback(this.preparation);
    this.preparation = requestIdleCallback((loisir) => {
      if (this.mode !== "repos" || this.enPause) return;
      if (!this.sprites.preparer(this.vues, () => loisir.timeRemaining() > 2)) this.preparer();
    });
  }

  viser(visee: Visee | null): void {
    if (!visee && !this.visee) return;
    this.visee = visee;
    this.dessusSale = true;
    this.piecesSales = true; // le lanceur s'oriente
    this.demander();
  }

  /** Anime un tour déjà calculé et sauvegardé. « fin » est appelée une fois, volée et phase terminées. */
  jouer(tour: ResultatTour, tirs: Habillage["tirs"], fin: () => void): void {
    this.allumage = 1;
    for (const v of this.vues) v.intensite = 1;
    this.visee = null;
    this.tour = tour;
    this.finTour = fin;
    this.mode = "volee";
    this.lecteur.charger(tour.volee);
    this.dernierAngle = tour.volee.angle;
    this.premiereAuSol = null;
    this.restantes = this.lecteur.nombre;
    this.habillage = { ...this.habillage, tirs };
    this.calques.alerter(false);
    this.redessinerFond();
    this.piecesSales = this.dessusSale = true;
    this.demander();
  }

  /** Défaite : tout s'éteint sauf les briques en cause. */
  eteindre(surbrillance: ReadonlySet<IdPiece>, trajets: readonly (readonly Point[])[]): void {
    this.surbrillance = surbrillance;
    this.trajetsFin = trajets;
    this.extinction = this.effetsActifs ? 0 : DUREE_EXTINCTION;
    this.coup = null;
    this.calques.alerter(false);
    this.redessinerFond();
    this.piecesSales = this.lumiereSale = true;
    this.demander();
  }

  /** Victoire : murs et portails s'effacent. En direct, une onde part du dernier éclat et allume au passage les repères du panneau. */
  feter(enDirect: boolean): void {
    this.presenceVisee = 0;
    if (enDirect && this.effetsActifs) this.onde = 0;
    else this.presence = 0;
    this.piecesSales = this.lumiereSale = true;
    this.demander();
  }

  pause(): void {
    this.enPause = true;
    cancelAnimationFrame(this.image);
    this.image = 0;
  }
  reprendre(): void {
    this.enPause = false;
    this.demander();
  }

  detruire(): void {
    this.pause();
    if (this.preparation) cancelIdleCallback(this.preparation);
    this.arreterTour();
    this.calques.detruire();
  }

  // ───────────── Interne ─────────────

  private arreterTour(): void {
    this.mode = "repos";
    this.tour = null;
    this.finTour = null;
    this.lecteur.volee = null;
  }

  private reindexer(): void {
    this.parId.clear();
    for (const v of this.vues) this.parId.set(v.id, v);
  }

  private toutRedessiner(): void {
    this.redessinerFond();
    this.piecesSales = this.lumiereSale = this.dessusSale = true;
    this.demander();
  }

  private redessinerFond(): void {
    dessinerFond(this.calques.pFond, this.geometrie, this.habillage, this.extinction < 0);
  }

  private demander(): void {
    if (this.image || this.enPause) return;
    this.avant = 0;
    this.image = requestAnimationFrame(this.boucle);
  }

  private readonly boucle = (ms: number): void => {
    this.image = 0;
    const dt = this.avant ? Math.min(0.05, (ms - this.avant) / 1000) : 1 / 60;
    this.avant = ms;
    const actif = this.avancer(dt);
    this.dessiner();
    if (actif && !this.enPause && !this.image) this.image = requestAnimationFrame(this.boucle);
  };

  /** Fait progresser toutes les animations ; true s'il faut une image de plus. */
  private avancer(dt: number): boolean {
    let actif = false;
    if (this.mode === "volee") {
      this.avancerVolee(dt);
      actif = true;
    } else if (this.mode === "phase") {
      this.avancerPhase(dt * (this.rapide ? 4 : 1));
      actif = true;
    }
    if (this.allumage < 1) {
      this.allumage = Math.min(1, this.allumage + dt / DUREE_ALLUMAGE);
      for (const v of this.vues) v.intensite = amorcage(this.allumage * 1.5 - v.y * 0.045 - (v.id % 3) * 0.04);
      this.piecesSales = this.lumiereSale = true;
      actif = true;
    }
    if (this.extinction >= 0 && this.extinction < DUREE_EXTINCTION) {
      this.extinction = Math.min(DUREE_EXTINCTION, this.extinction + dt);
      const u = this.extinction / DUREE_EXTINCTION;
      for (const v of this.vues) if (!this.surbrillance.has(v.id)) v.intensite = 1 - amorcage(u * 1.6 - (v.id % 5) * 0.1);
      this.piecesSales = this.lumiereSale = true;
      actif = true;
    } else if (this.extinction >= 0) {
      for (const v of this.vues) if (!this.surbrillance.has(v.id)) v.intensite = 0;
    }
    if (this.presence > this.presenceVisee) {
      this.presence = Math.max(0, this.presence - dt / DUREE_EFFACEMENT);
      this.piecesSales = this.lumiereSale = true;
      actif = true;
    }
    if (this.lanceurT < 1) {
      this.lanceurT = Math.min(1, this.lanceurT + dt * (this.rapide ? 14 : 6));
      const u = this.lanceurT * this.lanceurT * (3 - 2 * this.lanceurT);
      this.lanceurX = this.lanceurDe + (this.lanceurVers - this.lanceurDe) * u;
      this.piecesSales = true;
      actif = true;
    }
    for (const v of this.vues) {
      if (v.eclair <= 0) continue;
      v.eclair = Math.max(0, v.eclair - dt * 2.6);
      this.piecesSales = true;
      actif = true;
    }
    if (this.effets.avancer(dt)) {
      this.dessusSale = true;
      actif = true;
    } else if (this.mode === "volee") this.dessusSale = true;
    if (this.onde >= 0) {
      this.onde += dt * 17;
      if (this.onde > 15) this.onde = -1;
      this.dessusSale = true;
      actif = true;
    }
    return this.calques.avancer(dt) || actif;
  }

  private avancerVolee(dt: number): void {
    const volee = this.lecteur.volee!;
    const gagne = this.tour!.apres.issue.etat === "gagnee";
    // Dernier souffle au ralenti : la casse qui gagne se savoure un quart de seconde.
    const ralenti = gagne && !this.rapide && this.effetsActifs && volee.duree - this.lecteur.t < 1.3 ? 0.4 : 1;
    const fini = this.lecteur.avancer(dt * VITESSE * facteur(this.lecteur.t, this.rapide) * ralenti, this.surEvenement);
    const nombre = this.lecteur.nombre;
    const restantes = Math.max(0, nombre - 1 - Math.floor(this.lecteur.t / ESPACEMENT));
    if (restantes !== this.restantes) {
      this.restantes = restantes;
      this.piecesSales = true;
    }
    if (restantes === 0 && this.premiereAuSol !== null && this.lanceurVers !== this.premiereAuSol) this.glisser(this.premiereAuSol);
    if (fini) this.finirVolee();
  }

  private glisser(x: number): void {
    this.lanceurDe = this.lanceurX;
    this.lanceurVers = x;
    this.lanceurT = 0;
  }

  private finirVolee(): void {
    this.vues = this.vues.filter((v) => !v.cassee);
    this.reindexer();
    const phase = this.tour!.phase;
    this.restantes = this.tour!.apres.billes;
    this.piecesSales = this.dessusSale = this.lumiereSale = true;
    this.etapes = phase ? etapesDe(phase) : [];
    if (phase && this.etapes.length > 0) {
      this.mode = "phase";
      this.etapeT = 0;
      this.commencerEtape(this.etapes[0]!);
    } else this.conclure();
  }

  private avancerPhase(dt: number): void {
    const etape = this.etapes[0]!;
    this.etapeT = Math.min(1, this.etapeT + dt / etape.duree);
    interpoler(etape, this.parId, this.etapeT);
    this.piecesSales = this.lumiereSale = true;
    if (this.etapeT < 1) return;
    this.etapes = this.etapes.slice(1);
    this.etapeT = 0;
    if (this.etapes.length > 0) this.commencerEtape(this.etapes[0]!);
    else this.conclure();
  }

  private commencerEtape(etape: Etape): void {
    if (etape.type === "descente") {
      for (const id of etape.descente.effacees) this.parId.delete(id);
      this.vues = this.vues.filter((v) => this.parId.has(v.id));
      this.vues.push(...this.suivantes);
      this.suivantes = [];
      this.reindexer();
      etape.preparer(this.vues);
    }
    if (etape.type === "soins" && this.effetsActifs) {
      for (const soin of etape.soins) {
        const vue = this.parId.get(soin.piece);
        if (vue) vue.eclair = 0.8;
      }
    }
    this.ecouteur.etape?.(etape.type);
  }

  private conclure(): void {
    const fin = this.finTour;
    this.mode = "repos";
    this.finTour = null;
    this.tour = null;
    fin?.();
  }

  private appliquer(e: Evenement): void {
    if (e.type === "contact") {
      const vue = e.piece === null ? undefined : this.parId.get(e.piece);
      if (vue && e.cible === "brique") {
        vue.pv = e.pv;
        // Un tube frappé sans arrêt reste chaud au lieu de clignoter : jamais plus de trois éclairs par seconde.
        vue.eclair = vue.eclair <= 0 ? 0.8 : Math.max(vue.eclair, 0.42);
        this.piecesSales = true;
        if (e.pv === 0) {
          vue.cassee = true;
          this.lumiereSale = true;
          this.ondeX = vue.x + 0.5;
          this.ondeY = vue.y + 0.5;
          if (this.effetsActifs) {
            this.effets.casser(vue.forme, vue.x, vue.y, e.dx, e.dy, COULEUR_PIECE[vue.type]);
            this.calques.secouer();
          }
        }
      }
      if (this.effetsActifs && e.cible !== "bord") {
        const ton = e.cible === "mur" ? "#9AA6C8" : e.cible === "blindage" ? COULEUR_PIECE.blindee : COULEUR_PIECE[vue?.type ?? "simple"];
        this.effets.etincelle(e.x, e.y, e.dx, e.dy, ton);
      }
    } else if (e.type === "bonus") {
      const vue = this.parId.get(e.piece);
      if (vue) {
        vue.cassee = true;
        this.effets.gagner(vue.x, vue.y, COULEUR_PIECE.bonus, this.effetsActifs);
        this.piecesSales = this.lumiereSale = true;
      }
    } else if (e.type === "sol") {
      if (e.premiere) this.premiereAuSol = e.x;
      else if (this.premiereAuSol !== null) this.effets.retour(e.x, this.premiereAuSol);
      this.piecesSales = true;
    } else if (e.type === "victoire" && this.effetsActifs) {
      for (let b = 0; b < this.lecteur.nombre; b++) {
        const trajet = this.lecteur.volee!.trajets[b]!;
        const n = trajet.length;
        if (trajet[n - 1]! < SOL - 0.01) for (let k = 0; k < 3; k++) {
          const a = Math.random() * Math.PI * 2;
          this.effets.etincelle(trajet[n - 2]!, trajet[n - 1]!, Math.cos(a), Math.sin(a), this.habillage.accent);
        }
      }
    }
    this.ecouteur.evenement?.(e, this.lecteur.t);
  }

  private dessiner(): void {
    if (this.lumiereSale) this.dessinerLumiere();
    if (this.piecesSales) this.dessinerPieces();
    if (this.dessusSale) this.dessinerDessus();
    this.lumiereSale = this.piecesSales = this.dessusSale = false;
  }

  private dessinerLumiere(): void {
    dessinerLumiere(this.calques.pLumiere, this.vues.filter((v) => !v.cassee && v.type !== "mur").map((v) => ({
      x: v.x, y: v.y, couleur: COULEUR_PIECE[v.type], force: this.presence * v.intensite * (v.pvMax ? 0.45 + 0.55 * (v.pv / v.pvMax) : 0.6),
    })));
  }

  private dessinerPieces(): void {
    const g = this.geometrie;
    const ctx = this.calques.pPieces;
    ctx.clearRect(0, 0, g.largeur, g.hauteur);
    const eteint = this.extinction >= 0;
    const accent = eteint ? melanger(FOND, this.habillage.accent, 0.35) : this.habillage.accent;
    const finie = this.mode === "repos" && this.etat?.issue.etat !== "en-cours";
    if (this.avecInstrument && !(finie && !eteint)) {
      if (!eteint) dessinerRapporteur(ctx, g, this.lanceurX, accent, this.mode === "repos" ? this.dernierAngle : null);
      const enVol = this.mode === "volee";
      const charge = enVol ? this.restantes > 0 || this.premiereAuSol !== null : !eteint;
      dessinerLanceur(ctx, g, this.sprites, this.lanceurX, accent, this.visee?.angle ?? null, eteint ? 0 : this.restantes, charge);
      if (enVol && this.premiereAuSol !== null && this.restantes > 0) {
        const s = this.sprites;
        ctx.drawImage(s.bille(accent), versX(g, this.premiereAuSol) - s.cote / 2, versY(g, SOL) - s.cote / 2, s.cote, s.cote);
      }
    }
    if (eteint) dessinerTrajets(ctx, g, this.trajetsFin);
    else if (this.suivantes.length > 0) {
      ctx.globalAlpha = 0.55;
      for (const v of this.suivantes) dessinerPiece(ctx, this.sprites, v, versX(g, v.x), versY(g, v.y), "complet");
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = this.presence;
    if (this.presence > 0) for (const v of this.vues) if (!v.cassee) dessinerPiece(ctx, this.sprites, v, versX(g, v.x), versY(g, v.y), "complet");
    ctx.globalAlpha = 1;
    if (this.mode === "repos" && this.coup && !eteint && this.allumage >= 1) dessinerCoup(ctx, g, this.coup, this.parId);
    for (const id of this.surbrillance) {
      const vue = this.parId.get(id);
      if (vue) encadrer(ctx, g, vue, DANGER);
    }
  }

  private dessinerDessus(): void {
    const g = this.geometrie;
    const ctx = this.calques.pDessus;
    const accent = this.habillage.accent;
    ctx.clearRect(0, 0, g.largeur, g.hauteur);
    const visee = this.visee;
    if (visee && this.etat) {
      if (visee.apercu) dessinerApercu(ctx, g, this.sprites, visee.apercu, accent, this.parId);
      else dessinerDirection(ctx, g, this.etat.tirX, visee.angle);
      if (this.avecInstrument) dessinerAiguille(ctx, g, this.etat.tirX, accent, visee.angle);
      if (visee.apercu) dessinerLoupe(ctx, g, visee.apercu, visee.doigt, accent, this.parId, [this.calques.fond, this.calques.pieces, this.calques.dessus]);
    }
    if (this.mode === "volee") {
      dessinerBilles(ctx, g, this.lecteur, this.sprites, accent, this.effetsActifs ? facteur(this.lecteur.t, this.rapide) : 0);
      if (this.avecInstrument) dessinerVitesse(ctx, g, this.lanceurX, accent, facteur(this.lecteur.t, this.rapide));
    }
    this.effets.dessiner(ctx, g, this.sprites, accent);
    if (this.onde >= 0) dessinerOnde(ctx, g, accent, this.ondeX, this.ondeY, this.onde);
  }
}

/** Amorçage d'un tube : un éclat, un creux, puis la pleine lumière. Une seule hésitation, donc jamais de clignotement. */
function amorcage(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < 0.25) return u * 2.6;
  if (u < 0.45) return 0.65 - (u - 0.25) * 2.2;
  return 0.21 + ((u - 0.45) / 0.55) * 0.79;
}
