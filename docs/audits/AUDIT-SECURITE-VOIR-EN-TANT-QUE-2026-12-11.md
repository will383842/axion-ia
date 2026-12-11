# Audit sécurité — « Voir en tant que » (PR #3584, 2026-12-11)

- **Branche auditée** : `origin/feat/voir-en-tant-que-v2`, commit `f6a95fd36` (un seul commit au-dessus de `origin/main`).
- **Rapport du codeur relu** : `docs/robot-rapports/voir-en-tant-que-2026-12-11.md` (branche `verdict/rapport-voir-en-tant-que-2026-12-11`). ⚠️ Il cite la branche `feat/voir-en-tant-que-apporteur` et le commit `5d5bb4d37` ; la PR porte `feat/voir-en-tant-que-v2` / `f6a95fd36`. Le code relu ici est celui de la PR.
- **Méthode** : lecture seule du diff (33 fichiers), lecture des appelants hors diff (toutes les routes et Server Actions de `src/app/apporteur/dossier/[id]/[jeton]/`, `donnees.ts`, `lien-signe.ts`, `auth.ts`, `auth.config.ts`, `garde-page.ts`, `proxy.ts`), et lecture du code de Next installé (`server-action-request-meta.js`, `action-handler.js`) pour la détection des écritures.
- **Tests rejoués** (copie de la branche, `vitest run`) : `emprunt/__tests__/*`, `_emprunt/BandeauEmprunt.spec.tsx`, `actions-deconnexion.spec.ts`, `layout-journal.spec.tsx`, `supports/fiche/**` : **9 fichiers, 122 tests verts**. Typecheck, lint et build non rejoués (la CI fait foi).

## Verdict par point de la consigne

| # | Point contrôlé | Résultat |
| --- | --- | --- |
| 1 | Cookie `axion_emprunt_espace` : HMAC, échéance 30 min, lié à l'admin ET à l'apporteur | ✅ `fabriqueLienSigne` (domaine `apporteur-emprunt`, clé dérivée d'`AUTH_SECRET`, comparaison en temps constant). Charge signée `adminId:apporteurId:mode` + échéance. La forme sans échéance est refusée par la regex `VALEUR` (l'échéance est obligatoire). Pas de secret en production : rien n'est signé, tout est refusé. |
| 2 | httpOnly, Secure, SameSite, chemin limité | ✅ httpOnly, `Secure` en production, `SameSite=Strict`, `path=/apporteur/dossier/<id>/voir-en-tant-que`. Un identifiant en majuscules dans l'adresse fait que le cookie n'est pas envoyé : la requête échoue (pas d'ouverture). |
| 3 | Vérification à chaque requête | ✅ Branchement unique dans `etatLienDossierBrut` : toutes les pages, les 14 routes GET et les Server Actions de l'espace y passent (par `lireDossierParLien` ou `etatLienDossier`). Les actions d'avenant (`avenant-page/actions.ts`) exigent un jeton de forme réelle : refus franc avec `voir-en-tant-que`. Le résultat est mémoïsé par requête (`cache`), donc il n'est pas relu entre deux requêtes. |
| 4 | Rôle `super_admin` / `admin` seulement | ✅ `peutVoirEspaceApporteur` vaut `super_admin \|\| admin`, revérifié à chaque requête par `auth()`. Le rôle et le statut sont relus en base à chaque rafraîchissement du JWT (`auth.ts`). La 2FA est contrôlée dans `authorize` : pas de session à moitié ouverte. ℹ️ Retire l'accès de `responsable_qualite` et `secretaire` : c'est conforme à la consigne, à confirmer par Will. |
| 5 | IDOR | ✅ Le cookie de A est refusé sur l'adresse de B (`cible !== apporteurId`), et B n'est pas lu. Les actions lisent l'`id` dans le formulaire, mais `etatEmprunt(id)` exige un cookie signé pour CET `id`. Le cookie, limité à son chemin, n'est envoyé que sur l'adresse de A. |
| 6 | Jeton réel ni lu, ni révélé, ni invalidé | ✅ Aucun `jetonDossier` ni `urlDossier` dans les fichiers emprunt (garde `la-vue-console-ne-fabrique-aucun-jeton` étendue). Les pages construisent leurs liens avec le paramètre `jeton` = `voir-en-tant-que`. `seDeconnecterAction` quitte l'emprunt avant `deconnecterApporteur` : `versionLien` ne bouge pas (testé). `demanderNouveauLien` reste neutre (aucune clé `expire` côté emprunt). Les flux qui incrémentent `versionLien` (IBAN opposé, retrait, résiliation, correction d'e-mail) sont tous côté console ou par lien signé distinct : aucun n'est atteignable depuis l'espace emprunté. |
| 7 | Aucun jeton dans les journaux ni dans l'URL | ✅ L'URL ne porte que la constante. Le journal enregistre le mode, l'essai, l'`actionId` (80 caractères) et le chemin du référent, sans requête. Jamais la valeur du cookie (testé). Voir N4 pour un durcissement. |
| 8 | Écritures bloquées par défaut (réel), « Agir comme lui » confirmé et journalisé | ⚠️ Le comportement est juste pour toute requête faite par le navigateur, **mais l'administrateur peut le contourner volontairement** : voir **B1**. La confirmation (`confirmation=oui`, contrôlée côté serveur) et les traces `emprunt_agir_active`, `emprunt_action` et `emprunt_action_refusee` sont en place. |
| 9 | Apporteur ESSAI : tout actif | ✅ `estDossierEssaiParIdentite`, et chaque écriture est journalisée. Voir N2. |
| 10 | Routes PDF / kit | ✅ Les 14 routes sont en GET, passent par `lireDossierParLien` et répondent `Cache-Control: private, no-store` (ou `no-store`). Aucune n'est mise en cache publiquement, alors que l'adresse emprunt est devinable à l'identifiant près. Aucun gestionnaire `POST`/`PUT`/`DELETE` dans l'espace. |
| 11 | Expiration, rejeu | ✅ L'échéance est signée ; le mode ne peut pas être modifié sans casser la signature. Rejouer une valeur de cookie volée exige aussi la session NextAuth du même admin. ℹ️ « Quitter » ne révoque pas côté serveur : une copie de la valeur reste valable jusqu'à 30 min, mais seulement avec la session de cet admin (N3). |
| 12 | CSRF | ✅ Cookie d'emprunt en `SameSite=Strict` ; session admin `Lax` ; contrôle Origin/Host des Server Actions par Next. `ouvrirEmpruntAction` ne peut pas être déclenchée d'un site tiers. Les redirections de retour sont fermées (préfixe exact de l'espace, liste blanche des sous-chemins) : pas de redirection ouverte. Le préfixe console n'est révélé qu'après la vérification de l'admin. |
| 13 | La déconnexion ne révoque pas le lien réel | ✅ (testé : aucune écriture, `versionLien` inchangé). |

## Bloquant

### B1 — L'administrateur peut contourner le mode consultation ET le journal `emprunt_action` en ajoutant l'en-tête `rsc: 1` (gravité moyenne, confirmé par lecture du code de Next)

`estRequeteEcriture` classe une requête en écriture si elle porte `next-action`, ou un `content-type` sans `rsc`. Or Next (`server/lib/server-action-request-meta.js`) traite comme Server Action **tout `POST` `multipart/form-data`**, avec ou sans `next-action`, et n'examine pas `rsc`. Un `POST` multipart qui porte `$ACTION_ID_<id>` et `rsc: 1`, sans `next-action`, **est donc exécuté comme action et classé « lecture »** :

- sur un apporteur RÉEL en consultation, l'écriture passe (signature du contrat, déclaration d'entreprise, changement de compte, dépôt de pièce…) **sans** la case « Agir comme lui » ;
- elle n'est inscrite **ni** en `emprunt_action` **ni** en `emprunt_action_refusee`.

**Portée.** Il faut un cookie d'emprunt valide ET la session du même admin : un tiers, un apporteur ou un rôle non administrateur ne peut pas s'en servir. Il n'y a pas d'élévation de droits, puisque l'admin peut cocher la case. Mais le journal d'audit sert justement à tracer ce que fait un compte privilégié au nom d'une personne réelle, et ce journal peut être contourné par l'auteur même des actions. Le codeur l'a signalé (limite 2). Je le classe bloquant parce que la consigne fait du blocage par défaut et de la trace de chaque action la garantie de cette fonction. Restent tracés : `emprunt_ouvert`, ainsi que l'IP hachée et le navigateur de l'admin dans les preuves métier de certaines actions.

**Correctif proposé (petit, mesuré dans le code de Next).** Après une action, le GET qui rend la page cible est une **vraie requête HTTP** (`fetch(fetchUrl, { method: "GET", … })` dans `action-handler.js`, `createRedirectRenderResult`). Ce GET repasse donc par le proxy avec la méthode `GET`. On peut alors s'appuyer sur la **méthode HTTP**, que le client ne peut pas falsifier, au lieu des en-têtes :

1. `src/proxy.ts` : ajouter au `matcher` `/apporteur/dossier/:id/voir-en-tant-que/:path*` (et la racine sans sous-chemin), et ajouter une branche de tête. Cette branche **écrase** un en-tête interne (ex. `x-axion-emprunt-methode`) avec `req.method` dans `NextResponse.next({ request: { headers } })`, puis rend la main sans rien faire d'autre (ni i18n, ni redirection).
2. `estRequeteEcriture` : écriture si cet en-tête est absent (le proxy n'est pas passé : on refuse par prudence) ou s'il ne vaut ni `GET` ni `HEAD`. Garder `next-action` présent ⇒ écriture.
3. Test : `POST` multipart avec `rsc: 1` et sans `next-action` ⇒ refus + `emprunt_action_refusee` ; GET interne après redirection ⇒ lecture.

## Non bloquants (à traiter ou à trancher)

- **N1 — Signature « comme lui » (limite 1 du codeur).** En mode action, signer le contrat, accepter un avenant ou déclarer une entreprise enregistre au nom de l'apporteur une preuve qui porte l'IP et le navigateur de l'admin. Ce n'est pas une faille, mais un **sujet juridique** (valeur probante de la signature). Je recommande de **bloquer toujours `signerAction` et l'acceptation d'avenant pour un apporteur réel**, même en mode action, sauf décision contraire de Will.
- **N2 — Statut « essai » en partie déclaratif.** `estDossierEssaiParIdentite` accepte `nom === ESSAI` + e-mail `+essai@`, deux valeurs que le candidat saisit lui-même au dépôt. Un apporteur réel peut donc se faire classer « essai », et l'emprunt ouvre alors toutes les écritures sans confirmation. Impact faible (l'écran d'ouverture annonce « essai » et chaque écriture est tracée), mais pour l'emprunt, mieux vaut ne retenir que les critères posés par l'équipe (SIREN de la Société, note « ESSAI recette »).
- **N3 — Pas de révocation côté serveur.** « Quitter » efface le cookie dans le navigateur. Une copie de la valeur reste valable 30 min avec la session du même admin. Acceptable ; une version de session en Redis la rendrait révocable si besoin.
- **N4 — Chemin du référent dans le journal.** `cheminDepuisReferent` garde tout chemin `/apporteur/dossier/…`. Un `Referer` forgé (ou une évolution future) pourrait y mettre un vrai jeton. Durcissement d'une ligne : ne garder le chemin que s'il commence par `cheminCookieEmprunt(apporteurId)`, sinon `null`.
- **N5 — Quotas par dossier consommés par l'admin** en mode action (limite 4), et `assurerCodeCarte` crée le code de carte sur un GET (comportement préexistant, identique pour l'apporteur). Acceptable.
- **N6 — L'emprunt ignore l'expiration à 30 jours du lien** (limite 3) : l'admin voit l'espace là où l'apporteur verrait « lien expiré ». C'est une divergence d'affichage, pas une faille.
- **N7 — Contenu de l'apporteur rendu sous la session admin, sur la même origine.** Il l'était déjà dans l'ancienne vue console. Aucun `dangerouslySetInnerHTML` n'a été ajouté par la PR ; à garder en tête pour « Ma page web ».
- **N8 — Code mort** (`lireEspacePourConsole`, mode `console` des `_vues`) : à retirer dans un lot de nettoyage, pour ne pas laisser deux chemins d'accès à l'espace.

## Résumé

L'architecture est saine : un seul branchement, une signature HMAC propre, le cookie lié à l'admin, à l'apporteur et au chemin, la session admin revérifiée à chaque requête, l'IDOR fermé, le jeton réel jamais touché, aucune mise en cache publique, le CSRF couvert. Un seul défaut bloque : le blocage par défaut et le journal d'écriture reposent sur des en-têtes que le client choisit (B1). Le correctif tient en une branche de proxy et une ligne de détection. N1 (signature au nom de l'apporteur) est à trancher par Will avant la fusion.

VERDICT: A CORRIGER

Bloquants classés :

1. **B1 (moyen)** — contournement du mode consultation et du journal `emprunt_action` par un `POST` multipart portant `rsc: 1` sans `next-action` ; corriger en détectant l'écriture par la méthode HTTP posée par le proxy.

À trancher par Will avant fusion (non bloquant sécurité) : N1 (signature et avenant « comme lui » sur un apporteur réel), retrait de l'accès qualité/secrétariat.
