import assert from "node:assert/strict";
import { test } from "node:test";
import type { EtatPartie, Piece, Tableau } from "../../src/contrat.d.ts";
import { tableauxExemples } from "../../src/exemples/tableaux.ts";
import { creerHasard, entier } from "../../src/moteur/hasard.ts";
import { moteur } from "../../src/moteur/index.ts";
import { rangeeInfinie } from "../../src/moteur/infini.ts";
import { enCase, etatAuHasard, etatAvec, etatDe } from "./aides.ts";

test("CA-05 : sur 1 000 états, prochain coup affiché = phase réelle après une volée sans effet", () => {
  const hasard = creerHasard(55);
  let compares = 0, actifs = 0;
  for (let essai = 0; compares < 1000 && essai < 20000; essai++) {
    const etat = etatAuHasard(hasard, 0.08 + 0.2 * hasard(), 20, essai % 4 === 0);
    const depart = entier(hasard, 0, 320);
    for (let i = 0; i < 321; i += 7) {
      const tour = moteur.jouerTour(etat, (depart + i) % 321);
      if (tour.apres.compteurs.degats > 0) continue;
      assert.deepEqual(tour.phase, moteur.prochainCoup(etat));
      assert.deepEqual(tour.apres.pieces, tour.phase!.piecesApres);
      compares++;
      if (tour.phase!.active) actifs++;
      break;
    }
  }
  assert.equal(compares, 1000);
  assert.ok(actifs > 800, `${actifs} phases actives`);
});

test("CA-04 : sans blindée, soigneuse ni marcheuse, rien ne bouge entre deux tirs", () => {
  const hasard = creerHasard(4);
  for (let i = 0; i < 500; i++) {
    const brut = etatAuHasard(hasard, 0.35, 20);
    const pieces = brut.pieces.map((p): Piece => ("pv" in p && p.type !== "simple"
      ? { type: "simple" as const, id: p.id, colonne: p.colonne, rangee: p.rangee, pv: p.pv, pvMax: p.pvMax, forme: p.forme } : p));
    const etat = etatAvec(pieces, { billes: brut.billes, tirX: brut.tirX });
    assert.equal(moteur.prochainCoup(etat)!.active, false);
    const { phase, volee } = moteur.jouerTour(etat, entier(hasard, 0, 320));
    if (!phase) continue;
    assert.equal(phase.active, false);
    const degats = new Map<number, number>();
    for (const e of volee.evenements) if (e.type === "contact" && e.cible === "brique") degats.set(e.piece!, (degats.get(e.piece!) ?? 0) + 1);
    const attendues = pieces.flatMap((p): Piece[] => {
      if (!("pv" in p)) return [p];
      const pv = p.pv - (degats.get(p.id) ?? 0);
      return pv > 0 ? [{ ...p, pv }] : [];
    });
    assert.deepEqual(phase.piecesApres, attendues);
  }
});

test("l'ordre de la phase est respecté : soin, rotation, marche", () => {
  // La marcheuse est soignée avant de quitter sa case, puis avance sous la blindée qui tourne.
  const phase = moteur.prochainCoup(etatDe(". S9 . B8^ . . ./. M5> . . . . ."))!;
  assert.deepEqual(phase.liensSoin, [{ de: 1, vers: 3 }]);
  assert.deepEqual(phase.rotations, [{ piece: 2, de: 0, vers: 1 }]);
  assert.deepEqual(phase.deplacements, [{ piece: 3, de: { colonne: 1, rangee: 1 }, vers: { colonne: 2, rangee: 1 } }]);
  assert.equal(phase.active, true);
});

test("aucun prochain coup au dernier tir ni après la fin ; les erreurs d'appel sont levées", () => {
  const etat = etatDe("B90v . . . . . .", { tirs: 1 });
  assert.equal(moteur.prochainCoup(etat), null);
  const { phase, apres } = moteur.jouerTour(etat, 300);
  assert.equal(phase, null);
  assert.deepEqual(apres.issue, { etat: "perdue", cause: { type: "tirs-epuises", briques: [1], pvRestants: 90 - apres.compteurs.degats } });
  assert.equal(moteur.prochainCoup(apres), null);
  assert.throws(() => moteur.jouerTour(apres, 10), /finie/);
  for (const angle of [-1, 321, 1.5, Number.NaN]) assert.throws(() => moteur.jouerTour(etat, angle), /Angle/);
});

test("ligne atteinte : une marcheuse descendue en rangée 10 fait perdre, avec son trajet", () => {
  const etat = etatAvec([
    { type: "marcheuse", id: 1, colonne: 2, rangee: 8, pv: 90, pvMax: 90, forme: "carre", cap: 2 },
    { type: "simple", id: 2, colonne: 6, rangee: 0, pv: 90, pvMax: 90, forme: "carre" },
  ]);
  assert.deepEqual(moteur.prochainCoup(etat)!.surLigne, [1]);
  const { apres } = moteur.jouerTour(etat, 0);
  assert.deepEqual(apres.issue, { etat: "perdue", cause: { type: "ligne-atteinte", briques: [
    { piece: 1, type: "marcheuse", colonne: 2, trajet: [{ colonne: 2, rangee: 8 }, { colonne: 2, rangee: 9 }] }] } });
});

test("infini : descente, effacement des murs et portails, trajet en trois cases", () => {
  const depart = etatAvec([
    { type: "mur", id: 900, colonne: 0, rangee: 8, forme: "carre" },
    { type: "portail", id: 901, colonne: 1, rangee: 8, paire: 0 },
    { type: "portail", id: 902, colonne: 5, rangee: 8, paire: 0 },
    { type: "marcheuse", id: 903, colonne: 3, rangee: 7, pv: 500, pvMax: 500, forme: "carre", cap: 2 },
  ], { infini: true });
  const phase = moteur.prochainCoup(depart)!;
  assert.deepEqual(phase.descente!.effacees, [900, 901, 902]);
  assert.deepEqual(phase.descente!.entrees, depart.infini!.rangeeSuivante);
  assert.deepEqual(phase.surLigne, [903]);
  const { apres } = moteur.jouerTour(depart, 0);
  assert.ok(apres.issue.etat === "perdue" && apres.issue.cause.type === "ligne-atteinte");
  assert.deepEqual(apres.issue.cause.briques[0]!.trajet, [{ colonne: 3, rangee: 7 }, { colonne: 3, rangee: 8 }, { colonne: 3, rangee: 9 }]);
  assert.equal(apres.infini!.vague, 0);
});

test("infini : identifiants stables, rangée annoncée = rangée entrée, partie sérialisable", () => {
  const hasard = creerHasard(3);
  for (let graine = 0; graine < 30; graine++) {
    let etat: EtatPartie = moteur.creerInfini(graine);
    assert.equal(new Set(etat.pieces.map((p) => p.rangee)).size, 3);
    while (etat.issue.etat === "en-cours" && etat.tirsJoues < 60) {
      const annoncee = etat.infini!.rangeeSuivante;
      const { apres, phase } = moteur.jouerTour(etat, entier(hasard, 0, 320));
      assert.deepEqual(phase!.descente!.entrees, annoncee);
      assert.equal(new Set(apres.pieces.map((p) => p.id)).size, apres.pieces.length);
      for (const paire of [0, 1]) {
        assert.ok([0, 2].includes(apres.pieces.filter((p) => p.type === "portail" && p.paire === paire).length));
      }
      const copie = JSON.parse(JSON.stringify(apres)) as EtatPartie;
      assert.deepEqual(copie, apres);
      assert.equal(moteur.empreinte(copie), moteur.empreinte(apres));
      etat = copie;
      if (etat.issue.etat === "en-cours") assert.equal(etat.infini!.vague, etat.tirsJoues);
    }
  }
});

test("infini : 2 à 5 briques par rangée, une nouveauté toutes les 5 vagues dans l'ordre des mondes", () => {
  const premiers = { mur: 5, portail: 10, blindee: 15, soigneuse: 20, marcheuse: 25 };
  for (let graine = 0; graine < 200; graine++) {
    for (let numero = 0; numero < 60; numero++) {
      const vague = Math.max(0, numero - 2), rangee = rangeeInfinie(graine, numero);
      const briques = rangee.filter((p) => "pv" in p).length;
      assert.ok(briques >= 2 && briques <= 5 && rangee.length <= 7);
      assert.deepEqual(rangee, rangeeInfinie(graine, numero));
      for (const p of rangee) {
        assert.equal(p.id, 1 + p.colonne + 7 * numero);
        if (p.type !== "simple") assert.ok(vague >= premiers[p.type], `${p.type} en vague ${vague}`);
      }
      for (const [type, premiere] of Object.entries(premiers)) if (vague === premiere) assert.ok(rangee.some((p) => p.type === type), `${type}, graine ${graine}`);
    }
  }
});

test("aucun argument n'est modifié, et l'aperçu suit la vraie première bille", () => {
  const geler = <T>(o: T): T => {
    if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(geler); }
    return o;
  };
  const hasard = creerHasard(12);
  for (let i = 0; i < 400; i++) {
    // PV élevés : les billes suivantes ne changent pas le chemin de la première.
    const etat = geler(etatAuHasard(hasard, 0.3, 200, i % 2 === 0));
    const angle = entier(hasard, 0, 320);
    const apercu = moteur.apercu(etat, angle, 2);
    const { volee } = moteur.jouerTour(etat, angle);
    moteur.prochainCoup(etat);
    const reel = volee.trajets[0]!;
    if (volee.evenements.some((e) => e.type === "contact" && e.cible === "brique" && e.pv === 0 && e.t < apercu.trajet.at(-3)!)) continue;
    assert.deepEqual(apercu.trajet, reel.slice(0, apercu.trajet.length));
    assert.ok(apercu.contacts.length <= 2);
    const contacts = volee.evenements.filter((e) => e.type === "contact" && e.bille === 0).slice(0, 2);
    assert.deepEqual(apercu.contacts, contacts.map((e) => (e.type === "contact" ? { x: e.x, y: e.y, cible: e.cible, piece: e.piece } : null)));
  }
});

test("angleVers : direction la plus proche, bornes, annulation", () => {
  assert.equal(moteur.angleVers(3.5, { x: 3.5, y: 2 }), 160);
  assert.equal(moteur.angleVers(3.5, { x: 3.5, y: 9.999 }), 160);
  assert.equal(moteur.angleVers(3.5, { x: 6, y: 7.5 }), 70);
  assert.equal(moteur.angleVers(3.5, { x: 1, y: 7.5 }), 250);
  assert.equal(moteur.angleVers(3.5, { x: 6.9, y: 9.99 }), 0);
  assert.equal(moteur.angleVers(3.5, { x: 0, y: 9.99 }), 320);
  assert.equal(moteur.angleVers(3.5, { x: 3.5, y: 10 }), null);
  assert.equal(moteur.angleVers(3.5, { x: 1, y: 12 }), null);
  for (let i = 0; i < 321; i++) {
    const a = ((10 + i / 2) * Math.PI) / 180;
    assert.equal(moteur.angleVers(2, { x: 2 + 4 * Math.cos(a), y: 10 - 4 * Math.sin(a) }), i);
  }
});

test("rejouer s'arrête à la fin, et la même suite d'angles donne la même empreinte", () => {
  const t = tableauxExemples[0] as Tableau;
  const depart = moteur.creerPartie(t, "campagne");
  const fin = moteur.rejouer(depart, [...t.solution, 5, 6, 7]);
  assert.equal(fin.issue.etat, "gagnee");
  assert.equal(fin.tirsJoues, t.solution.length);
  assert.equal(moteur.empreinte(fin), moteur.empreinte(moteur.rejouer(depart, t.solution)));
  assert.match(moteur.empreinte(fin), /^[0-9a-f]{8}$/);
  assert.notEqual(moteur.empreinte(fin), moteur.empreinte(depart));
});
