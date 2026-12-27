/**
 * Génère les tableaux de src/contenu/tableaux.json.
 *   node outils/generer.ts                 reprend là où le cache s'est arrêté
 *   node outils/generer.ts --neuf          repart de zéro
 *   node outils/generer.ts --minutes 20    s'arrête au bout du temps donné (38 par défaut) et liste les manques
 *   node outils/generer.ts --graine 1      autre tirage pour les tableaux encore absents du cache
 * Deux processus se partagent les mondes : la règle des 40 % de différence se vérifie ainsi sans se concerter.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Cran, FichierContenu, MesureTableau, Monde } from "../src/contrat.d.ts";
import { hacherTexte, melanger } from "../src/moteur/hasard.ts";
import { moteur } from "../src/moteur/index.ts";
import { cibleDe, fabriquer, type Commande, type Fabrique } from "./fabrique.ts";
import { silhouette } from "./gabarits.ts";

const racine = fileURLToPath(new URL("..", import.meta.url));
const cache = `${racine}contenu/cache/`;
const GRAINE = 20261227;
const PARTAGE: readonly (readonly Monde[])[] = [[5, 3, 1], [6, 4, 2]];
const MONDES: readonly Monde[] = [1, 2, 3, 4, 5, 6];

const serie = (n: number, depart = 1): number[] => Array.from({ length: n }, (_, i) => i + depart);
const campagne = (cran: Cran) => (monde: Monde): Commande[] =>
  serie(10).map((numero) => ({ id: `c${cran}.${monde}.${numero}`, monde, cran, numero }));
/** Les défis combinent toujours plusieurs pièces : recettes des tableaux 4 à 10. */
const defis = (depart: number) => (monde: Monde): Commande[] =>
  serie(15, depart).map((n) => ({ id: `d.${monde}.${n}`, monde, cran: null, numero: 4 + ((n - 1) % 7) }));
/** Dans l'ordre d'utilité, si le temps manque. */
const ETAPES = [campagne(0), defis(1), campagne(1), campagne(2), defis(16)];
const toutes = (mondes: readonly Monde[]): Commande[] => ETAPES.flatMap((etape) => mondes.flatMap(etape));

function lireCache(): Map<string, Fabrique> {
  const faits = new Map<string, Fabrique>();
  for (const nom of readdirSync(cache)) {
    if (!nom.endsWith(".json")) continue;
    const f = JSON.parse(readFileSync(cache + nom, "utf8")) as Fabrique;
    faits.set(f.compact[0], f);
  }
  return faits;
}

/** Écriture en deux temps : un lecteur ne voit jamais un fichier à moitié écrit. */
function ecrire(chemin: string, texte: string): void {
  writeFileSync(`${chemin}.partiel`, texte);
  renameSync(`${chemin}.partiel`, chemin);
}

function travailler(mondes: readonly Monde[], echeance: number): void {
  const faits = lireCache();
  for (const c of toutes(mondes)) {
    if (faits.has(c.id)) continue;
    if (Date.now() > echeance) return;
    const duMonde = [...faits.values()].filter((f) => f.compact[0].split(".")[1] === String(c.monde));
    const groupe = toutes([c.monde]).filter((d) => d.cran === c.cran && (c.cran !== null || Math.ceil(Number(d.id.split(".")[2]) / 15) === Math.ceil(Number(c.id.split(".")[2]) / 15)));
    const duGroupe = groupe.flatMap((d) => { const f = faits.get(d.id); return f ? [{ f, cible: cibleDe(d) }] : []; });
    const debut = Date.now();
    const f = fabriquer(c, {
      monde: duMonde.map((d) => silhouette(moteur.lireGrille(d.compact[3]))),
      motifsDuMonde: duMonde.map((d) => d.mesure.gabarit),
      motifsDuGroupe: duGroupe.map((d) => d.f.mesure.gabarit),
      derive: duGroupe.reduce((s, d) => s + d.cible - d.f.mesure.echecReference, 0) / Math.max(1, duGroupe.length),
    }, melanger(GRAINE, hacherTexte(c.id), Number(graineEnPlus)));
    if (!f) { console.log(`${c.id.padEnd(8)} abandonné : relancer avec une autre graine (--graine 1)`); continue; }
    faits.set(c.id, f);
    ecrire(`${cache}${c.id}.json`, JSON.stringify(f));
    console.log(`${c.id.padEnd(8)} ${f.mesure.gabarit.padEnd(11)} échec ${f.mesure.echecReference} (visé ${cibleDe(c)}), Expert ${f.mesure.succesExpert}, ${((Date.now() - debut) / 1000).toFixed(1)} s`);
  }
}

/** Écrit le fichier embarqué et les mesures ; rend les identifiants manquants. */
function assembler(): string[] {
  const faits = lireCache();
  const ordre = [campagne(0), campagne(1), campagne(2), defis(1), defis(16)].flatMap((e) => MONDES.flatMap(e));
  const presents = ordre.flatMap((c) => faits.get(c.id) ?? []);
  const lignes = presents.map((f) => JSON.stringify(f.compact));
  const entete: Omit<FichierContenu, "tableaux"> = {
    version: 1, signature: hacherTexte(lignes.join("\n")).toString(16).padStart(8, "0"), versionMoteur: moteur.version,
  };
  ecrire(`${racine}src/contenu/tableaux.json`, `${JSON.stringify(entete).slice(0, -1)},"tableaux":[\n${lignes.join(",\n")}\n]}\n`);
  const mesures: MesureTableau[] = presents.map((f) => f.mesure);
  ecrire(`${racine}contenu/mesures.json`, `[\n${mesures.map((m) => JSON.stringify(m)).join(",\n")}\n]\n`);
  return ordre.filter((c) => !faits.has(c.id)).map((c) => c.id);
}

async function diriger(minutes: number): Promise<void> {
  const echeance = Date.now() + minutes * 60_000, debut = Date.now();
  let nombre = -1;
  const surveiller = (): void => {
    const faits = lireCache();
    // Le fichier embarqué n'a de sens qu'avec la première campagne entière.
    if (faits.size === nombre || !MONDES.flatMap(campagne(0)).every((c) => faits.has(c.id))) return;
    nombre = faits.size;
    assembler();
  };
  const minuterie = setInterval(surveiller, 15_000);
  await Promise.all(PARTAGE.map((mondes) => new Promise<void>((finir, echouer) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), "--travail", mondes.join(","), String(echeance), "--graine", graineEnPlus], { stdio: "inherit" });
    p.on("exit", (code) => (code === 0 ? finir() : echouer(new Error(`Processus des mondes ${mondes.join(", ")} : code ${code}`))));
  })));
  clearInterval(minuterie);
  const manques = assembler();
  console.log(`${360 - manques.length} tableaux sur 360, en ${((Date.now() - debut) / 60_000).toFixed(1)} min`);
  if (manques.length > 0) { console.log(`Manquent : ${manques.join(" ")}`); process.exitCode = 1; }
}

const argument = (nom: string, defaut: string): string => { const i = process.argv.indexOf(nom); return i > 0 ? process.argv[i + 1]! : defaut; };
const graineEnPlus = argument("--graine", "0");
const [option, valeur, fin] = process.argv.slice(2);
mkdirSync(cache, { recursive: true });
if (option === "--travail") travailler(valeur!.split(",").map(Number) as Monde[], Number(fin));
else {
  if (process.argv.includes("--neuf") && existsSync(cache)) { rmSync(cache, { recursive: true }); mkdirSync(cache); }
  await diriger(Number(argument("--minutes", "38")));
}
