# Recueil des besoins — nom de travail : « Riposte »

Source : échanges avec le joueur (un seul utilisateur, adulte, francophone), 27/12/2026.
Ce document fait foi. En cas de conflit, il l'emporte sur les specs et l'architecture.

## Contexte

- Téléphone : Fairphone 4, écran 1080 × 2340 (6,3"), sous /e/OS (Android sans services Google).
- Il joue à un casse-briques du type « viser puis lâcher une volée de billes » :
  grille d'environ 9 colonnes, briques carrées et triangulaires portant un nombre de points de vie,
  bonus « +billes », boosters payants. Il est au niveau 1087, avec 64 billes de départ, puis plus de 220 dans la volée.
- Il trouve ce jeu, et tous ceux qu'il a essayés, vite faciles et ennuyeux.

## Ce qui l'ennuie (ses réponses)

1. Aucun vrai risque de perdre.
2. Niveaux tous pareils : seuls les chiffres augmentent.
3. Pas de choix à faire : ni stratégie, ni progression intéressante.

## Ce qu'il veut (ses réponses)

| Sujet | Décision |
|---|---|
| Direction | Puzzle à tirs comptés + tactique contre des ennemis (briques qui bougent, se protègent, se soignent, boss) |
| **Comportement des briques** (précision du 27/12, 00 h 20 — prime sur la ligne ci-dessus) | **« Puzzle, puis briques actives »** : plateau **immobile** au début (la difficulté vient des formes, murs, portails et tirs comptés) ; comportements (avancer, se protéger, se soigner…) **seulement dans les mondes avancés** ; **aucun boss**. Le joueur a demandé « Pourquoi les ennemis ? » : dans l'interface et les specs, dire « briques », pas « ennemis » |
| Raquette / réflexes | **Éliminé explicitement** |
| Roguelike à améliorations | Non retenu |
| Choix dans le jeu | « Peu de choix. Ça doit être simple, mais de plus en plus compliqué avec mes niveaux » |
| Difficulté dans la durée | Paliers à débloquer + mode infini + défi du jour |
| Adaptation automatique à son niveau | Non retenue |
| Durée d'une partie | Variable selon le mode |
| Exigence | 3 à 4 tableaux sur 10 ratés au premier essai, « à son niveau » |
| Style | Néon sombre |

## Conséquences à respecter

- **Un seul geste : viser.** Pas de choix de billes, pas de pouvoirs à déclencher, pas d'arbre de compétences,
  pas de boutique. La profondeur vient de l'angle, du nombre limité de tirs et du comportement des ennemis.
- **La complexité s'introduit une nouveauté à la fois**, puis les nouveautés se combinent.
- **On peut vraiment perdre**, et la raison de la défaite doit être lisible.
- **Pas d'attente** : des volées courtes. Regarder 200 billes rebondir pendant une minute fait partie de l'ennui.
- Joueur expérimenté du genre : le début ne doit pas être un tutoriel de 30 niveaux faciles.

## Hypothèses prises par le chef de projet (non demandées par le joueur, à garder visibles)

- Hors ligne, sans publicité, sans traceur, sans achat, sans compte, sans permission réseau.
- Interface en français, portrait, jouable à un pouce.
- Identité visuelle originale : ne pas imiter les visuels, le nom, les icônes ni les niveaux d'un jeu existant.
