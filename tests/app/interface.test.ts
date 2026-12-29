/** L'application construite, dans Chromium, pilotée comme par un joueur : critères d'acceptation des specs. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { EtatPartie, IdTableau, Mode, Sauvegarde } from "../../src/contrat.d.ts";
import { estSansFin, lacher } from "../../src/app/partie/session.ts";
import { calculerGeometrie, versX, versY } from "../../src/app/rendu/geometrie.ts";
import { enRadians } from "../../src/app/rendu/lanceur.ts";
import { texteCause, texteCompteurs } from "../../src/app/textes.ts";
import {
  avancee, avecInfini, avecTableau, cible, contenu, Doigt, FAIRPHONE, finirTour, GRAND, lireSauvegardeDe, moteur, ouvrirContexte, ouvrirNavigateur, ouvrirPage, PAGE, PETIT, Telephone, tirer, viser,
} from "./aides.ts";
import type { Navigateur, Page } from "./aides.ts";

let navigateur: Navigateur;
before(async () => {
  navigateur = await ouvrirNavigateur();
});
after(async () => { await navigateur?.close(); });

const bouton = (texte: string): string => `button:has-text("${texte}")`;
const etat = (page: Page): Promise<string | null> => page.evaluate(() => document.getElementById("jeu")!.dataset["etat"] ?? null);
const PRET = "document.getElementById('jeu').dataset.etat === 'repos'";

async function avec(o: Parameters<typeof ouvrirContexte>[1], suite: (page: Page) => Promise<void>): Promise<void> {
  const c = await ouvrirContexte(navigateur, o);
  try {
    await suite(await ouvrirPage(c));
  } finally {
    await c.close();
  }
}

/** Angle qui touche le moins : sert à perdre en gardant des briques. */
function angleFaible(e: EtatPartie): number {
  let [choix, note] = [160, Infinity];
  for (let a = 0; a <= 320; a += 20) {
    const n = moteur.jouerTour(e, a).apres.compteurs.degats;
    if (n < note) [choix, note] = [a, n];
  }
  return choix;
}
/** Joue mal jusqu'au bout et rend l'état final, calculé par le moteur sous Node. */
async function perdre(page: Page, mode: Mode): Promise<EtatPartie> {
  for (;;) {
    const e = (await lireSauvegardeDe(page)).parties[mode]!.etat;
    const angle = angleFaible(e);
    await tirer(page, FAIRPHONE, mode, angle);
    await finirTour(page);
    const { apres } = moteur.jouerTour(e, angle);
    if (apres.issue.etat !== "en-cours") return apres;
  }
}

test("premier lancement : droit au tableau 1-1, avec la consigne", () => avec({}, async (page) => {
  assert.equal(await page.textContent(".consigne"), "Glisse, vise, relâche");
  assert.equal((await lireSauvegardeDe(page)).parties.campagne!.etat.tableau, "c0.1.1");
}));

test("un toucher bref ne tire pas ; ramener le doigt sous le sol annule ; relâcher tire l'angle montré", () =>
  avec({ sauvegarde: avecTableau(avancee(1), "c0.1.6") }, async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    const joues = async (): Promise<number> => (await lireSauvegardeDe(page)).parties.campagne!.etat.tirsJoues;
    await page.mouse.click(120, 300);
    await page.waitForTimeout(80);
    assert.equal(await joues(), 0, "toucher bref");
    await viser(page, FAIRPHONE, "campagne", 3.5, 200);
    await page.mouse.move(200, 820, { steps: 4 });
    assert.equal(await page.textContent(".consigne"), "Relâche\u202F: rien ne part");
    await page.mouse.up();
    await page.waitForTimeout(80);
    assert.equal(await joues(), 0, "annulation");
    await viser(page, FAIRPHONE, "campagne", 3.5, 201);
    await page.mouse.up();
    assert.equal(await joues(), 1);
    assert.deepEqual((await lireSauvegardeDe(page)).parties.campagne!.angles, [201]);
  }));

test("le sursaut du doigt au moment de se lever ne change pas l'angle", () =>
  avec({ sauvegarde: avecTableau(avancee(1), "c0.1.6") }, async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    await viser(page, FAIRPHONE, "campagne", 3.5, 201);
    await page.waitForTimeout(250);
    const p = cible(FAIRPHONE, "campagne", 3.5, 201);
    await page.mouse.move(p.x + 4, p.y + 2);
    await page.mouse.up();
    assert.deepEqual((await lireSauvegardeDe(page)).parties.campagne!.angles, [201]);
  }));

test("CA-11 : la défaite dit sa cause et ses compteurs, et Réessayer permet de viser en moins d'une seconde", () =>
  avec({ sauvegarde: avecTableau(avancee(5), "c0.5.6") }, async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    const fin = await perdre(page, "campagne");
    assert.equal(fin.issue.etat, "perdue");
    const cause = fin.issue.etat === "perdue" ? fin.issue.cause : assert.fail();
    assert.equal(cause.type, "tirs-epuises");
    // La cause du moteur est recomptée à la main depuis les pièces restantes.
    const briques = fin.pieces.flatMap((p) => ("pv" in p ? [p] : []));
    if (cause.type === "tirs-epuises") {
      assert.deepEqual([...cause.briques].sort((a, b) => a - b), briques.map((b) => b.id).sort((a, b) => a - b));
      assert.equal(cause.pvRestants, briques.reduce((n, b) => n + b.pv, 0));
    }
    assert.equal(await page.textContent(".cause"), texteCause(cause).join(" "));
    const compteurs = texteCompteurs(fin.compteurs);
    if (compteurs) assert.equal(await page.textContent(".compteurs"), compteurs);
    else assert.equal(await page.isVisible(".compteurs"), false);

    await page.waitForFunction("!document.querySelector('.fin').classList.contains('gardee')");
    const depart = Date.now();
    await page.click(bouton("Réessayer"));
    await viser(page, FAIRPHONE, "campagne", 3.5, 180);
    await page.mouse.up();
    const s = await lireSauvegardeDe(page);
    assert.ok(Date.now() - depart < 1000, `${Date.now() - depart} ms`);
    assert.equal(s.parties.campagne!.etat.tirsJoues, 1);
  }));

test("CA-12 : l'Épreuve se joue d'emblée ; gagnée, elle ouvre le monde suivant", () => {
  const { premiersEssais: _, ...reste } = avancee(1);
  const s: Sauvegarde = { ...reste, premiersEssais: [], resultats: {}, infini: { record: 0, parties: 1 } };
  return avec({ sauvegarde: s }, async (page) => {
    await page.click(bouton("Campagne"));
    assert.equal(await page.$$eval(".onglet.verrouille", (e) => e.length), 5);
    await page.click(".vignette.epreuve");
    await page.waitForFunction(PRET);
    for (const angle of contenu.tableau("c0.1.10").solution) {
      await tirer(page, FAIRPHONE, "campagne", angle);
      await finirTour(page);
    }
    await page.waitForSelector(".enseigne");
    assert.match((await page.textContent(".enseigne"))!, /Parois/);
    await page.waitForFunction("!document.querySelector('.fin').classList.contains('gardee')");
    await page.click(bouton("Suivant"));
    assert.equal((await lireSauvegardeDe(page)).parties.campagne!.etat.tableau, "c0.2.1");
  });
});

/** Un téléphone qu'on peut tuer et rallumer. */
async function surTelephone(s: Sauvegarde, suite: (t: Telephone) => Promise<void>): Promise<void> {
  const t = new Telephone(navigateur, s);
  try {
    await suite(t);
  } finally {
    await t.tuer();
  }
}

for (const [mode, entree] of [["campagne", "Continuer"], ["infini", "Infini"], ["avalanche", "Avalanche"], ["defi", "Défi du jour"]] as const) {
  test(`CA-13 : application tuée en pleine volée, mode ${mode} : le tir reste joué, la partie reprend`, () =>
    surTelephone(avecInfini(avecTableau(avancee(5), "c0.5.6")), async (telephone) => {
      const page = await telephone.allumer();
      await page.click(bouton(entree));
      if (mode === "defi") await page.click(bouton("Jouer le défi"));
      await page.waitForFunction(PRET);
      const attendu = lacher(await lireSauvegardeDe(page), moteur, mode, 230);
      await tirer(page, FAIRPHONE, mode, 230);
      await page.waitForTimeout(200);
      assert.equal(await etat(page), "tour", "la volée est en cours");
      await telephone.tuer();

      const suite = await telephone.allumer();
      await suite.click(bouton(entree));
      if (mode === "defi") await suite.click(bouton("Reprendre le défi"));
      const s = await lireSauvegardeDe(suite);
      assert.deepEqual(s.parties[mode], JSON.parse(JSON.stringify(attendu.sauvegarde.parties[mode])));
      const affiche = await suite.textContent(".tirs .nombre");
      assert.equal(affiche, String(mode === "infini" || mode === "avalanche" ? attendu.tour.apres.infini!.vague : attendu.tour.apres.tirsRestants));
      assert.equal(await etat(suite), "repos", "on peut viser aussitôt");
    }));
}

test("CA-13 : tuée pendant la volée qui perd, l'application rouvre sur l'écran de fin", () =>
  surTelephone(avecTableau(avancee(4), "c0.4.6"), async (telephone) => {
    const page = await telephone.allumer();
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    for (;;) {
      const e = (await lireSauvegardeDe(page)).parties.campagne!.etat;
      await tirer(page, FAIRPHONE, "campagne", angleFaible(e));
      if (e.tirsRestants === 1) break;
      await finirTour(page);
    }
    await page.waitForTimeout(100);
    await telephone.tuer();
    const suite = await telephone.allumer();
    await suite.click(bouton("Continuer"));
    assert.match((await suite.textContent(".cause"))!, /^Tirs épuisés/);
    await suite.waitForTimeout(50);
    await telephone.tuer();
    const ensuite = await telephone.allumer();
    await ensuite.click(bouton("Continuer"));
    assert.equal(await etat(ensuite), "repos", "une fin déjà vue ne revient pas : on réessaie");
    assert.equal((await lireSauvegardeDe(ensuite)).parties.campagne!.etat.tableau, "c0.4.6");
  }));

test("CA-14 : même défi toute la journée, second essai impossible, même après redémarrage", () =>
  surTelephone(avancee(4), async (telephone) => {
    let page = await telephone.allumer();
    await page.click(bouton("Défi du jour"));
    const tableau = (await lireSauvegardeDe(page)).defi.courant!.tableau;
    await page.waitForTimeout(50);
    await telephone.tuer();

    page = await telephone.allumer();
    await page.click(bouton("Défi du jour"));
    assert.equal((await lireSauvegardeDe(page)).defi.courant!.tableau, tableau);
    await page.click(bouton("Jouer le défi"));
    await page.waitForFunction(PRET);
    await perdre(page, "defi");
    assert.equal(await page.isVisible(bouton("Réessayer")), false);
    const fige = await lireSauvegardeDe(page);
    await telephone.tuer();

    page = await telephone.allumer();
    await page.click(bouton("Défi du jour"));
    assert.equal(await page.isVisible(bouton("Jouer le défi")), false);
    await page.click(bouton("Revoir le plateau"));
    assert.equal(await etat(page), "fin");
    await viser(page, FAIRPHONE, "defi", 3.5, 200);
    await page.mouse.up();
    const s = await lireSauvegardeDe(page);
    assert.deepEqual([s.parties.defi, s.defi], [fige.parties.defi, fige.defi]);
  }));

/** Parcourt tous les écrans et rend leurs textes, étiquettes d'accessibilité comprises. */
async function parcourir(page: Page, surEcran: (nom: string) => Promise<void>): Promise<void> {
  const retour = (): Promise<boolean> => page.evaluate(() => window.surRetour!());
  await surEcran("accueil");
  await page.click(bouton("Campagne"));
  for (let m = 1; m <= 6; m++) {
    await page.click(`.onglet:nth-child(${m})`);
    await surEcran(`campagne ${m}`);
  }
  await retour();
  for (const nom of ["Statistiques", "Réglages", "Défi du jour"]) {
    await page.click(bouton(nom));
    await surEcran(nom);
    await retour();
  }
  await page.click(bouton("Continuer"));
  await page.waitForFunction(PRET);
  await surEcran("jeu");
  await page.click('.entete [aria-label="Pause"]');
  await surEcran("pause");
  for (let i = 1; i <= 6; i++) {
    await page.click(`.pieces-connues button:nth-child(${i})`);
    await surEcran(`fiche ${i}`);
    await page.click(bouton("Compris"));
  }
  await page.click(bouton("Quitter"));
  await retour();
  for (const mode of ["Infini", "Avalanche"]) {
    await page.click(bouton(mode));
    await page.waitForFunction(PRET);
    await surEcran(mode);
    await page.click('.entete [aria-label="Pause"]');
    await page.click(bouton("Quitter"));
  }
}

test("CA-19 : aucun mot de combat dans l'interface", () => avec({ sauvegarde: avecTableau(avancee(6), "c0.6.6") }, async (page) => {
  const bannis = /ennemi|boss|monstre|attaqu|défens|combat|guerre|ripost|détrui|vaincu|(?<!\p{L})(tu(er|é)|mort|armes?(?!\p{L})|vies?(?!\p{L}))/iu;
  await parcourir(page, async (nom) => {
    const texte = await page.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")!)].join("\n"));
    assert.doesNotMatch(texte, bannis, nom);
  });
}));

for (const [nom, taille] of [["Fairphone 4", FAIRPHONE], ["360 × 640", PETIT], ["430 × 930", GRAND]] as const) {
  test(`mise en page : rien ne sort de l'écran en ${nom}`, () => avec({ taille, sauvegarde: avecTableau(avancee(6), "c0.6.6") }, async (page) => {
    await parcourir(page, async (ecran) => {
      const debords = await page.evaluate(() => [...document.querySelectorAll("button, h1, h2, p, .numero, .detail")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.left < -15 || r.right > innerWidth + 1 || (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline"));
      }).map((e) => `${e.className || e.tagName} « ${e.textContent} »`));
      assert.deepEqual(debords, [], ecran);
    });
  }));
}

test("CA-01 : aucune requête hors de la page, et tout marche hors ligne", async () => {
  const c = await ouvrirContexte(navigateur, { sauvegarde: avecTableau(avancee(2), "c0.2.6") });
  try {
    await c.setOffline(true);
    const page = await c.newPage();
    const requetes: string[] = [];
    page.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) requetes.push(r.url()); });
    await page.goto(PAGE);
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    await tirer(page, FAIRPHONE, "campagne", 100);
    await finirTour(page);
    assert.deepEqual(requetes, []);
  } finally {
    await c.close();
  }
});

test("retour du téléphone : ferme, revient, et ne quitte qu'à l'accueil", () => avec({ sauvegarde: avecTableau(avancee(2), "c0.2.6") }, async (page) => {
  const retour = (): Promise<boolean> => page.evaluate(() => window.surRetour!());
  assert.equal(await retour(), false);
  await page.click(bouton("Continuer"));
  await page.waitForFunction(PRET);
  assert.equal(await retour(), true);
  assert.equal(await page.isVisible(".feuille"), true, "le premier retour met en pause");
  await page.click(".pieces-connues button");
  assert.equal(await retour(), true);
  assert.equal(await page.isVisible(bouton("Reprendre")), true, "la fiche rend la pause");
  await page.click(bouton("Quitter"));
  assert.equal(await retour(), true);
  assert.equal(await retour(), false);
}));

test("mise en veille en pleine volée : pause, puis la volée reprend où elle en était", () => avec({ sauvegarde: avecTableau(avancee(2), "c0.2.6") }, async (page) => {
  await page.click(bouton("Continuer"));
  await page.waitForFunction(PRET);
  await tirer(page, FAIRPHONE, "campagne", 247);
  await page.waitForTimeout(250);
  await page.evaluate(() => window.surPause!());
  await page.waitForTimeout(200);
  assert.equal(await etat(page), "tour");
  await page.evaluate(() => window.surReprise!());
  await page.click(bouton("Reprendre"));
  await finirTour(page);
  assert.equal(await etat(page), "repos");
}));

test("au repos, aucune image n'est calculée", () => avec({ sauvegarde: avecTableau(avancee(6), "c0.6.6") }, async (page) => {
  await page.click(bouton("Continuer"));
  await page.waitForFunction(PRET);
  await page.waitForTimeout(1500);
  const images = await page.evaluate(async () => {
    const origine = window.requestAnimationFrame;
    let n = 0;
    window.requestAnimationFrame = (f) => { n++; return origine(f); };
    await new Promise((fin) => setTimeout(fin, 500));
    return n;
  });
  assert.equal(images, 0);
}));

test("CA-03, CA-08 : dans Chromium aussi, chaque solution gagne et rend la même empreinte", () => avec({ sauvegarde: avancee(2) }, async (page) => {
  assert.deepEqual(await page.evaluate(() => window.essai!.contenu.verifier()), { total: 360, echecs: [] });
}));

test("Réglages : quatre interrupteurs, puis le logo et les mentions, sans rien d'autre", () => avec({ sauvegarde: avancee(2) }, async (page) => {
  await page.click(bouton("Réglages"));
  const interrupteurs = await page.$$eval(".reglages .interrupteur", (e) => e.map((i) => [i.querySelector("span")!.firstChild!.textContent, i.getAttribute("aria-checked")]));
  assert.deepEqual(interrupteurs, [["Sons", "true"], ["Vibrations", "true"], ["Effets", "true"], ["Aide au lancer", "true"]]);
  assert.equal(await page.$$eval(".reglages button", (e) => e.length), 5, "Retour et les quatre interrupteurs");
  assert.deepEqual(await page.$$eval(".reglages > *", (e) => e.slice(-2).map((x) => x.className)), ["production", "mentions"]);
  assert.equal(await page.isVisible(".production .logo"), true);
  assert.match((await page.textContent(".mentions"))!, /^Angle vif.*moteur.*tableaux.*Hors ligne.*Saira/);
  assert.doesNotMatch((await page.textContent(".reglages"))!, /Contenu|Vérifi|Rejoue/);
}));

/** Ce que la visée dessine au-dessus du sol : pixels dans les rangées 1 à 9, puis direction et longueur (en cases) du dessin en rangée 10. */
async function dessinDeVisee(page: Page, mode: Mode, tirX: number): Promise<{ plateau: number; angle: number; longueur: number }> {
  const g = calculerGeometrie(FAIRPHONE.width, FAIRPHONE.height, estSansFin(mode));
  return page.evaluate(async ({ x, y, ligne, sol, cellule }) => {
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
    const toile = [...document.querySelectorAll<HTMLCanvasElement>("#jeu .calques canvas")].pop()!;
    const { data, width } = toile.getContext("2d")!.getImageData(0, 0, toile.width, Math.floor(sol));
    let [plateau, n, sx, sy, longueur] = [0, 0, 0, 0, 0];
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! < 128) continue;
      const [px, py] = [((i - 3) / 4) % width + 0.5, Math.floor((i - 3) / 4 / width) + 0.5];
      if (py < ligne) { plateau++; continue; }
      [n, sx, sy] = [n + 1, sx + px - x, sy + y - py];
      longueur = Math.max(longueur, Math.hypot(px - x, py - y) / cellule);
    }
    return { plateau, angle: n ? (Math.atan2(sy, sx) * 180) / Math.PI : NaN, longueur };
  }, { x: versX(g, tirX), y: versY(g, 10), ligne: versY(g, 9), sol: g.sol, cellule: g.cellule });
}

test("CA-22 : aide au lancer désactivée, seul un petit trait montre la direction, dans tous les modes ; le choix est conservé", async () => {
  const telephone = new Telephone(navigateur, avecInfini(avecTableau(avancee(5), "c0.5.6")));
  const accueil = async (page: Page): Promise<void> => {
    await page.click('.entete [aria-label="Pause"]');
    await page.click(bouton("Quitter"));
    if (!(await page.isVisible(".accueil"))) await page.evaluate(() => window.surRetour!());
  };
  const reglerAide = async (page: Page, avant: string): Promise<void> => {
    await page.click(bouton("Réglages"));
    const aide = '.interrupteur:has-text("Aide au lancer")';
    assert.equal(await page.$$eval(".interrupteur", (e) => e[3]!.getAttribute("aria-checked")), avant);
    await page.click(aide);
    await page.evaluate(() => window.surRetour!());
  };
  const viseeEnCampagne = async (page: Page): Promise<number> => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    await viser(page, FAIRPHONE, "campagne", 3.5, 200);
    const { plateau } = await dessinDeVisee(page, "campagne", 3.5);
    await page.mouse.move(200, 820, { steps: 4 });
    await page.mouse.up();
    await accueil(page);
    return plateau;
  };
  try {
    let page = await telephone.allumer();
    assert.ok((await viseeEnCampagne(page)) > 100, "au départ, la trajectoire est affichée");
    await reglerAide(page, "true");
    await page.waitForTimeout(100);
    await telephone.tuer();

    page = await telephone.allumer();
    for (const [mode, entree] of [["campagne", "Continuer"], ["infini", "Infini"], ["avalanche", "Avalanche"], ["defi", "Défi du jour"]] as const) {
      await page.click(bouton(entree));
      if (mode === "defi") await page.click(bouton("Jouer le défi"));
      await page.waitForFunction(PRET);
      const e = (await lireSauvegardeDe(page)).parties[mode]!.etat;
      const g = calculerGeometrie(FAIRPHONE.width, FAIRPHONE.height, estSansFin(mode));
      const controler = async (angle: number, cas: string): Promise<void> => {
        const d = await dessinDeVisee(page, mode, e.tirX);
        assert.equal(d.plateau, 0, `${mode}, ${cas} : rien parmi les briques`);
        assert.ok(Math.abs(d.angle - (enRadians(angle) * 180) / Math.PI) < 2, `${mode}, ${cas} : trait à ${d.angle}°`);
        assert.ok(d.longueur > 0.8 && d.longueur <= 1.05, `${mode}, ${cas} : trait de ${d.longueur} case`);
      };
      for (const angle of [20, 160, 290]) {
        await viser(page, FAIRPHONE, mode, e.tirX, angle);
        await controler(angle, `angle ${angle}`);
        await page.mouse.move(200, 820, { steps: 4 });
        await page.mouse.up();
      }
      // Doigt posé sur le premier impact : c'est là que la loupe s'ouvrirait.
      const angle = [...Array(321).keys()].find((a) => a >= 60 && moteur.apercu(e, a, 1).contacts[0]?.cible === "brique")!;
      const impact = moteur.apercu(e, angle, 1).contacts[0]!;
      await viser(page, FAIRPHONE, mode, e.tirX, angle);
      await page.mouse.move(versX(g, impact.x), versY(g, impact.y), { steps: 3 });
      await controler(angle, "doigt sur l'impact");
      await page.mouse.up();
      const s = await lireSauvegardeDe(page);
      assert.equal(moteur.empreinte(s.parties[mode]!.etat), moteur.empreinte(moteur.jouerTour(e, angle).apres), `${mode} : le tir suit l'angle visé`);
      await finirTour(page);
      await accueil(page);
    }
    await reglerAide(page, "false");
    assert.ok((await viseeEnCampagne(page)) > 100, "réactivée, la trajectoire revient");
  } finally {
    await telephone.tuer();
  }
});

test("le téléphone : la sauvegarde passe par le pont, et une fiche s'ouvre à la première rencontre", async () => {
  const c = await ouvrirContexte(navigateur);
  const tableau: IdTableau = "c0.2.6";
  try {
    await c.addInitScript((texte: string) => {
      const donnees = new Map([["sauvegarde", texte]]);
      Object.assign(window, { donnees, vibrations: [] });
      window.Android = {
        lire: (cle) => donnees.get(cle) ?? null, ecrire: (cle, v) => void donnees.set(cle, v),
        vibrer: (ms) => void (window as unknown as { vibrations: number[] }).vibrations.push(ms),
      };
    }, JSON.stringify({ ...avecTableau(avancee(2), tableau), nouveautesVues: ["triangle"] }));
    const page = await ouvrirPage(c);
    await page.click(bouton("Continuer"));
    await page.waitForSelector(".fiche");
    assert.equal(await page.textContent(".fiche h2"), "Mur");
    await page.click(bouton("Compris"));
    await tirer2(page);
    const [vues, vibrations] = await page.evaluate(() => {
      const w = window as unknown as { donnees: Map<string, string>; vibrations: number[] };
      const s = JSON.parse(w.donnees.get("sauvegarde")!) as Sauvegarde;
      return [[...s.nouveautesVues, s.parties.campagne!.etat.tirsJoues], w.vibrations] as const;
    });
    assert.deepEqual(vues, ["triangle", "mur", 1]);
    assert.ok(vibrations.length > 0 && vibrations.every((ms) => ms >= 1 && ms <= 200));
  } finally {
    await c.close();
  }
});
async function tirer2(page: Page): Promise<void> {
  await viser(page, FAIRPHONE, "campagne", 3.5, 100);
  await page.mouse.up();
}

test("le haut-parleur coupe le son d'un toucher, même en pleine volée, d'accord avec la pause", () =>
  avec({ sauvegarde: avecTableau(avancee(2), "c0.1.6") }, async (page) => {
    // Compte les notes réellement lancées, et suit l'état du moteur audio.
    await page.evaluate(() => {
      const w = window as unknown as { notes: number; audio: AudioContext | null };
      w.notes = 0;
      w.audio = null;
      const creer = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function (this: AudioContext) { w.notes++; w.audio = this; return creer.call(this); };
    });
    const notes = (): Promise<number> => page.evaluate(() => (window as unknown as { notes: number }).notes);
    const reglage = async (): Promise<boolean> => (await lireSauvegardeDe(page)).reglages.sons;
    const coupes = (zone: string): Promise<boolean> =>
      page.$$eval(`${zone} .bouton-son`, (e) => e.length === 1 && e[0]!.getAttribute("aria-pressed") === "false");

    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    await tirer(page, FAIRPHONE, "campagne", 160);
    await page.waitForFunction("window.notes > 3");
    await page.click("#jeu .bouton-son"); // en pleine volée
    assert.equal(await etat(page), "tour", "couper le son ne doit pas interrompre la volée");
    assert.equal(await coupes("#jeu"), true);
    assert.equal(await reglage(), false);
    const n = await notes();
    await page.waitForFunction("window.audio.state === 'suspended'");
    await finirTour(page);
    await tirer(page, FAIRPHONE, "campagne", 120);
    await finirTour(page);
    assert.equal(await notes(), n, "aucune note une fois le son coupé");

    // Le réglage de la pause et le haut-parleur restent d'accord.
    await page.click('#jeu [aria-label="Pause"]');
    await page.click('#voile .interrupteur:has-text("Sons")');
    await page.click(bouton("Reprendre"));
    assert.equal(await coupes("#jeu"), false);
    await page.click("#jeu .bouton-son");
  }));

test("son coupé à l'accueil : le choix survit à un arrêt brutal", async () => {
  const telephone = new Telephone(navigateur, avancee(2));
  const enMarche = (page: Page): Promise<string | null> => page.evaluate(() => document.querySelector("#menus .bouton-son")!.getAttribute("aria-pressed"));
  try {
    let page = await telephone.allumer();
    assert.equal(await enMarche(page), "true");
    await page.click("#menus .bouton-son");
    assert.equal(await enMarche(page), "false");
    await page.waitForTimeout(100);
    await telephone.tuer();
    page = await telephone.allumer();
    assert.equal(await enMarche(page), "false");
    await page.click("#menus .bouton-son");
    assert.equal(await enMarche(page), "true");
  } finally {
    await telephone.tuer();
  }
});

test("avalanche : « +1 » ramassé en vol, billes et vagues comptées, défaite expliquée, partie reprise", async () => {
  const telephone = new Telephone(navigateur, avancee(6));
  const entete = (page: Page): Promise<string | null> => page.textContent(".entete");
  try {
    let page = await telephone.allumer();
    await page.click(bouton("Avalanche"));
    await page.waitForFunction(PRET);
    assert.match((await page.textContent(".consigne"))!, /\+1/);
    assert.match((await entete(page))!, /0vague.*Avalanche.*10\s+billes/);
    let e = (await lireSauvegardeDe(page)).parties.avalanche!.etat;
    // Cinq tirs qui ramassent quelque chose dès que possible.
    for (let i = 0; i < 5; i++) {
      const angle = [...Array(33).keys()].map((k) => k * 10).sort((a, b) => moteur.jouerTour(e, b).apres.billes - moteur.jouerTour(e, a).apres.billes)[0]!;
      await tirer(page, FAIRPHONE, "avalanche", angle);
      await finirTour(page);
      e = moteur.jouerTour(e, angle).apres;
    }
    assert.ok(e.billes > 11, `${e.billes} billes`);
    assert.equal(moteur.empreinte((await lireSauvegardeDe(page)).parties.avalanche!.etat), moteur.empreinte(e));
    assert.match((await entete(page))!, new RegExp(`5vagues.*${e.billes}\\s+billes, record\\s+5`));
    assert.equal(await page.textContent(".consigne"), "", "l'aide ne sert qu'une fois");
    await page.waitForTimeout(80);
    await telephone.tuer();

    page = await telephone.allumer();
    assert.match((await page.textContent(".menu"))!, /AvalancheVague\s+5 en cours/);
    await page.click(bouton("Avalanche"));
    await page.waitForFunction(PRET);
    while (e.issue.etat === "en-cours") {
      const angle = angleFaible(e);
      await tirer(page, FAIRPHONE, "avalanche", angle);
      await finirTour(page);
      e = moteur.jouerTour(e, angle).apres;
    }
    assert.match((await page.textContent(".fin"))!, new RegExp(`${e.infini!.vague}\\s+vagues.*${e.billes}\\s+billes.*Ligne atteinte`));
    await page.waitForTimeout(400);
    await page.click(bouton("Rejouer"));
    await page.waitForFunction(PRET);
    const s = await lireSauvegardeDe(page);
    assert.deepEqual([s.parties.avalanche!.etat.billes, s.avalanche.record, s.infini], [10, e.infini!.vague, { record: 23, parties: 7 }]);
  } finally {
    await telephone.tuer();
  }
});

test("logo de production : à l'ouverture seulement, bref, fermé d'un toucher sans rien presser dessous", async () => {
  const c = await ouvrirContexte(navigateur, { sauvegarde: avecTableau(avancee(2), "c0.2.6") });
  const absent = (page: Page): Promise<boolean> => page.evaluate(() => document.querySelector(".lancement") === null);
  const ouvrir = async (): Promise<Page> => {
    const page = await c.newPage();
    page.on("pageerror", (e) => { throw e; });
    await page.goto(`${PAGE}#lancement`);
    await page.waitForSelector(".lancement.pret");
    return page;
  };
  try {
    let page = await ouvrir();
    const debut = Date.now();
    assert.ok(await page.evaluate(() => document.querySelector<HTMLImageElement>(".lancement img")!.naturalWidth === 1000));
    await page.waitForFunction("document.querySelector('.lancement') === null");
    assert.ok(Date.now() - debut < 2200, `${Date.now() - debut} ms`);
    assert.equal(await page.isVisible(".accueil"), true);
    // Retour d'arrière-plan : pas de second logo.
    await page.evaluate(() => { window.surPause!(); window.surReprise!(); });
    assert.equal(await absent(page), true);
    await page.close();

    // Toucher là où se trouve « Continuer », sous le logo.
    page = await ouvrir();
    const doigt = await Doigt.sur(page);
    const place = await page.evaluate(() => { const r = document.querySelector(".menu .bouton")!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await doigt.poser(place.x, place.y);
    await doigt.lever();
    await page.waitForTimeout(400);
    assert.deepEqual([await absent(page), await page.isVisible(".accueil")], [true, true], "le toucher ferme le logo, sans lancer la partie");
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    await page.close();
  } finally {
    await c.close();
  }
});
