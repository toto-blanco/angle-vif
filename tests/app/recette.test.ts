/** Un test par défaut de docs/03-recette.md. Aucun tableau n'est cité pour son contenu : chaque situation est cherchée. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { NOUVEAUTES } from "../../src/constantes.ts";
import type { Cran, EtatPartie, IdTableau, Mode, Monde, Nouveaute, PartieSuspendue, Sauvegarde } from "../../src/contrat.d.ts";
import { nouveautesDe } from "../../src/app/jeu/jeu.ts";
import { idCampagne } from "../../src/app/partie/progression.ts";
import { dateLocale } from "../../src/app/partie/session.ts";
import { calculerGeometrie, versPlateau } from "../../src/app/rendu/geometrie.ts";
import {
  avancee, avecInfini, avecTableau, centre, cible, contenu, Doigt, FAIRPHONE, finirTour, lireSauvegardeDe, moteur, ouvrirContexte, ouvrirNavigateur,
  ouvrirPage, PETIT, tirer, viser,
} from "./aides.ts";
import type { Navigateur, Ouverture, Page } from "./aides.ts";

let navigateur: Navigateur;
before(async () => { navigateur = await ouvrirNavigateur(); });
after(async () => { await navigateur?.close(); });

const bouton = (texte: string): string => `button:has-text("${texte}")`;
const PRET = "document.getElementById('jeu').dataset.etat === 'repos'";
const FIN = "document.getElementById('jeu').dataset.etat === 'fin'";

async function avec(o: Ouverture, suite: (page: Page) => Promise<void>): Promise<void> {
  const c = await ouvrirContexte(navigateur, o);
  try {
    // Horloge réglable : les tests changent window.decalage (en jours) sans toucher aux minuteries.
    await c.addInitScript(() => {
      const Vraie = Date;
      const w = window as unknown as { decalage: number };
      w.decalage = 0;
      window.Date = class extends Vraie {
        constructor(...a: unknown[]) {
          super(...((a.length ? a : [Vraie.now() + w.decalage * 86_400_000]) as [number]));
        }
      } as DateConstructor;
    }, 0);
    await suite(await ouvrirPage(c));
  } finally {
    await c.close();
  }
}
const joues = async (page: Page, mode: Mode = "campagne"): Promise<number> => (await lireSauvegardeDe(page)).parties[mode]!.etat.tirsJoues;
const angles = async (page: Page): Promise<readonly number[]> => (await lireSauvegardeDe(page)).parties.campagne!.angles;
const avecPartie = (s: Sauvegarde, mode: Mode, partie: PartieSuspendue): Sauvegarde => ({ ...s, parties: { ...s.parties, [mode]: partie } });

/** Premier tableau de campagne qui vérifie une condition. */
function chercher(monde: Monde, condition: (id: IdTableau) => boolean): IdTableau {
  for (let n = 1; n <= 10; n++) if (condition(idCampagne(0, monde, n))) return idCampagne(0, monde, n);
  throw new Error(`Aucun tableau du monde ${monde} ne convient`);
}
/** État juste avant le tir gagnant, et ce tir. */
function avantVictoire(id: IdTableau): { readonly etat: EtatPartie; readonly angle: number } {
  const { solution } = contenu.tableau(id);
  const depart = moteur.creerPartie(contenu.tableau(id), "campagne");
  return { etat: moteur.rejouer(depart, solution.slice(0, -1)), angle: solution[solution.length - 1]! };
}

/**
 * Doigt simulé dans la page, au rythme des images : la durée d'un roulis se compte en dizaines de millisecondes,
 * trop court pour des commandes envoyées de l'extérieur. Chaque pas dure une image ; un pas nul laisse le doigt immobile.
 */
async function gesteImage(page: Page, depart: { x: number; y: number }, immobile: number, pas: readonly (readonly [number, number])[]): Promise<{ x: number; y: number }> {
  return page.evaluate(async ({ depart, immobile, pas }) => {
    const zone = document.querySelector(".plateau")!;
    let { x, y } = depart;
    const envoyer = (type: string): void => void zone.dispatchEvent(new PointerEvent(type, { pointerId: 40, pointerType: "touch", clientX: x, clientY: y, bubbles: true, cancelable: true }));
    const image = (): Promise<unknown> => new Promise((r) => requestAnimationFrame(r));
    [x, y] = [x - 40, y + 40];
    envoyer("pointerdown");
    for (let i = 0; i < 4; i++) { x += 10; y -= 10; await image(); envoyer("pointermove"); }
    await new Promise((r) => setTimeout(r, immobile));
    for (const [dx, dy] of pas) {
      await image();
      if (dx || dy) { x += dx; y += dy; envoyer("pointermove"); }
    }
    envoyer("pointerup");
    return { x, y };
  }, { depart, immobile, pas });
}
const angleAu = (p: { x: number; y: number }): number => {
  const vu = versPlateau(calculerGeometrie(FAIRPHONE.width, FAIRPHONE.height, false), p.x, p.y);
  return moteur.angleVers(3.5, vu)!;
};

// ───────────── B1 ─────────────

for (const fermeture of ["bouton", "retour"] as const) {
  test(`B1 : application en arrière-plan pendant une fiche, fermée par le ${fermeture} : la partie reprend`, () =>
    avec({ sauvegarde: { ...avecTableau(avancee(2), idCampagne(0, 2, 1)), nouveautesVues: ["triangle"] } }, async (page) => {
      await page.click(bouton("Continuer"));
      await page.waitForSelector(".fiche");
      await page.evaluate(() => { window.surPause!(); window.surReprise!(); });
      if (fermeture === "bouton") await page.click(bouton("Compris"));
      else await page.evaluate(() => window.surRetour!());
      await page.waitForFunction("!document.querySelector('.fiche')");
      await viser(page, FAIRPHONE, "campagne", 3.5, 200);
      await page.mouse.up();
      assert.equal(await joues(page), 1);
      await page.waitForFunction("document.getElementById('jeu').dataset.etat !== 'tour'", undefined, { timeout: 12_000 });
    }));
}

// ───────────── I1 ─────────────

/** Un infini dont le prochain tour fait entrer une pièce jamais vue, avec les pièces déjà connues. */
function veilleDeNouveaute(): { readonly etat: EtatPartie; readonly angle: number; readonly vues: readonly Nouveaute[] } {
  const pieces = (e: EtatPartie): readonly Nouveaute[] => nouveautesDe([...e.pieces, ...e.infini!.rangeeSuivante]);
  for (let graine = 1; graine < 200; graine++) {
    let etat = moteur.creerInfini(graine);
    const vues = new Set<Nouveaute>(["triangle", ...pieces(etat)]);
    for (let i = 0; i < 12 && etat.issue.etat === "en-cours"; i++) {
      const angle = 60 + ((i * 47) % 200);
      const { apres, volee } = moteur.jouerTour(etat, angle);
      if (apres.issue.etat === "en-cours" && volee.duree > 30 && pieces(apres).some((n) => !vues.has(n))) return { etat, angle, vues: [...vues] };
      pieces(apres).forEach((n) => vues.add(n));
      etat = apres;
    }
  }
  throw new Error("Aucune partie infinie ne convient");
}

test("I1 : le doigt qui accélérait ne ferme pas la fiche apparue dessous", () => {
  const { etat, angle, vues } = veilleDeNouveaute();
  const s = avecPartie(avecInfini({ ...avancee(2), nouveautesVues: vues }), "infini", { etat, angles: [160] });
  return avec({ sauvegarde: s }, async (page) => {
    await page.click(bouton("Infini"));
    await page.waitForFunction(PRET);
    await viser(page, FAIRPHONE, "infini", etat.tirX, angle);
    await page.mouse.up();
    const doigt = await Doigt.sur(page);
    await doigt.poser(200, FAIRPHONE.height - 50);
    await page.waitForSelector(".fiche", { timeout: 15_000 });
    await page.waitForTimeout(600);
    const bas = await centre(page, ".fiche .bouton");
    assert.ok(Math.abs(bas.y - (FAIRPHONE.height - 50)) < 27, "le doigt est bien au-dessus du bouton");
    await doigt.lever();
    await page.waitForTimeout(200);
    assert.equal(await page.isVisible(".fiche"), true);
    assert.deepEqual((await lireSauvegardeDe(page)).nouveautesVues, vues);
    await doigt.toucher(bas.x, bas.y);
    await page.waitForFunction("!document.querySelector('.fiche h2')?.isConnected || document.querySelectorAll('.fiche').length === 0");
    assert.equal((await lireSauvegardeDe(page)).nouveautesVues.length, vues.length + 1, "un vrai toucher la ferme");
  });
});

test("I1 : le doigt qui accélérait ne presse pas « Suivant »", () => {
  const id = idCampagne(0, 1, 6);
  const { etat, angle } = avantVictoire(id);
  return avec({ sauvegarde: avecPartie(avancee(1), "campagne", { etat, angles: [160] }) }, async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    await viser(page, FAIRPHONE, "campagne", etat.tirX, angle);
    await page.mouse.up();
    const doigt = await Doigt.sur(page);
    await doigt.poser(290, FAIRPHONE.height - 43);
    await page.waitForFunction(FIN, undefined, { timeout: 15_000 });
    await page.waitForTimeout(700);
    const suivant = await centre(page, ".fin .bouton.plein");
    assert.ok(Math.abs(suivant.y - (FAIRPHONE.height - 43)) < 27);
    await doigt.lever();
    await page.waitForTimeout(200);
    assert.equal(await page.isVisible(".enseigne"), true);
    await doigt.toucher(suivant.x, suivant.y);
    await page.waitForSelector(".enseigne", { state: "detached" });
  });
});

// ───────────── I2 ─────────────

test("I2 : un appui immobile ne tire jamais, ni au départ ni juste après une volée", () => avec({ sauvegarde: avecTableau(avancee(1), idCampagne(0, 1, 6)) }, async (page) => {
  await page.click(bouton("Continuer"));
  await page.waitForFunction(PRET);
  const doigt = await Doigt.sur(page);
  for (const duree of [300, 1200]) {
    await doigt.poser(150, 420);
    await page.waitForTimeout(duree);
    await doigt.lever();
    assert.equal(await joues(page), 0, `appui immobile de ${duree} ms`);
  }
  await viser(page, FAIRPHONE, "campagne", 3.5, 200);
  await page.mouse.up();
  await finirTour(page);
  assert.equal(await joues(page), 1);
  await doigt.poser(150, 420);
  await page.waitForTimeout(300);
  await doigt.lever();
  assert.equal(await joues(page), 1, "appui pour accélérer, arrivé trop tard");
}));

test("I2 : un appui immobile dont le doigt roule au lever ne tire pas non plus", () => avec({ sauvegarde: avecTableau(avancee(1), idCampagne(0, 1, 6)) }, async (page) => {
  await page.click(bouton("Continuer"));
  await page.waitForFunction(PRET);
  await page.evaluate(async () => {
    const zone = document.querySelector(".plateau")!;
    const envoyer = (type: string, x: number): void => void zone.dispatchEvent(new PointerEvent(type, { pointerId: 41, clientX: x, clientY: 420, bubbles: true, cancelable: true }));
    envoyer("pointerdown", 150);
    await new Promise((r) => setTimeout(r, 400));
    for (const x of [153, 157, 161, 164]) { await new Promise((r) => requestAnimationFrame(r)); envoyer("pointermove", x); }
    envoyer("pointerup", 164);
  });
  assert.equal(await joues(page), 0);
}));

// ───────────── I3 ─────────────

const TENU = 200;
const viseeInitiale = (): Ouverture => ({ sauvegarde: avecTableau(avancee(1), idCampagne(0, 1, 6)) });
for (const [nom, pas] of [
  ["3 images de 3 px", [[3, 0], [3, 0], [3, 0]]], ["4 images de (3, 2) px", [[3, 2], [3, 2], [3, 2], [3, 2]]],
  ["2 images de -5 px", [[-5, 1], [-5, 1]]],
] as const) {
  test(`I3 : le doigt qui roule en se levant garde l'angle tenu (${nom})`, () => avec(viseeInitiale(), async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    const fin = await gesteImage(page, cible(FAIRPHONE, "campagne", 3.5, TENU), 500, pas);
    assert.notEqual(angleAu(fin), TENU, "le roulis change bien l'angle désigné");
    assert.deepEqual(await angles(page), [TENU]);
  }));
}

for (const [nom, immobile, pas] of [
  ["un geste rapide et continu", 0, Array.from({ length: 14 }, () => [-9, -4] as const)],
  ["un changement d'avis rapide après une visée tenue", 400, Array.from({ length: 5 }, () => [-14, 3] as const)],
  ["un ajustement lent", 0, Array.from({ length: 24 }, () => [1, 0] as const)],
] as const) {
  test(`I3 : ${nom} tire l'angle affiché`, () => avec(viseeInitiale(), async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    const fin = await gesteImage(page, cible(FAIRPHONE, "campagne", 3.5, TENU), immobile, pas);
    assert.deepEqual(await angles(page), [angleAu(fin)]);
  }));
}

// ───────────── M1 ─────────────

test("M1 : aucun mur ni portail derrière l'enseigne de victoire", () => {
  const encombre = (id: IdTableau): boolean => contenu.tableau(id).pieces.some((p) => (p.type === "mur" || p.type === "portail") && p.rangee >= 3 && p.rangee <= 4 && p.colonne > 0 && p.colonne < 6);
  const id = chercher(3, encombre);
  const { etat, angle } = avantVictoire(id);
  return avec({ sauvegarde: avecPartie(avancee(3), "campagne", { etat, angles: [160] }) }, async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    await tirer(page, FAIRPHONE, "campagne", angle);
    await finirTour(page);
    await page.waitForSelector(".enseigne");
    await page.waitForTimeout(1200);
    const reste = await page.evaluate(() => {
      const zone = document.querySelector(".enseigne")!.getBoundingClientRect();
      const toile = [...document.querySelectorAll<HTMLCanvasElement>(".calques canvas")][2]!;
      const d = toile.width / toile.getBoundingClientRect().width;
      const pixels = toile.getContext("2d")!.getImageData(0, zone.top * d, toile.width, zone.height * d).data;
      let max = 0;
      for (let i = 3; i < pixels.length; i += 4) max = Math.max(max, pixels[i]!);
      return max;
    });
    assert.ok(reste <= 26, `opacité restante derrière le texte : ${reste} sur 255`);
  });
});

// ───────────── M3 ─────────────

test("M3 : on sait partout à quel cran on joue", () => {
  const s = avecTableau(avancee(2, 1), idCampagne(1, 2, 5));
  const { etat, angle } = (() => {
    const t = contenu.tableau(idCampagne(1, 2, 5));
    return { etat: moteur.rejouer(moteur.creerPartie(t, "campagne"), t.solution.slice(0, -1)), angle: t.solution[t.solution.length - 1]! };
  })();
  return avec({ sauvegarde: avecPartie(s, "campagne", { etat, angles: [160] }) }, async (page) => {
    const lire = (selecteur: string): Promise<string> => page.$$eval(selecteur, (e) => e.map((x) => x.textContent).join(" ").replace(/\u00a0/g, " "));
    assert.match(await lire(".bouton.plein"), /Cran 1/, "Continuer");
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    assert.match(await lire(".entete .titre"), /Cran 1/, "en-tête");
    await page.click('.entete [aria-label="Pause"]');
    assert.match(await lire(".feuille h2"), /Cran 1/, "pause");
    await page.click(bouton("Reprendre"));
    await tirer(page, FAIRPHONE, "campagne", angle);
    await finirTour(page);
    await page.waitForSelector(".enseigne");
    assert.match(await lire(".fin .bouton.plein"), /Cran 1/, "Suivant");
    // Un tableau du départ, quand plusieurs crans sont ouverts, se dit aussi.
    await page.waitForFunction("!document.querySelector('.fin').classList.contains('gardee')");
    await page.click(bouton("Campagne"));
    await page.click(".crans button");
    await page.click(".vignette");
    await page.waitForFunction(PRET);
    assert.match(await lire(".entete .titre"), /Départ/, "en-tête au départ");
    await page.evaluate(() => { window.surRetour!(); });
    await page.click(bouton("Quitter"));
    await page.evaluate(() => { window.surRetour!(); });
    const accueil = await lire(".accueil");
    assert.match(accueil, /Continuer ?Départ/);
    assert.doesNotMatch(accueil, /Cran 0/);
  });
});

test("M3 : en 360 de large, « Suivant » tient dans l'écran avec le nom le plus long", () => {
  const id = idCampagne(1, 3, 9); // la suite est « Cran 1, Passages Épreuve »
  const t = contenu.tableau(id);
  const etat = moteur.rejouer(moteur.creerPartie(t, "campagne"), t.solution);
  const base = avancee(3, 1);
  const s: Sauvegarde = { ...base, resultats: { ...base.resultats, [id]: { premierEssai: "rate", gagne: true, essais: 2, anglesPremierEssai: [] } } };
  return avec({ taille: PETIT, sauvegarde: avecPartie(s, "campagne", { etat, angles: t.solution }) }, async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(FIN);
    assert.match((await page.textContent(".fin .bouton.plein"))!, /Épreuve/);
    const droite = await page.evaluate(() => {
      const b = document.querySelector(".fin .bouton.plein")!;
      return [b.getBoundingClientRect().right, b.querySelector(".precision")!.getBoundingClientRect().right - b.getBoundingClientRect().right];
    });
    assert.ok(droite[0]! <= PETIT.width - 14, `bord droit à ${droite[0]}`);
    assert.ok(droite[1]! < 0, "le texte reste dans le bouton");
  });
});

// ───────────── M4 et M5 ─────────────

test("M4 : minuit passé sur l'écran du défi : le bouton prévient au lieu d'ouvrir un autre tableau", () => avec({ sauvegarde: avancee(4) }, async (page) => {
  await page.click(bouton("Défi du jour"));
  await page.click(bouton("Jouer le défi"));
  await page.waitForFunction(PRET);
  await tirer(page, FAIRPHONE, "defi", 200);
  await finirTour(page);
  await page.click('.entete [aria-label="Pause"]');
  await page.click(bouton("Quitter"));
  const veille = (await lireSauvegardeDe(page)).defi.courant!;
  await page.evaluate(() => { (window as unknown as { decalage: number }).decalage = 1; });
  await page.click(bouton("Reprendre le défi"));
  assert.equal(await page.isVisible(".ecran.defi"), true, "on reste sur l'écran du défi");
  const s = await lireSauvegardeDe(page);
  assert.notEqual(s.defi.courant!.date, veille.date);
  assert.equal(s.defi.historique[veille.date], "rate");
  const texte = (await page.textContent(".ecran.defi"))!.replace(/\u00a0/g, " ");
  assert.match(texte, /nouveau défi/i);
  assert.match(texte, /compte comme raté/i);
  await page.click(bouton("Jouer le défi"));
  await page.waitForFunction(PRET);
  assert.equal(await joues(page, "defi"), 0);
}));

test("M5 : après une horloge reculée, l'annonce du prochain défi est juste", () => {
  const demain = new Date(Date.now() + 86_400_000);
  const s: Sauvegarde = { ...avancee(4), defi: { courant: { date: dateLocale(demain), tableau: premierDefi() }, utilises: [premierDefi()], historique: { [dateLocale(demain)]: "reussi" } } };
  return avec({ sauvegarde: s }, async (page) => {
    await page.click(bouton("Défi du jour"));
    const texte = (await page.textContent(".defi-tete"))!;
    assert.doesNotMatch(texte, /demain/);
    assert.match(texte, new RegExp(`${new Date(Date.now() + 2 * 86_400_000).getDate()}`), "le prochain arrive après-demain");
  });
});
function premierDefi(): IdTableau {
  return contenu.choisirDefi("2026-01-01", ["triangle", "mur", "portail", "blindee"], []).tableau;
}

// ───────────── M6 ─────────────

type Abimer = (s: Sauvegarde) => unknown;
const premiere = (s: Sauvegarde, changement: object): unknown => {
  const partie = s.parties.campagne!;
  return { ...s, parties: { ...s.parties, campagne: { ...partie, etat: { ...partie.etat, pieces: partie.etat.pieces.map((p, i) => (i ? p : { ...p, ...changement })) } } } };
};
const etatChange = (s: Sauvegarde, changement: object): unknown =>
  ({ ...s, parties: { ...s.parties, campagne: { ...s.parties.campagne!, etat: { ...s.parties.campagne!.etat, ...changement } } } });
const degats: readonly (readonly [string, Abimer])[] = [
  ["pièce hors du plateau", (s) => premiere(s, { colonne: 12 })],
  ["pièce d'un type inconnu", (s) => premiere(s, { type: "fantome" })],
  ["PV absurdes", (s) => premiere(s, { pv: "beaucoup" })],
  ["tableau inconnu", (s) => etatChange(s, { tableau: "c0.9.99" })],
  ["point de tir hors du plateau", (s) => etatChange(s, { tirX: 40 })],
  ["nombre de billes absurde", (s) => etatChange(s, { billes: -3 })],
  ["défaite sans cause", (s) => etatChange(s, { issue: { etat: "perdue" } })],
  ["infini sans rangée suivante", (s) => ({ ...s, parties: { ...s.parties, infini: { angles: [], etat: { ...s.parties.infini!.etat, infini: { graine: 1, vague: 3 } } } } })],
  ["défi inconnu", (s) => ({ ...s, defi: { ...s.defi, courant: { date: dateLocale(new Date()), tableau: "d.9.999" } } })],
  ["résultats d'un tableau inconnu", (s) => ({ ...s, resultats: { ...s.resultats, "c7.1.1": { premierEssai: "reussi", gagne: true, essais: 1, anglesPremierEssai: [] } }, premiersEssais: ["c7.1.1", ...s.premiersEssais], nouveautesVues: [...s.nouveautesVues, "fantome"] })],
];
for (const [nom, abimer] of degats) {
  test(`M6 : sauvegarde incohérente (${nom}) : le jeu s'ouvre et se joue`, () => {
    const saine = avecInfini(avecTableau(avancee(2), idCampagne(0, 2, 6)));
    return avec({ sauvegarde: abimer(saine) as Sauvegarde }, async (page) => {
      await page.waitForSelector(".accueil", { timeout: 3000 });
      for (const ecran of ["Campagne", "Statistiques", "Défi du jour"]) {
        await page.click(bouton(ecran));
        await page.waitForSelector(".ecran .barre", { timeout: 3000 });
        await page.evaluate(() => { window.surRetour!(); });
      }
      for (const [entree, mode] of [["Infini", "infini"], ["Avalanche", "avalanche"], ["Continuer", "campagne"]] as const) {
        await page.click(bouton(entree));
        await page.waitForFunction(PRET, undefined, { timeout: 3000 });
        await tirer(page, FAIRPHONE, mode, 200);
        await finirTour(page);
        assert.equal(await joues(page, mode), 1);
        await page.click('.entete [aria-label="Pause"]');
        await page.click(bouton("Quitter"));
        await page.evaluate(() => { if (!document.querySelector(".accueil")) window.surRetour!(); });
      }
      const s = await lireSauvegardeDe(page);
      for (const [id, r] of Object.entries(saine.resultats)) assert.equal(s.resultats[id as IdTableau]!.gagne, r!.gagne, "la progression reste");
    });
  });
}

// ───────────── M7 ─────────────

test("M7 : après un passage en écran partagé, la défaite reprend sa taille", () => {
  const depart = moteur.creerPartie(contenu.tableau(idCampagne(0, 4, 6)), "campagne");
  let etat = depart;
  while (etat.issue.etat === "en-cours") etat = moteur.jouerTour(etat, 0).apres;
  assert.equal(etat.issue.etat, "perdue");
  return avec({ sauvegarde: avecPartie(avancee(4), "campagne", { etat, angles: [0] }) }, async (page) => {
    await page.click(bouton("Continuer"));
    await page.waitForFunction(FIN);
    const mesurer = async (): Promise<unknown> => {
      await page.waitForTimeout(400);
      return page.evaluate(() => {
        const r = document.querySelector(".plateau")!.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height, getComputedStyle(document.querySelector(".entete")!).visibility];
      });
    };
    const avant = await mesurer();
    await page.setViewportSize({ width: 411, height: 520 });
    const reduit = await mesurer();
    assert.notDeepEqual(reduit, avant);
    await page.setViewportSize(FAIRPHONE);
    assert.deepEqual(await mesurer(), avant);
  });
});

// ───────────── M10 ─────────────

test("M10 : en 360 × 640, l'Épreuve de chaque monde est visible sans défiler", () => avec({ taille: PETIT, sauvegarde: avancee(6, 2) }, async (page) => {
  await page.click(bouton("Campagne"));
  for (const cran of [0, 1, 2] as readonly Cran[]) {
    await page.click(`.crans button:nth-child(${cran + 1})`);
    for (let monde = 1; monde <= 6; monde++) {
      await page.click(`.onglet:nth-child(${monde})`);
      const [bas, barre, haut] = await page.evaluate(() => {
        const r = document.querySelector(".vignette.epreuve")!.getBoundingClientRect();
        return [r.bottom, document.querySelector(".mondes")!.getBoundingClientRect().top, document.querySelector(".vignette")!.getBoundingClientRect().height] as const;
      });
      assert.ok(bas <= barre, `cran ${cran}, monde ${monde} : l'Épreuve finit à ${bas}, la barre commence à ${barre}`);
      assert.ok(haut >= 48, "les vignettes restent faciles à toucher");
    }
  }
}));

// ───────────── Pont : enJeu ─────────────

test("enJeu : vrai seulement quand on peut jouer", async () => {
  const c = await ouvrirContexte(navigateur);
  try {
    const id = idCampagne(0, 1, 6);
    const { etat, angle } = avantVictoire(id);
    await c.addInitScript((texte: string) => {
      const donnees = new Map([["sauvegarde", texte]]);
      const signaux: boolean[] = [];
      Object.assign(window, { signaux });
      window.Android = { lire: (k) => donnees.get(k) ?? null, ecrire: (k, v) => void donnees.set(k, v), vibrer: () => undefined, enJeu: (actif: boolean) => void signaux.push(actif) } as NonNullable<Window["Android"]>;
    }, JSON.stringify(avecPartie({ ...avancee(1), nouveautesVues: [...NOUVEAUTES] }, "campagne", { etat, angles: [160] })));
    const page = await ouvrirPage(c);
    const signaux = (): Promise<readonly boolean[]> => page.evaluate(() => (window as unknown as { signaux: boolean[] }).signaux);
    assert.deepEqual(await signaux(), [false], "accueil");
    await page.click(bouton("Continuer"));
    await page.waitForFunction(PRET);
    assert.deepEqual(await signaux(), [false, true], "jeu");
    await page.click('.entete [aria-label="Pause"]');
    assert.deepEqual(await signaux(), [false, true, false], "pause");
    await page.click(".pieces-connues button");
    await page.click(bouton("Compris"));
    assert.deepEqual(await signaux(), [false, true, false], "fiche relue en pause");
    await page.click(bouton("Reprendre"));
    assert.deepEqual(await signaux(), [false, true, false, true], "reprise");
    await page.evaluate(() => { window.surPause!(); window.surReprise!(); });
    assert.deepEqual(await signaux(), [false, true, false, true, false], "retour d'arrière-plan : en pause");
    await page.click(bouton("Reprendre"));
    await viser(page, FAIRPHONE, "campagne", etat.tirX, angle);
    await page.mouse.up();
    await finirTour(page);
    assert.deepEqual(await signaux(), [false, true, false, true, false, true, false], "écran de fin");
  } finally {
    await c.close();
  }
});
