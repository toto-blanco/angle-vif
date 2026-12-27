<p align="center"><img src="docs/vignette.webp" alt="Angle vif" width="320"></p>

# Angle vif

Un jeu **Total Bancal Games**.

Casse-briques pour Android où chaque tir compte : d'abord un puzzle immobile, puis des briques qui s'animent en annonçant leur prochain coup.
Hors ligne, sans publicité, sans traceur, une seule permission (vibration).

![Accueil, visée, briques soigneuses et mode Avalanche](docs/apercu.webp)

- **Campagne :** 6 mondes de 10 tableaux, puis deux crans plus durs. Les 360 tableaux embarqués, défis compris, ont chacun une solution vérifiée.
- **Infini :** 20 billes, tirs illimités, tout descend.
- **Avalanche :** des « +1 » à attraper pour gagner des billes, face à des briques de plus en plus résistantes.
- **Défi du jour :** un tableau, un seul essai.

## Installer

Android 8 ou plus récent.

1. Télécharger `angle-vif.apk` depuis la [dernière version](https://github.com/toto-blanco/angle-vif/releases/latest).
2. L'ouvrir et autoriser l'installation depuis cette source.

**Mises à jour :** installer le nouvel APK par-dessus l'ancien, sans désinstaller, sinon la progression est perdue.
Pour être prévenu, ajouter `https://github.com/toto-blanco/angle-vif` dans [Obtainium](https://f-droid.org/packages/dev.imranr.obtainium.fdroid/).

Le détail de chaque version est dans [NOUVEAUTES.md](NOUVEAUTES.md).

## Organisation

| Dossier | Contenu |
|---|---|
| `docs/` | Besoins, specs, architecture, recette, licences |
| `src/moteur/` | Règles et trajectoires, sans affichage ni hasard caché |
| `src/app/` | Interface, rendu néon, sons, sauvegarde |
| `src/contenu/tableaux.json` | Les 360 tableaux, en grilles lisibles |
| `src/joueurs/`, `outils/` | Joueurs simulés, générateur, mesures de difficulté |
| `android/` | Enveloppe Android, icône, script de fabrication de l'APK |
| `tests/` | Tests du moteur et de l'interface |

## Refaire l'APK

Il faut Node 22.18 ou plus, et sous Debian ou Ubuntu :

```bash
sudo apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk-headless
npm ci
npm run construire && bash android/fabriquer.sh   # → livraison/angle-vif.apk
```

Pour une mise à jour, augmenter `CODE` et `VERSION` dans `android/projet.conf`.

**Clé de signature :** `android/signature.jks` et `android/signature.mdp` ne sont pas dans ce dépôt et ne doivent jamais y entrer.
Le script en crée une nouvelle s'ils manquent, mais un APK signé avec une autre clé ne s'installe pas par-dessus la version publiée.
Empreinte SHA-256 du certificat des versions publiées :
`e7fe036fd834dde9feb62a1bce8858139735680189d23b29f8b9c4427231b4dd`

## Tests

```bash
npm run types         # contrôle des types
npm run test:moteur   # règles, cas limites, 360 solutions rejouées
npm run test:app      # interface ; demande Playwright et Chromium (chemin en tête de tests/app/aides.ts)
npm run mesures       # difficulté et variété, environ 7 minutes
```

## Régler la difficulté

La cible est de 35 % de tableaux ratés au premier essai. Elle est tenue par un joueur simulé, « Référence », qui envisage
24 angles par tir puis vise à ± 1°. Si le joueur réel s'écarte nettement de la cible (écran Statistiques, après 20 tableaux) :

1. ajuster le nombre d'angles dans `src/joueurs/reference.ts` (plus d'angles = tableaux plus durs) ;
2. relancer `npm run generer`, puis `npm run mesures` ;
3. refaire l'APK. Les tableaux gagnés restent acquis.

## Licence

Angle vif, par toto blanco, est sous licence [Creative Commons BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr) :
réutilisation et modification permises en citant l'auteur, sans usage commercial, et en gardant la même licence. Texte complet : [LICENSE](LICENSE).

Deux exceptions :

- **La police embarquée**, dérivée de Saira, reste sous licence SIL OFL 1.1 : voir [docs/licences.md](docs/licences.md).
- **Le nom et le logo « Total Bancal Games »** ne sont pas couverts : tous droits réservés.
