# Angle vif

Casse-briques à tirs comptés pour Android : hors ligne, sans publicité, sans traceur, une seule permission (vibration).

## Installer

Copier `angle-vif.apk` sur le téléphone, l'ouvrir, autoriser l'application qui l'ouvre à installer des applis inconnues.
Android 8 ou plus récent.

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

**Clé de signature :** `android/signature.jks` et `android/signature.mdp` ne sont pas sous git. Il faut les garder :
sans eux, Android refusera une nouvelle version par-dessus l'ancienne, et désinstaller efface la progression.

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
