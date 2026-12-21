# Verdict CARTE-2B : corrections de la PR #4378 (page générique dès la contresignature)

Branche de travail : `claude/carte-contresignes` (PR #4378, reste en BROUILLON). Deux commits poussés : `8d08c9ae` (correctifs et tests de chaque correctif) et `09b08efe` (tests de bout en bout, brouillon, filet, effacement, lieu ambigu). Aucune migration, aucun `--no-verify`, aucun `HUSKY=0`, aucun push forcé, aucun rebase.

## Résultats réels

| Contrôle | Résultat |
| --- | --- |
| `npx prisma generate` | fait |
| `npx tsc --noEmit` (mémoire à 13 Go, seul) | vert, aucune erreur |
| ESLint sur tous les fichiers modifiés ou ajoutés | vert |
| Prettier sur les mêmes fichiers | appliqué |
| Vitest `apporteurs-reseau` (`page-*`, `resiliation*`, `retrait*`) | 37 fichiers, 485 tests verts |
| Vitest `apporteurs-reseau` (vérification, signature, passage quotidien, contresignature) | 11 fichiers, 142 tests verts |
| Vitest `src/lib/equipe` | 101 fichiers, 1 318 tests verts |
| Vitest `src/server/equipe/retrait` et `src/server/equipe/__tests__` | 16 fichiers, 200 tests verts |
| Vitest `src/app/apporteur/dossier/[id]/[jeton]/ma-page` | 45 fichiers, 331 tests verts |

## Ce qui n'est PAS fait ou PAS mesuré

- **CI de la PR** : non regardée ici (PR en brouillon, les deux verdicts exigés y sont rouges par construction). Gate A et Gate B n'ont pas tourné à ma connaissance sur ces deux commits.
- **Suite Vitest complète du dépôt** : non lancée (trop longue). Seuls les dossiers ci-dessus l'ont été. Une première tentative sur `src/server/equipe` entier plus l'espace apporteur a dépassé le délai sans résumé ; elle a été remplacée par les lots ci-dessus.
- **`pnpm pre-pr`, `next build`, `bundle:check`** : non lancés. Aucun fichier de composant ou de route n'a changé, seulement des modules serveur et des tests.
- **Aucun essai en base réelle** : tout est testé avec des bases simulées (Prisma mocké, plus une base en mémoire pour le test de remplacement). La requête `events: { some: … }` du masquage et les `AND` du filet n'ont donc été vérifiées que par leur forme.
- **Les `teamMemberEvent` de masquage** (`provisoire.masquee`, `provisoire.reaffichee`) sont de nouvelles valeurs d'action (chaîne, aucune migration). Elles ne servent qu'à distinguer un masquage de ce passage d'un masquage décidé par la console.
- **Coordonnées d'une fiche rendue générique (A)** : si la fiche n'avait pas de département, il est déduit et ses coordonnées sont posées ; si elle en avait, ses coordonnées existantes sont gardées telles quelles (non retouchées, comme demandé). Une fiche dont la ville était cochée n'expose jamais la ville : les lecteurs la masquent déjà sans accord enregistré.
- **Réaffichage du point après annulation d'un refus** : immédiat quand c'est la personne qui annule depuis son espace (le geste relance le masquage pour son dossier). Dans les autres cas (préavis levé…), au prochain passage quotidien.

## Bloquants

1. **Département faux** (`departement-depuis-adresse.ts`). Les nombres précédés de BP, B.P., CS, TSA, CEDEX, « boîte postale » ou « case postale » sont écartés ; on ne retient qu'un code suivi d'un nom de commune ou en fin d'adresse ; deux départements différents rendent `null`. Tests : « 38000 Grenoble BP 20123 » donne l'Isère, « 38000 Grenoble CEDEX 9 » aussi, deux départements différents donnent `null`.
2. **Refus après création.** `etatPublic` reçoit `refusActif` et `dossierEssai` : c'est la SEULE fonction de décision. Lue par `lireFicheProvisoire`, `listPointsProvisoires` (donc carte, collaborateurs, compteurs et liste du département, qui en dérivent) et par le masquage quotidien. Lecture partagée : `page-provisoire-exclusions.ts`. `refuserMaPageAction` et `annulerRefusAction` relancent le masquage de CE dossier : point retiré (ou rendu), cache rafraîchi tout de suite. Refus annulé : la page revient.
3. **Doublon.** Avant création et relu dans la transaction : fiche de même e-mail non reliée (voir `page-equipe.ts`). Publiée, retirée ou déjà générique : rien n'est créé (`fiche_existante`). Non publiée : reliée au dossier et rendue générique (voir A). Si le lien échoue (course) : motif `fiche_non_reliee`, journalisé.
4. **Échec de rafraîchissement.** Un `false` du revalidateur vaut échec : `revalidation_a_faire` à la création, `revalidation_faite` écrit seulement si le résultat n'est pas `false`.
5. **Test de bout en bout** : `src/server/equipe/__tests__/provisoire-remplacee-par-la-page-finale.spec.ts` (base en mémoire commune à la création et à `publierFicheEquipe`) : même fiche, même adresse, un seul point, `etatPublic` = « publie ».

## Petits points

6. `reprendreRevalidations` : lecture par pages (200, 10 pages au plus) ; les événements déjà suivis d'une « faite » sont écartés avant la borne de 50, donc les nouveaux sont atteints. Test.
7. Filet : refus actifs exclus en base (`id notIn`), chaînes vides exclues (`siren`, `contratSigneCle`), rotation selon le jour (`jour × 300 mod n`, sans état ni migration). Tests, dont un où 400 dossiers sans solution précèdent les valides.
8. Journaux : `conflit` n'est plus journalisé ; le filet émet UN signal par motif et par passage (avec le nombre de dossiers, sans donnée personnelle).
9. Refus, résiliation (préavis) et état du dossier relus DANS la transaction de création (motif `exclu`). Tests.
10. `retrait.ts` (effacement) : un refus déjà actif n'est plus écrasé (date et source gardées). Test.

## AJOUT (relecture d'ensemble)

A. **Fiche liée jamais publiée** (`a_valider`, `en_apercu`, `brouillon`, etc.) : cette ligne devient la page générique (`provisoireEnLigneAt`, `showOnMap`, événement `provisoire.generique_posee`, département déduit s'il manque) sans toucher à son statut, ses textes ni ses photos. Le slug est recalculé (prénom + département). Publiée, retirée ou déjà générique : on n'y touche pas. Le filet la compte parmi les candidates. Tests.
B. **Fiche non reliée au statut `retire`** : rien n'est recréé. Test.
C. **Dossiers d'essai** : `estDossierEssaiParIdentite` appelé par `exclusionsDePage`, utilisée à la création (motif `dossier_essai`), à la lecture (page, points, liste, compteurs) et au masquage. Le filet passe par la création. Tests.
D. **Renvoi en brouillon par la console** : `brouillon` ajouté à `STATUTS_PARCOURS_PROVISOIRE` (`provisoireEnLigneAt` toujours exigé) ; « Retirer ma page » reste proposé (test sur `pageProvisoireEnLigne`). Trajet générique, envoi, renvoi en brouillon, renvoi, publication : testé dans le même fichier que le point 5.
E. **Commune ambiguë dans « Ma page »** : tant que la fiche est une page générique en ligne, elle garde département, point et coordonnées ; le signalement « département à préciser » reste écrit. Test, avec un cas témoin sur une fiche non provisoire.
F. **`showOnMap`** remis à vrai quand la cause du masquage cesse, seulement si le DERNIER geste sur ce point est un masquage de ce passage (événement `provisoire.masquee`). Un masquage de la console, un retrait ou un refus de la personne n'est jamais défait. Tests.
G. **Même preuve** pour la page et pour les points : `signeParSocieteAt`, `contratSigneCle` et `siren` non nuls et non vides. Test.
H. **Majuscule du prénom** à l'affichage (page et points) et quand « Ma page » le réécrit. Tests.
I. Libellé de l'interrupteur dans `interrupteurs.ts` : ne parle plus de « ceux qui ont coché la case ».
J. Le test qui lisait le texte source est remplacé par un test de comportement (`page-equipe-retrait-refus-sans-fiche.spec.ts`).

## Rattrapage immédiat (rappel de CARTE-2, point 4)

Le filet est `rattraperPagesProvisoires`, déclenché par le passage quotidien (étape `pages-provisoires`). Pour le lancer tout de suite avec un moyen existant : lancer le passage quotidien du worker à la main, ou, si le dépôt le permet, `gh workflow run` du workflow qui le porte. Je n'ai pas vérifié ce moyen dans cette session.

## Points d'attention pour la relecture

- Un `false` de `revaliderFicheEquipe` n'existe pas (il rend un objet) : seule la voie du worker rend `false`.
- La lecture « refus + dossier d'essai » ajoute une requête par lecture de page publique (`exclusionsDePage`). Elle est mise en cache avec la page (revalidation), pas par requête.
- Le test « H » de `page-equipe-serveur.spec.ts` est volontairement léger (il vérifie qu'une majuscule initiale est écrite), la règle de fond est testée dans les tests de lecture.
