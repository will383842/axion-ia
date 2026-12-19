# Tâche : aligner la notice des demandes sur le comportement du site (PR 4196)

Travailler sur la branche EXISTANTE `claude/notice-demandes-appel` (pas d'autre PR, la laisser en BROUILLON, ne rien fusionner). Phrases à poser MOT POUR MOT en français, avec un miroir anglais fidèle. Si une phrase est contredite par le code lu sur `origin/claude/appel-assemblage`, ne pas improviser : le dire dans le verdict. Aucun interrupteur modifié.

## `src/content/legal.ts`, « Demandes envoyées depuis la page d'un collaborateur »
1. Remplacer « Avant de la prendre, il connaît seulement le nom … ainsi que votre besoin. » par : « Avant de la prendre, il connaît seulement le nom de votre entreprise tel que vous l'avez écrit et, quand nous les connaissons, son secteur, sa tranche d'effectif, son département et votre besoin. »
2. Remplacer « et le nom de votre entreprise avec son numéro SIRET s'il est connu » par : « ainsi que le nom et la ville de votre entreprise ».
3. Paragraphe « Ancienne règle » : ajouter que les collaborateurs concernés peuvent, avant la transmission, être informés du nom et de la ville de l'entreprise : « Ils peuvent aussi être informés du nom et de la ville de votre entreprise. » Vérifier que la phrase voisine (« sans vos coordonnées ») reste cohérente.

## `src/content/legal.ts`, « Personnes présentées par un apporteur d'affaires »
4. Remplacer « dans la limite de cinq ans après la fin de son contrat » par : « dans la limite de cinq ans à compter du dernier versement de commission relatif à votre entreprise ou, à défaut, de la fin de la réservation ou de l'attribution de votre entreprise à l'apporteur ou, si aucune n'est née, de l'enregistrement de sa déclaration ». C'est la règle de l'article 7.2 du contrat 2.11 (`origin/claude/contrat-2-11-corrections:src/features/apporteurs-reseau/contrat-v2-11.ts`) : comparer les deux et citer l'article dans le verdict.

## Autres textes
5. `FormulaireEcrireA.tsx` : même phrase de case que `UnifiedContactForm.tsx` (« J'accepte d'être rappelé(e) par {prénom} ou par Axion-IA.com au sujet de cette demande. »), jamais cochée d'avance. Chercher tout autre formulaire ou message d'erreur portant l'ancienne phrase (`grep -rn "si possible, être rappelé"`).
6. Premier e-mail aux personnes présentées (`entreprise-information-coordonnees.tsx`) : sa phrase de conservation doit dire la même règle que la rubrique (trois ans à compter de la réception ou du dernier contact venu de la personne, puis mise à l'écart). Ne rien changer d'autre dans l'e-mail.

## Tests
Adapter les tests de phrases, ajouter un test qui rougit si les deux cases de rappel divergent. Lancer : tests de `src/content`, `src/components/forms`, `src/app/[locale]/equipe`, les tests des e-mails d'apporteur, `tests/unit/ci`, puis typage, ESLint et Prettier des fichiers touchés. Garder le titre de PR et la mention « Ne pas fusionner avant la mise en service ».

Verdict : branche `verdict/notice-demandes-appel-2`, `VERDICT.md` : tête, tests réellement lancés, chaque phrase finale avec le fichier du code qui la prouve, écarts restants.
