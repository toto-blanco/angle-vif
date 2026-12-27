import assert from "node:assert/strict";
import { test } from "node:test";
import { DUREE_MAX, NB_ANGLES, SOL } from "../../src/constantes.ts";
import { dureeReelle, facteur, LecteurVolee } from "../../src/app/rendu/billes.ts";
import { DUREES } from "../../src/app/rendu/phase.ts";
import { moteur } from "../../src/moteur/index.ts";
import { tableauxExemples } from "../../src/exemples/tableaux.ts";

test("CA-07 : même la plus longue volée possible tient en 8 s, 4 s doigt posé", () => {
  assert.ok(dureeReelle(DUREE_MAX + SOL, false) <= 8);
  assert.ok(dureeReelle(DUREE_MAX + SOL, true) <= 4);
});

test("CA-07 : l'image par image suit la durée calculée", () => {
  for (const rapide of [false, true]) {
    let [t, secondes] = [0, 0];
    for (; t < 220; secondes += 1 / 60) t += (14 * facteur(t, rapide)) / 60;
    assert.ok(Math.abs(secondes - dureeReelle(220, rapide)) < 0.1);
  }
});

test("CA-07 : la phase des briques dure une seconde au plus", () => {
  assert.ok(Object.values(DUREES).reduce((a: number, b) => a + b, 0) <= 1);
});

test("la lecture signale chaque événement une fois, dans l'ordre, quel que soit le découpage", () => {
  const etat = moteur.creerPartie(tableauxExemples[5]!, "campagne");
  for (let angle = 0; angle < NB_ANGLES; angle += 40) {
    const { volee } = moteur.jouerTour(etat, angle);
    const lecteur = new LecteurVolee();
    lecteur.charger(volee);
    const vus: unknown[] = [];
    while (!lecteur.avancer(0.93, (e) => vus.push(e))) {
      for (let b = 0; b < lecteur.nombre; b++) {
        if (!lecteur.lire(b)) continue;
        assert.ok(lecteur.x > 0.13 && lecteur.x < 6.87 && lecteur.y > 0.13 && lecteur.y <= 10, `bille hors du plateau (${lecteur.x} ; ${lecteur.y})`);
      }
    }
    assert.deepEqual(vus, volee.evenements);
  }
});
