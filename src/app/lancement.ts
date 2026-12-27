/**
 * Logo de production, à l'ouverture à froid seulement. Le jeu se prépare dessous : rien n'attend la fin du logo,
 * et un toucher le ferme aussitôt.
 */
import { h } from "./dom.ts";
import logo from "./images/total-bancal-games.webp";

export const PRODUCTION = "Total Bancal Games";
/** Millisecondes à pleine visibilité, puis fondu (durée dans lancement.css). */
const POSE = 1100;
const FONDU = 260;
/** Image illisible ou décodage trop lent : le jeu passe devant quoi qu'il arrive. */
const SECOURS = 2500;

export const imageLogo = (): HTMLImageElement => h("img", { classe: "logo", attributs: { src: logo, alt: PRODUCTION, draggable: "false" } });

export function montrerLancement(): void {
  const image = imageLogo();
  const ecran = h("div", { classe: "lancement" }, image);
  let fini = false;
  const fermer = (): void => {
    if (fini) return;
    fini = true;
    ecran.classList.add("parti");
    document.body.classList.remove("au-lancement"); // l'enseigne de l'accueil s'allume maintenant
    setTimeout(() => ecran.remove(), FONDU);
  };
  document.body.classList.add("au-lancement");
  document.body.append(ecran);
  ecran.addEventListener("pointerdown", fermer);
  setTimeout(fermer, SECOURS);
  image.decode().then(() => {
    ecran.classList.add("pret");
    setTimeout(fermer, POSE);
  }, fermer);
}
