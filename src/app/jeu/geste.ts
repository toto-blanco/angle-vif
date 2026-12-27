/**
 * Un seul geste : poser, glisser, relâcher. Le même appui accélère si une volée est en cours.
 * Rien ne part par accident : il faut avoir glissé (ou maintenu l'appui), et un doigt qui roule au moment de se lever
 * ne change pas l'angle choisi.
 */
import type { IndiceAngle, Point } from "../../contrat.d.ts";

/** Pixels à parcourir avant que la visée s'arme. */
const SEUIL = 9;
/** Appui commencé pendant la phase des briques : il servait à accélérer, il faut un geste plus net pour viser. */
const SEUIL_ENCHAINE = 26;
/** Appui immobile qui vaut intention de viser. */
const MAINTIEN = 240;
/** Un angle tenu ce temps l'emporte sur le dernier sursaut du doigt. */
const TENUE = 110;
const SURSAUT = 70;
const ECART_SURSAUT = 5;

export interface EcouteurGeste {
  /** "viser" : au repos ; "enchainer" : phase des briques, la visée suivra ; "accelerer" : volée ; "rien" : inactif. */
  accueil(): "viser" | "enchainer" | "accelerer" | "rien";
  accelerer(actif: boolean): void;
  /** Angle désigné par ce point ; null = sous le sol, tir annulé. */
  viser(point: Point): IndiceAngle | null;
  /** Fin de geste. null : rien ne part. */
  relacher(angle: IndiceAngle | null): void;
}

export class Geste {
  private pointeur: number | null = null;
  private genre: "viser" | "enchainer" | "accelerer" = "viser";
  private origine: Point = { x: 0, y: 0 };
  private position: Point = { x: 0, y: 0 };
  private arme = false;
  private minuterie = 0;
  private angle: IndiceAngle | null = null;
  private angleDepuis = 0;
  private precedent: IndiceAngle | null = null;
  private precedentTenu = 0;
  private readonly zone: HTMLElement;
  private readonly ecouteur: EcouteurGeste;

  constructor(zone: HTMLElement, ecouteur: EcouteurGeste) {
    this.zone = zone;
    this.ecouteur = ecouteur;
    zone.addEventListener("pointerdown", (e) => this.poser(e));
    zone.addEventListener("pointermove", (e) => this.glisser(e));
    zone.addEventListener("pointerup", (e) => this.lever(e, true));
    zone.addEventListener("pointercancel", (e) => this.lever(e, false));
    zone.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private point(e: PointerEvent): Point {
    const cadre = this.zone.getBoundingClientRect();
    return { x: e.clientX - cadre.left, y: e.clientY - cadre.top };
  }

  private poser(e: PointerEvent): void {
    if (this.pointeur !== null || e.button > 0) return;
    const genre = this.ecouteur.accueil();
    if (genre === "rien") return;
    e.preventDefault();
    try { this.zone.setPointerCapture(e.pointerId); } catch { /* pointeur déjà levé */ }
    this.pointeur = e.pointerId;
    this.genre = genre;
    this.origine = this.position = this.point(e);
    this.arme = false;
    this.angle = this.precedent = null;
    if (genre !== "viser") this.ecouteur.accelerer(true);
    else this.minuterie = window.setTimeout(() => this.armer(), MAINTIEN);
  }

  private glisser(e: PointerEvent): void {
    if (e.pointerId !== this.pointeur) return;
    this.position = this.point(e);
    if (this.genre === "accelerer") return;
    if (this.genre === "enchainer") {
      if (this.ecouteur.accueil() !== "viser") { this.origine = this.position; return; }
      this.ecouteur.accelerer(false);
    }
    if (!this.arme) {
      const parcouru = Math.hypot(this.position.x - this.origine.x, this.position.y - this.origine.y);
      if (parcouru < (this.genre === "enchainer" ? SEUIL_ENCHAINE : SEUIL)) return;
      this.arme = true;
    }
    this.suivre();
  }

  private armer(): void {
    if (this.pointeur === null || this.arme) return;
    this.arme = true;
    this.suivre();
  }

  private suivre(): void {
    const maintenant = performance.now();
    const angle = this.ecouteur.viser(this.position);
    if (angle === this.angle) return;
    this.precedent = this.angle;
    this.precedentTenu = maintenant - this.angleDepuis;
    this.angle = angle;
    this.angleDepuis = maintenant;
  }

  private lever(e: PointerEvent, volontaire: boolean): void {
    if (e.pointerId !== this.pointeur) return;
    clearTimeout(this.minuterie);
    this.pointeur = null;
    this.ecouteur.accelerer(false);
    if (this.genre === "accelerer") return;
    let angle = this.arme && volontaire ? this.angle : null;
    if (angle !== null && this.precedent !== null && this.precedentTenu >= TENUE
      && performance.now() - this.angleDepuis < SURSAUT && Math.abs(angle - this.precedent) <= ECART_SURSAUT) {
      angle = this.precedent;
    }
    this.ecouteur.relacher(angle);
  }

  /** Oublie le doigt posé : fin de partie, pause, retour. */
  oublier(): void {
    clearTimeout(this.minuterie);
    if (this.pointeur === null) return;
    this.pointeur = null;
    this.ecouteur.accelerer(false);
    this.ecouteur.relacher(null);
  }
}
