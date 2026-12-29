# Angle vif — spécifications V1

Source : `00-besoins.md`, qui l'emporte en cas de conflit. ⚙ = valeur à calibrer ; le reste est ferme.

Le nom remplace « Riposte » : l'angle est le seul geste, « vif » dit le néon et les briques qui s'animent.

## 1. Promesse

Un casse-briques où chaque tir compte : d'abord un puzzle immobile, puis des briques qui s'animent en annonçant leur prochain coup. On calcule son angle, et on peut vraiment perdre.

**Le jeu ne fera pas :** raquette, réflexes, boss, boutique, pouvoirs, bonus, « continuer » après une défaite, publicité, compte, réseau, difficulté adaptée en secret.

## 2. Règles

### Plateau

- **7 colonnes × 10 rangées** (rangée 1 en haut) : cases d'environ 150 px, lisibles d'un coup d'œil.
- **Brique** : a des PV et au plus **un** comportement. Carrée, ou triangulaire (demi-case, rebond à 45°).
- **Mur** : indestructible, carré ou triangulaire, ne compte pas pour la victoire.
- **Portails** : une ou deux paires de disques (rayon 0,35 case). Quand le centre d'une bille entre dans l'un, elle passe au même endroit de l'autre, sans changer de direction ; elle n'est reprise qu'une fois ressortie.
- Chaque pièce occupe toute sa case, au départ en rangées 1 à 7.
- Chaque tableau fixe ses billes (12 à 20 ⚙) et ses tirs (4 à 8 ⚙).

### Déroulé d'un tour

1. **Viser.** Le tir part vers le doigt, de 10° à 170° par pas de 0,5° (321 tirs, les mêmes pour les joueurs simulés). Doigt ramené sous le sol : annulé.
2. **Lâcher.** Un tir est décompté. Les billes partent une à une du point de tir (au premier tour, milieu du sol).
3. **Rebonds.** Vitesse constante, sans gravité ni choc entre billes. Un contact retire 1 PV à une seule brique. À 0 PV, elle disparaît aussitôt.
4. **Victoire** dès qu'il ne reste aucune brique, même billes en vol (sauf en infini).
5. **Retombée.** La première bille au sol fixe le prochain point de tir.
6. **Plus de tir ?** Défaite.
7. **Phase des briques**, puis tour suivant. Mondes 1 à 3 : rien ne bouge, on vise aussitôt.

### Phase des briques : ordre fixe

| Ordre | Étape |
|---|---|
| 1 | Soigneuses : soins simultanés |
| 2 | Blindées : rotation |
| 3 | Marcheuses : déplacement |
| 4 | Mode infini : descente, nouvelle rangée |
| 5 | Brique en rangée 10 ou plus bas : **défaite** |

**Prochain coup affiché** = résultat exact de cette phase si la volée ne touchait rien. Au dernier tir, rien n'est affiché : aucune phase ne suivra.

### Cas limites

| Cas | Règle |
|---|---|
| Ordre des marcheuses | De bas en haut, puis de gauche à droite. La première dont la case visée est libre avance (une fois chacune), puis on reprend au début de l'ordre, jusqu'à ce que rien ne bouge. Une file avance donc ensemble. |
| Deux visent la même case | La première dans l'ordre la prend. |
| Marcheuse bloquée (pièce, bord, face à face) | Reste sur place et se retourne. |
| Soin | Plafonné aux PV de départ. Plusieurs soigneuses s'additionnent ; aucune ne se soigne elle-même. |
| Contact sur un coin | Coins vifs : la bille repart d'où elle vient. Face la plus proche de la direction du rebond ; à égalité, la face blindée. |
| Contact avec deux pièces | Une seule compte : la plus basse, puis la plus à gauche. |
| Bille piégée | Après 25 contacts ou passages de portail de suite sans dégât, ou 15 s simulées de volée, elle tombe droit au sol sans rien toucher (retombée valable). |
| Deux premières billes ensemble | La première lancée fixe le point de tir. |

## 3. Pièces

La couleur dit le rôle, le pictogramme la double. Fond `#0B0E1A` ; rouge `#FF3B4E` réservé au danger.

| Pièce | Monde | Couleur | Pictogramme |
|---|---|---|---|
| Brique simple | 1 | Bleu électrique `#4F7BFF` | Aucun |
| Mur | 2 | Gris mat `#3A4157` | Hachures, sans PV |
| Portail | 3 | Violet `#A78BFA` | Anneau numéroté I ou II |
| Blindée | 4 | Cyan `#22D3EE` | Barre épaisse sur une face |
| Soigneuse | 5 | Vert `#3DF07A` | Croix |
| Marcheuse | 6 | Orange `#FF8A1F` | Flèche |

| Brique | Comportement | Affiché avant le tir | Contre-jeu |
|---|---|---|---|
| Blindée (carrée) | Une face ignore les coups ; elle tourne d'un quart de tour horaire par tour | Face protégée, et la suivante en pointillé | Attendre, ou passer par le plafond |
| Soigneuse | +3 PV ⚙ aux 4 cases voisines | Traits vers les voisines, « +3 » | La casser d'abord |
| Marcheuse | Avance d'une case par tour (4 directions) | Case visée, ou demi-tour | La devancer, ou la laisser se bloquer |

Ordre choisi du moins au plus remuant : une face tourne, les PV remontent, enfin le plateau bouge.

## 4. Campagne

Six mondes de 10 tableaux, générés par algorithme puis filtrés par des joueurs simulés (§ 8). Le tableau 1 montre la nouveauté avec seulement des briques simples. Dès le tableau 4, elle se combine aux précédentes. Le dixième, l'**Épreuve**, les réunit toutes.

| Monde | Nouveauté | Entre deux tirs | Échec visé* |
|---|---|---|---|
| 1 Arêtes | Triangles, tirs comptés | Immobile | 25 % |
| 2 Parois | Murs | Immobile | 30 % |
| 3 Passages | Portails | Immobile | 35 % |
| 4 Volte | Blindées | Actif | 35 % |
| 5 Sève | Soigneuses | Actif | 40 % |
| 6 Dérive | Marcheuses, ligne du bas | Actif | 45 % |

*Premier essai du joueur simulé « Référence », en moyenne ; 35 % sur la campagne.

- **Avancer vite :** les 10 tableaux d'un monde ouvert se jouent dans tout ordre. Gagner l'Épreuve, même d'emblée, ouvre le monde suivant.
- **Crans :** gagner les six Épreuves ouvre le cran suivant, avec **60 nouveaux tableaux** (refaire les mêmes ramènerait l'ennui). Les contraintes s'ajoutent.

| Cran | Contrainte | Échec visé* |
|---|---|---|
| 1 | Aperçu arrêté au premier contact | 40 % |
| 2 | Un tir de moins que le calibrage normal | 45 % |

Cible par monde : celle du premier tableau, + 5 points au cran 1, + 10 au cran 2. L'échec est mesuré tir en moins déduit ; l'aperçu court, lui, échappe aux joueurs simulés.

## 5. Autres modes

**Infini** (ouvert d'emblée). 20 billes, tirs illimités, 3 rangées au départ. À chaque tour, tout descend (seule façon d'y perdre) et une rangée de 2 à 5 briques entre ; la suivante est visible en transparence. Une nouveauté toutes les 5 vagues, dans l'ordre des mondes ; les PV montent. Murs et portails s'effacent en rangée 10 ; une paire de portails entre sur une même rangée. Score : vagues survécues, record local. Durée visée : 5 à 10 min.

**Avalanche** (ouvert d'emblée ; demande du joueur, 27/12/2026). Tirs illimités, 10 billes et 3 rangées au départ. À chaque tour, tout descend d'une rangée et une nouvelle entre : 2 à 5 briques et un bonus « +1 ». La première bille qui touche le bonus le ramasse sans dévier ; le tir suivant compte une bille de plus, jusqu'à 300. Un bonus manqué descend, puis s'efface en rangée 10. PV moyens à la vague *v* : 12 + 1,2 *v* + 0,02 *v*² ⚙, donc plus vite que les billes. Carrés et triangles d'abord, puis une nouveauté toutes les 10 vagues : murs, portails, blindées, marcheuses. Pas de soigneuse : 3 PV rendus ne se verraient plus. Score : vagues survécues, record local. L'Infini garde ses 20 billes fixes.

**Défi du jour.** Un tableau, un essai, 40 % d'échec visé. La date le tire d'une réserve embarquée de 180 tableaux prouvés gagnables (30 par monde), parmi ceux dont toutes les nouveautés ont été rencontrées, sans répétition avant épuisement. Choix figé à la première ouverture du jour. Historique : calendrier réussi / raté.

**Ni étoiles ni score en campagne :** juste un anneau sur les tableaux gagnés au premier essai.

## 6. Écrans

- **Ouverture à froid :** logo « Total Bancal Games » (production fictive du joueur), 1,5 s au plus, fermé d'un toucher ; jamais au retour d'arrière-plan. Repris en bas des Réglages, au-dessus du numéro de version.
- **Premier lancement :** droit au tableau 1-1, avec « Glisse, vise, relâche ».
- **Accueil :** Continuer, Campagne (cran, mondes, tableaux), Infini, Avalanche, Défi du jour, Statistiques, Réglages.
- **Jeu :** tirs et billes en haut, bande de tir en bas, pause.
- **Fiche de pièce :** une phrase et une animation à la première rencontre ; relisible en pause.
- **Victoire :** tirs restants, Suivant.
- **Défaite :** le plateau reste visible.
  - Cause : « Tirs épuisés : il restait 2 briques, 14 PV » (en surbrillance) ou « Ligne atteinte : marcheuse, colonne 3 » (avec son trajet).
  - Compteurs non nuls : PV soignés, coups sur blindage.
  - Réessayer le même tableau (absent du défi).
- **Statistiques :** « Ratés au premier essai » sur les 20 derniers tableaux distincts, puis par monde et cran, cible en regard. Défi, infini et avalanche exclus ; records des deux derniers en bas.
- **Réglages :** sons, vibrations, effets, aide au lancer ; en bas, logo et mentions. Rien d'autre (demande du joueur, 29/12/2026 : section « Contenu » et bouton « Vérifier les tableaux » retirés).

Un essai commence au premier lâcher. Recommencer ou abandonner ensuite compte comme raté. Fermer l'app met en pause ; un tir lâché ne s'annule jamais.

## 7. Sensations

- **Aperçu :** trajet exact de la première bille jusqu'au deuxième rebond, portails compris.
- **Aide au lancer** (demande du joueur, 29/12/2026) : cet aperçu se désactive dans les Réglages, pour tous les modes et tous les crans ; choix conservé, activée par défaut. Désactivée, il ne reste sur le plateau qu'un petit trait devant la bille : il indique la direction, sa longueur est fixe (moins d'une case) et il ne dépasse jamais la rangée 10, donc ne dit rien de ce que la bille va toucher. Ni pointillé, ni points d'impact, ni brique éclairée, ni loupe. Le rapporteur, son aiguille et l'angle en degrés restent : collée à une paroi, la bille peut avoir son trait hors de l'écran. Aucun effet sur le tir, les règles ni la difficulté calibrée.
- **Vitesse :** 14 cases/s ⚙, ×2 après 3 s simulées, ×3 après 6 s ; doigt posé, ×4. Cela ne change jamais le résultat.
- **Identité :** chaque brique est un tube néon dont le contour s'éteint à mesure qu'elle perd ses PV ; PV au centre.
- **Danger :** rangée 10 rouge pulsée si une brique doit l'atteindre à la prochaine phase. Ligne absente des mondes 1 à 5.
- **Vibrations :** légère au lâcher et à la casse, double au danger, longue à la défaite.
- **Sons :** note montante au fil des contacts, timbre par pièce. Bouton haut-parleur visible sur l'accueil et pendant la partie : un toucher coupe ou remet le son, choix conservé (demande du joueur, 27/12/2026).
- **Confort :** sons, vibrations, effets, aide au lancer désactivables ; 3 éclairs par seconde au plus ; boutons principaux dans le tiers bas.

## 8. Critères d'acceptation

**Joueurs simulés**, 200 parties par tableau. *Expert* : anticipe plusieurs tours, erreur de visée ±0,5°. *Référence* : meilleur tir du tour parmi 24 angles envisagés ⚙ (un au hasard par secteur), erreur ±1°.

| N° | Critère |
|---|---|
| CA-01 | Tout fonctionne en mode avion ; aucune permission réseau. |
| CA-02 | Viser est la seule action qui influence une partie. |
| CA-03 | Mêmes tableau et angles : même résultat sur téléphone et dans le générateur (100 parties). |
| CA-04 | Mondes 1 à 3, tous crans : aucune pièce ne change entre deux tirs. |
| CA-05 | Prochain coup affiché = phase réelle après une volée sans effet (1 000 états au hasard). |
| CA-06 | Chaque ligne « Cas limites » a son test automatique. |
| CA-07 | Volée ≤ 8 s, ≤ 4 s doigt posé ; phase des briques ≤ 1 s. |
| CA-08 | Chaque tableau livré (campagne, crans, défis) a une solution enregistrée qui gagne au rejeu ; l'Expert gagne ≥ 50 % des parties. |
| CA-09 | Échec de la Référence par monde, cran et réserve de défis : cible ±5 points ; chaque tableau entre 10 et 70 %. |
| CA-10 | Une nouveauté par monde, dès le tableau 1. Deux tableaux d'un monde diffèrent sur ≥ 40 % des cases occupées. |
| CA-11 | Défaite : cause, surbrillance et compteurs exacts ; Réessayer permet de viser en ≤ 1 s. |
| CA-12 | Épreuve jouable dès l'ouverture du monde ; gagnée, elle ouvre le suivant ; les six ouvrent le cran. |
| CA-13 | App tuée en pleine volée, tous modes : le tir reste joué, la partie reprend. |
| CA-14 | Défi : même tableau toute la journée ; second essai impossible, même après redémarrage. |
| CA-15 | Infini : médiane de la Référence entre 25 et 35 vagues ; record conservé. |
| CA-16 | Capture en niveaux de gris : un testeur nomme les 6 pièces sans erreur. |
| CA-17 | Fairphone 4, 20 billes : 95 % des images en ≤ 16,7 ms ; démarrage ≤ 2,5 s. |
| CA-18 | Viser depuis le bord de l'écran ne déclenche pas le retour système. |
| CA-19 | L'interface dit « briques », « murs », « portails », sans vocabulaire de combat. |
| CA-21 | Avalanche : médiane de la Référence entre 40 et 55 vagues ; un bonus est ramassé si et seulement si une bille passe dessus, et ne dévie aucune bille ; sauvegarde d'avant la 1.2 relue sans perte. |
| CA-22 | Aide au lancer désactivée : dans les quatre modes, rien n'est dessiné sur les rangées 1 à 9 pendant la visée, seul le trait de direction paraît, et le tir suit l'angle visé. Le choix survit à un arrêt brutal ; une sauvegarde d'avant la 1.4 est relue sans perte, aide activée. |
| CA-20 | **Réel :** après 20 tableaux distincts, ratés au premier essai et cible des mondes joués diffèrent de 4 tableaux au plus. Sinon, recalibrer. |

## 9. Hors périmètre V1

Éditeur, partage, classement en ligne, sauvegarde distante, tablette, paysage, autres langues, musique.

**Ensuite :** cran 3 avec briques jumelles (à casser dans la même volée), fantômes (intangibles un tour sur deux), voleuses de billes ; rejeu de la dernière volée.
