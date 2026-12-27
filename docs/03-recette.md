# Angle vif — recette indépendante

Version testée : `dist/index.html` (md5 `a2769179…`) et `essai/index.html` (md5 `34d87202…`), construits le 27/12/2026 à 02 h 24, identiques à la fin de la recette. Scripts et captures : `/tmp/recette/` (temporaire).

**Bilan : 1 défaut bloquant, 3 importants, 10 mineurs.**

## 1. Méthode et limites

- **Jeu réel** : Chromium sans écran, événements tactiles (CDP), 411 × 860 à densité 2,625 et 360 × 640 à densité 2. Pont Android simulé, mémoire conservée hors du navigateur pour pouvoir tuer la page.
- **Oracles** : volée et phase des briques réécrites pour la recette, sans importer le moteur. Elles ont été écrites après lecture du moteur ; pour les coins et les contacts simultanés, elles suivent les règles des specs **et** l'algorithme de l'architecture. Une erreur commune de lecture reste donc possible sur ces cas.
- **Non vérifiable ici** : tout ce qui dépend du téléphone (fluidité, démarrage, gestes système, encoche, vibrations et sons ressentis). Aucun émulateur.
- **Appuis longs** : le tactile simulé produit un clic même après un appui long. Sur Android, un appui de plus de 0,5 s environ n'en produit normalement pas. Les défauts concernés le signalent.
- **Mesure écartée** : un premier relevé d'échec, sur 6 parties par tableau avec un générateur aléatoire médiocre, donnait 7 % au monde 1. Refait sur 100 parties par tableau avec un vrai aléa : 26 %. Seul ce second chiffre est retenu.

## 2. Critères d'acceptation

| CA | Verdict | Preuve |
|---|---|---|
| 01 | Conforme | Aucune adresse web ni appel réseau dans `dist`. APK fabriqué dans une copie : seule permission, `VIBRATE`. |
| 02 | Conforme | Seul le lâcher modifie la partie. Mais un tir peut partir sans intention (défaut I2). |
| 03 | Conforme (Chromium) | 300 parties au hasard, empreinte et point de tir comparés après chaque tir entre Node et Chromium : 0 écart. À confirmer sur le téléphone par Réglages > Vérifier les tableaux. |
| 04 | Conforme | 1 070 états des mondes 1 à 3 (campagne, crans, défis) : aucun changement prévu entre deux tirs. |
| 05 | Conforme | 10 529 états (parties réelles et hasard) : prévision, phase réelle et oracle identiques, soins et ligne compris. |
| 06 | Conforme | Les 8 lignes du tableau ont chacune un test ; les 36 tests du moteur passent. |
| 07 | Conforme | Volée : 7,7 s au plus, 3,9 s doigt posé ; phase : 0,72 s au plus en campagne. Durées calculées, confirmées au chronomètre sur 24 tours. |
| 08 | Conforme | 360 solutions gagnantes dans Chromium. Expert ≥ 77,5 % sur chaque tableau. |
| 09 | Conforme | Calibrage complet relancé (200 parties par tableau) : tous les groupes à ±5 points, tableaux entre 15 et 63 %. Mondes 1 à 3 du départ recoupés avec un joueur réécrit. |
| 10 | Conforme à la lettre | Minimum 40 % dans chaque monde. Le contrôle ignore les miroirs et les autres mondes (défaut M2). |
| 11 | Conforme | 8 défaites (mondes 4 à 6, crans 0 à 2) : cause, briques, PV, soins et coups sur blindage égaux à l'oracle. Réessayer, puis visée active : 0,36 s. |
| 12 | Conforme | Épreuves 2 à 6 gagnées au toucher sur `dist`, d'emblée, dans les deux tailles ; l'Épreuve 6 ouvre le cran 1. |
| 13 | Conforme | Page tuée en pleine volée : reprise exacte en campagne, sur la volée gagnante d'une Épreuve et sur la volée perdante de l'infini. Défi en pleine volée non rejoué ici (couvert par un test existant). |
| 14 | Conforme | Défi perdu, page tuée, relancée : même tableau, aucun second essai. Minuit pendant la partie : résultat compté au bon jour. |
| 15 | Conforme | Médiane 31 vagues (10 % : 16 ; 90 % : 45), 500 parties. Record conservé après relance. |
| 16 | Conforme pour ce testeur | Captures en gris, deux tailles : les 6 pièces se distinguent par la forme seule. À confirmer par le joueur. |
| 17 | Non vérifiable ici | Au repos, aucune image calculée sur tous les écrans, sauf la fiche animée. Tas : 3,3 à 3,9 Mo après 184 tours. |
| 18 | Non vérifiable ici | Code cohérent avec la documentation Android ; voir M9. |
| 19 | Conforme | Recherche dans `dist` et lecture des écrans : aucun mot banni. |
| 20 | Non vérifiable ici | La statistique est exacte : séquence contrôlée à la main, 3 ratés sur 6 attendus et affichés ; 5 sur 20 sur une sauvegarde de 30 tableaux. |

Autres contrôles sans écart : 14 340 volées contre l'oracle (dégâts, blindage, durée, retombée, pièces) ; bouton retour sur chaque écran ; second doigt ignoré ; geste annulé par le système ; sortie par les bords ; rotation et redimensionnement en pleine volée ; aucune erreur console en jeu normal.

## 3. Défauts

### Bloquant

**B1. Le jeu se fige si l'application passe en arrière-plan pendant qu'une fiche de pièce est ouverte.**
- Étapes : ouvrir Parois 1 pour la première fois (fiche « Mur ») ; changer d'application, revenir ; toucher « Compris » ; viser, relâcher.
- Résultat : ni trajectoire ni volée. Le tir est décompté, l'état reste « tour » (12 s observées). Seuls Pause puis Reprendre débloquent. Même chose en fermant la fiche par le bouton retour. Reproduit 2 fois sur 2 ; témoin sans arrière-plan normal.
- Attendu : la partie reprend normalement après la fiche.
- Fichier probable : `src/app/jeu/jeu.ts`, lignes 112 et 221 : la scène est mise en pause, et la fermeture de la fiche ne la relance pas.

### Important

**I1. Le doigt qui accélère presse le bouton apparu dessous : une fiche se ferme sans avoir été lue.**
- Étapes : en infini, garder ou poser le doigt en bas de l'écran pendant la fin d'un tour, juste avant une nouveauté (vagues 4, 9, 14, 19, 24) ; lever le doigt.
- Résultat : « Compris » est pressé, la fiche disparaît et la pièce est notée comme vue. 5 fiches sur 5 avec appui prolongé, 4 sur 4 avec un appui de 0,2 à 0,45 s. En fin de partie, un doigt levé 0,5 s après la victoire presse « Suivant » ; levé après 0,1 s, non.
- Attendu : un doigt posé avant l'apparition d'un panneau ne presse rien.
- Réserve : sur le téléphone, seuls les appuis courts devraient déclencher le défaut. La fiche reste lisible en pause.
- Fichiers probables : `src/app/principal.ts` (`fiche`, aucune garde), `src/app/jeu/jeu.ts` (`GARDE_FIN`, 280 ms).

**I2. Un appui destiné à accélérer, posé juste après la fin de la volée, tire.**
- Étapes : dans un monde immobile, lâcher une volée ; poser le doigt sur le plateau 0 à 300 ms après la dernière bille ; tenir 0,3 s sans bouger ; lever.
- Résultat : un tir part vers le doigt, 8 fois sur 8. Tenu 0,15 s : aucun, 4 fois sur 4. La trajectoire s'affiche et l'annulation reste possible sous la ligne.
- Attendu : aucun tir sans intention de viser ; un tableau n'en compte que 4 à 8.
- Fichier probable : `src/app/jeu/geste.ts` (`MAINTIEN`, 240 ms). La protection prévue ne couvre que les appuis commencés pendant la phase des briques.

**I3. Le doigt qui roule en se levant change l'angle.**
- Étapes : tenir l'angle d'indice 200 pendant 0,5 s ; déplacer de 3 px par image sur 3 images ; lever.
- Résultat : le tir part à 198, soit 1° d'écart ; 197 avec 4 images de (3, 2) px. Un seul déplacement de 3 px est bien corrigé.
- Attendu : l'angle tenu, comme l'annonce le commentaire en tête du fichier.
- Réserve : l'ampleur réelle du roulis reste à constater au doigt.
- Fichier probable : `src/app/jeu/geste.ts` (`lever`) : seul l'angle immédiatement précédent est retenu.

### Mineur

| N° | Reproduction et résultat | Attendu | Fichier probable |
|---|---|---|---|
| M1 | Gagner Dérive Épreuve : « GAGNÉ » et « 3 tirs restants » se superposent à un portail et à un mur. 86 tableaux sur 150 (mondes 2 à 6) ont un mur ou un portail dans cette zone. | Texte dégagé | `jeu/jeu.ts`, ligne 320 |
| M2 | Comparer les grilles : c2.1.6 est le miroir exact des formes de c0.1.6. D'un monde à l'autre, 28 paires d'un même cran diffèrent sur moins de 40 % des cases (c2.1.2 et c2.3.2 : 8 % ; c0.4.5 et c0.5.8 : 19 %). | « 60 nouveaux tableaux » par cran | `outils/gabarits.ts` |
| M3 | Ouvrir le cran 1 : « Continuer », « Suivant » et l'en-tête disent « Arêtes 1 », comme au départ. | Savoir à quel cran on joue | `app/textes.ts` (`nomTableau`) |
| M4 | Commencer un défi, le quitter, laisser l'écran ouvert après minuit, toucher « Reprendre le défi » : un autre tableau s'ouvre et celui de la veille passe à raté, sans message. Conforme à l'architecture, mais le bouton dit autre chose. | Prévenir, ou nommer le nouveau défi | `app/principal.ts` (`jouerDefi`) |
| M5 | Ouvrir le défi avec une horloge avancée au 1er mars, puis la corriger au 2 janvier : le défi reste celui du 1er mars, donc aucun nouveau pendant deux mois. Après une date reculée, « Le prochain arrive demain » est faux. | Règle prévue pour un recul ; cas extrême non traité | `partie/session.ts`, ligne 115 |
| M6 | Sauvegarde en JSON valide mais incohérente (pièce hors plateau, tableau inconnu) : écran vide, à chaque lancement si le tableau est inconnu. JSON illisible : bien traité. Peu probable sur le téléphone. | « Une donnée abîmée n'empêche jamais de jouer » | `partie/sauvegarde.ts`, ligne 92 |
| M7 | Sur l'écran de défaite, réduire puis rétablir la hauteur (écran partagé) : plateau réduit, en-tête masqué. | Retour à la taille normale | `jeu/jeu.ts`, ligne 352 |
| M8 | Aperçu faux au deuxième rebond quand la bille revient par un portail sur une brique que les suivantes ont cassée : 2 cas sur 28 680, dont un seul visible à l'écran. | Trajet exact | `moteur/volee.ts` (`tracerPremiereBille`) |
| M9 | Lecture du code Android : (a) l'exclusion des gestes couvre toute la vue, menus compris, donc le geste retour y sera sans doute inactif tant que les barres sont masquées ; (b) l'écran ne se met jamais en veille, même à l'accueil ; (c) `onRenderProcessGone` absent : si le système tue le moteur web, l'application s'arrête, sans perte de partie. | À juger sur le téléphone | `android/…/MainActivity.java`, lignes 33, 60 et 72 |
| M10 | En 360 × 640, l'Épreuve est sous le bas de l'écran de campagne : il faut faire défiler. Sans effet sur le Fairphone 4. | Épreuve visible | `styles/ecrans.css` |

## 4. Enveloppe Android

Aucun plantage prévisible trouvé à la lecture pour Android 11 à 15 : l'API absente du SDK 23 passe par réflexion protégée, `onBackPressed` reste appelé avec la cible 34, la sauvegarde utilise `commit()` avant l'animation. `fabriquer.sh` fonctionne dans une copie : APK de 197 Ko, signatures v2 et v3 valides. Avec l'encoche, une bande noire est probable en haut, sans rien de coupé.

`livraison/` ne contient que `test.apk` (21 Ko, 00 h 17), antérieur au jeu : l'APK final reste à fabriquer et à essayer.

## 5. L'avis du joueur

- **Le début est exigeant.** Au monde 1, tirer au hasard perd 100 % des parties, envisager 8 angles en perd 57 %, 24 angles 26 %, 60 angles 11 %. Aucun tutoriel à subir. Un très bon viseur trouvera le monde 1 facile, mais l'Épreuve permet de le sauter.
- **L'attente est courte.** Volée médiane de 3,3 à 4,3 s selon le monde, environ 1 s doigt posé, puis visée immédiate dans les mondes immobiles. Une volée sur dix dépasse 5,3 à 7,1 s sans accélérer.
- **Les tableaux se distinguent bien à l'intérieur d'un monde.** D'un monde à l'autre, les mêmes silhouettes reviennent, surtout au cran 2 (M2) : c'est le point le plus proche de l'ennui décrit dans les besoins.
- **L'infini monte bien.** Aucune perte simulée avant la vague 10, puis 15 % entre 20 et 25, 35 % entre 30 et 35, 54 % entre 40 et 45. Les dix premières vagues sont calmes pour un habitué.
- **L'écran est net** : briques, prochain coup et cause de défaite se lisent sans effort.
