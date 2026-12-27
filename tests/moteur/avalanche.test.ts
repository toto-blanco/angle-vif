import assert from "node:assert/strict";
import { test } from "node:test";
import { BILLES_MAX, RAYON_BONUS } from "../../src/constantes.ts";
import type { EtatPartie, Evenement, Piece, Trajet } from "../../src/contrat.d.ts";
import { creerHasard, entier, hacherTexte, melanger } from "../../src/moteur/hasard.ts";
import { moteur } from "../../src/moteur/index.ts";
import { rangeeDe } from "../../src/moteur/infini.ts";
import { etatAuHasard, etatDe } from "./aides.ts";

const estBrique = (p: Piece): boolean => "pv" in p;
const enAvalanche = (e: EtatPartie, billes = e.billes): EtatPartie =>
  ({ ...e, mode: "avalanche", tableau: null, tirsRestants: null, billes, infini: moteur.creerAvalanche(7).infini });
const sansBonus = (e: EtatPartie): EtatPartie => ({ ...e, pieces: e.pieces.filter((p) => p.type !== "bonus") });
const ramasses = (evenements: readonly Evenement[]): number[] => evenements.flatMap((e) => (e.type === "bonus" ? [e.piece] : []));

/** État quelconque, avec des bonus dans une partie des cases vides. */
function avecBonus(etat: EtatPartie, hasard: () => number, chance: number): EtatPartie {
  const prises = new Set(etat.pieces.map((p) => p.rangee * 7 + p.colonne));
  const bonus: Piece[] = [];
  for (let k = 0; k < 63; k++) if (!prises.has(k) && hasard() < chance) bonus.push({ type: "bonus", id: 5000 + k, colonne: k % 7, rangee: Math.floor(k / 7) });
  return { ...etat, pieces: [...etat.pieces, ...bonus].sort((a, b) => a.rangee - b.rangee || a.colonne - b.colonne) };
}

test("l'infini n'a pas bougé d'un bit en partageant son code avec l'avalanche", () => {
  // Empreintes relevées sur la version 1.1.0 : une partie suspendue doit reprendre avec les rangées prévues.
  const rangees: string[] = [], parties: string[] = [];
  for (let g = 0; g < 40; g++) for (let n = 0; n < 80; n++) rangees.push(JSON.stringify(rangeeDe("infini", melanger(g, 99), n)));
  for (let g = 0; g < 60; g++) {
    let e = moteur.creerInfini(melanger(g, 5));
    for (let i = 0; e.issue.etat === "en-cours"; i++) e = moteur.jouerTour(e, melanger(g, i, 77) % 321).apres;
    parties.push(moteur.empreinte(e));
  }
  assert.equal(hacherTexte(rangees.join("\n")).toString(16), "1d814cf2");
  assert.equal(hacherTexte(parties.join(" ")).toString(16), "2ce751ec");
});

test("avalanche : un « +1 » et 2 à 5 briques par rangée, une nouveauté toutes les 10 vagues, PV en hausse", () => {
  const premiers = { bonus: 0, mur: 10, portail: 20, blindee: 30, marcheuse: 40 } as const;
  const pv = new Map<number, number[]>();
  for (let graine = 0; graine < 200; graine++) {
    for (let numero = 0; numero < 90; numero++) {
      const vague = Math.max(0, numero - 2), rangee = rangeeDe("avalanche", graine, numero);
      const briques = rangee.filter(estBrique);
      assert.ok(briques.length >= 2 && briques.length <= 5 && rangee.length <= 7);
      assert.equal(rangee.filter((p) => p.type === "bonus").length, 1);
      assert.equal(new Set(rangee.map((p) => p.colonne)).size, rangee.length);
      assert.ok([0, 2].includes(rangee.filter((p) => p.type === "portail").length));
      for (const p of rangee) {
        assert.equal(p.id, 1 + p.colonne + 7 * numero);
        assert.notEqual(p.type, "soigneuse");
        if (p.type !== "simple" && p.type !== "soigneuse") assert.ok(vague >= premiers[p.type], `${p.type} en vague ${vague}`);
        if ("pv" in p) pv.set(Math.floor(vague / 10), [...(pv.get(Math.floor(vague / 10)) ?? []), p.pv]);
      }
      for (const [type, premiere] of Object.entries(premiers)) if (vague === premiere) assert.ok(rangee.some((p) => p.type === type), `${type}, graine ${graine}`);
    }
  }
  const moyennes = [...pv.values()].map((l) => l.reduce((a, b) => a + b, 0) / l.length);
  for (let i = 1; i < moyennes.length; i++) assert.ok(moyennes[i]! > moyennes[i - 1]! * 1.15, `paliers ${moyennes.map(Math.round).join(", ")}`);
});

/** Plus courte distance entre un point et un trajet, sauts de portail exclus. */
function distance(trajet: Trajet, x: number, y: number): number {
  let mini = Infinity;
  for (let i = 0; i + 5 < trajet.length; i += 3) {
    const [ta, ax, ay, tb, bx, by] = trajet.slice(i, i + 6) as [number, number, number, number, number, number];
    if (tb - ta < 1e-9) continue;
    const [ux, uy] = [bx - ax, by - ay], l2 = ux * ux + uy * uy;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / l2)) : 0;
    mini = Math.min(mini, Math.hypot(ax + u * ux - x, ay + u * uy - y));
  }
  return mini;
}

test("un bonus ne dévie aucune bille, et il est ramassé si et seulement si une bille passe dessus", () => {
  const hasard = creerHasard(77);
  let pris = 0, laisses = 0;
  for (let i = 0; i < 1500; i++) {
    const etat = avecBonus(enAvalanche(etatAuHasard(hasard, 0.1 + 0.3 * hasard(), i % 3 ? 30 : 2, true)), hasard, 0.15);
    const angle = entier(hasard, 0, 320);
    const { volee, apres } = moteur.jouerTour(etat, angle), temoin = moteur.jouerTour(sansBonus(etat), angle).volee;
    // Même volée au milliardième près : le passage d'un bonus coupe le calcul en deux, d'où un dernier chiffre parfois différent.
    const autres = volee.evenements.filter((e) => e.type !== "bonus");
    assert.equal(autres.length, temoin.evenements.length);
    autres.forEach((e, k) => {
      const t = temoin.evenements[k]!;
      assert.ok(e.type === t.type && Math.abs(e.t - t.t) < 1e-7);
      if (e.type === "contact" && t.type === "contact") assert.deepEqual([e.bille, e.piece, e.pv, e.cible], [t.bille, t.piece, t.pv, t.cible]);
    });
    const vus = ramasses(volee.evenements);
    assert.equal(new Set(vus).size, vus.length, "ramassé une seule fois");
    assert.equal(apres.billes, etat.billes + vus.length);
    const tombees = new Set(volee.evenements.flatMap((e) => (e.type === "chute" ? [e.bille] : [])));
    if (tombees.size > 0) continue; // une bille piégée tombe sans rien toucher
    for (const p of etat.pieces) {
      if (p.type !== "bonus") continue;
      const d = Math.min(...volee.trajets.map((t) => distance(t, p.colonne + 0.5, p.rangee + 0.5)));
      if (Math.abs(d - RAYON_BONUS) < 1e-6) continue;
      assert.equal(vus.includes(p.id), d < RAYON_BONUS, `bonus ${p.id}, distance ${d}`);
      if (d < RAYON_BONUS) pris++; else laisses++;
    }
  }
  assert.ok(pris > 1000 && laisses > 1000, `${pris} pris, ${laisses} laissés`);
});

test("aperçu : traverse les bonus, et reste le début exact de la vraie volée", () => {
  const hasard = creerHasard(78);
  for (let i = 0; i < 2000; i++) {
    const etat = avecBonus(enAvalanche(etatAuHasard(hasard, 0.3, i % 4 < 2 ? 200 : 2, true)), hasard, 0.2);
    const angle = entier(hasard, 0, 320), apercu = moteur.apercu(etat, angle, 2), { volee } = moteur.jouerTour(etat, angle);
    assert.deepEqual(apercu.trajet, volee.trajets[0]!.slice(0, apercu.trajet.length));
    const contacts = volee.evenements.filter((e) => e.type === "contact" && e.bille === 0).slice(0, 2);
    assert.deepEqual(apercu.contacts, contacts.map((e) => (e.type === "contact" ? { x: e.x, y: e.y, cible: e.cible, piece: e.piece } : null)));
  }
});

test("bonus manqué : il descend, puis s'efface sur la ligne sans faire perdre ; plafond de billes tenu", () => {
  const depart = enAvalanche({ ...etatDe(". . . . . . ./5 . . . . . ."), pieces: [{ type: "bonus", id: 800, colonne: 6, rangee: 7 }] });
  const un = moteur.jouerTour(depart, 160), bas = un.apres.pieces.find((p) => p.id === 800);
  assert.deepEqual([un.apres.billes, bas?.rangee], [depart.billes, 8]);
  const deux = moteur.jouerTour(un.apres, 160);
  assert.ok(deux.phase!.descente!.effacees.includes(800));
  assert.equal(deux.apres.pieces.some((p) => p.id === 800), false);
  assert.equal(deux.apres.issue.etat, "en-cours");
  const plein = moteur.jouerTour({ ...depart, tirX: 6.5, billes: BILLES_MAX }, 160);
  assert.deepEqual([ramasses(plein.volee.evenements), plein.apres.billes], [[800], BILLES_MAX]);
  assert.throws(() => moteur.jouerTour({ ...depart, billes: BILLES_MAX + 1 }, 160));
});

test("avalanche : rangée annoncée = rangée entrée, identifiants stables, partie sérialisable, prochain coup exact", () => {
  const hasard = creerHasard(5);
  for (let graine = 0; graine < 30; graine++) {
    let etat: EtatPartie = moteur.creerAvalanche(graine);
    assert.deepEqual([etat.billes, etat.pieces.filter((p) => p.type === "bonus").length], [10, 3]);
    while (etat.issue.etat === "en-cours" && etat.tirsJoues < 60) {
      const annoncee = etat.infini!.rangeeSuivante, { apres, phase } = moteur.jouerTour(etat, entier(hasard, 0, 320));
      assert.deepEqual(phase!.descente!.entrees, annoncee);
      assert.equal(new Set(apres.pieces.map((p) => p.id)).size, apres.pieces.length);
      const copie = JSON.parse(JSON.stringify(apres)) as EtatPartie;
      assert.deepEqual(copie, apres);
      assert.equal(moteur.empreinte(copie), moteur.empreinte(apres));
      etat = copie;
    }
  }
});
