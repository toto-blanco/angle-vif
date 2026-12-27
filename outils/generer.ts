/**
 * Génère les tableaux de src/contenu/tableaux.json.
 *   node outils/generer.ts                 reprend là où le cache s'est arrêté
 *   node outils/generer.ts --neuf          repart de zéro
 *   node outils/generer.ts --minutes 20    s'arrête au bout du temps donné (38 par défaut) et liste les manques
 *   node outils/generer.ts --graine 1      autre tirage pour les tableaux encore absents du cache
 *   node outils/generer.ts --purger        ôte d'abord du cache le moins possible de tableaux trop ressemblants
 * Le fichier embarqué n'est écrit qu'à la fin, d'un seul coup, et seulement s'il est complet.
 * Deux processus se partagent les mondes. Chacun relit le cache avant et après chaque tableau : si l'autre vient d'en
 * écrire un trop ressemblant, il recommence le sien.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Cran, FichierContenu, MesureTableau, Monde } from "../src/contrat.d.ts";
import { creerHasard, hacherTexte, melanger } from "../src/moteur/hasard.ts";
import { moteur } from "../src/moteur/index.ts";
import { cibleDe, DISTANCE_MIN, fabriquer, type Commande, type Fabrique } from "./fabrique.ts";
import { distance, silhouette } from "./gabarits.ts";
import { contourDe, pairesTropProches, type Repere } from "./variete.ts";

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
const ETAPES = [campagne(0), campagne(1), campagne(2), defis(1), defis(16)];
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

const groupeDe = (id: string): string => id.slice(0, id.indexOf("."));
const mondeDe = (id: string): string => id.split(".")[1]!;
const lotDe = (c: Commande): number => (c.cran === null ? Math.ceil(Number(c.id.split(".")[2]) / 15) : 0);
const repereDe = (f: Fabrique): Repere => ({ id: f.compact[0], contour: contourDe(moteur.lireGrille(f.compact[3])) });
const silhouetteDe = (f: Fabrique) => silhouette(moteur.lireGrille(f.compact[3]));

/** Le tableau respecte-t-il les règles de variété avec tous ceux du cache ? */
function varie(f: Fabrique, faits: ReadonlyMap<string, Fabrique>): boolean {
  const s = silhouetteDe(f), moi = repereDe(f);
  return [...faits.values()].every((g) => g.compact[0] === f.compact[0]
    || (pairesTropProches([moi, repereDe(g)]).length === 0
      && (mondeDe(g.compact[0]) !== mondeDe(f.compact[0]) || distance(s, silhouetteDe(g)) >= DISTANCE_MIN)));
}

function travailler(mondes: readonly Monde[], echeance: number): void {
  for (const c of toutes(mondes)) {
    for (let tentative = 0; !lireCache().has(c.id); tentative++) {
      if (Date.now() > echeance) return;
      const faits = [...lireCache().values()], debut = Date.now();
      const duMonde = faits.filter((f) => mondeDe(f.compact[0]) === String(c.monde));
      const groupe = toutes([c.monde]).filter((d) => d.cran === c.cran && lotDe(d) === lotDe(c)).map((d) => ({ d, f: faits.find((f) => f.compact[0] === d.id) }));
      const duGroupe = groupe.flatMap(({ d, f }) => (f ? [{ f, cible: cibleDe(d) }] : []));
      const f = fabriquer(c, {
        monde: duMonde.map(silhouetteDe),
        autres: faits.map(repereDe),
        motifsDuMonde: duMonde.map((d) => d.mesure.gabarit),
        motifsDuCran: faits.filter((d) => groupeDe(d.compact[0]) === groupeDe(c.id)).map((d) => d.mesure.gabarit),
        motifsDuGroupe: duGroupe.map((d) => d.f.mesure.gabarit),
        derive: duGroupe.reduce((s, d) => s + d.cible - d.f.mesure.echecReference, 0) / Math.max(1, duGroupe.length),
      }, melanger(GRAINE, hacherTexte(c.id), Number(graineEnPlus), tentative));
      if (!f) { console.log(`${c.id.padEnd(8)} abandonné : relancer avec une autre graine (--graine 1)`); break; }
      if (!varie(f, lireCache())) continue;
      ecrire(`${cache}${c.id}.json`, JSON.stringify(f));
      console.log(`${c.id.padEnd(8)} ${f.mesure.gabarit.padEnd(11)} échec ${f.mesure.echecReference} (visé ${cibleDe(c)}), Expert ${f.mesure.succesExpert}, ${((Date.now() - debut) / 1000).toFixed(1)} s`);
    }
  }
}

/** Rang de priorité : on touche aux défis plutôt qu'aux crans, et aux crans plutôt qu'à la première campagne. */
const rang = (id: string): number => ["c0", "c1", "c2", "d"].indexOf(groupeDe(id));

/**
 * Plus petit ensemble trouvé de tableaux à refaire pour qu'il ne reste aucune paire trop proche. Dans une paire de rangs
 * différents, c'est le moins prioritaire qui part ; à rang égal, meilleur de nombreux tirages gloutons.
 */
function aRefaire(faits: ReadonlyMap<string, Fabrique>): string[] {
  const paires = pairesTropProches([...faits.values()].map(repereDe)), partis = new Set<string>();
  const hasard = creerHasard(GRAINE);
  for (let r = 0; r <= 3; r++) {
    for (const { a, b } of paires) {
      if (partis.has(a) || partis.has(b) || rang(a) === rang(b)) continue;
      if (Math.max(rang(a), rang(b)) === r) partis.add(rang(a) > rang(b) ? a : b);
    }
    const internes = paires.filter(({ a, b }) => rang(a) === r && rang(b) === r && !partis.has(a) && !partis.has(b));
    let mieux: Set<string> | null = null;
    for (let i = 0; i < 3000; i++) {
      const choix = new Set<string>();
      for (let restantes = internes; restantes.length > 0;) {
        const degres = new Map<string, number>();
        for (const p of restantes) for (const id of [p.a, p.b]) degres.set(id, (degres.get(id) ?? 0) + 1);
        const [id] = [...degres].map(([nom, d]) => [nom, d + 1.5 * hasard()] as const).reduce((x, y) => (y[1] > x[1] ? y : x));
        choix.add(id);
        restantes = restantes.filter((p) => p.a !== id && p.b !== id);
      }
      if (!mieux || choix.size < mieux.size) mieux = choix;
    }
    for (const id of mieux ?? []) partis.add(id);
  }
  return [...partis].sort();
}

/** Écrit le fichier embarqué et les mesures s'il ne manque rien ; rend sinon les identifiants manquants. */
function assembler(): string[] {
  const faits = lireCache(), ordre = ETAPES.flatMap((e) => MONDES.flatMap(e));
  const manques = ordre.filter((c) => !faits.has(c.id)).map((c) => c.id);
  if (manques.length > 0) return manques;
  const presents = ordre.flatMap((c) => faits.get(c.id) ?? []);
  const lignes = presents.map((f) => JSON.stringify(f.compact));
  const entete: Omit<FichierContenu, "tableaux"> = {
    version: 1, signature: hacherTexte(lignes.join("\n")).toString(16).padStart(8, "0"), versionMoteur: moteur.version,
  };
  ecrire(`${racine}src/contenu/tableaux.json`, `${JSON.stringify(entete).slice(0, -1)},"tableaux":[\n${lignes.join(",\n")}\n]}\n`);
  const mesures: MesureTableau[] = presents.map((f) => f.mesure);
  ecrire(`${racine}contenu/mesures.json`, `[\n${mesures.map((m) => JSON.stringify(m)).join(",\n")}\n]\n`);
  return [];
}

async function diriger(minutes: number): Promise<void> {
  const echeance = Date.now() + minutes * 60_000, debut = Date.now();
  await Promise.all(PARTAGE.map((mondes) => new Promise<void>((finir, echouer) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), "--travail", mondes.join(","), String(echeance), "--graine", graineEnPlus], { stdio: "inherit" });
    p.on("exit", (code) => (code === 0 ? finir() : echouer(new Error(`Processus des mondes ${mondes.join(", ")} : code ${code}`))));
  })));
  const manques = assembler();
  console.log(`${360 - manques.length} tableaux sur 360, en ${((Date.now() - debut) / 60_000).toFixed(1)} min`);
  if (manques.length > 0) { console.log(`Fichier embarqué inchangé. Manquent : ${manques.join(" ")}`); process.exitCode = 1; }
}

const argument = (nom: string, defaut: string): string => { const i = process.argv.indexOf(nom); return i > 0 ? process.argv[i + 1]! : defaut; };
const graineEnPlus = argument("--graine", "0");
const [option, valeur, fin] = process.argv.slice(2);
mkdirSync(cache, { recursive: true });
if (option === "--travail") travailler(valeur!.split(",").map(Number) as Monde[], Number(fin));
else {
  if (process.argv.includes("--neuf")) { rmSync(cache, { recursive: true }); mkdirSync(cache); }
  if (process.argv.includes("--purger")) {
    const partis = aRefaire(lireCache());
    for (const id of partis) rmSync(`${cache}${id}.json`);
    console.log(`${partis.length} tableaux à refaire : ${partis.join(" ")}`);
  }
  await diriger(Number(argument("--minutes", "38")));
}
