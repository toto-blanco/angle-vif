import assert from "node:assert/strict";
import { test } from "node:test";
import { CLE_SAUVEGARDE, CLE_SECOURS } from "../../src/constantes.ts";
import type { ApiContenu, IdTableau, Sauvegarde } from "../../src/contrat.d.ts";
import { lireSauvegarde, sauvegardeNeuve } from "../../src/app/partie/sauvegarde.ts";
import type { Magasin } from "../../src/app/partie/sauvegarde.ts";
import { dateLocale, etatDefi, lacher, marquerVues, ouvrirDefi, ouvrirInfini, ouvrirTableau, prochainDefi, rangerFin, recommencer } from "../../src/app/partie/session.ts";
import { moteur } from "../../src/moteur/index.ts";
import { tableauxExemples } from "../../src/exemples/tableaux.ts";

/** Contenu de test : les tableaux d'exemple, et trois défis tirés dans l'ordre. */
const DEFIS: readonly IdTableau[] = ["d.1.1", "d.1.2", "d.1.3"];
const contenu: ApiContenu = {
  signature: "essai",
  tableau: (id) => ({ ...tableauxExemples.find((t) => t.monde === Number(id.split(".")[1]))!, id }),
  campagne: () => [],
  choisirDefi: (_date, _connues, utilises) => {
    const libres = DEFIS.filter((d) => !utilises.includes(d));
    return { tableau: libres[0] ?? DEFIS[0]!, reserveEpuisee: libres.length === 0 };
  },
  verifier: () => ({ total: 0, echecs: [] }),
};
const neuve = (): Sauvegarde => sauvegardeNeuve("essai");
const tableau = tableauxExemples[0]!;
const tirer = (s: Sauvegarde, angle: number, mode: "campagne" | "defi" | "infini" = "campagne"): Sauvegarde => lacher(s, moteur, mode, angle).sauvegarde;

test("un essai commence au premier lâcher, pas à l'ouverture", () => {
  let s = ouvrirTableau(neuve(), moteur, contenu, "c0.1.6");
  assert.deepEqual(s.premiersEssais, []);
  s = tirer(s, 160);
  assert.deepEqual(s.premiersEssais, ["c0.1.6"]);
  assert.deepEqual(s.resultats["c0.1.6"], { premierEssai: "en-cours", gagne: false, essais: 1, anglesPremierEssai: [160] });
});

test("la solution gagne au premier essai", () => {
  let s = ouvrirTableau(neuve(), moteur, contenu, "c0.1.6");
  for (const angle of tableau.solution) s = tirer(s, angle);
  assert.equal(s.parties.campagne!.etat.issue.etat, "gagnee");
  assert.deepEqual(s.resultats["c0.1.6"], { premierEssai: "reussi", gagne: true, essais: 1, anglesPremierEssai: [...tableau.solution] });
});

test("recommencer ou changer de tableau après un tir compte comme raté ; avant, non", () => {
  const ouvert = ouvrirTableau(neuve(), moteur, contenu, "c0.1.6");
  assert.equal(ouvrirTableau(ouvert, moteur, contenu, "c0.2.6").resultats["c0.1.6"], undefined);
  const entame = tirer(ouvert, 160);
  assert.equal(recommencer(entame, moteur, contenu, "c0.1.6").resultats["c0.1.6"]!.premierEssai, "rate");
  assert.equal(ouvrirTableau(entame, moteur, contenu, "c0.2.6").resultats["c0.1.6"]!.premierEssai, "rate");
  assert.equal(ouvrirTableau(entame, moteur, contenu, "c0.1.6"), entame, "rouvrir le même tableau reprend la partie");
});

test("gagner au second essai ne change pas le premier", () => {
  let s = recommencer(tirer(ouvrirTableau(neuve(), moteur, contenu, "c0.1.6"), 160), moteur, contenu, "c0.1.6");
  for (const angle of tableau.solution) s = tirer(s, angle);
  const r = s.resultats["c0.1.6"]!;
  assert.deepEqual([r.premierEssai, r.gagne, r.essais, r.anglesPremierEssai], ["rate", true, 2, [160]]);
});

test("fin vue : la place est prête pour la suite, sans rien compter", () => {
  let s = ouvrirTableau(neuve(), moteur, contenu, "c0.1.6");
  assert.equal(rangerFin(s, moteur, contenu, "campagne"), s, "partie en cours : rien ne change");
  for (const angle of tableau.solution) s = tirer(s, angle);
  const suite = rangerFin(s, moteur, contenu, "campagne");
  assert.equal(suite.parties.campagne!.etat.tableau, "c0.1.7");
  assert.equal(suite.resultats, s.resultats);
});

test("changer de mode suspend sans perdre", () => {
  const entame = tirer(ouvrirTableau(neuve(), moteur, contenu, "c0.1.6"), 160);
  const s = tirer(ouvrirInfini(entame, moteur, 7, false), 120, "infini");
  assert.equal(s.parties.campagne, entame.parties.campagne);
  assert.equal(s.resultats["c0.1.6"]!.premierEssai, "en-cours");
  assert.equal(s.infini.parties, 1);
  assert.equal(s.infini.record, s.parties.infini!.etat.infini!.vague);
});

test("CA-14 : le défi est figé pour la journée, et un seul essai", () => {
  let s = ouvrirDefi(neuve(), moteur, contenu, "2026-12-27");
  assert.equal(ouvrirDefi(s, moteur, contenu, "2026-12-27"), s);
  assert.equal(etatDefi(s), "a-jouer");
  s = tirer(s, 160, "defi");
  assert.equal(etatDefi(s), "en-cours");
  while (s.parties.defi!.etat.issue.etat === "en-cours") s = tirer(s, 160, "defi");
  assert.equal(etatDefi(s), "rate");
  assert.equal(ouvrirDefi(s, moteur, contenu, "2026-12-27"), s, "aucune nouvelle partie le même jour");
  assert.equal(ouvrirDefi(s, moteur, contenu, "2026-12-25"), s, "la date qui recule un peu garde le dernier défi");
  assert.deepEqual(s.premiersEssais, [], "le défi n'entre pas dans les statistiques");
});

test("défi : commencé puis abandonné, il est raté ; jamais commencé, il ne compte pas", () => {
  const veille = ouvrirDefi(neuve(), moteur, contenu, "2026-12-26");
  assert.deepEqual(ouvrirDefi(veille, moteur, contenu, "2026-12-27").defi.historique, {});
  const suite = ouvrirDefi(tirer(veille, 160, "defi"), moteur, contenu, "2026-12-27");
  assert.deepEqual(suite.defi.historique, { "2026-12-26": "rate" });
  assert.equal(suite.defi.courant!.tableau, "d.1.2");
});

test("M5 : horloge avancée de deux mois puis corrigée : la date réelle reprend la main, sans second essai", () => {
  const finir = (s: Sauvegarde): Sauvegarde => {
    while (s.parties.defi!.etat.issue.etat === "en-cours") s = tirer(s, 160, "defi");
    return s;
  };
  let s = finir(ouvrirDefi(neuve(), moteur, contenu, "2027-01-02"));
  s = finir(ouvrirDefi(s, moteur, contenu, "2027-03-01"));
  assert.equal(ouvrirDefi(s, moteur, contenu, "2027-01-02"), s, "le 2 janvier est déjà joué : rien ne s'ouvre");
  assert.equal(prochainDefi(s, "2027-01-02"), "2027-01-03");
  const corrige = ouvrirDefi(s, moteur, contenu, "2027-01-03");
  assert.equal(corrige.defi.courant!.date, "2027-01-03");
  assert.equal(etatDefi(corrige), "a-jouer");
  assert.equal(corrige.defi.historique["2027-03-01"], "rate", "aucun résultat n'est effacé");
  assert.equal(ouvrirDefi(corrige, moteur, contenu, "2027-03-01"), corrige, "ni rejoué quand cette date arrive vraiment");
});

test("M5 : le prochain défi annoncé est bien celui qui s'ouvrira", () => {
  const s = ouvrirDefi(neuve(), moteur, contenu, "2026-12-27");
  assert.equal(prochainDefi(s, "2026-12-27"), "2026-12-28");
  assert.equal(prochainDefi(s, "2026-12-26"), "2026-12-28");
  assert.equal(prochainDefi(s, "2026-12-25"), "2026-12-28");
  for (const jour of ["2026-12-25", "2026-12-26", "2026-12-27"]) {
    assert.equal(ouvrirDefi(s, moteur, contenu, prochainDefi(s, jour)).defi.courant!.date, prochainDefi(s, jour));
  }
});

test("M6 : aucune partie réelle n'est prise pour une sauvegarde abîmée", () => {
  const verifier = (s: Sauvegarde): void => {
    const lue = lireSauvegarde({ lire: () => JSON.stringify(s), ecrire: () => undefined }, contenu);
    assert.deepEqual(lue, s);
  };
  let angle = 7;
  const suivant = (): number => (angle = (angle * 73 + 41) % 321);
  for (const { id } of tableauxExemples) {
    let s = ouvrirTableau(neuve(), moteur, contenu, id);
    for (verifier(s); s.parties.campagne!.etat.issue.etat === "en-cours"; verifier(s)) s = tirer(s, suivant());
  }
  let fins = 0;
  for (let graine = 1; graine <= 25; graine++) {
    let s = ouvrirInfini(neuve(), moteur, graine, true);
    for (verifier(s); s.parties.infini!.etat.issue.etat === "en-cours"; verifier(s)) s = tirer(s, suivant(), "infini");
    fins++;
  }
  assert.equal(fins, 25);
});

test("défi : réserve épuisée, la liste repart du tableau tiré", () => {
  let s = neuve();
  for (const jour of ["01", "02", "03", "04"]) s = ouvrirDefi(s, moteur, contenu, `2026-12-${jour}`);
  assert.deepEqual(s.defi.utilises, ["d.1.1"]);
});

test("sauvegarde illisible ou d'une autre version : mise de côté, on repart de zéro", () => {
  for (const texte of ["{abîmé", "null", '{"version":2}']) {
    const donnees = new Map([[CLE_SAUVEGARDE, texte]]);
    const magasin: Magasin = { lire: (c) => donnees.get(c) ?? null, ecrire: (c, v) => void donnees.set(c, v) };
    assert.deepEqual(lireSauvegarde(magasin, contenu), neuve());
    assert.equal(donnees.get(CLE_SECOURS), texte);
  }
});

test("une partie abîmée est abandonnée sans toucher à la progression", () => {
  const s = tirer(ouvrirTableau(neuve(), moteur, contenu, "c0.1.6"), 160);
  const abimee = JSON.stringify({ ...s, parties: { ...s.parties, campagne: { etat: { mode: "campagne" }, angles: [] } } });
  const lue = lireSauvegarde({ lire: () => abimee, ecrire: () => undefined }, contenu);
  assert.equal(lue.parties.campagne, null);
  assert.deepEqual(lue.resultats, s.resultats);
  const saine = lireSauvegarde({ lire: () => JSON.stringify(s), ecrire: () => undefined }, contenu);
  assert.deepEqual(saine, s, "aller-retour sans perte");
});

test("contenu changé : les victoires restent, les premiers essais repartent", () => {
  let s = ouvrirTableau(neuve(), moteur, contenu, "c0.1.6");
  for (const angle of tableau.solution) s = tirer(s, angle);
  const lue = lireSauvegarde({ lire: () => JSON.stringify(s), ecrire: () => undefined }, { ...contenu, signature: "autre" });
  assert.deepEqual(lue.resultats["c0.1.6"], { premierEssai: "aucun", gagne: true, essais: 1, anglesPremierEssai: [] });
  assert.deepEqual([lue.premiersEssais, lue.contenu], [[], "autre"]);
});

test("petites fonctions", () => {
  assert.equal(dateLocale(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  const s = marquerVues(neuve(), ["mur"]);
  assert.equal(marquerVues(s, ["mur"]), s);
});
