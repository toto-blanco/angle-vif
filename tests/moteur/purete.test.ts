import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const dossier = new URL("../../src/moteur/", import.meta.url);
/** Code sans commentaires. */
const lire = (nom: string): string => readFileSync(new URL(nom, dossier), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

test("le moteur est pur : ni hasard système, ni horloge, ni trigonométrie hors de la table", () => {
  const permises = new Set(["sqrt", "floor", "ceil", "round", "abs", "min", "max", "imul"]);
  for (const nom of readdirSync(dossier)) {
    const code = lire(nom);
    assert.doesNotMatch(code, /\bDate\b|\bperformance\b|\bcrypto\b|\bprocess\b|node:|\bwindow\b|\bdocument\b/, nom);
    for (const [, fonction] of code.matchAll(/\bMath\.(\w+)/g)) {
      const table = nom === "angles.ts" && ["cos", "sin", "PI"].includes(fonction!);
      assert.ok(table || permises.has(fonction!), `${nom} : Math.${fonction}`);
    }
    assert.doesNotMatch(code, /\*\*|\bMath\s*\[|=\s*Math\s*[;,)]/, nom);
  }
});

test("les joueurs simulés ne sont importés ni par le moteur ni par le contenu", () => {
  for (const nom of readdirSync(dossier)) assert.doesNotMatch(lire(nom), /joueurs/, nom);
});
