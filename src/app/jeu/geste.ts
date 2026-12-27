/**
 * Un seul geste : poser, glisser, relâcher. Le même appui accélère si une volée est en cours.
 * Rien ne part par accident : un appui immobile ne tire jamais, quelle que soit sa durée, et un doigt qui roule au moment
 * de se lever garde l'angle qu'il tenait.
 */
import type { IndiceAngle, Point } from "../../contrat.d.ts";

/** Pixels à parcourir avant que la visée s'arme. */
const SEUIL = 12;
/** Appui qui servait peut-être à accélérer (phase des briques, ou volée finie à l'instant) : il faut un glissement net. */
const SEUIL_ENCHAINE = 26;

// Roulis du doigt au lever, en millisecondes et en pixels.
/** Durée d'immobilité qui fait d'une position un choix. */
const REPOS = 100;
/** En dessous, le doigt est tenu pour immobile : une main ne l'est jamais tout à fait. */
const TREMBLEMENT = 1.6;
/** Le roulis ne dure pas plus longtemps, et ne va pas plus loin ; au-delà, le mouvement est voulu. */
const ROULIS_DUREE = 140;
const ROULIS_DISTANCE = 16;
const MEMOIRE = 600;

/** angle null : visée pas encore armée, ou doigt sous le sol. */
export interface Position extends Point { readonly t: number; readonly angle: IndiceAngle | null }

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Angle voulu par un doigt levé à l'instant « lever ». Positions du plus ancien au plus récent, chacune tenue jusqu'à la suivante.
 * Si le doigt était immobile juste avant un court et petit mouvement final, ce mouvement est un roulis : on rend l'angle tenu.
 * Dans tous les autres cas (geste rapide, ajustement lent), on rend l'angle affiché.
 */
export function angleVoulu(positions: readonly Position[], lever: number): IndiceAngle | null {
  const derniere = positions[positions.length - 1];
  if (!derniere || derniere.angle === null) return null;
  for (let i = positions.length - 1; i >= 0; i--) {
    const p = positions[i]!;
    const fin = positions[i + 1]?.t ?? lever;
    if (lever - fin > ROULIS_DUREE || distance(p, derniere) > ROULIS_DISTANCE) break;
    let debut = i;
    while (debut > 0 && distance(positions[debut - 1]!, p) <= TREMBLEMENT) debut--;
    if (fin - positions[debut]!.t >= REPOS) return p.angle;
  }
  return derniere.angle;
}

export interface EcouteurGeste {
  /** "viser" : au repos ; "enchainer" : la visée suivra ou l'appui arrive trop tard pour accélérer ; "accelerer" : volée ; "rien" : inactif. */
  accueil(): "viser" | "enchainer" | "accelerer" | "rien";
  /** Vrai dès qu'un tir est possible, même si l'appui a commencé en « enchainer ». */
  pret(): boolean;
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
  private arme = false;
  private positions: Position[] = [];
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

  private noter(p: Point, t: number, angle: IndiceAngle | null): void {
    this.positions.push({ x: p.x, y: p.y, t, angle });
    while (this.positions.length > 2 && t - this.positions[1]!.t > MEMOIRE) this.positions.shift();
  }

  private poser(e: PointerEvent): void {
    if (this.pointeur !== null || e.button > 0) return;
    const genre = this.ecouteur.accueil();
    if (genre === "rien") return;
    e.preventDefault();
    try { this.zone.setPointerCapture(e.pointerId); } catch { /* pointeur déjà levé */ }
    this.pointeur = e.pointerId;
    this.genre = genre;
    this.origine = this.point(e);
    this.arme = false;
    this.positions = [];
    this.noter(this.origine, e.timeStamp, null);
    if (genre !== "viser") this.ecouteur.accelerer(true);
  }

  private glisser(e: PointerEvent): void {
    if (e.pointerId !== this.pointeur || this.genre === "accelerer") return;
    const p = this.point(e);
    if (this.genre === "enchainer") {
      if (!this.ecouteur.pret()) { this.origine = p; return; }
      this.ecouteur.accelerer(false);
    }
    if (!this.arme) this.arme = distance(p, this.origine) >= (this.genre === "enchainer" ? SEUIL_ENCHAINE : SEUIL);
    this.noter(p, e.timeStamp, this.arme ? this.ecouteur.viser(p) : null);
  }

  private lever(e: PointerEvent, volontaire: boolean): void {
    if (e.pointerId !== this.pointeur) return;
    this.pointeur = null;
    this.ecouteur.accelerer(false);
    if (this.genre === "accelerer") return;
    this.ecouteur.relacher(this.arme && volontaire ? angleVoulu(this.positions, e.timeStamp) : null);
  }

  /** Oublie le doigt posé : fin de partie, pause, retour. */
  oublier(): void {
    if (this.pointeur === null) return;
    this.pointeur = null;
    this.ecouteur.accelerer(false);
    this.ecouteur.relacher(null);
  }
}
