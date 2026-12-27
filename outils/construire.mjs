/**
 * Assemble l'application en un seul fichier HTML autonome.
 *   node outils/construire.mjs           → dist/index.html  (livré)
 *   node outils/construire.mjs --essai   → essai/index.html (expose window.essai, jamais livré)
 *   --vers=DOSSIER                       → écrit ailleurs : chaque fichier de tests a sa propre page
 * Gabarit : src/app/index.html, avec les marques <!-- STYLE --> et <!-- SCRIPT -->.
 */
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const racine = fileURLToPath(new URL("..", import.meta.url));
const essai = process.argv.includes("--essai");

const version = /^VERSION="(.+)"$/m.exec(await readFile(`${racine}android/projet.conf`, "utf8"))?.[1];
if (!version) throw new Error("VERSION absente de android/projet.conf");

const commun = { bundle: true, write: false, minify: true, target: "chrome90", charset: "utf8", logLevel: "warning" };
const [script, style, page] = await Promise.all([
  build({ ...commun, entryPoints: [`${racine}src/app/principal.ts`], format: "iife", loader: { ".webp": "dataurl" }, define: { __ESSAI__: String(essai), __VERSION__: JSON.stringify(version) } }),
  // Une image ou une police oubliée fait échouer la construction au lieu de manquer sur le téléphone.
  build({ ...commun, entryPoints: [`${racine}src/app/styles.css`], loader: { ".woff2": "dataurl", ".svg": "dataurl" } }),
  readFile(`${racine}src/app/index.html`, "utf8"),
]);

const js = script.outputFiles[0].text;
const css = style.outputFiles[0].text;
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error("Balise fermante dans le code : la page serait coupée");
for (const marque of ["<!-- STYLE -->", "<!-- SCRIPT -->"]) {
  if (page.split(marque).length !== 2) throw new Error(`src/app/index.html doit contenir une fois ${marque}`);
}
// Remplacement par fonction : « $& » dans le code ne doit pas être interprété.
const html = page
  .replace("<!-- STYLE -->", () => `<style>${css}</style>`)
  .replace("<!-- SCRIPT -->", () => `<script>${js}</script>`);
if (/<(script|link|img)[^>]+(src|href)=["'](?!data:)/i.test(html)) throw new Error("Ressource externe dans la page");

const vers = process.argv.find((a) => a.startsWith("--vers="))?.slice("--vers=".length);
const dossier = vers ?? `${racine}${essai ? "essai" : "dist"}`;
await mkdir(dossier, { recursive: true });
await writeFile(`${dossier}/index.html`, html);
console.log(`${dossier}/index.html : ${(Buffer.byteLength(html) / 1024).toFixed(0)} Ko`);
