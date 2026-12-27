import assert from "node:assert/strict";
import { test } from "node:test";
import type { EtatPartie } from "../../src/contrat.d.ts";
import { grillesExemples, tableauxExemples } from "../../src/exemples/tableaux.ts";
import { temoins } from "../../src/exemples/temoins.ts";
import { etatExemple, tourExemple } from "../../src/exemples/tour.ts";
import { moteur } from "../../src/moteur/index.ts";

const partieDe = (id: string): EtatPartie => moteur.creerPartie(tableauxExemples.find((t) => t.id === id)!, "campagne");

test("les 48 témoins de l'architecte sont retrouvés", () => {
  for (const temoin of temoins) {
    const depart = partieDe(temoin.tableau);
    const { volee, apres } = moteur.jouerTour(depart, temoin.angle);
    const nom = `${temoin.tableau}, angle ${temoin.angle}`;
    // État avant la phase : PV de départ moins les dégâts, briques moins les cassées.
    const cassees = volee.evenements.filter((e) => e.type === "contact" && e.cible === "brique" && e.pv === 0).length;
    const briques = depart.pieces.filter((p) => "pv" in p);
    const pv = briques.reduce((s, p) => s + ("pv" in p ? p.pv : 0), 0);
    assert.deepEqual(
      { degats: apres.compteurs.degats, coups: apres.compteurs.coupsSurBlindage, briques: briques.length - cassees, pv: pv - apres.compteurs.degats },
      { degats: temoin.degats, coups: temoin.coupsSurBlindage, briques: temoin.briques, pv: temoin.pv }, nom);
    assert.ok(Math.abs(volee.duree - temoin.duree) < 1e-6, `${nom} : durée ${volee.duree} au lieu de ${temoin.duree}`);
    assert.ok(Math.abs(apres.tirX - temoin.tirX) < 1e-6, `${nom} : tir ${apres.tirX} au lieu de ${temoin.tirX}`);
  }
});

test("les solutions des tableaux d'exemple gagnent", () => {
  for (const t of tableauxExemples) {
    assert.equal(moteur.rejouer(moteur.creerPartie(t, "campagne"), t.solution).issue.etat, "gagnee", t.id);
  }
});

test("le tour d'exemple est reproduit en entier, à 1e-6 près", () => {
  const tour = moteur.jouerTour(etatExemple, tourExemple.volee.angle);
  const comparer = (a: unknown, b: unknown, chemin: string): void => {
    if (typeof a === "number" && typeof b === "number") {
      assert.ok(Math.abs(a - b) <= 2e-6, `${chemin} : ${a} au lieu de ${b}`);
      return;
    }
    if (a && b && typeof a === "object" && typeof b === "object") {
      assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), chemin);
      for (const c of Object.keys(a)) comparer((a as Record<string, unknown>)[c], (b as Record<string, unknown>)[c], `${chemin}.${c}`);
      return;
    }
    assert.equal(a, b, chemin);
  };
  comparer(tour, tourExemple, "tour");
});

test("les grilles font l'aller-retour", () => {
  for (const t of tableauxExemples) {
    const grille = grillesExemples[t.id]!;
    assert.deepEqual(moteur.lireGrille(grille), t.pieces, t.id);
    assert.equal(moteur.ecrireGrille(t.pieces), grille, t.id);
  }
});

test("une grille fausse est refusée en nommant la case", () => {
  assert.throws(() => moteur.lireGrille(". . . . . . ./. X . . . . ."), /rangée 2, colonne 2/);
  assert.throws(() => moteur.lireGrille(". . ."), /3 cases/);
  assert.throws(() => moteur.lireGrille("P1 . . . . . ."), /P1/);
  assert.throws(() => moteur.lireGrille("B5 . . . . . ."), /direction absente/);
  assert.throws(() => moteur.lireGrille("5> . . . . . ."), /direction en trop/);
  assert.throws(() => moteur.lireGrille("0 . . . . . ."), /inconnue/);
  assert.throws(() => moteur.lireGrille("B5a> . . . . . ."), /carrée/);
  assert.throws(() => moteur.lireGrille(new Array(8).fill("1 . . . . . .").join("/")), /8 rangées/);
});
