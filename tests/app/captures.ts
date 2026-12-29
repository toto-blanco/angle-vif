/** Captures de tous les écrans : node tests/app/captures.ts [dossier] [filtre]. Ce n'est pas un test : elles se regardent. */
import { mkdir } from "node:fs/promises";
import { dateLocale, lacher, ouvrirDefi } from "../../src/app/partie/session.ts";
import type { EtatPartie, IdTableau, Monde, Sauvegarde } from "../../src/contrat.d.ts";
import { avancee, finirTour, avecInfini, avecTableau, contenu, FAIRPHONE, GRAND, lireSauvegardeDe, moteur, ouvrirContexte, ouvrirNavigateur, ouvrirPage, PETIT, RACINE, tirer, viser } from "./aides.ts";
import type { Page } from "./aides.ts";

const dossier = process.argv[2] ?? `${RACINE}captures`;
const filtre = process.argv[3] ?? "";
type Taille = { width: number; height: number };
type Etape = (page: Page, taille: Taille) => Promise<void>;
interface Prise { readonly nom: string; readonly sauvegarde: Sauvegarde | null; readonly mener: Etape }

const bouton = (texte: string): string => `button:has-text("${texte}")`;
const continuer: Etape = async (page) => { await page.click(bouton("Continuer")); await page.waitForTimeout(650); };
const sansAide = (s: Sauvegarde): Sauvegarde => ({ ...s, reglages: { ...s.reglages, aide: false } });
const tableauDuMonde = (m: Monde): IdTableau => `c0.${m}.6`;
const auMonde = (m: Monde): Sauvegarde => avecTableau(avancee(m), tableauDuMonde(m));

/** Joue jusqu'à la fin avec les angles donnés, doigt posé pendant les volées. */
async function jouerTout(page: Page, taille: Taille, angles: readonly number[]): Promise<void> {
  for (const angle of angles) {
    const s = await lireSauvegardeDe(page);
    if (s.parties.campagne!.etat.issue.etat !== "en-cours" || (await page.isVisible(".fin"))) return;
    await tirer(page, taille, "campagne", angle);
    await finirTour(page);
    await page.waitForTimeout(80);
  }
}

/** Une partie infinie menée par des tirs corrects, jusqu'à la condition voulue. */
function infiniJusque(assez: (e: EtatPartie) => boolean, pas: number): Sauvegarde {
  const s = avecInfini(avancee(4));
  for (let graine = 1; graine < 80; graine++) {
    let etat = moteur.creerInfini(graine);
    for (let i = 0; i < 300 && etat.issue.etat === "en-cours"; i++) {
      if (assez(etat)) return { ...s, parties: { ...s.parties, infini: { etat, angles: [120] } } };
      let suivant = moteur.jouerTour(etat, 160).apres;
      let note = Infinity;
      for (let a = 4; a < 320; a += pas) {
        const apres = moteur.jouerTour(etat, a).apres;
        const n = apres.issue.etat === "perdue" ? 1e9 : apres.pieces.reduce((t, p) => t + ("pv" in p ? p.pv * (1 + p.rangee) : 0), 0);
        if (n < note) [suivant, note] = [apres, n];
      }
      etat = suivant;
    }
  }
  throw new Error("Aucune partie infinie ne convient");
}
/** Un tir dont l'aperçu traverse un portail avant son premier rebond. */
function angleParPortail(): number {
  const etat = moteur.creerPartie(contenu.tableau(tableauDuMonde(3)), "campagne");
  for (let a = 0; a <= 320; a++) {
    const t = moteur.apercu(etat, a, 2).trajet;
    if (t.length > 9 && t[3] === t[6]) return a;
  }
  return 163;
}
const infiniAvance = (vagues: number): Sauvegarde => infiniJusque((e) => e.infini!.vague >= vagues, 9);
/** Un tir à plat ne suffira pas : la prochaine descente atteint la ligne. */
const ligneMenacee = (): Sauvegarde => infiniJusque((e) => e.infini!.vague > 8 && moteur.jouerTour(e, 0).apres.issue.etat === "perdue", 40);
function avecHistorique(s: Sauvegarde): Sauvegarde {
  const historique: Record<string, "reussi" | "rate"> = {};
  const d = new Date();
  for (let i = 1; i < 24; i++) {
    const j = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i);
    if (i % 5 === 3) continue;
    historique[`${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, "0")}-${String(j.getDate()).padStart(2, "0")}`] = i % 3 === 0 ? "rate" : "reussi";
  }
  return { ...s, defi: { ...s.defi, historique } };
}

/** Il reste à lâcher le dernier tir de la solution. */
function avantVictoire(id: IdTableau, s: Sauvegarde): Sauvegarde {
  const t = contenu.tableau(id);
  const angles = t.solution.slice(0, -1);
  return { ...s, parties: { ...s.parties, campagne: { etat: moteur.rejouer(moteur.creerPartie(t, "campagne"), angles), angles } } };
}
const gagner: Etape = async (page, taille) => {
  await continuer(page, taille);
  const { etat, angles } = (await lireSauvegardeDe(page)).parties.campagne!;
  await tirer(page, taille, "campagne", contenu.tableau(etat.tableau!).solution[angles.length]!);
  await finirTour(page);
  await page.waitForTimeout(1300);
};
/** Un défi commencé hier et jamais fini. */
function defiDeLaVeille(): Sauvegarde {
  const d = new Date();
  const base = avancee(4);
  const s = ouvrirDefi(base, moteur, contenu, dateLocale(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)));
  return lacher(s, moteur, "defi", 200).sauvegarde;
}

const prises: Prise[] = [
  { nom: "01-premier-lancement", sauvegarde: null, mener: async (p) => { await p.waitForTimeout(700); } },
  { nom: "02-accueil", sauvegarde: avancee(3), mener: async (p) => { await p.waitForTimeout(1000); } },
  { nom: "03-campagne", sauvegarde: avancee(3), mener: async (p) => { await p.click(bouton("Campagne")); await p.waitForTimeout(200); } },
  { nom: "04-campagne-monde-ferme", sauvegarde: avancee(3), mener: async (p) => { await p.click(bouton("Campagne")); await p.click(".onglet:nth-child(5)"); await p.waitForTimeout(200); } },
  { nom: "05-campagne-cran-1", sauvegarde: avancee(2, 1), mener: async (p) => { await p.click(bouton("Campagne")); await p.waitForTimeout(200); } },
  ...([1, 2, 3, 4, 5, 6] as const).map((m): Prise => ({ nom: `1${m}-jeu-monde-${m}`, sauvegarde: auMonde(m), mener: continuer })),
  { nom: "20-visee", sauvegarde: auMonde(1), mener: async (p, t) => { await continuer(p, t); await viser(p, t, "campagne", 3.5, 232); await p.waitForTimeout(120); } },
  { nom: "21-visee-portail", sauvegarde: auMonde(3), mener: async (p, t) => { await continuer(p, t); await viser(p, t, "campagne", 3.5, angleParPortail()); await p.waitForTimeout(120); } },
  { nom: "22-visee-loupe", sauvegarde: auMonde(4), mener: async (p, t) => { await continuer(p, t); await viser(p, t, "campagne", 3.5, 140); await p.mouse.move(t.width * 0.62, t.height * 0.5, { steps: 4 }); await p.waitForTimeout(120); } },
  { nom: "23-annulation", sauvegarde: auMonde(2), mener: async (p, t) => { await continuer(p, t); await viser(p, t, "campagne", 3.5, 140); await p.mouse.move(250, t.height - 40, { steps: 4 }); await p.waitForTimeout(120); } },
  { nom: "28-visee-sans-aide", sauvegarde: sansAide(auMonde(1)), mener: async (p, t) => { await continuer(p, t); await viser(p, t, "campagne", 3.5, 232); await p.waitForTimeout(120); } },
  { nom: "29-visee-sans-aide-avalanche", sauvegarde: sansAide(avancee(6)), mener: async (p, t) => { await p.click(bouton("Avalanche")); await p.waitForTimeout(700); await viser(p, t, "avalanche", 3.5, 60); await p.waitForTimeout(120); } },
  { nom: "24-volee", sauvegarde: auMonde(1), mener: async (p, t) => { await continuer(p, t); await tirer(p, t, "campagne", 238); await p.waitForTimeout(1250); } },
  { nom: "25-volee-monde-5", sauvegarde: auMonde(5), mener: async (p, t) => { await continuer(p, t); await tirer(p, t, "campagne", 296); await p.waitForTimeout(1900); } },
  { nom: "26-deuxieme-tour", sauvegarde: auMonde(5), mener: async (p, t) => { await continuer(p, t); await tirer(p, t, "campagne", 296); await finirTour(p); await p.waitForTimeout(500); } },
  { nom: "30-victoire", sauvegarde: auMonde(1), mener: async (p, t) => { await continuer(p, t); await jouerTout(p, t, contenu.tableau(tableauDuMonde(1)).solution); await p.waitForTimeout(700); } },
  { nom: "33-victoire-monde-6", sauvegarde: avantVictoire("c0.6.10", avancee(6)), mener: gagner },
  { nom: "34-victoire-cran-1", sauvegarde: avantVictoire("c1.3.9", avancee(3, 1)), mener: gagner },
  { nom: "35-jeu-cran-1", sauvegarde: avecTableau(avancee(3, 1), "c1.3.10"), mener: continuer },
  { nom: "06-accueil-cran-1", sauvegarde: avecTableau(avancee(3, 1), "c1.3.10"), mener: async (p) => { await p.waitForTimeout(1000); } },
  { nom: "52-defi-nouveau-jour", sauvegarde: defiDeLaVeille(), mener: async (p) => { await p.click(bouton("Défi du jour")); await p.waitForTimeout(150); } },
  { nom: "31-defaite-tirs", sauvegarde: auMonde(4), mener: async (p, t) => { await continuer(p, t); await jouerTout(p, t, [160, 160, 20, 61, 100, 139, 203, 40]); await p.waitForTimeout(900); } },
  { nom: "27-danger", sauvegarde: ligneMenacee(), mener: async (p) => { await p.click(bouton("Infini")); await p.waitForTimeout(900); } },
  { nom: "32-defaite-ligne", sauvegarde: ligneMenacee(), mener: async (p, t) => { await p.click(bouton("Infini")); await p.waitForTimeout(500); await tirer(p, t, "infini", 0); await finirTour(p); await p.waitForTimeout(900); } },
  { nom: "40-infini", sauvegarde: infiniAvance(14), mener: async (p) => { await p.click(bouton("Infini")); await p.waitForTimeout(700); } },
  { nom: "50-defi", sauvegarde: avecHistorique(avancee(4)), mener: async (p) => { await p.click(bouton("Défi du jour")); await p.waitForTimeout(150); } },
  { nom: "51-defi-jeu", sauvegarde: avecHistorique(avancee(4)), mener: async (p) => { await p.click(bouton("Défi du jour")); await p.click(bouton("Jouer le défi")); await p.waitForTimeout(700); } },
  { nom: "60-statistiques", sauvegarde: avecHistorique(avancee(5)), mener: async (p) => { await p.click(bouton("Statistiques")); await p.waitForTimeout(150); } },
  { nom: "61-statistiques-vides", sauvegarde: { ...avancee(1), premiersEssais: [], infini: { record: 0, parties: 0 } }, mener: async (p) => { await p.click(bouton("Statistiques")); await p.waitForTimeout(150); } },
  { nom: "62-reglages", sauvegarde: avancee(2), mener: async (p) => { await p.click(bouton("Réglages")); await p.waitForTimeout(150); } },
  { nom: "63-reglages-sans-aide", sauvegarde: sansAide(avancee(2)), mener: async (p) => { await p.click(bouton("Réglages")); await p.waitForTimeout(150); } },
  { nom: "70-pause", sauvegarde: auMonde(6), mener: async (p, t) => { await continuer(p, t); await p.click('.entete [aria-label="Pause"]'); await p.waitForTimeout(250); } },
  ...(["triangle", "mur", "portail", "blindee", "soigneuse", "marcheuse"] as const).map((n, i): Prise => ({
    nom: `8${i + 1}-fiche-${n}`, sauvegarde: auMonde(6),
    mener: async (p, t) => { await continuer(p, t); await p.click('.entete [aria-label="Pause"]'); await p.click(`.pieces-connues button:nth-child(${i + 1})`); await p.waitForTimeout(1500); },
  })),
];

const MOYEN = { width: 390, height: 760 };
const tailles: readonly (readonly [string, Taille, number])[] = [["fairphone", FAIRPHONE, 2.625], ["360x640", PETIT, 2], ["430x930", GRAND, 2], ["390x760", MOYEN, 2]];
const voulues = process.env["TAILLES"]?.split(",") ?? ["fairphone", "360x640"];
const n = await ouvrirNavigateur();
try {
  for (const [nomTaille, taille, densite] of tailles) {
    if (!voulues.includes(nomTaille)) continue;
    await mkdir(`${dossier}/${nomTaille}`, { recursive: true });
    for (const prise of prises) {
      if (filtre && !new RegExp(filtre).test(prise.nom)) continue;
      const c = await ouvrirContexte(n, { taille, densite, sauvegarde: prise.sauvegarde });
      try {
        const page = await ouvrirPage(c);
        await prise.mener(page, taille);
        await page.screenshot({ path: `${dossier}/${nomTaille}/${prise.nom}.png` });
      } catch (e) {
        console.error(`${nomTaille}/${prise.nom} : ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
      } finally {
        await c.close();
      }
    }
  }
} finally {
  await n.close();
}
