/**
 * Une scène = quatre calques et une boucle qui ne tourne que si quelque chose bouge.
 * Sert au jeu comme aux fiches de pièces. Ne connaît ni la sauvegarde ni les sons : elle signale les événements.
 */
import { BILLES_INFINI, COLONNES, ESPACEMENT, RANGEE_LIGNE, SOL, VITESSE } from "../../constantes.ts";
import type { Apercu, EtatPartie, Evenement, IdPiece, IndiceAngle, PhaseBriques, Point, ResultatTour } from "../../contrat.d.ts";
import { COULEUR_PIECE, DANGER, FOND, melanger, transparent } from "../couleurs.ts";
import { facteur, LecteurVolee } from "./billes.ts";
import { dessinerCoup, encadrer } from "./coup.ts";
import { Effets } from "./effets.ts";
import { BORD_LUMIERE, dessinerFond, dessinerLumiere, dessinerOnde, HAUTEUR_LUMIERE, LARGEUR_LUMIERE } from "./fond.ts";
import type { Habillage } from "./fond.ts";
import { calculerGeometrie, versX, versY } from "./geometrie.ts";
import type { Geometrie } from "./geometrie.ts";
import { dessinerAiguille, dessinerLanceur, dessinerRapporteur, dessinerVitesse, largeurBille } from "./lanceur.ts";
import { contexte } from "./neon.ts";
import type { Pinceau } from "./neon.ts";
import { etapesDe, interpoler } from "./phase.ts";
import type { Etape } from "./phase.ts";
import { dessinerPiece, vueDe } from "./pieces.ts";
import type { PieceVue } from "./pieces.ts";
import { Sprites } from "./sprites.ts";
import { dessinerApercu, dessinerLoupe } from "./visee.ts";

export interface EcouteurScene {
  evenement?(e: Evenement, t: number): void;
  etape?(e: Etape["type"]): void;
  /** Billes encore à lancer, à chaque départ. */
  depart?(restantes: number): void;
}

interface Visee { readonly angle: IndiceAngle; readonly apercu: Apercu; readonly doigt: Point }

const DUREE_ALLUMAGE = 0.42;
const DUREE_EXTINCTION = 0.6;

export class Scene {
  geometrie: Geometrie = calculerGeometrie(360, 640, false);
  /** Doigt posé : tout va quatre fois plus vite. */
  rapide = false;
  effetsActifs = true;
  private readonly calques: HTMLElement;
  private readonly fond: HTMLCanvasElement;
  private readonly lumiere: HTMLCanvasElement;
  private readonly pieces: HTMLCanvasElement;
  private readonly dessus: HTMLCanvasElement;
  private readonly alerte: HTMLElement;
  private readonly pFond: Pinceau;
  private readonly pLumiere: Pinceau;
  private readonly pPieces: Pinceau;
  private readonly pDessus: Pinceau;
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
  private surbrillance: ReadonlySet<IdPiece> = new Set();
  private trajetsFin: readonly (readonly Point[])[] = [];
  private secousse = 0;
  /** Rayon de l'onde de victoire, en cases ; négatif : aucune. */
  private onde = -1;
  private ondeX = 3.5;
  private ondeY = 5;

  private image = 0;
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
    this.calques = document.createElement("div");
    this.calques.className = "calques";
    [this.fond, this.lumiere, this.pieces, this.dessus] = [0, 1, 2, 3].map(() => {
      const toile = document.createElement("canvas");
      this.calques.append(toile);
      return toile;
    }) as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
    this.alerte = document.createElement("div");
    this.alerte.className = "alerte-ligne";
    this.lumiere.after(this.alerte);
    conteneur.prepend(this.calques);
    this.lumiere.width = LARGEUR_LUMIERE;
    this.lumiere.height = HAUTEUR_LUMIERE;
    this.pFond = contexte(this.fond);
    this.pLumiere = contexte(this.lumiere);
    this.pPieces = contexte(this.pieces);
    this.pDessus = contexte(this.dessus);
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
    const moyenne = Math.min(ratio, 2);
    for (const [toile, d] of [[this.fond, moyenne], [this.pieces, fine], [this.dessus, moyenne]] as const) {
      toile.width = Math.round(g.largeur * d);
      toile.height = Math.round(g.hauteur * d);
      contexte(toile).setTransform(toile.width / g.largeur, 0, 0, toile.height / g.hauteur, 0, 0);
    }
    if (this.sprites.cellule !== g.cellule || this.sprites.densite !== fine) this.sprites = new Sprites(g.cellule, fine);
    const c = g.cellule;
    // La lumière tombe un peu sous les tubes : ils sont montés devant le panneau, pas dessus.
    Object.assign(this.lumiere.style, {
      left: `${g.gauche - BORD_LUMIERE * c}px`, top: `${g.haut - (1 + BORD_LUMIERE) * c + c * 0.16}px`,
      width: `${(COLONNES + 2 * BORD_LUMIERE) * c}px`, height: `${(HAUTEUR_LUMIERE / LARGEUR_LUMIERE) * (COLONNES + 2 * BORD_LUMIERE) * c}px`,
    });
    Object.assign(this.alerte.style, {
      left: `${g.gauche}px`, top: `${versY(g, RANGEE_LIGNE)}px`, width: `${COLONNES * c}px`, height: `${g.sol - versY(g, RANGEE_LIGNE)}px`,
    });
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
    this.surbrillance = new Set();
    this.trajetsFin = [];
    this.onde = -1;
    this.allumage = options.allumer && this.effetsActifs ? 0 : 1;
    if (options.allumer) {
      this.effets.vider();
      this.sprites.alleger();
    }
    this.alerte.classList.toggle("active", etat.issue.etat === "en-cours" && (coup?.surLigne.length ?? 0) > 0);
    this.toutRedessiner();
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
    this.alerte.classList.remove("active");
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
    this.alerte.classList.remove("active");
    this.redessinerFond();
    this.piecesSales = this.lumiereSale = true;
    this.demander();
  }

  /** Victoire : une onde part du dernier éclat et allume au passage les repères du panneau. */
  feter(): void {
    if (!this.effetsActifs) return;
    this.onde = 0;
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
    this.arreterTour();
    this.calques.remove();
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
    dessinerFond(this.pFond, this.geometrie, this.habillage, this.extinction < 0);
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
    this.secouer(dt);
    return actif || this.secousse > 0;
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
      this.ecouteur.depart?.(restantes);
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
            if (this.secousse <= 0) this.secousse = 1;
          }
        }
      }
      if (this.effetsActifs && e.cible !== "bord") {
        const ton = e.cible === "mur" ? "#9AA6C8" : e.cible === "blindage" ? COULEUR_PIECE.blindee : COULEUR_PIECE[vue?.type ?? "simple"];
        this.effets.etincelle(e.x, e.y, e.dx, e.dy, ton);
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

  private secouer(dt: number): void {
    if (this.secousse <= 0) return;
    this.secousse = Math.max(0, this.secousse - dt * 7);
    const f = this.secousse * this.secousse * 2.6;
    const phase = this.secousse * 24;
    this.calques.style.transform = this.secousse > 0 ? `translate(${(Math.sin(phase) * f).toFixed(2)}px,${(Math.cos(phase * 0.8) * f).toFixed(2)}px)` : "";
  }

  private dessiner(): void {
    if (this.lumiereSale) this.dessinerLumiere();
    if (this.piecesSales) this.dessinerPieces();
    if (this.dessusSale) this.dessinerDessus();
    this.lumiereSale = this.piecesSales = this.dessusSale = false;
  }

  private dessinerLumiere(): void {
    dessinerLumiere(this.pLumiere, this.vues.filter((v) => !v.cassee && v.type !== "mur").map((v) => ({
      x: v.x, y: v.y, couleur: COULEUR_PIECE[v.type], force: v.intensite * (v.pvMax ? 0.45 + 0.55 * (v.pv / v.pvMax) : 0.6),
    })));
  }

  private dessinerPieces(): void {
    const g = this.geometrie;
    const ctx = this.pPieces;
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
    if (eteint) this.dessinerTrajetsFin(ctx);
    else if (this.suivantes.length > 0) {
      ctx.globalAlpha = 0.55;
      for (const v of this.suivantes) dessinerPiece(ctx, this.sprites, v, versX(g, v.x), versY(g, v.y), "complet");
      ctx.globalAlpha = 1;
    }
    for (const v of this.vues) if (!v.cassee) dessinerPiece(ctx, this.sprites, v, versX(g, v.x), versY(g, v.y), "complet");
    if (this.mode === "repos" && this.coup && !eteint && this.allumage >= 1) dessinerCoup(ctx, g, this.coup, this.parId);
    for (const id of this.surbrillance) {
      const vue = this.parId.get(id);
      if (vue) encadrer(ctx, g, vue, DANGER);
    }
  }

  /** Chemin suivi par les briques qui ont atteint la ligne ; il passe sous les pièces. */
  private dessinerTrajetsFin(ctx: Pinceau): void {
    const g = this.geometrie;
    for (const trajet of this.trajetsFin) {
      ctx.beginPath();
      trajet.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, versX(g, p.x + 0.5), versY(g, p.y + 0.5)));
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = transparent(DANGER, 0.9);
      ctx.stroke();
      ctx.setLineDash([]);
      const depart = trajet[0];
      if (depart) {
        ctx.beginPath();
        ctx.arc(versX(g, depart.x + 0.5), versY(g, depart.y + 0.5), 5, 0, Math.PI * 2);
        ctx.fillStyle = DANGER;
        ctx.fill();
      }
    }
  }

  private dessinerDessus(): void {
    const g = this.geometrie;
    const ctx = this.pDessus;
    const accent = this.habillage.accent;
    ctx.clearRect(0, 0, g.largeur, g.hauteur);
    const visee = this.visee;
    if (visee && this.etat) {
      dessinerApercu(ctx, g, this.sprites, visee.apercu, accent, this.parId);
      if (this.avecInstrument) dessinerAiguille(ctx, g, this.etat.tirX, accent, visee.angle);
      dessinerLoupe(ctx, g, visee.apercu, visee.doigt, accent, [this.fond, this.pieces, this.dessus]);
    }
    if (this.mode === "volee") {
      this.dessinerBilles(ctx, accent);
      if (this.avecInstrument) dessinerVitesse(ctx, g, this.lanceurX, accent, facteur(this.lecteur.t, this.rapide));
    }
    this.effets.dessiner(ctx, g, this.sprites, accent);
    if (this.onde >= 0) dessinerOnde(ctx, g, accent, this.ondeX, this.ondeY, this.onde);
  }

  private dessinerBilles(ctx: Pinceau, accent: string): void {
    const g = this.geometrie;
    const lecteur = this.lecteur;
    const n = Math.min(lecteur.nombre, BILLES_INFINI + 44);
    if (this.effetsActifs) {
      const vitesse = facteur(lecteur.t, this.rapide);
      const longueur = 0.8 + 0.4 * vitesse;
      ctx.globalCompositeOperation = "lighter";
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = accent;
      for (let passe = 0; passe < 5; passe++) {
        ctx.beginPath();
        for (let b = 0; b < n; b++) if (lecteur.lire(b)) lecteur.tracerTrainee(ctx, g, b, longueur * PASSES_LONGUEUR[passe]!);
        ctx.globalAlpha = PASSES_ALPHA[passe]!;
        ctx.lineWidth = largeurBille(g) * PASSES_LARGEUR[passe]!;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    const image = this.sprites.bille(accent);
    const cote = this.sprites.cote;
    for (let b = 0; b < n; b++) {
      if (lecteur.lire(b)) ctx.drawImage(image, g.gauche + lecteur.x * g.cellule - cote / 2, g.haut + lecteur.y * g.cellule - cote / 2, cote, cote);
    }
  }
}

/** Cinq passes superposées : la traînée s'affine et pâlit sans marche visible. */
const PASSES_LONGUEUR: readonly number[] = [1, 0.8, 0.6, 0.42, 0.24];
const PASSES_ALPHA: readonly number[] = [0.07, 0.08, 0.1, 0.13, 0.18];
const PASSES_LARGEUR: readonly number[] = [0.24, 0.38, 0.52, 0.66, 0.8];

/** Amorçage d'un tube : un éclat, un creux, puis la pleine lumière. Une seule hésitation, donc jamais de clignotement. */
function amorcage(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < 0.25) return u * 2.6;
  if (u < 0.45) return 0.65 - (u - 0.25) * 2.2;
  return 0.21 + ((u - 0.45) / 0.55) * 0.79;
}
