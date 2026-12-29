# Angle vif — architecture

Signatures : `src/contrat.d.ts`. Valeurs partagées : `src/constantes.ts`. Ces deux fichiers sont **gelés**. A = moteur, joueurs simulés, générateur. B = interface. † = mesuré ici sur une maquette jetable, non livrée.

## 1. Décisions

| Décision | Motif |
|---|---|
| TypeScript strict, exécuté tel quel par Node 22 ; esbuild pour la page | Même source pour l'app et le générateur |
| Simulation par événements, **trajectoire partagée** entre billes | Même chemin tant qu'aucune brique n'y disparaît : 6 à 21 µs par volée de 16 billes en médiane, 115 µs au 95ᵉ centile † (cible : 200 µs) |
| **Coins vifs** | 8 directions possibles par tir : calculable par le joueur, sans dérive d'arrondi. Écart visuel ≤ 0,06 case |
| Temps compté en cases parcourues | La vitesse d'affichage ne change jamais un résultat |
| Tour entier calculé au lâcher | L'état suivant est sauvegardé avant la première image |
| Plateau en Canvas 2D, menus en HTML/CSS | Texte net, zones tactiles gratuites |
| Grilles en texte lisible | Environ 60 Ko pour 360 tableaux, corrigibles à la main |

## 2. Fichiers et propriétaires

```
src/contrat.d.ts, constantes.ts        architecte (gelés)
src/exemples/tableaux.ts               un tableau par monde
src/exemples/tour.ts                   un tour réel complet, pour écrire l'animation
src/exemples/temoins.ts                48 premières volées chiffrées, pour vérifier le moteur
src/exemples/moteur-factice.ts         doublures de « moteur » et « contenu »
src/moteur/index.ts                 A  exporte « moteur » (ApiMoteur)
src/moteur/{angles,grille,volee,phase,partie,infini,hasard}.ts   A
src/joueurs/{reference,expert}.ts   A  jamais importés par l'app
src/contenu/index.ts                A  exporte « contenu » (ApiContenu)
src/contenu/tableaux.json           A  généré
outils/{generer,gabarits,interet,mesurer}.ts, contenu/mesures.json   A
outils/construire.mjs                  écrit et testé ; B ensuite
src/app/{index.html,styles.css,principal.ts,…}   B
src/app/branchement.ts              B  seul fichier qui importe « moteur » et « contenu »
tests/moteur/  A        tests/app/  B
```

B commence avec `export { moteur, contenu } from "../exemples/moteur-factice.ts"` ; à l'assemblage, seul `branchement.ts` change. Importer avec l'extension `.ts`, les types avec `import type`, le JSON avec `with { type: "json" }`.

## 3. Conventions

Unité : la case. x de 0 à 7 vers la droite, y de 0 (plafond) à 10 (sol) **vers le bas** ; positions = centres des billes. Colonnes 0 à 6, rangées 0 à 9 ; l'interface ajoute 1. Côtés et caps : 0 haut, 1 droite, 2 bas, 3 gauche. Triangles nommés par le coin de leur angle droit : `hg`, `hd`, `bd`, `bg`. Angles : indice 0 = 10° (à droite), 160 = vertical, 320 = 170°.

## 4. Algorithme de la volée (A)

Opérations permises : `+ - * /`, `Math.sqrt`, `floor`, `ceil`, `round`, `abs`, `min`, `max`, `imul`. `EPS = 1e-9`, `R = RAYON`.

**Directions.** Table pour i de 0 à 160 : `c = round(cos·1e9)/1e9`, `s` de même ; `d[i] = (c, −s)`, `d[320−i] = (−c, −s)`, et `d[160] = (0, −1)` exactement. Aucun autre appel trigonométrique : `angleVers` cherche dans la table le plus grand produit scalaire avec la direction du doigt.

**Zone de contact.** Le centre d'une bille ne peut entrer dans le carré `[X−R, X+1+R] × [Y−R, Y+1+R]`. Pour un triangle, on coupe ce carré par `m·(P − (X,Y)) ≤ h + R√2` :

| Forme | m | h | Rebond sur l'hypoténuse |
|---|---|---|---|
| hg | (1, 1) | 1 | (dx, dy) → (−dy, −dx) |
| hd | (−1, 1) | 0 | (dx, dy) → (dy, dx) |
| bd | (−1, −1) | −1 | (dx, dy) → (−dy, −dx) |
| bg | (1, −1) | 0 | (dx, dy) → (dy, dx) |

Sur les autres faces, le rebond inverse dx ou dy.

**Entrée dans une zone.** Pour chaque face de normale n : si `d·n < 0`, la distance s à cette face est une borne d'entrée ; si `d·n > 0`, une borne de sortie ; si `d·n = 0`, il n'y a contact que si P est strictement du bon côté (à EPS près). `sE` = plus grande entrée, `sS` = plus petite sortie. Contact si `sE ≥ −EPS` et `sE < sS − EPS`, à la distance `max(0, sE)`. Les **faces actives** sont celles dont l'entrée vaut `sE` à EPS près.

**Prochain contact d'une bille.**

1. Bords : parois à x = R et 7 − R, plafond à y = R, sol à y = 10. Seuls comptent ceux vers lesquels la bille avance.
2. Rangées, dans le sens du mouvement : pour la rangée j, calculer l'intervalle de s où y est dans `[j−R, j+1+R]`, en déduire l'intervalle de x élargi de R, tester ces colonnes. S'arrêter dès que l'entrée de la rangée dépasse le meilleur s + EPS. Si dy = 0 : les rangées qui contiennent `y ± R`.
3. Portails : intersection avec le cercle de rayon 0,35, seulement si la bille va vers le centre. Garder la plus petite racine ; ignorer un discriminant ≤ EPS (tangence).

On garde **tous** les contacts à EPS du plus proche. Un portail n'est jamais simultané avec une pièce, puisque 0,35 + 0,14 < 0,5.

**Portail.** Position translatée d'un centre à l'autre, direction inchangée. Le segment suivant ignore le disque de sortie, et lui seul.

**Contacts simultanés.**

1. Trier : rangée la plus basse, puis colonne la plus à gauche ; les bords en dernier.
2. `d' = d`. Parcourir les contacts à une seule face active : si `d'·n < 0`, réfléchir. Recommencer jusqu'à stabilité ; si le quatrième passage réfléchit encore, `d' = −d`.
3. Contacts à plusieurs faces actives (coins) : si `d'` entre encore par toutes ces faces, `d' = −d`.
4. Seule la première pièce de la liste est touchée. Sa face est l'active qui maximise `n·d'` ; à égalité, la blindée. Face blindée : aucun dégât.

**Trajectoire partagée.** Un nœud contient position, direction, distance depuis le tir, portail ignoré et son prochain contact mémorisé. L'instant du contact vaut `bille × 0,5 + distance`. Un contact mémorisé reste valable :

- s'il ne concerne qu'une pièce, tant qu'elle existe ;
- s'il en concerne plusieurs, tant qu'aucune brique n'a disparu depuis son calcul ;
- s'il ne concerne qu'un bord ou un portail, toujours.

**File.** Clé = `round(t·1e9)`, puis numéro de bille ; un balayage linéaire suffit pour 20 billes. En retirant une bille :

1. si le contact de son nœud n'est plus valable, le recalculer depuis ce nœud et remettre la bille en file ;
2. **piège** : une autre bille a pu recalculer ce nœud entre-temps. Recalculer la clé ; si elle a changé, remettre en file ;
3. sinon, appliquer le contact et avancer au nœud suivant.

**Fins.**

- Le compteur sans dégât est propre à chaque bille. Bords, murs, blindages et portails l'augmentent ; un dégât le remet à 0. À 25, chute verticale jusqu'à y = 10, à la même vitesse.
- L'échéance `DUREE_MAX` se traite avant tout événement de clé supérieure : chaque bille encore en vol tombe depuis sa position à cet instant.
- La dernière brique cassée arrête tout, sauf en infini. Les trajets sont coupés à cet instant.
- Le premier « sol » de la file fixe le point de tir.

**Un seul code**, avec trace (l'app) ou sans (les joueurs), sur des tableaux typés réutilisés, sans allocation par contact.

**Phase des briques.** Une seule fonction sert à la phase réelle et à la prévision. Marcheuses : trier une fois, faire avancer la première qui le peut, **reprendre au début de l'ordre** ; celles qui n'ont pas bougé se retournent. En infini, la descente efface d'abord les murs et portails arrivés à l'indice 9, puis fait entrer la rangée.

## 5. Joueurs simulés, génération, calibrage (A)

**Valeur d'un état**, à minimiser : somme de `pv + 2` par brique après la phase ; victoire = −1000 − tirs restants ; ligne atteinte = 1e6. En infini, pondérer chaque brique par `1 + rangée/3`.

- **Référence** : un angle au hasard dans chacun de 24 secteurs égaux ; elle garde le meilleur, puis se trompe de −2 à +2 indices.
- **Expert** : 107 angles (un sur trois), affinés de ±2 autour des 4 meilleurs. Il garde 6 angles espacés d'au moins 3 indices et choisit celui dont le meilleur tir suivant, moyenné sur les erreurs −1, 0, +1, est le plus bas. Au dernier tir, il moyenne directement la valeur.
- **Mémoire** : un arbre d'états par tableau, dont les branches sont les angles joués.

**Pourquoi 24 angles.** Les specs disaient « meilleur tir du tour ». Or, sur des tableaux ratés à 38 % par un joueur qui balaie toute la plage, celui qui n'envisage que 15 angles échoue dans 53 à 71 % des cas, et 8 angles, 65 à 81 % †. Le besoin (3 à 4 ratés sur 10) porte sur un humain.

**Composition.** Un gabarit place des rôles, le monde choisit les pièces :

- *façade* : PV élevés, blindées ;
- *abri*, derrière un mur, un portail ou la façade : PV plus faibles, soigneuses avec au moins 2 voisines ;
- *renvoi* : triangles tournés vers une poche ;
- *vide* : couloirs, et au moins 2 cases libres devant une marcheuse.

Dix gabarits : coffre à une ouverture, couloir vers le plafond, chevrons, sablier, anneau et cœur, damier, escalier, îlots, peigne, toit. Symétrie : miroir, demi-tour, ou miroir rompu par 1 à 3 cases. Au plus 2 tableaux par gabarit dans un monde d'un cran. Un portail de chaque paire est atteignable du sol, l'autre mène à un abri.

**Intérêt** (880 volées, 25 ms †). ν = part des PV retirée au premier tour. À exiger :

| Mesure | Seuil | Raison |
|---|---|---|
| Meilleur ν | ≤ 0,65 | Pas de tir miracle |
| Écart avec l'angle médian | ≥ 0,25 | Viser compte |
| Largeur de la meilleure plage (≥ médiane + 70 % de l'écart) | ≥ 3 indices | Pas de coup de chance |
| Nombre de plages | 2 à 6 | Plusieurs idées |
| Retombée : écart de meilleur ν au 2ᵉ tir entre 7 départs | ≥ 0,05 | Le point de chute compte |
| Billes piégées | ≤ 5 % | Pas d'attente |

Score = 0,35·min(1, écart/0,6) + 0,25·min(1, largeur/6) + 0,2 si les plages sont dans 2 à 6 + 0,2·min(1, retombée/0,2). Si retirer la nouveauté change le meilleur ν de moins de 0,05, elle est décorative : rejet.

**Chaîne pour un tableau.**

1. Composer jusqu'à obtenir 6 compositions admissibles ; garder les 2 meilleures.
2. Régler l'échelle des PV par dichotomie, sur 40 parties de la Référence (cible ±10 points).
3. Revérifier l'intérêt, puis mesurer sur 200 parties, avec une graine neuve.
4. Expert sur 200 parties (≥ 50 %). Solution = Expert sans erreur, sinon recherche en faisceau de largeur 30. Refuser une solution en moins de 3 tirs.
5. Distance : parmi les cases occupées par l'un ou l'autre tableau, au moins 40 % diffèrent de type ou de forme, tous crans du monde confondus.

Cible d'un tableau = cible du monde + (−8, −6, −4, −2, 0, 0, 2, 4, 6, 8) selon son numéro, + 5 au cran 1, + 10 au cran 2. Défis : 40 partout.

**Budget.** Mesuré : 0,9 à 2,3 s par tableau, deux processus en parallèle, sans sélection d'intérêt †. Estimé avec : 4 à 6 s, soit **12 à 18 minutes pour les 360 tableaux**. Aucune réduction nécessaire. Par sécurité, le générateur écrit au fil de l'eau dans `contenu/cache/`, sait reprendre, et suit cet ordre : campagne, 90 défis, cran 1, cran 2, 90 autres défis. À 38 minutes, il s'arrête et liste les manques.

**Avalanche** (version 1.2). Même code que l'infini, avec une autre règle dans `infini.ts` : bonus, PV, nouveautés. Le bonus est un disque que la recherche de contacts traite comme un portail sans saut : le nœud « ramassage » continue tout droit et reste partagé par les billes suivantes. `billes` fait partie de l'état et grandit. L'aperçu arrête la simulation au contact demandé : son coût ne suit pas le nombre de billes.

**Infini.** Rangée = fonction pure de (graine, vague), aucun tirage conservé. Identifiant d'une pièce = 1 + colonne + 7 × numéro d'entrée de sa rangée. PV moyens = a + b·vague ; régler b jusqu'à une médiane de 25 à 35 vagues.

## 6. Interface et sauvegarde (B)

- **Lâcher** : `jouerTour`, écriture de la sauvegarde, puis animation.
- **Animation** : un curseur par bille dans son trajet ; appliquer les événements d'instant ≤ t. Deux triplets de même t = saut de portail.
- **Rendu** : un canvas pour les pièces, redessiné au changement, un autre pour billes et effets. Halos pré-dessinés, jamais de `shadowBlur` par image.
- **Chrome 90** interdit `roundRect`, `Array.at`, `structuredClone`, `createConicGradient`, `dvh`.
- **Infini** : la rangée suivante occupe y = −1 à 0, place à réserver.
- **Aide au lancer** : `reglages.aide` à `false`, `Jeu` ne demande plus d'aperçu au moteur et la scène trace la direction (`dessinerDirection`). Le moteur ne connaît pas ce réglage.
- **`surRetour`** rend `false` seulement à l'accueil.

**Sauvegarde.** Une clé `sauvegarde`, type `Sauvegarde`, `version: 1`. `parties[mode].etat`, état d'*après* le dernier tir, suffit à reprendre : l'application tuée en pleine volée rouvre sur le tour suivant ou l'écran de fin. JSON illisible ou version inconnue : copier sous `sauvegarde.secours`, repartir de zéro. `contenu.signature` changée : garder `gagne`, remettre `premierEssai` à « aucun », vider `premiersEssais`.

Le premier lâcher crée un résultat « en-cours » ; recommencer ou ouvrir un autre tableau le passe à « rate ». Changer de mode suspend sans perdre. Un défi commencé devient « rate » quand s'ouvre celui d'un autre jour ; si la date recule, réafficher le dernier.

## 7. Tests

| CA | Vérification | Qui |
|---|---|---|
| 01 | Aucune ressource externe (`construire.mjs`) ; permissions listées par `fabriquer.sh` | B |
| 03, 08 | `contenu.verifier()` sous Node et dans Chromium (le bouton des Réglages a été retiré en 1.4) | A, B |
| 04, 05 | 1 000 états au hasard : prévision = phase d'un `jouerTour` à 0 dégât | A |
| 06 | Un test par ligne « Cas limites » | A |
| Géométrie | Témoins ; comparaison à une version en force brute sans partage, 3 000 volées | A |
| Pureté | Le code du moteur ne contient ni `Math.random`, ni trigonométrie hors table, ni `Date` | A |
| 07 | Durée calculée depuis `duree` et les accélérations : au pire 7,7 s, et 3,9 s doigt posé | B |
| 09, 10, 15 | Rapport de `npm run mesures`, en échec hors tolérance | A |
| 11 à 14 | Playwright : défaite, Épreuve, page fermée en pleine volée, défi rejoué | B |
| 22 | Playwright : pixels du calque de visée, aide activée puis désactivée, dans les quatre modes | B |
| 16 à 18, 20 | Sur le téléphone, avec le joueur | Chef de projet |
| 02, 19 | Relecture des écrans ; recherche des mots bannis | B |

Playwright s'importe depuis `/opt/npm-tools/node_modules/playwright/index.mjs`. Fermer le navigateur dans un `finally`, sinon le test se bloque.

## 8. Scripts npm

`types`, `test`, `test:moteur`, `test:app`, `generer`, `mesures`, `construire` (→ `dist/`), `construire:essai` (→ `essai/`, expose `window.essai`), `apk` (tout, puis `fabriquer.sh`).

## 9. Ambiguïtés tranchées

Corrigées dans les specs : 24 angles pour la Référence ⚙ ; marcheuses, reprise au début de l'ordre ; aucun prochain coup au dernier tir ; coins vifs ; cibles des crans par monde (+ 5, + 10).

Tranchées ici :

- « 15 s simulées » = 210 cases, même si la vitesse est réglée.
- Pièce et bord touchés ensemble : la pièce compte, les deux font rebondir.
- Aperçu : un bord compte comme rebond, un portail non.
- L'arrêt brutal est CA-13 (la commande citait CA-15).

## 10. Risques

1. **La Référence reste une hypothèse.** De 15 à 60 angles envisagés, l'échec varie d'environ 20 points †. CA-20 donnera le vrai réglage, avec `anglesPremierEssai` ; recalibrer = changer un nombre et regénérer.
2. **Aperçu court du cran 1** : effet non simulé, l'échec réel dépassera sans doute la cible.
3. **Billes horizontales** : 25 contacts entre deux parois durent environ 6,5 s ; le seuil de 5 % limite le cas sans l'exclure.
4. **`ecrire` utilise `apply()`**, asynchrone : tuer l'application dans les millisecondes suivant le lâcher peut perdre le tir. `commit()` fermerait ce trou.
5. **Fluidité sur Fairphone 4** : invérifiable ici.
6. **`android/projet.conf` dit encore « Riposte »** : fixer nom et paquet avant la première installation, car changer de paquet perd la sauvegarde.
