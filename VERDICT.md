# Verdict #4147 : À CORRIGER

- **Tête relue :** `b16b7aa408f497049669e026673d15bd902b32d5` (`claude/console-a-relancer`)
- **Base :** `claude/console-noter-appel` @ `b54421fcff`.
- **Relu :** les deux commits propres de la PR, `90aa9c7e5f` (écran) et `b16b7aa408` (libellé de l'interrupteur). La PR embarque aussi toute la branche `claude/console-appels-c1` (#4114, ouverte, base `main`). Ces dix commits ne sont pas relus ici (voir « Conflit »).
- **Relecture du 2026-12-19.** Rien n'a été corrigé dans la PR.

## Bloquants

**B1. Les demandes en « devis », « commande » ou « sans suite » restent dans « À relancer ».**
`src/server/equipe/demandes/a-relancer.ts:162` n'écarte que `doublon` et `deja_cliente`. Or `ISSUES` (`console.ts:32-39`) compte aussi `devis`, `commande` et `sans_suite`. Une entreprise qui a passé commande, qui a un devis en cours ou que l'équipe a classée sans suite apparaît donc à relancer dès que son dernier appel noté était un essai ou une demande de rappel. Ce sont précisément des « clients ou déjà suivis ».
*Prouvé sur Postgres :* une sonde ajoutée temporairement à `tests/integration/equipe/a-relancer.spec.ts` crée trois demandes (`commande`, `devis`, `sans_suite`). Elle attend une liste vide et reçoit **les trois**.
*Correctif :* remplacer la ligne par `AND d.issue = 'en_cours'`. Une issue inconnue ou future est alors écartée d'office. Ajouter le cas aux exclusions du test d'intégration (`:240`).

**B2. Une demande repérée comme « test » disparaît sans que l'écran le dise.**
`a-relancer.ts:205-207` filtre les demandes de test sans rien compter. `page.tsx` n'affiche rien à ce sujet, et le test d'intégration (`:236-239`) fige ce silence. Cela contredit la règle des deux modules sur lesquels l'écran s'appuie :

- `garde-test.ts:3-4` : « On ne supprime rien et on ne la cache pas des listes. Lecture impossible : pas un test. »
- `fiche-de-test-probable.ts:3-5` : « On les REPÈRE (étiquette « Test ? » et filtre « Tests (n) ») ; on ne cache rien. »

Le repérage reste prudent (mot entier), mais un vrai client dont le nom ou l'adresse contient « test » ou « essai » sort de la liste sans aucune trace. La sonde de relecture le confirme : `lireARelancer` ne rend aucun compte de ces demandes écartées.
*Correctif :* `lireARelancer` rend `ecarteesCommeTest: number`, soit `lues.length - gardees.length`. La page affiche alors, au-dessus de la liste : « N demandes qui ressemblent à un essai (mot « test » ou « essai », ou adresse de la maison) ne sont pas affichées. Les afficher. » Le lien `?tests=1` les remet dans la liste avec l'étiquette « Test ? ». Mettre à jour `a-relancer.spec.ts:236` pour vérifier ce compte, et `page.spec.tsx` pour vérifier le message.

## Réserves

- **R1. L'état vide ment tant que la date de la notice n'est pas posée.** `a-relancer.ts:33` vaut `NOTICE_INFORMATION_DEPUIS = null`, donc `FALSE` en SQL (`:146`). La liste est **toujours** vide, et `page.tsx:143` affiche « Aucun client à relancer. ». Une fois l'interrupteur allumé, l'équipe croirait qu'il n'y a personne à relancer. *Correctif :* exporter un booléen `noticeDatee`. S'il est faux, la page affiche « La liste s'ouvrira quand la date de la notice d'information sera posée. » à la place de l'état vide. Ajouter un test de page.
- **R2. « Dernier appel » n'a pas le même sens partout.** `a-relancer.ts:153` choisit la dernière ligne par `fait_at`. Le journal lui-même (`appel-equipe.ts`, recherche de `derniere`, et `examen-appel.ts:209`) la choisit par `declare_at`. Un appel noté en retard, avec une heure d'appel antérieure, rend donc deux « dernières lignes » différentes selon l'écran. *Correctif :* aligner sur `declare_at DESC, id DESC`, ou écrire pourquoi `fait_at` est voulu ici et le tester.
- **R3. La PR porte #4114 en entier.** Son vrai apport sur la base fait **38 fichiers** (fusion d'essai `ort`) : 5 sont propres à #4147, 2 sont partagés avec #4114 (`interrupteurs.ts` et son test), et les 31 autres viennent seulement de `console-appels-c1`. Voir « Conflit ».

## Ce qui est bon

- **Aucun envoi ni export.** Le fichier ne fait que des lectures (`$queryRaw` en lecture seule), la page n'a aucun bouton d'action ni lien de téléchargement, et `page.spec.tsx:132` le vérifie. La note « Cette liste n'envoie aucun e-mail. » est affichée (`page.tsx:79-81`).
- **Exclusions justes en dehors de B1 et B2** (`a-relancer.ts:160-182`), toutes vérifiées par le test Postgres :
  - adresse opposée ou effacement demandé, via `email_oppositions`, toute ligne comptant ;
  - empreinte d'adresse absente ou vide ;
  - ligne « opposition » dans le journal, même ancienne ;
  - `campagne_exclue_at` posé ;
  - demande antérieure à la notice ;
  - client de même SIREN, ou de même SIRET réduit au SIREN. Deux vides ne sont jamais égaux ;
  - demande affectée, déclarée, rappelée, prise, ou avec une option d'appel en cours.
- **Lecture bornée et tronquage annoncé.** `LIMIT 2001`, puis tronquage annoncé par `role="status"` (`a-relancer.ts:185`, `:202` ; `page.tsx:148-153`). Une panne de lecture affiche « La liste n'a pas pu être lue », jamais une liste partielle (`page.tsx:131-132`).
- **Droits.** `gardeLectureEchanges` (super administrateur et administrateur, même garde que la fiche) passe en premier. Interrupteur éteint ou illisible : `notFound()` (`page.tsx:48-55`). Le lien de la page des demandes n'apparaît que si l'interrupteur est allumé (`demandes/page.tsx`, +14 lignes).
- **Coordonnées.** Aucune n'est affichée : la carte montre l'entreprise, la raison et l'échéance. Le seul bouton mène à la fiche, qui garde ses propres règles.
- **Filtres et tri.** Les filtres sont paramétrés par `Prisma.sql`, sans concaténation. Les valeurs hors liste sont ignorées (`lireFiltres`). Le tri par échéance va de la plus ancienne à la plus récente. La page demandée est ramenée dans les bornes. Les filtres sont conservés d'une page à l'autre.
- **Mobile et clavier.** Grille d'une colonne sous `sm`, cibles de 44 px (`min-h-11`), formulaire GET natif avec libellés, `aria-label` propre à chaque bouton de carte.
- **Textes.** Ils sont simples, et le titre est « À relancer | Axion-IA.com Admin » (`page.tsx:32`).

## Conflit avec la base : d'où il vient, quoi garder

**Origine.** L'historique se croise, et les deux branches ont **trois ancêtres communs** : `e8aaa40e22` (« l'équipe note un appel »), `f1f4846a01` (#4029) et `40ba73edf1` (lot B2). Cela vient de ce que :

- #4147 est partie de `claude/console-appels-c1` (#4114, base `main`), qui a fusionné de son côté `offre-priorite-lot-b2` et `main` ;
- la base `console-noter-appel` (#4116) a reçu les mêmes travaux par un autre chemin (`rgpd-journal-appels`, puis `b54421fcff`).

Les résultats diffèrent selon la méthode de fusion :

- **Fusion locale `git merge` (stratégie `ort`) : propre.** `ort` combine les trois ancêtres et ne rencontre aucun conflit. L'arbre obtenu est `7d06762bf9`.
- **Fusion depuis un seul ancêtre, ce que GitHub semble faire (`mergeable_state: dirty`) : en conflit.**
  - Depuis `e8aaa40e22` : `relances.ts`, `interrupteurs.ts`, `trace-memoire.ts`, `BlocTachesDeFond.tsx`, `monitoring.spec.tsx` et `worker-ne-charge-pas-les-textes-des-villes.spec.ts`.
  - Depuis `f1f4846a01` : `appel-equipe.ts`, `FormulaireAppel.tsx` et leurs tests.

**Quoi garder.** C'est exactement ce que donne la fusion `ort`, vérifié fichier par fichier sur `7d06762bf9` :

- **Prendre la base** (`console-noter-appel`, identique à `main` sur ces fichiers) : `trace-memoire.ts`, `BlocTachesDeFond.tsx`, `monitoring.spec.tsx`, `worker-ne-charge-pas-les-textes-des-villes.spec.ts`. La version de #4147 est un instantané plus ancien de `main`. Prendre aussi la base pour `appel-equipe.ts`, `FormulaireAppel.tsx` et leurs tests : la base porte le correctif `b54421fcff` que #4147 n'a pas.
- **Garder l'ajout de #4147/#4114** : `relances.ts` (+33 lignes, lecteurs du régime appel) et `interrupteurs.ts` (+8 lignes, clé `consoleAppels`). Pour le libellé, prendre celui de `b16b7aa408` (« À relancer »), qui remplace celui de `76cbc8f41a`.

**Conseil.** Ne pas résoudre à la main. Fusionner `origin/claude/console-noter-appel` dans `claude/console-a-relancer` avec `git merge` en local : la fusion passe sans conflit. Pousser ensuite un seul commit, hors d'une CI en cours. Plus propre encore : attendre que #4114 soit fusionnée, puis rejouer les deux commits propres (`90aa9c7e5f`, `b16b7aa408`) sur la base à jour. La PR ne porterait alors plus que ses 7 fichiers.

## Tests réellement joués

- `tsc --noEmit` sur tout le dépôt à la tête relue (`prisma generate` d'abord, `NODE_OPTIONS=--max-old-space-size=13000`) : **0 erreur**.
- Vitest : `a-relancer/__tests__/page.spec.tsx` (10), `demandes/__tests__/*` (17), `interrupteurs.spec.ts` (34) : **61/61 verts**.
- Vitest intégration sur un **Postgres 16 local jetable** (`RELANCE_TEST_DATABASE_URL`) : `tests/integration/equipe/a-relancer.spec.ts` : **18/18 verts**.
- Deux sondes de relecture ajoutées temporairement au test d'intégration, puis retirées : issues `commande`, `devis` et `sans_suite` (**rouge**, B1), et compte des tests écartés (**rouge**, B2).
- Fusion d'essai locale avec la base (trois ancêtres, puis chaque ancêtre seul) : voir « Conflit ».

Non joué : ESLint, Prettier, build et `bundle:check` (pas demandés ; la CI fait foi), et aucun rendu réel dans un navigateur.
