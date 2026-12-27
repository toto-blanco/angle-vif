/** Ce que les écrans attendent de l'application. */
import type { IdTableau, Mode, ModeSansFin, Monde, Nouveaute, Sauvegarde } from "../contrat.d.ts";
import type { Vibrations } from "./pont.ts";
import type { Sons } from "./sons.ts";

export type Ecran = "accueil" | "campagne" | "defi" | "statistiques" | "reglages";

export interface Application {
  readonly sauvegarde: Sauvegarde;
  readonly sons: Sons;
  readonly vibrations: Vibrations;
  /** Met à jour et écrit aussitôt. */
  enregistrer(s: Sauvegarde): void;
  aller(ecran: Ecran): void;
  /** Ouvre la campagne sur un monde précis. */
  allerAuMonde(cran: 0 | 1 | 2, monde: Monde): void;
  jouerTableau(id: IdTableau, depuisZero?: boolean): void;
  /** Bouton « Continuer » : une fin de partie que personne n'a vue (application tuée en pleine volée) passe d'abord. */
  continuer(id: IdTableau): void;
  finVue(mode: Mode): void;
  /** À appeler quand une partie devient jouable ou cesse de l'être : pause, reprise, fiche, fin. */
  signaler(): void;
  jouerSansFin(mode: ModeSansFin, nouvelle: boolean): void;
  jouerDefi(): void;
  /** Montre une fiche de pièce par-dessus l'écran courant. */
  fiche(piece: Nouveaute, fermer: () => void): void;
  teinter(accent: string): void;
  aujourdhui(): string;
}
