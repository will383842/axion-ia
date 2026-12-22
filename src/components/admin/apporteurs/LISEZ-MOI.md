# Console des apporteurs : règles d'organisation

Ces règles viennent de la refonte de décembre 2026 (plan `docs/plans/REFONTE-CONSOLE-APPORTEURS-2026-12-04.md`).
Elles s'appliquent à toute page sous `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/` et à tout composant de ce
dossier. Le modèle à suivre est la console `qualiopi/clients` (liste, fiche, onglets, couleurs).

L'idée : **les boutons sont toujours au même endroit**, et l'écran se comprend sans mode d'emploi.

## 1. Ordre fixe de toute page

1. lien de retour « ← … » (sauf sur les pages racines d'une section) ;
2. `AdminPageHeader` : titre, badges en `meta`, **actions à droite** ;
3. sous-navigation de la section (posée une seule fois, par `apporteurs/layout.tsx`) ;
4. message de retour (`role="status"`, classes `admin-alert admin-alert-success` ou `admin-alert-error`) ;
5. cartes de chiffres ;
6. recherche et filtres (`AdminFilterTabs`) ;
7. contenu ;
8. pagination (`AdminPagination`).

## 2. Une seule action pleine par écran

C'est l'action principale de l'état courant (classe `admin-button-cta`, terracotta). Les autres boutons sont
secondaires (`admin-button-secondary`). Ce qui détruit est en `admin-button-danger` ou en lien discret.

## 3. Le destructif va dans une « Zone sensible »

Effacer, classer, résilier, refuser définitivement : toujours en bas de l'onglet concerné, dans une carte encadrée
en terracotta. Jamais au milieu des informations.

## 4. Dans une carte

Les boutons sont en bas, alignés à gauche, dans le même ordre : l'action, puis le secondaire, puis « Annuler ».

## 5. On ne montre pas un bouton que le serveur refusera

La condition d'affichage reprend **exactement** la garde de l'action ou de la route (`peutEngager(role, …)`,
`gardePage`, `peutOuvrirDossierApporteur`…). Attention : **la lecture** du contrat et des pièces par
`responsable_qualite` et `secretaire` n'est pas masquée (décision du 04/12/2026) ; seuls les gestes d'écriture le sont.

## 6. Couleurs : jamais de bleu

- aucune classe `blue-`, `sky-` ou `indigo-` ;
- aucun ton `info`, aucune `teinte="bleu"` ;
- aucun `#1a4dd9` ;
- aucune `opacity-` sur du texte : un état désactivé passe par l'attribut `disabled` ;
- seulement des jetons `--color-admin-*` qui existent.

La peau terracotta est la classe `.admin-ton-apporteurs` (fin de `src/app/admin.css`), posée par le `layout.tsx`.

## 7. Vocabulaire

Des libellés en toutes lettres, sans émoji dans les boutons. Le même mot pour la même chose sur toutes les pages :
« Fiche de l'apporteur », « Contrat », « Pièces ».

## Ce qui garde ces règles

- `tests/unit/ci/console-apporteurs-sans-bleu.spec.ts` : refuse tout bleu (règle 6) ;
- `tests/unit/ci/console-apporteurs-liens-existent.spec.ts` : refuse un lien vers une page qui n'existe pas ;
- `tests/e2e/apporteurs-ui/17-console-toutes-les-pages.spec.ts` (et, pour la fiche d'un apporteur,
  `17-console-fiches-ouvertes` et `17-console-fiches-fermees`) : ouvre chaque page, vérifie le `h1`, la
  sous-navigation, la console du navigateur, axe-core, et prend une capture dans `captures-campagne/`.
