import assert from "node:assert/strict";
import { test } from "node:test";
import { distance, silhouette } from "../../outils/gabarits.ts";
import { contourDe, differenceVisible, pairesTropProches } from "../../outils/variete.ts";
import { NOUVEAUTES } from "../../src/constantes.ts";
import type { Cran, IdTableau, Monde } from "../../src/contrat.d.ts";
import { contenu } from "../../src/contenu/index.ts";
import { moteur } from "../../src/moteur/index.ts";
import donnees from "../../src/contenu/tableaux.json" with { type: "json" };

const CRANS: readonly Cran[] = [0, 1, 2], MONDES: readonly Monde[] = [1, 2, 3, 4, 5, 6];
const defis = (monde: Monde): IdTableau[] => Array.from({ length: 30 }, (_, i): IdTableau => `d.${monde}.${i + 1}`);
const idsDuMonde = (monde: Monde): IdTableau[] => [...CRANS.flatMap((c) => contenu.campagne(c, monde)), ...defis(monde)];

test("CA-03, CA-08 : 360 tableaux, chaque solution gagne et rend la même empreinte", () => {
  const { total, echecs } = contenu.verifier();
  assert.deepEqual(echecs, []);
  assert.equal(total, 360);
  assert.equal(new Set(donnees.tableaux.map((t) => t[0])).size, 360);
});

test("chaque tableau respecte les bornes des specs", () => {
  for (const monde of MONDES) {
    for (const id of idsDuMonde(monde)) {
      const t = contenu.tableau(id);
      assert.equal(t.monde, monde);
      assert.ok(t.billes >= 12 && t.billes <= 20, id);
      assert.ok(t.tirs >= 4 && t.tirs <= 8, id);
      assert.ok(t.solution.length >= 3 && t.solution.length <= t.tirs, id);
      assert.ok(t.echecReference >= 10 && t.echecReference <= 70, id);
      assert.ok(t.pieces.every((p) => p.rangee <= 6), id);
      for (const paire of [0, 1]) assert.ok([0, 2].includes(t.pieces.filter((p) => p.type === "portail" && p.paire === paire).length), id);
    }
  }
});

test("CA-10 : une nouveauté par monde, seule au n° 1, combinée dès le n° 4, toutes réunies à l'Épreuve", () => {
  for (const monde of MONDES) {
    const vedette = NOUVEAUTES[monde - 1]!, connues = NOUVEAUTES.slice(0, monde);
    for (const id of idsDuMonde(monde)) {
      const { nouveautes } = contenu.tableau(id);
      assert.ok(nouveautes.includes(vedette), id);
      assert.ok(nouveautes.every((n) => connues.includes(n)), id);
    }
    for (const cran of CRANS) {
      const [premier, , , ...suivants] = contenu.campagne(cran, monde).map((id) => contenu.tableau(id));
      assert.deepEqual(premier!.nouveautes, [vedette]);
      if (monde > 1) for (const t of suivants) assert.ok(t.nouveautes.length >= 2, t.id);
      assert.deepEqual(suivants.at(-1)!.nouveautes, connues);
    }
  }
});

test("CA-10 : deux tableaux d'un monde diffèrent sur au moins 40 % des cases occupées", () => {
  for (const monde of MONDES) {
    const formes = idsDuMonde(monde).map((id) => ({ id, s: silhouette(contenu.tableau(id).pieces) }));
    formes.forEach((a, i) => formes.slice(i + 1).forEach((b) => assert.ok(distance(a.s, b.s) >= 0.4, `${a.id} et ${b.id}`)));
  }
});

test("variété : aucune silhouette ne revient, même en miroir ou dans un autre monde", () => {
  // Sur des cas connus d'abord : un miroir, puis un simple changement de type, ne font pas un nouveau tableau.
  const contour = (grille: string) => contourDe(moteur.lireGrille(grille));
  const depart = contour("5 . 7a . . . ./. 9c # . . . .");
  assert.equal(differenceVisible(depart, contour(". . . . 7b . 5/. . . . # 9d .")), 0);
  assert.equal(differenceVisible(depart, contour("S5 . 7a . . . ./. 9c B4> . . . .")), 0);
  assert.equal(differenceVisible(depart, contour("5 . 7 . . . ./. 9c # . . . .")), 0.25);

  const tous = MONDES.flatMap(idsDuMonde).map((id) => ({ id, contour: contourDe(contenu.tableau(id).pieces) }));
  assert.deepEqual(pairesTropProches(tous), []);
});

test("le défi du jour est stable, admissible, et sans répétition avant épuisement", () => {
  const connues = ["triangle", "mur"] as const;
  const utilises: IdTableau[] = [];
  for (let i = 0; i < 60; i++) {
    const date = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    const choix = contenu.choisirDefi(date, connues, utilises);
    assert.deepEqual(choix, contenu.choisirDefi(date, connues, utilises));
    assert.equal(choix.reserveEpuisee, false);
    assert.ok(/^d\.[12]\./.test(choix.tableau) && !utilises.includes(choix.tableau));
    utilises.push(choix.tableau);
  }
  const apres = contenu.choisirDefi("2027-03-02", connues, utilises);
  assert.equal(apres.reserveEpuisee, true);
  assert.ok(utilises.includes(apres.tableau));
  assert.throws(() => contenu.choisirDefi("2027-01-01", [], []));
});

test("un identifiant inconnu est refusé", () => {
  assert.throws(() => contenu.tableau("c0.1.99" as IdTableau), /inconnu/);
});
