# Relecture #4157 : versement différé pendant un examen (angle exactitude, pour l'auditeur argent)

**Verdict : BON AVEC RÉSERVES.** La mécanique de retenue est juste là où elle est testée, et sans examen le comportement de `facturation.ts` ne change pas. Mais deux réserves sont à lever avant la fusion : **le test d'intégration qui prouve les courses n'est branché dans aucune étape de la CI (R1)**, et **la règle qui relie une présentation à un appel repose sur une égalité d'heures qu'aucun code existant ne produit, et elle échoue dans le sens qui paie (R2)**. Rien n'est à craindre aujourd'hui : aucun écrivain du régime `appel_v4` n'existe encore.

- Tête relue : `52602a2597` (branche `claude/versement-examen`, conforme à la tête attendue). Base : `main`. Commits : `f5ff6e1d`, `c73e7035`, `5781e8d3`, fusion `52602a25`. 9 fichiers, +1 209 −15.
- Aucune correction faite dans la PR. Aucune action refusée pendant la relecture.
- Ce que fait la PR : un appel en examen (`controle = doute` sur la ligne d'appel de la demande) → la commission est facturée mais pas versée ; un appel non retenu (`non_retenue`) → ni facturé ni versé. Rien n'est écrit sur la commission : l'état est déduit à chaque lecture (`examen-commission.ts`).

## Réserves

### R1. Le fichier de test qui prouve les courses ne tourne jamais en CI (à lever avant fusion)
`tests/integration/apporteurs/versement-pendant-un-examen.spec.ts` (24 tests, vrai Postgres) est le seul qui prouve : le verrou partagé, les deux ordres de course, la compensation, le virement partiel, la TVA. Or `.github/workflows/ci.yml` n'appelle les tests d'intégration que fichier par fichier ou dossier par dossier (`pnpm test:integration tests/integration/…`, l. 2832 à 2938) ; pour les apporteurs, seule `isolation-entre-apporteurs.spec.ts` y est. La PR ne touche pas `.github`. Résultat : la CI verte ne dit rien de la garantie principale de la PR, et une régression de `verrouillerDemandes` passerait.
*Correctif :* ajouter dans Gate D, à côté de l'étape « Isolation entre apporteurs », `pnpm test:integration tests/integration/apporteurs/versement-pendant-un-examen.spec.ts`. Le fichier refuse déjà de tourner sur une base non jetable.

### R2. Le lien « cette présentation est née de cet appel » est une égalité d'heures non produite par le code, et il échoue vers le paiement (à lever avant le branchement de l'écrivain)
`examen-commission.ts:98` : une présentation n'est retenue que si `presentation.recueAt === ligne.declareAt` à la milliseconde. Aucun code existant ne fait naître les deux au même instant : la création de présentation depuis une demande que j'ai trouvée (`garde-clic.ts:226-228`, « Je prends » du régime de l'offre de priorité) pose `recueAt = d.creeAt` (heure de réception de la demande), et `declareAt` est l'heure de la déclaration de l'appel, plus tardive. Le test ne le voit pas, car son montage fabrique l'égalité (`semerAppel` pose `declareAt = recueAt`, paramètre `nee`).
**Joué (sonde jetable, retirée) :** appel en `doute` avec `declareAt ≠ recueAt` → `marquerVerse` rend `ok: true`, la ligne passe `versee`, 10 000 c versés pendant l'examen. L'échec de cette règle ne retient rien, il paie. Le commentaire du fichier dit « une lecture impossible ne paie jamais » ; ce cas-ci ne lève rien et paie.
*Correctif :* soit l'écrivain du régime appel crée la présentation avec `recueAt = declareAt` et un test de bout en bout (écrivain réel → facturation) le prouve, soit on remplace l'égalité par un lien qui ne dépende pas d'une heure (par exemple une colonne ou un marqueur posé par l'écrivain qui crée la présentation depuis l'appel). Tant que ce n'est pas fait, ne pas allumer le régime `appel_v4` en production.

### R3. Une commission déjà facturée puis « non retenue » reste en suspens, sans aucun message
**Joué (sonde) :** autofacture émise, puis l'appel passe `non_retenue` → `marquerVerse` répond « Aucun virement à confirmer. », « Virements à faire » ne montre rien, la ligne reste `due` avec son numéro d'autofacture, pour toujours. Le message « Versement en attente… » ne s'applique qu'à l'examen en cours (`enAttente` ne compte que `etat.enExamen`, `facturation.ts:1184-1196`), et la branche partielle (`:1254-1272`) ne nomme que l'examen. L'autofacture déjà émise garde son montant plein : rien ne produit d'avoir. Le fichier annonce « un appel non retenu n'est ni facturé ni versé », ce qui est vrai avant l'émission seulement.
*Correctif :* au minimum, compter aussi les lignes `non_retenue` déjà facturées dans le message et dire « non retenu : à traiter avec l'équipe » ; décider avec l'auditeur si un avoir doit être émis, et le faire dans une PR séparée avec ses tests. Ajouter le cas « facturé puis non retenu » aux tests (aujourd'hui seul « non retenu avant la facturation » est joué).

### R4. L'équipe n'est avertie qu'en essayant de confirmer
`MESSAGE_VERSEMENT_EN_ATTENTE` n'apparaît que dans `marquerVerse`. Dans la liste « Virements à faire » (`lireVirementsAFaire`, `:1475-1570`), une autofacture dont toutes les lignes attendent l'examen disparaît (comme pour une suspension de litige), sans mention. Tant que la console n'a pas sa ligne « en attente d'examen », l'équipe ne sait pas pourquoi un virement attendu n'est pas listé. *Correctif :* une ligne de la liste ou du bandeau « N virements attendent l'examen d'un appel » (lecture seule), au besoin dans un lot suivant.

### R5. Une défense posée n'est testée par aucun test
Mutation : retirer `...filtreHorsExamen(retenuesTx)` de la clause de l'`updateMany` de `marquerVerse` (`:1353-1358`) **survit aux 24 tests**. Elle est redondante avec la comparaison `memes` juste au-dessus (qui lève sur toute différence), donc sans conséquence réelle. À tester ou à retirer : une protection qui peut disparaître sans qu'aucun test ne bronche n'est pas une protection.

### R6. Petits points d'exactitude
- **Coût à l'heure :** `facturerApporteur` appelle `examenDisponible()` (4 requêtes) puis `etatExamenPresentations(prisma)` sans identifiants (lecture de toutes les demandes `appel_v4` avec présentation) pour **chaque** apporteur de la boucle horaire (`facturerCommissionsDues`), dont la requête de départ (`groupBy`) n'est pas filtrée par l'examen. Sans importance tant que `appel_v4` est vide ; à passer en une seule lecture par passage avant d'allumer le régime.
- **Message de course peu clair :** si un examen s'ouvre entre la lecture et la transaction, le refus est « Les commissions ont changé pendant la confirmation : recommence » ; au second essai le message juste (« Versement en attente… ») apparaît. Correct, mais déroutant.
- **Message non juste pour un appel non retenu :** `marquerVerse` partiel (`:1254-1272`) dit « Levez d'abord la suspension » quand c'est un non retenu qui bloque.
- **Valeur de montage :** le test « l'examen est maintenu » écrit `controle = "ok"` (`changerControle(ligneId, "ok")`) ; les vraies valeurs sont `coherent`, `a_controler`, `doute`, `non_retenue` (voir #4149). Sans effet sur le résultat, mais le test doit parler la langue du code.
- **`a_controler` est versé.** Sonde : une ligne d'appel en `a_controler` (appel noté par l'apporteur, pas encore examiné) n'est pas retenue : la commission est versée. Cohérent avec « seul `doute` est un examen en cours », à confirmer par l'auditeur.

## Ce qui est juste (relu et joué)

- **Sans examen, `facturation.ts` ne change pas :** `filtreHorsExamen([])` rend `{}` (requêtes identiques à l'ancienne), `etat` est `null` quand les tables manquent (P2021, P2022), les six specs existantes ne reçoivent que +5 lignes de simulation chacune. Test « aucun examen : résultats identiques à aujourd'hui » et « une demande d'un autre régime ne retient rien » verts.
- **Seule modification de comportement sans examen :** l'`updateMany` de `marquerVerse` porte maintenant aussi `...hors` (litige). Une ligne mise en litige entre la lecture et l'écriture n'est plus versée, et `v.count + r.count !== aVerser.length` lève. Plus sûr qu'avant ; non documenté dans la PR.
- **Courses :** `verrouillerDemandes` (`FOR SHARE` des demandes, ordre par `id`) puis relecture sous verrou ; l'examen prend `FOR UPDATE` sur la même demande (#4149). Les deux ordres sont joués avec deux connexions. Un examen ouvert ou une décision « non retenu » entre la lecture et l'écriture fait lever « les commissions ont changé », rien n'est écrit.
- **Compensation :** une ligne en examen n'est jamais soldée par compensation (elle attend sans facture), l'autre l'est ; test joué.
- **Virement partiel par complément :** la TVA retombe exactement sur le TTC de la pièce pour un assujetti ; avoir imputé plus grand que la part à verser → message « examen », rien versé. Joués.
- **Prime sans présentation :** `horsExamen` garde les lignes `presentationId = null` (`notIn` seul les perdrait). Testé.
- **Panne de lecture :** toute autre erreur que « table ou colonne absente » est relancée, rien n'est payé ; testé.
- **Présentation forcée :** jamais retenue (une affectation forcée prime). Testé. Autre ligne que `appelContactId` : sans effet. Testé.
- **Deux ensembles disjoints :** un appel non retenu l'emporte sur un examen ouvert. Testé.

## Tests réellement joués (tête `52602a2597`, `NODE_OPTIONS` ≤ 13 000 Mo)

- **Postgres 16 local jetable, schéma complet des 434 migrations du dépôt** (seule retouche, sur une copie hors dépôt : types `vector` remplacés par `text` et index vectoriels retirés, car l'extension n'est pas installée ici) : `tests/integration/apporteurs/versement-pendant-un-examen.spec.ts` : **24/24 verts.** Le journal signale « IBAN_EMPREINTE_SECRET absent : preuve du compte payé non écrite » : la preuve de compte n'est donc pas exercée.
- Vitest unitaire ciblé (23 fichiers : facturation, marquer-verse, prime, TVA, virement, commission, autofacture, paiement Telegram) : **335/335 verts.** Le dossier entier `src/features/apporteurs-reseau` n'a pas pu être rejoué dans le temps imparti.
- **Mutations** (toutes rétablies, arbre propre) :
  - `verrouillerDemandes` neutralisé → **4 tests rouges** (les deux ordres de course et les deux cas pendant la facturation) : tuée ;
  - `recueAt` non vérifié → **1 rouge** (« présentation antérieure à l'appel ») : tuée ;
  - `lireVirementsAFaire` sans filtre → **3 rouges** : tuée ;
  - facturation sans exclusion des non retenus → **2 rouges** : tuée ;
  - filtre de l'`updateMany` de `marquerVerse` retiré → **survit** (R5).
- **Trois sondes jetables** (ajoutées dans un fichier temporaire, retiré, rien poussé) : facturé puis non retenu (R3), `a_controler` (versé), `declareAt ≠ recueAt` (versé, R2).

**Non joué :** `tsc --noEmit` sur cette tête, ESLint, Prettier, build, le passage horaire réel (`facturerCommissionsDues`), l'export Telegram. La CI fait foi, sauf pour le fichier d'intégration (R1).
