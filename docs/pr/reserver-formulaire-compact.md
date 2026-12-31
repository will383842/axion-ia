# Réservation d'un appel, étape 2 : formulaire court (téléphone et PC)

Branche : `fix/reserver-formulaire-compact` (depuis `main`). À ouvrir en **brouillon**.

## Pourquoi

Le formulaire de `/fr/appel/reserver` faisait 2 248 px de haut sur PC : 28 grosses cartes radio, et cinq questions
avant les coordonnées. On le raccourcit sans retirer de question, et on prévoit une mise en page pour le téléphone et
une pour le PC.

## Ce qui change (affichage seulement)

Fichier servi : `src/app/[locale]/appel/_v2027/FormulaireRdv2027.tsx` (version 2027, interrupteur `appel` allumé).
L'ancien `components/booking/FormulaireReservation.tsx` n'est servi qu'interrupteur éteint : il n'est **pas** modifié.

Ordre des blocs du rendez-vous public, chacun avec un petit titre discret :

1. **Vos coordonnées** (« * obligatoire » expliqué une fois, à droite du titre) : Prénom et nom + Entreprise ou
   organisation ; E-mail + Téléphone ; Votre site web (facultatif).
2. **Votre appel** : Visio / Téléphone en contrôle segmenté sur une ligne (48 px). Le titre du bloc sert de légende ;
   la question « Comment voulez-vous échanger ? » reste lue par les lecteurs d'écran.
3. **Votre entreprise** : secteur en `<select>` natif (option vide « Choisir… » non sélectionnable) ; taille en
   pastilles radio sur une ligne (« 1 à 9 », « 10 à 49 », « 50 et plus » à l'écran, libellé complet lu par les lecteurs
   d'écran) ; usage de l'IA en `<select>` ; tâches en zone de texte de 3 lignes. Sur PC, secteur et taille sont côte à côte.
4. « Comment nous avez-vous connu ? » en `<select>` ; « Un mot sur votre demande » replié dans un `<details>`
   (« Ajouter un mot sur votre demande »), ouvert d'office s'il contient déjà du texte ou une erreur.
5. Bouton « Réserver ce créneau » de 56 px (avant : 60), pleine largeur, puis la ligne de réassurance.

Les questions restent lues chez Calendly ; elles sont rangées par leur **sens** (`champDeLaQuestion`, déjà utilisé
pour le formulaire du Tour), jamais par leur position. Une question inconnue va dans « Votre entreprise », après les
quatre connues. Une question de taille de plus de 4 choix repasse en liste déroulante.

Mise en page (CSS seul, `public/refonte/pages/appel.css`) :

- **PC (900 px et plus)** : deux colonnes (formulaire à gauche, créneau et « Ce qui va se passer » à droite, collants) ;
  champs par paires ; h1 à 36 px au plus ; 16 px entre champs, 28 px entre blocs.
- **600 à 899 px** : une colonne large, champs par paires, créneau au-dessus du formulaire.
- **Téléphone (moins de 600 px)** : une colonne ; créneau en bandeau de deux lignes au-dessus du formulaire ;
  « Ce qui va se passer » après le bouton ; h1 à 28 px ; champs de 56 px à 16 px de texte (pas de zoom iOS).

## Ce qui ne change pas

- Aucun nom de champ, aucune valeur envoyée, aucun champ obligatoire en plus ou en moins ; mêmes champs cachés
  (créneau, locale, porte, consentement, suivi), même champ piège.
- `reserver/actions.ts`, la validation serveur et `server/calendly/reponses-du-tour.ts` : inchangés.
- Aucun nouveau paquet, aucun `use client`, aucun script : `<select>`, `<details>` et radios natifs. Pas de
  migration, ni workflow, ni Docker, ni `.env`.

## Hauteurs mesurées

Rendu statique du vrai composant (questions représentatives : secteur 12 choix, taille 3, usage de l'IA 4, tâches,
connu 9, site web) avec la vraie feuille, mesuré dans Chromium (police système de repli, pas Manrope : quelques
pixels d'écart possibles).

| Largeur  | Hauteur du `<form>` | Cible   |
| -------- | ------------------- | ------- |
| 1 920 px | 1 133 px            | ≤ 1 150 |
| 1 440 px | 1 133 px            |         |
| 768 px   | 1 133 px            |         |
| 390 px   | 1 451 px            | ≤ 1 500 |
| 360 px   | 1 472 px            |         |

À chaque largeur : aucun débordement horizontal, aucune cible de moins de 44 px, champs à 16 px au moins.

## Écarts à la version figée

- **Rendez-vous privés** (apporteur, salon, formateur, Tour) : même composant. Leur ordre est inchangé, mais leurs
  questions à choix passent aussi en listes déroulantes (et la taille en pastilles), comme demandé pour les tests qui
  cochaient les radios « secteur / connu / usage IA ».
- **« Vous êtes… »** : affiché seulement si le lien n'apporte pas `profil=client` (cas rare). Il reste en tête du
  formulaire, où son message de refus doit apparaître.
- **Aide du téléphone** (« Ou au format international… ») : masquée à l'écran sur PC aussi (elle l'était déjà au
  téléphone), toujours lue par les lecteurs d'écran grâce à `aria-describedby`. Sans ce geste, la cible de 1 150 px
  n'était pas tenue (deux lignes de plus sous le téléphone).
- **Lien « Politique de confidentialité »** : en ligne dans la phrase ; sa zone tactile de 44 px vient d'un rembourrage
  qui ne change pas la hauteur de ligne.
- Au téléphone, le bandeau du créneau n'affiche plus « Un échange gratuit et sans engagement » ni le petit calendrier
  (bandeau de deux lignes demandé). « Votre créneau » reste lu par les lecteurs d'écran.
- Au téléphone, 12 px entre les champs (au lieu de 16 sur PC) pour tenir la cible de 1 500 px.

## Corrections après relecture

- **Listes après un refus** : React n'applique `defaultValue` à un `<select>` qu'au montage. Après un refus, secteur,
  usage de l'IA et « connu » revenaient à « Choisir… ». Chaque liste porte maintenant une `key` égale à la valeur
  reprise. Le composant n'a qu'un seul `<select>` dans son code, commun à toutes les questions et aux rendez-vous privés.
- **Valeur reprise absente des choix** (liste changée chez Calendly) : option vide, plus la première option en silence.
- **Pastilles de taille** : nombre de colonnes par classes (`pastilles-2`, `-3`, `-4`), sans `style` en ligne. Quatre
  choix (Tour France IA) : deux colonnes sous 600 px, et aussi dans une demi-largeur. De 900 à 1 023 px, secteur et
  taille passent l'un sous l'autre (`lg2-taille`).
- **Choix du format** : trois formats (« Sur place ») sur deux colonnes sous 600 px et de 900 à 1 023 px ; marges
  réduites sous 360 px. Ces boutons débordaient aussi de leur case, défaut trouvé en mesurant.
- **Rendez-vous privé** : « Comment voulez-vous échanger ? » est de nouveau la légende visible. Public : inchangé.
- **Tests** : refus rejoué dans le même conteneur (échoue sans la `key`, vérifié), valeur inconnue, légende du format,
  classes de colonnes.

Mesure dans Chromium (vraie feuille, police Manrope, rendu statique hors site) sur 268 largeurs de 320 à 1 900 px, pour
trois formulaires : public à 3 tailles, public à 4 tailles, Tour à 4 tailles et 3 formats. Aucune pastille hors de la
carte, aucun texte coupé, aucun débordement horizontal. Le formulaire public à 3 tailles est au même endroit au dixième
de pixel qu'avant dès 1 024 px (à 1 024 px pile, « 50 et plus » dépasse son groupe de 0,8 px, dans la carte, comme avant).

## Poids

- First Load JS de la route : inchangé (composant serveur, aucun script).
- `public/refonte/pages/appel.css` : 7 625 → 8 937 octets en gzip -9, feuille liée seulement par le parcours de
  rendez-vous 2027.

## Tests

- `pnpm vitest run 'src/app/[locale]/appel' src/components/booking src/server/calendly tests/unit/refonte` :
  **189 fichiers, 2 829 tests réussis**.
- `appel-2027.spec.tsx` : test du site web mis à jour (il est maintenant après e-mail et téléphone) ; nouveau bloc
  « formulaire court » (ordre des blocs, listes aux mêmes valeurs avec option vide désactivée, pastilles et libellés
  courts, contrôle segmenté, volet « un mot », valeurs et erreurs gardées après un refus, claviers et saisie
  automatique, règles de la feuille).
- `tests/e2e/refonte/parcours-rdv.spec.ts` : contrôles ajoutés dans la branche « formulaire affiché » (titre de bloc,
  volet replié, aucune carte radio, bouton de 56 px). En CI, la réservation directe est éteinte : cette branche n'y
  tourne pas.
- `pnpm typecheck` (`tsc --noEmit`) : 0 erreur. Sur cette machine, il a fallu `NODE_OPTIONS=--max-old-space-size=12288`
  (manque de mémoire à 8 Go ; un premier passage par défaut avait réussi).
- `pnpm lint` : 0 erreur (654 avertissements déjà présents, aucun dans les fichiers modifiés). Prettier 3.9.6 : propre.
- `pnpm-lock.yaml` : inchangé.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
