/**
 * Rapport de calibrage (npm run mesures) : CA-08, CA-09, CA-10, variété des silhouettes, CA-15 et CA-21, avec des graines jamais vues par le générateur.
 * Sort en erreur si un critère est hors tolérance. « --rapide » : 50 parties par tableau, pour un coup d'œil.
 */
import { readFileSync } from "node:fs";
import { ECHEC_SUPPLEMENT, ECHEC_VISE, ECHEC_VISE_DEFI, NOUVEAUTES } from "../src/constantes.ts";
import type { Cran, FichierContenu, Monde, Tableau } from "../src/contrat.d.ts";
import { decoder } from "../src/contenu/decoder.ts";
import { contenu } from "../src/contenu/index.ts";
import { commencer } from "../src/joueurs/arbre.ts";
import { EXPERT } from "../src/joueurs/expert.ts";
import { jouerSansFin, mesurerJoueur } from "../src/joueurs/mesures.ts";
import { REFERENCE } from "../src/joueurs/reference.ts";
import { hacherTexte, melanger } from "../src/moteur/hasard.ts";
import { moteur } from "../src/moteur/index.ts";
import { distance, silhouette } from "./gabarits.ts";
import { contourDe, differenceExigee, differenceVisible } from "./variete.ts";

const rapide = process.argv.includes("--rapide");
const PARTIES = rapide ? 50 : 200, PARTIES_INFINI = rapide ? 100 : 500;
const GRAINE = 0x5eed;
const fichier = JSON.parse(readFileSync(new URL("../src/contenu/tableaux.json", import.meta.url), "utf8")) as FichierContenu;
const tableaux = fichier.tableaux.map(decoder);

const ecarts: string[] = [];
const exiger = (condition: boolean, message: string): string => { if (!condition) ecarts.push(message); return condition ? "ok " : "ÉCART"; };
const moyenne = (l: readonly number[]): number => l.reduce((s, x) => s + x, 0) / l.length;
const quantile = (l: readonly number[], q: number): number => [...l].sort((a, b) => a - b)[Math.floor(q * (l.length - 1))]!;

// ── CA-08 et CA-09 ──
interface Ligne { readonly t: Tableau; readonly echec: number; readonly expert: number }
const mesurer = (t: Tableau): Ligne => {
  const partie = commencer(moteur.creerPartie(t, "campagne")), graine = melanger(GRAINE, hacherTexte(t.id));
  return {
    t, echec: mesurerJoueur(partie, REFERENCE, PARTIES, graine).echec,
    expert: 100 - mesurerJoueur(partie, EXPERT, PARTIES, graine + 1).echec,
  };
};

const verification = contenu.verifier();
console.log(`CA-08  ${verification.total} solutions rejouées, ${verification.echecs.length} en échec  ${exiger(verification.echecs.length === 0, `CA-08 : solutions en échec : ${verification.echecs.join(" ")}`)}`);
exiger(verification.total === 360, `${verification.total} tableaux sur 360`);

console.log(`\nCA-09  Échec de la Référence, ${PARTIES} parties par tableau (visé, mesuré, bornes ; Expert : réussite la plus basse)`);
const parCran = new Map<string, number[]>();
const lignes: Ligne[] = [];
for (const groupe of ["c0", "c1", "c2", "d"]) {
  for (const monde of [1, 2, 3, 4, 5, 6] as const) {
    const du = tableaux.filter((t) => t.monde === monde && t.id.startsWith(`${groupe}.`)).map(mesurer);
    if (du.length === 0) continue;
    lignes.push(...du);
    const vise = groupe === "d" ? ECHEC_VISE_DEFI : ECHEC_VISE[monde as Monde] + ECHEC_SUPPLEMENT[Number(groupe[1]) as Cran];
    const echecs = du.map((l) => l.echec), m = moyenne(echecs), bas = Math.min(...echecs), haut = Math.max(...echecs);
    parCran.set(groupe, [...(parCran.get(groupe) ?? []), ...echecs]);
    const etat = exiger(Math.abs(m - vise) <= 5, `CA-09 : ${groupe}, monde ${monde} : ${m.toFixed(1)} % pour ${vise} %`);
    for (const l of du) {
      exiger(l.echec >= 10 && l.echec <= 70, `CA-09 : ${l.t.id} : ${l.echec} % d'échec`);
      exiger(l.expert >= 50, `CA-08 : ${l.t.id} : l'Expert ne gagne que ${l.expert} %`);
    }
    console.log(`  ${groupe.padEnd(2)} monde ${monde}  visé ${vise}  mesuré ${m.toFixed(1).padStart(4)}  [${bas} ; ${haut}]  Expert ≥ ${Math.min(...du.map((l) => l.expert))}  ${etat}`);
  }
}
console.log(`  Moyennes : ${[...parCran].map(([g, l]) => `${g} ${moyenne(l).toFixed(1)} %`).join(", ")}`);

// ── CA-10 ──
console.log("\nCA-10  Différence entre tableaux d'un même monde (minimum : 40 % des cases occupées)");
for (const monde of [1, 2, 3, 4, 5, 6]) {
  const du = tableaux.filter((t) => t.monde === monde).map((t) => ({ t, s: silhouette(t.pieces) }));
  let min = 1, paire = "";
  du.forEach((a, i) => du.slice(i + 1).forEach((b) => {
    const d = distance(a.s, b.s);
    if (d < min) { min = d; paire = `${a.t.id} et ${b.t.id}`; }
  }));
  const vedette = NOUVEAUTES[monde - 1]!, permises = NOUVEAUTES.slice(0, monde);
  const fautes = du.filter(({ t }) => !t.nouveautes.includes(vedette) || t.nouveautes.some((n) => !permises.includes(n)));
  const premiers = du.filter(({ t }) => /^c\d\.\d\.1$/.test(t.id) && t.nouveautes.length !== 1);
  const epreuves = du.filter(({ t }) => /^c\d\.\d\.10$/.test(t.id) && t.nouveautes.length !== monde);
  const etat = exiger(min >= 0.4 && fautes.length + premiers.length + epreuves.length === 0, `CA-10 : monde ${monde}`);
  console.log(`  monde ${monde}  ${vedette.padEnd(9)} minimum ${(100 * min).toFixed(0)} % (${paire})  ${etat}`);
}

// ── Variété des silhouettes, tous mondes confondus ──
console.log("\nVariété  Différence de silhouette, miroir compris (40 % dans un cran, 30 % entre crans ; défis : 30 % entre eux et avec c0)");
const reperes = tableaux.map((t) => ({ id: t.id as string, contour: contourDe(t.pieces) }));
for (const [ga, gb] of [["c0", "c0"], ["c1", "c1"], ["c2", "c2"], ["c0", "c1"], ["c0", "c2"], ["c1", "c2"], ["d", "d"], ["c0", "d"]] as const) {
  let min = 1, paire = "";
  for (const a of reperes) {
    if (!a.id.startsWith(`${ga}.`)) continue;
    for (const b of reperes) {
      if (!b.id.startsWith(`${gb}.`) || a === b) continue;
      const d = differenceVisible(a.contour, b.contour);
      if (d < min) { min = d; paire = `${a.id} et ${b.id}`; }
    }
  }
  const exigee = differenceExigee(`${ga}.`, `${gb}.`);
  console.log(`  ${ga}-${gb}`.padEnd(8), `minimum ${(100 * min).toFixed(0)} % pour ${100 * exigee} % (${paire})  ${exiger(min >= exigee, `Variété ${ga}-${gb} : ${paire}, ${(100 * min).toFixed(0)} %`)}`);
}

// ── CA-15 ──
const vagues = Array.from({ length: PARTIES_INFINI }, (_, i) => jouerSansFin(moteur.creerInfini(melanger(GRAINE, i)), melanger(GRAINE, i, 1)).vagues);
const mediane = quantile(vagues, 0.5);
console.log(`\nCA-15  Infini, ${PARTIES_INFINI} parties : médiane ${mediane} vagues (10 % : ${quantile(vagues, 0.1)}, 90 % : ${quantile(vagues, 0.9)})  ${exiger(mediane >= 25 && mediane <= 35, `CA-15 : médiane ${mediane}`)}`);
const pertes = Array.from({ length: 10 }, (_, i) => {
  const vivants = vagues.filter((v) => v >= 5 * i).length, perdus = vagues.filter((v) => v >= 5 * i && v < 5 * i + 5).length;
  return `${5 * i} : ${vivants ? Math.round((100 * perdus) / vivants) : "-"} %`;
});
console.log(`       parties perdues par tranche de 5 vagues, parmi celles qui y arrivent — ${pertes.join(", ")}`);

// ── CA-21 ──
const avalanches = Array.from({ length: PARTIES_INFINI }, (_, i) => jouerSansFin(moteur.creerAvalanche(melanger(GRAINE, i)), melanger(GRAINE, i, 1)));
const survies = avalanches.map((a) => a.vagues), medianeA = quantile(survies, 0.5);
console.log(`\nCA-21  Avalanche, ${PARTIES_INFINI} parties : médiane ${medianeA} vagues (10 % : ${quantile(survies, 0.1)}, 90 % : ${quantile(survies, 0.9)}), `
  + `${quantile(avalanches.map((a) => a.billes), 0.5)} billes à l'arrivée  ${exiger(medianeA >= 40 && medianeA <= 55, `CA-21 : médiane ${medianeA}`)}`);

console.log(ecarts.length === 0 ? "\nTous les critères sont tenus." : `\n${ecarts.length} écart(s) :\n  ${ecarts.join("\n  ")}`);
process.exitCode = ecarts.length === 0 ? 0 : 1;
