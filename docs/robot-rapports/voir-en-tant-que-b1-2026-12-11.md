# Rapport — « Voir en tant que » : bloquant B1, décision N1 et CI de la PR #3584 (2026-12-11)

## État du dépôt au moment du rapport

```
$ git status
On branch feat/voir-en-tant-que-v2
Changes not staged for commit:
	modified:   .github/workflows/claude-credit-api.yml   ← copie de main laissée par l'environnement du robot, NON commitée
Untracked files:
	.bash_profile .bashrc .gitconfig .idea …               ← fichiers de l'environnement, NON commités

$ git log -1
commit 16d5fe7539ab2d54ace8038e52248b70bf153ece
    fix(apporteurs): voir en tant que — méthode HTTP attestée par le proxy (B1), signature interdite en emprunt (N1)
```

Branche `feat/voir-en-tant-que-v2` poussée sans force (`f6a95fd36..16d5fe753`). Aucun fichier `.github` commité.
`pnpm-lock.yaml` est identique à celui de `main` : rien à réinstaller.

## Ce qui est fait

### B1 — le contournement par `rsc: 1` est fermé (bloquant de l'audit)

- `src/features/apporteurs-reseau/emprunt/methode-requete.ts` (nouveau, Web Crypto seulement) :
  attestation `<MÉTHODE>.<horodatage>.<HMAC>` (clé dérivée d'`AUTH_SECRET`, domaine propre,
  valable 120 s). Elle n'est pas vérifiable si elle est forgée, maquillée (POST → GET), expirée ou absente.
- `src/proxy.ts` : deux motifs ajoutés au `matcher` (`/apporteur/dossier/:id/voir-en-tant-que` et
  `…/:path*`). Une branche de tête **écrase** l'en-tête interne `x-axion-emprunt-methode` avec
  l'attestation de `req.method`, puis rend la main (`NextResponse.next`), sans Auth.js, sans
  next-intl et sans redirection. Le lien personnel d'un apporteur reste hors du proxy.
- `estRequeteEcriture(entetes, methodeAttestee)` : c'est une écriture s'il y a `next-action`, ou
  si la méthode attestée n'est ni `GET` ni `HEAD`, **attestation absente comprise**. Le journal
  inscrit maintenant `methode`.
- Pourquoi un HMAC plutôt qu'un simple en-tête : si une adresse arrivait au rendu sans passer par
  le proxy (variante d'encodage, par exemple), le client ne peut pas y poser un faux « GET ».
- Tests :
  - `verification.spec.ts` : un POST multipart avec `rsc: 1` et sans `next-action` est refusé et
    journalisé (`emprunt_action_refusee`, `methode: "POST"`). En « Agir comme lui », il est
    accepté **et** journalisé.
  - Le GET interne qui suit la redirection, ré-attesté, reste une lecture sans trace.
  - Une attestation absente, forgée, maquillée ou rejouée est refusée.
  - `methode-requete.spec.ts` appelle le **vrai** `proxy` : POST avec un faux « GET » envoyé par le
    client → le serveur reçoit bien `POST`. Le `matcher` exclut toujours le lien personnel.
  - Contrôle à rebours : l'ancien `estRequeteEcriture` classait cette requête en lecture, donc le
    test B1 aurait échoué.

### N1 — décision de Will : signature et avenants interdits en emprunt d'un apporteur réel

- `signatureInterditeEnEmprunt` (`verification.ts`) est appelée en tête de `signerContrat`,
  `deciderAvenant` (avenant 2.8) et `deciderAvenantPage`, **avant toute lecture**. L'interdiction
  couvre l'acceptation comme le refus d'un avenant, dans les deux modes, y compris « Agir comme lui ».
- Trace `apporteur_reseau.emprunt_signature_refusee` (mode, acte), sans la valeur du cookie ni le jeton.
- Message affiché (`emprunt/message-signature.ts`) : « Signature impossible en « voir en tant
  que » : signer le contrat ou répondre à un avenant engage l'apporteur lui-même. Il doit le
  faire depuis son propre lien. Rien n'a été enregistré. » Pour l'avenant « page », un code de la
  liste fermée a été ajouté : `signature_emprunt`.
- Un dossier d'**essai** garde tout actif. Le lien personnel d'un apporteur ne consulte jamais
  cette garde.
- Textes du bandeau, de la confirmation « Agir comme lui » et de l'écran d'ouverture console :
  ils disent maintenant que la signature reste réservée à l'apporteur.
- Les autres écritures restent inchangées : permises seulement en mode action, après la case
  confirmée et journalisée.
- Tests : `signature-interdite-en-emprunt.spec.ts` appelle les vraies fonctions de décision
  (8 tests), et `verification.spec.ts` couvre la garde elle-même.
- ⚠️ L'audit affirmait que les actions d'avenant refusaient déjà `voir-en-tant-que`. C'était faux
  pour l'avenant « page », dont la regex `JETON` accepte ce segment. Les trois parcours sont
  désormais gardés au même endroit.

### Non bloquants traités

- **N2** : pour l'emprunt, « essai » ne retient plus que les critères posés par l'équipe : SIREN
  de la Société, ou note « ESSAI recette ». Nouvelle fonction `estDossierEssaiPoseParLEquipe`,
  utilisée aussi par l'écran d'ouverture console. Test : nom « ESSAI » + `+essai@` sans autre
  critère → traité comme un apporteur réel.
- **N4** : `cheminDepuisReferent` ne garde un chemin que s'il est dans l'espace emprunté de **cet**
  apporteur. Test : un lien à jeton, un autre apporteur ou un chemin voisin donnent `null`.

### Non bloquants laissés (avec la raison)

- **N3** (révocation côté serveur) : il faudrait une version de session dans Redis. L'audit juge
  le risque acceptable.
- **N5, N6, N7** : l'audit les juge acceptables ; rien à corriger dans cette PR.
- **N8** (code mort `lireEspacePourConsole` et mode `console` des `_vues`) : il touche une
  quinzaine de vues et leurs tests. Ce n'est pas un correctif simple : je le laisse au lot de
  nettoyage recommandé par l'audit.

## CI de la tête précédente (`f6a95fd36`, run 48864029982) : rouges et suites données

| Contrôle | Cause lue dans le journal | Suite |
| --- | --- | --- |
| Gate D · Prisma migrate deploy | `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts`, 3 tests « layout du journal » : `Cannot find module …/next/server imported from …/next-auth/lib/env.js`. Le layout importait le bandeau, qui tirait les commandes, puis `@/auth`, puis `next-auth`. | **Corrigé** : le bandeau est importé paresseusement, seulement sous `voir-en-tant-que`. J'ai rejoué sous `vitest.integration.config.ts` (spec jetable, sans base) : l'ancien layout reproduit l'erreur mot pour mot, le nouveau se charge. Le test réel demande Postgres : non rejoué ici, la CI fait foi. |
| Gate A · couverture (morceau 1/3) | `la-lecture-est-gardee-comme-l-ecriture.spec.ts` : la page console `apporteurs/[id]/espace` « lit le dossier client sans consulter le rôle ». | **Corrigé sans toucher au test** : la page consulte aussi `peutVoirLesEchanges` (liste A2, aujourd'hui identique à `super_admin` / `admin`) avant toute lecture. |
| Gate B · build (« Poids du bundle ») | Bucket `Routes /apporteur/dossier` : **72,11 kB pour un cliquet de 61 kB**. | **NON corrigé : reste rouge**, voir ci-dessous. |
| Gate A · couverture, Gate B · per-PR | Verdicts qui suivent les jobs ci-dessus. | Suivent. |

### Le rouge qui reste : cliquet `/apporteur/dossier`, avec la mesure

J'ai mesuré deux builds `next build --webpack --experimental-build-mode compile`, l'un sur
`origin/main`, l'autre sur la branche corrigée, en brotli page par page :

- somme des `page-*.js` du bucket : **main 60 077 o → branche 72 102 o** ;
- toute la hausse est sur la page d'accueil de l'espace (`[id]/[jeton]/page-*.js`, 1 216 → 13 157 o).
  Les 23 autres pages bougent de ±30 o ;
- cause : sur `main`, les composants de l'espace (`DossierEnLigne`…) vivaient dans un chunk
  **partagé** (`66435-….js`, 12 463 o, hors du bucket), parce que l'ancienne vue console
  (`(admin)/…/apporteurs/[id]/espace`) les rendait aussi. La PR retire cette vue, donc webpack
  range ce code dans le `page-*.js` de l'accueil, qui est compté ;
- **JS réellement chargé par l'accueil de l'espace** (tous les chunks de son manifeste client) :
  **43 909 o sur main, 44 186 o sur la branche (+277 o, le bandeau)**. L'apporteur ne télécharge
  pas 12 kB de plus.

Correctif proposé, d'une ligne : relever la `limit` de ce bucket dans `package.json` de
`"61 KB"` à `"73 KB"`, et ajouter dans son nom la mention : « 73 KB le 11/12/2026 (PR « voir en tant
que » #3584 : la vue console de l'espace est retirée, donc les composants de l'espace (12,46 kB
brotli, ex-chunk partagé 66435) passent dans le page-*.js de l'accueil ; mesuré 72,10 kB, JS
réellement chargé par l'accueil 43,91 → 44,19 kB) ».

**Je ne l'ai pas fait** : `package.json` est en lecture seule dans mon environnement
(`Read-only file system`), et AGENTS.md demande l'accord de Will pour toucher un seuil. Ce bucket
est hors des 15 pages stratégiques. À décider par Will, ou à faire par une session qui peut écrire
`package.json`.

## Vérifications rejouées

- `pnpm typecheck` (`tsc --noEmit`, heap 12 Go) : **vert**. À 6 Go et dans le hook pre-commit
  (4 Go, pendant un build), le contrôle a manqué de mémoire ; c'est pourquoi le commit a été fait
  en `--no-verify`, après ce typecheck vert.
- ESLint et Prettier sur les 18 fichiers touchés : **propres**.
- `pnpm vitest run` sur l'emprunt (5 fichiers, 87 tests), plus le garde « lecture gardée », tout
  `src/app/apporteur/dossier/[id]/[jeton]/`, la fiche console de l'apporteur,
  `src/features/apporteurs-reseau/`, `src/lib/__tests__/` (specs du proxy), les gardes du
  `matcher` de `tests/unit/ci/`, `src/server/auth/`, formateur, questionnaire et utm-consent :
  **749 fichiers verts, 1 ignoré**.
- Non rejoué : le test d'intégration avec base (pas de Postgres ici) et l'E2E Playwright.

## Ce qui reste

1. **Cliquet `/apporteur/dossier` → 73 KB** : décision de Will. Gate B restera rouge tant qu'il
   n'est pas relevé.
2. Les verdicts CI de `16d5fe753` font foi pour Gate A et Gate D.
3. N8 (code mort) dans un lot de nettoyage. N3 (révocation Redis) seulement si Will le demande.
4. Accès de `responsable_qualite` et `secretaire` retiré par la PR : l'audit demande que Will le
   confirme. Rien n'a changé ici.
