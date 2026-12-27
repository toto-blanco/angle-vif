/** Outils communs aux tests et aux captures de l'interface : page d'essai, sauvegardes toutes prêtes, gestes du doigt. */
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import type { Cran, IdTableau, IndiceAngle, Mode, Monde, ResultatTableau, Sauvegarde } from "../../src/contrat.d.ts";
import { contenu, moteur } from "../../src/app/branchement.ts";
import { sauvegardeNeuve } from "../../src/app/partie/sauvegarde.ts";
import { estSansFin, ouvrirSansFin, ouvrirTableau } from "../../src/app/partie/session.ts";
import { calculerGeometrie, versX, versY } from "../../src/app/rendu/geometrie.ts";
import { enRadians } from "../../src/app/rendu/lanceur.ts";

export { contenu, moteur };
export const RACINE = fileURLToPath(new URL("../..", import.meta.url));
/** Construite une fois par processus, dans un dossier à part : deux fichiers de tests peuvent tourner ensemble. */
export const PAGE = construirePage();
function construirePage(): string {
  const dossier = mkdtempSync(`${tmpdir()}/angle-vif-`);
  execFileSync("node", ["outils/construire.mjs", "--essai", `--vers=${dossier}`], { cwd: RACINE });
  return `file://${dossier}/index.html`;
}
export const FAIRPHONE = { width: 411, height: 860 } as const;
export const PETIT = { width: 360, height: 640 } as const;
export const GRAND = { width: 430, height: 930 } as const;

// Playwright est installé hors du projet, sans types : ceux dont on se sert sont décrits ici.
export interface Souris { move(x: number, y: number, o?: { steps?: number }): Promise<void>; down(): Promise<void>; up(): Promise<void>; click(x: number, y: number): Promise<void> }
export interface Page {
  goto(url: string): Promise<unknown>;
  reload(): Promise<unknown>;
  close(): Promise<void>;
  bringToFront(): Promise<void>;
  waitForTimeout(ms: number): Promise<void>;
  waitForSelector(s: string, o?: { state?: "attached" | "visible" | "hidden" | "detached"; timeout?: number }): Promise<unknown>;
  waitForFunction(f: string | (() => unknown), a?: unknown, o?: { timeout?: number }): Promise<unknown>;
  evaluate<T>(f: string | (() => T)): Promise<T>;
  evaluate<T, A>(f: (a: A) => T, a: A): Promise<T>;
  screenshot(o: { path: string }): Promise<unknown>;
  click(s: string, o?: { timeout?: number }): Promise<void>;
  textContent(s: string): Promise<string | null>;
  isVisible(s: string): Promise<boolean>;
  $$eval<T>(s: string, f: (e: Element[]) => T): Promise<T>;
  on(e: "pageerror", f: (e: Error) => void): void;
  on(e: "console", f: (m: { type(): string; text(): string }) => void): void;
  on(e: "request", f: (r: { url(): string }) => void): void;
  setViewportSize(t: { width: number; height: number }): Promise<void>;
  context(): Contexte;
  readonly mouse: Souris;
}
interface Cdp { send(commande: string, parametres: object): Promise<unknown> }
export interface Contexte {
  newPage(): Promise<Page>;
  close(): Promise<void>;
  addInitScript<A>(f: (a: A) => void, a: A): Promise<void>;
  setOffline(o: boolean): Promise<void>;
  newCDPSession(page: Page): Promise<Cdp>;
}
export interface Navigateur { newContext(o: object): Promise<Contexte>; close(): Promise<void>; version(): string }

export async function ouvrirNavigateur(): Promise<Navigateur> {
  const chemin = "/opt/npm-tools/node_modules/playwright/index.mjs";
  const { chromium } = (await import(chemin)) as { chromium: { launch(): Promise<Navigateur> } };
  return chromium.launch();
}

export interface Ouverture { readonly taille?: { width: number; height: number }; readonly sauvegarde?: Sauvegarde | null; readonly densite?: number }

/** Contexte isolé ; la sauvegarde n'est posée que si rien n'existe encore, pour pouvoir recharger la page. */
export async function ouvrirContexte(n: Navigateur, o: Ouverture = {}): Promise<Contexte> {
  const c = await n.newContext({ viewport: o.taille ?? FAIRPHONE, deviceScaleFactor: o.densite ?? 1, hasTouch: true, isMobile: true, locale: "fr-FR" });
  if (o.sauvegarde) {
    await c.addInitScript((texte: string) => {
      if (localStorage.getItem("sauvegarde") === null) localStorage.setItem("sauvegarde", texte);
    }, JSON.stringify(o.sauvegarde));
  }
  return c;
}

export async function ouvrirPage(c: Contexte): Promise<Page> {
  const page = await c.newPage();
  page.on("pageerror", (e) => { throw e; });
  await page.goto(PAGE);
  await page.waitForFunction("window.surRetour !== undefined");
  return page;
}

/**
 * Un téléphone dont la mémoire survit à l'application : le pont Android est simulé, et chaque écriture est aussitôt recopiée
 * hors du navigateur. (localStorage ne convient pas ici : Chromium l'écrit en différé et le perd si la page est tuée.)
 */
export class Telephone {
  private memoire: string | null;
  private readonly navigateur: Navigateur;
  private contexte: Contexte | null = null;

  constructor(navigateur: Navigateur, sauvegarde: Sauvegarde) {
    this.navigateur = navigateur;
    this.memoire = JSON.stringify(sauvegarde);
  }

  async allumer(): Promise<Page> {
    this.contexte = await ouvrirContexte(this.navigateur);
    await this.contexte.addInitScript((texte: string | null) => {
      const donnees = new Map<string, string>(texte === null ? [] : [["sauvegarde", texte]]);
      window.Android = {
        lire: (cle) => donnees.get(cle) ?? null, vibrer: () => undefined,
        ecrire: (cle, valeur) => {
          donnees.set(cle, valeur);
          localStorage.setItem(cle, valeur); // pour lireSauvegardeDe
          console.debug(`${cle}=${valeur}`);
        },
      };
      if (texte !== null) localStorage.setItem("sauvegarde", texte);
    }, this.memoire);
    const page = await this.contexte.newPage();
    page.on("pageerror", (e) => { throw e; });
    page.on("console", (m) => { if (m.text().startsWith("sauvegarde={")) this.memoire = m.text().slice("sauvegarde=".length); });
    await page.goto(PAGE);
    await page.waitForFunction("window.surRetour !== undefined");
    return page;
  }

  /** Aucun préavis : ni surPause, ni fin d'animation. */
  async tuer(): Promise<void> {
    await this.contexte?.close();
    this.contexte = null;
  }
}

export const lireSauvegardeDe = (page: Page): Promise<Sauvegarde> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("sauvegarde")!) as Sauvegarde);

// ───────────── Sauvegardes de départ ─────────────

const resultat = (premierEssai: ResultatTableau["premierEssai"], gagne: boolean): ResultatTableau =>
  ({ premierEssai, gagne, essais: premierEssai === "reussi" ? 1 : 2, anglesPremierEssai: [160] });

/** Tous les mondes jusqu'à « monde » ouverts, avec une histoire plausible ; toutes les fiches déjà vues. */
export function avancee(monde: Monde, cran: Cran = 0): Sauvegarde {
  const resultats: Partial<Record<IdTableau, ResultatTableau>> = {};
  const premiersEssais: IdTableau[] = [];
  const poser = (id: IdTableau, i: number): void => {
    resultats[id] = i % 3 === 1 ? resultat("rate", i % 2 === 0) : resultat("reussi", true);
    premiersEssais.push(id);
  };
  let i = 0;
  for (let c = 0; c <= cran; c++) {
    for (let m = 1; m <= (c < cran ? 6 : monde); m++) {
      for (let k = 1; k <= 10; k++) if (c < cran || m < monde ? k % 4 !== 2 || k === 10 : k < 4) poser(`c${c as Cran}.${m as Monde}.${k}`, i++);
      if (c < cran || m < monde) resultats[`c${c as Cran}.${m as Monde}.10`] = resultat("reussi", true);
    }
  }
  return {
    ...sauvegardeNeuve(contenu.signature), resultats, premiersEssais,
    nouveautesVues: ["triangle", "mur", "portail", "blindee", "soigneuse", "marcheuse"],
    infini: { record: 23, parties: 7 },
  };
}

export function avecTableau(s: Sauvegarde, id: IdTableau): Sauvegarde {
  return ouvrirTableau(s, moteur, contenu, id);
}
export function avecInfini(s: Sauvegarde, graine = 12345): Sauvegarde {
  return ouvrirSansFin(s, moteur, "infini", graine, true);
}

// ───────────── Gestes ─────────────

/** Point de l'écran à viser pour obtenir exactement cet angle. */
export function cible(taille: { width: number; height: number }, mode: Mode, tirX: number, angle: IndiceAngle): { x: number; y: number } {
  const g = calculerGeometrie(taille.width, taille.height, estSansFin(mode));
  const a = enRadians(angle);
  // Assez loin du lanceur pour être précis, sans sortir de l'écran.
  const portee = Math.min(6.5, Math.cos(a) > 0.02 ? (6.9 - tirX) / Math.cos(a) : Infinity, Math.cos(a) < -0.02 ? (0.1 - tirX) / Math.cos(a) : Infinity);
  return { x: versX(g, tirX + Math.cos(a) * portee), y: versY(g, 10 - Math.sin(a) * portee) };
}

export async function viser(page: Page, taille: { width: number; height: number }, mode: Mode, tirX: number, angle: IndiceAngle): Promise<void> {
  const p = cible(taille, mode, tirX, angle);
  const sens = p.x > taille.width / 2 ? -1 : 1; // on arrive du centre : le départ reste dans l'écran
  await page.mouse.move(p.x + 24 * sens, p.y - 24);
  await page.mouse.down();
  await page.mouse.move(p.x + 8 * sens, p.y - 8, { steps: 3 });
  await page.mouse.move(p.x, p.y, { steps: 2 });
}

/** Tire puis attend la fin du tour, doigt posé pour aller plus vite. */
export async function tirer(page: Page, taille: { width: number; height: number }, mode: Mode, angle: IndiceAngle): Promise<void> {
  const avant = await lireSauvegardeDe(page);
  await viser(page, taille, mode, avant.parties[mode]!.etat.tirX, angle);
  await page.mouse.up();
}

/** Un vrai doigt : contrairement à la souris, le lever peut « cliquer » un élément apparu entre-temps sous lui. */
export class Doigt {
  private readonly cdp: Cdp;
  private constructor(cdp: Cdp) { this.cdp = cdp; }
  static async sur(page: Page): Promise<Doigt> {
    return new Doigt(await page.context().newCDPSession(page));
  }
  private envoyer(type: string, points: readonly { x: number; y: number }[]): Promise<unknown> {
    return this.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p) => ({ ...p, id: 7 })) });
  }
  async poser(x: number, y: number): Promise<void> { await this.envoyer("touchStart", [{ x, y }]); }
  async glisser(x: number, y: number): Promise<void> { await this.envoyer("touchMove", [{ x, y }]); }
  async lever(): Promise<void> { await this.envoyer("touchEnd", []); }
  async toucher(x: number, y: number): Promise<void> { await this.poser(x, y); await this.lever(); }
}

export async function centre(page: Page, selecteur: string): Promise<{ x: number; y: number }> {
  return page.evaluate((s) => {
    const r = document.querySelector(s)!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selecteur);
}

/** Doigt posé jusqu'à la fin du tour. */
export async function finirTour(page: Page): Promise<void> {
  await page.mouse.move(200, 260);
  await page.mouse.down();
  await page.waitForFunction("document.getElementById('jeu').dataset.etat !== 'tour'", undefined, { timeout: 60_000 });
  await page.mouse.up();
}
