# Angle vif — recette indépendante

**Bilan final : livrable.** Les 14 défauts de la première recette (1 bloquant, 3 importants, 10 mineurs) sont corrigés. La contre-recette n'a trouvé aucun nouveau défaut bloquant ni important, seulement cinq remarques sans gravité (§ 4). Restent les points que seul le téléphone peut trancher (§ 5).

| | Première recette | Contre-recette |
|---|---|---|
| Version | `dist` md5 `a2769179…`, 02 h 24 | `dist` md5 `9eac0037…`, 03 h 30 |
| APK | Aucun | `livraison/angle-vif.apk`, md5 `a78a97ff…` ; sa page est identique à `dist` |
| Scripts et captures (temporaires) | `/tmp/recette/` | `/tmp/recette2/` |

## 1. Méthode et limites

- **Jeu réel** : Chromium sans écran, événements tactiles, 411 × 860 et 360 × 640. Pont Android simulé, mémoire conservée hors du navigateur pour pouvoir tuer la page.
- **Oracles** : volée et phase des briques réécrites pour la recette, sans importer le moteur. Elles ont été écrites après lecture du moteur ; pour les coins et les contacts simultanés, elles suivent aussi l'algorithme de l'architecture. Une erreur commune de lecture reste possible sur ces cas.
- **Contre-recette** : mes scripts de reproduction rejoués, pas les tests du codeur. Celui du défi a été réécrit, car le comportement attendu a changé.
- **Java** : relu et contrôlé dans l'APK, jamais exécuté. Aucun émulateur ici.
- **Appuis longs** : le tactile simulé produit un clic même après un appui long, contrairement à Android. Les essais sont donc plus sévères que le téléphone.

## 2. Critères d'acceptation (version finale)

| CA | Verdict | Preuve |
|---|---|---|
| 01 | Conforme | Aucune adresse web dans la page de l'APK ; seule permission, `VIBRATE`. |
| 02 | Conforme | Seul le lâcher modifie la partie ; plus de tir sans glissement. |
| 03 | Conforme (Chromium) | 300 parties au hasard comparées entre Node et Chromium après chaque tir : 0 écart. À confirmer par Réglages > Vérifier les tableaux (bouton retiré en 1.4.0). |
| 04 | Conforme | 1 063 états des mondes 1 à 3 : aucun changement entre deux tirs. |
| 05 | Conforme | 10 527 états : prévision, phase réelle et oracle identiques. |
| 06 | Conforme | Les 8 lignes du tableau ont chacune un test ; tous les tests du moteur passent. |
| 07 | Conforme | Au plus 7,7 s par volée, 3,9 s doigt posé, par calcul ; confirmé au chronomètre sur 24 tours. |
| 08 | Conforme | 360 solutions gagnantes dans Chromium ; Expert ≥ 77,5 % sur chaque tableau. |
| 09 | Conforme | Calibrage complet relancé sur les nouveaux tableaux : groupes à ±5 points, tableaux entre 15 et 62,5 %. |
| 10 | Conforme | Minimum 40 % dans chaque monde. En plus, miroirs et autres mondes compris : aucune paire d'un même cran sous 40 %. |
| 11 | Conforme | 8 défaites : cause, briques, PV et compteurs égaux à l'oracle. Réessayer, puis visée active : 0,33 s. |
| 12 | Conforme | Épreuves 2 à 6 gagnées d'emblée au toucher, sur la page de l'APK, dans les deux tailles ; le cran 1 s'ouvre. |
| 13 | Conforme | Page tuée en pleine volée : reprise exacte en campagne, sur une volée gagnante et sur la volée perdante de l'infini. Défi en pleine volée non rejoué ici. |
| 14 | Conforme | Même tableau et aucun second essai après relance ; minuit pendant la partie : résultat au bon jour. |
| 15 | Conforme | Médiane 31 vagues (10 % : 16 ; 90 % : 45), 500 parties. |
| 16 | Conforme pour ce testeur | Captures en gris de la première version ; dessin des pièces inchangé. À confirmer par le joueur. |
| 17 | Non vérifiable ici | Au repos, aucune image calculée, sauf la fiche animée. Tas : 3,3 à 3,9 Mo après 102 tours. |
| 18 | Non vérifiable ici | Bords réservés à la visée pendant la partie seulement, d'après le code. |
| 19 | Conforme | Aucun mot banni dans la page de l'APK. |
| 20 | Non vérifiable ici | Statistique exacte sur une séquence contrôlée (3 ratés sur 6) et sur 30 tableaux (5 sur 20). |

Autres contrôles sans écart : 14 334 volées contre l'oracle ; bouton retour sur chaque écran ; second doigt ignoré ; sortie par les bords ; infini joué au toucher jusqu'à la vague 29 ; aucune erreur console en jeu normal.

## 3. Statut des défauts

| N° | Défaut de la première recette | Statut | Preuve de la contre-recette |
|---|---|---|---|
| **B1** | Jeu figé si l'application passe en arrière-plan pendant une fiche | **Corrigé** | Même scénario, avec « Compris » et avec le bouton retour : la volée se joue et se termine. |
| **I1** | Le doigt qui accélère ferme la fiche ou presse « Suivant » | **Corrigé** | Aucune fiche fermée seule en infini, ni avec 4 appuis courts ; victoire toujours affichée 0,5 s après. |
| **I2** | Un appui posé juste après la volée tire | **Corrigé** | 0 tir sur 12 cas ; un appui immobile de 2 s ne tire pas non plus. |
| **I3** | Le doigt qui roule en se levant change l'angle | **Corrigé** | 4 roulis, jusqu'à 4 images de (3, 2) px : l'angle 200 part à 200. |
| M1 | « GAGNÉ » par-dessus les murs et portails | Corrigé | Ils s'effacent ; vérifié avec et sans effets, et après reprise. |
| M2 | Tableaux trop ressemblants | Corrigé | 2 paires sous 40 % sur les 180 tableaux de campagne, contre 67 ; aucune dans un même cran. |
| M3 | Cran absent des noms | Corrigé | « Cran 1, Arêtes 1 » sur Continuer et Suivant ; cran sous le nom en jeu. |
| M4 | « Reprendre le défi » ouvre un autre tableau après minuit | Corrigé | L'écran annonce le nouveau défi et le raté de la veille, sans rien lancer. |
| M5 | Horloge avancée puis corrigée : défi bloqué | Corrigé | Retour au 2 janvier après le 1er mars : défi du 2 janvier. Prochaine date exacte. |
| M6 | Sauvegarde incohérente : écran vide | Corrigé | 9 cas incohérents : la partie abîmée est écartée, la progression reste. |
| M7 | Écran de fin réduit après un redimensionnement | Corrigé | Taille et en-tête rétablis, deux fois sur deux. |
| M8 | Aperçu faux après un portail | Corrigé | 0 écart sur 23 976 aperçus contre l'oracle. Coût : 1,4 ms au 99ᵉ centile, processeur ralenti six fois. |
| M9 | Geste retour, veille et arrêt du moteur web | Corrigé d'après le code | Signal « en jeu » exact dans 15 situations ; le reste est à voir sur le téléphone. |
| M10 | Épreuve hors de l'écran en 360 × 640 | Corrigé | Visible sans défiler dans quatre tailles d'écran, crans 0 et 1. |

## 4. Régressions cherchées et remarques

**Visée.** Un geste normal, rapide (3 images) ou réduit à un seul déplacement part à l'angle montré. 40 visées réparties sur toute la plage : aucune fausse. Un tir demande au moins 12 px de glissement ; dans les 0,6 s après un tour, 26 px. Ce n'est pas pénible : c'est environ 4 mm, une seule fois, et la suite du geste est normale.

Remarques, aucune ne justifie de retarder la livraison :

1. **Réglage fin de dernière seconde.** Un déplacement de 16 px au plus, commencé moins de 0,14 s avant le lever, est pris pour un roulis : la bille part à l'angle tenu avant (220) et non à celui affiché (218). C'est la contrepartie de I3, à juger au doigt.
2. **Petit geste après une hésitation.** Doigt immobile 0,3 s, puis 13 à 15 px, levé aussitôt : rien ne part. Aucun tir perdu.
3. **Aperçu écourté.** Quand le tir gagne avant le deuxième rebond, le tracé s'arrête en vol : 17 fois sur 188 tirs gagnants. Un joueur attentif peut en déduire que le tir gagne.
4. **Horloge reculée de plus de deux jours, puis rétablie sur un jour déjà joué.** L'accueil propose encore le défi de l'ancienne date. Aucun second essai du même jour.
5. **Clé de signature.** `android/signature.jks` et son mot de passe ne sont pas suivis par git. Sans eux, aucune mise à jour ne pourra remplacer l'application installée : les mettre à l'abri.

## 5. Enveloppe Android

Aucun plantage prévisible trouvé à la lecture pour Android 11 à 15 :

- l'accès à la vue est protégé partout après sa fermeture ;
- l'arrêt du moteur web recrée l'écran depuis la sauvegarde, et la méthode a la bonne signature dans l'APK ;
- la classe ajoutée pour compiler n'est pas embarquée ;
- `enJeu` repasse par le fil de l'interface.

Un seul risque théorique : si le moteur web échouait à chaque ouverture, l'écran se recréerait en boucle au lieu de s'arrêter. L'APK est signé (v2 et v3) et cible l'API 34.

**À vérifier sur le téléphone :** installation, fluidité et démarrage (CA-17), visée depuis les bords (CA-18), geste retour dans les menus, bande de l'encoche, vibrations, sons, puis CA-20 après 20 tableaux.

## 6. L'avis du joueur

- **Les tableaux se distinguent.** Sur 24 tableaux du cran 0 regardés en capture (numéros 1, 4, 7 et 9 de chaque monde), aucun ne donne l'impression d'en revoir un autre : croix, sablier, diagonale, arche, blocs asymétriques, îlots.
- **Le début est exigeant.** La Référence perd 25 % des parties au monde 1, 46 % au monde 6. Tirer au hasard perd presque toujours (mesuré sur la première version, même calibrage).
- **L'attente est courte.** Volée médiane de 3,3 à 4,3 s, environ 1 s doigt posé (première version, règles inchangées), puis visée immédiate.
- **L'infini monte bien**, mais ses dix premières vagues restent calmes pour un habitué.
