# Verdict : relecture Opus de la PR #4039 (lot B1), en lecture seule

- Branche relue : `claude/harmonie-c-espace-apporteur`, tête `8a587141` (3 commits sur `cb5ab51c`)
- Date : 2026-12-18
- Périmètre : `gh pr diff 4039` (17 fichiers), avec lecture des modules voisins : `garde-clic.ts`, `reprise.ts`, `alertes-reprise.ts`, `relances.ts`, `file-rappel.ts`, `lib/equipe/garde-demande.ts`, `features/apporteurs-reseau/alerte-telegram.ts`, et tous les endroits qui lisent `teamMemberEvent`.

## VERDICT : À CORRIGER

Le cœur de B1 est sain. `indiquerEssaiPersonneAction` (`demandes/actions.ts:121-150`) n'écrit QUE l'événement `demande.essai_personne`. Elle n'écrit ni `rappelPersonneAt`, ni `rappelPersonneIssue`, ni statut, ni présentation, ni réservation. Elle n'envoie ni e-mail ni Telegram. Elle fait le contrôle de propriétaire `where: { id, apporteurId: dossier.id, informe: "avec_coordonnees" }`, donc aucune fuite IDOR dans le code. Personne ne lit l'action `demande.essai_personne` : aucun `findMany` ni `count` sur `teamMemberEvent` ne la filtre ou ne la compte. Elle ne déclenche donc aucune attribution et ne fait courir aucun délai de déchéance. La reprise, les alertes de reprise et les relances continuent, puisqu'elles ne lisent que `rappelPersonneAt` et `rappelAxionAt`.

Point bloquant : sur la vue d'avant la V10, une demande du **régime garde** reçoit le nouveau libellé « J'ai parlé au client » et le bouton « J'ai essayé ». Or le premier vaut acceptation, donc déclaration et réservation. Le second laisse l'offre expirer (point 1).

## Constats

1. **MAJEUR (argent et contrat) : régime garde dans la vue d'avant la V10.**
   - Où : `src/app/apporteur/dossier/[id]/[jeton]/demandes/VueDemandes.tsx:94-109`, `demandes/actions.ts:73-82` et `demandes/actions.ts:121-150`.
   - Ce qui se passe : `page.tsx` passe à `VueDemandes` les demandes enrichies par `avecGardes`, quand `espaceV10Pour` est faux. `Carte` ne traite pas `d.garde`, et `BoutonRappel` s'affiche pour une ligne `regime = garde_v3`. Le clic « J'ai parlé au client » → « Oui, je lui ai parlé » passe par `enregistrerClicGarde(ISSUE_ACCEPTEE)`. D'après l'en-tête de `garde-clic.ts`, ce clic VAUT DÉCLARATION (art. 3.2) et crée une réservation de 60 jours, « sans affirmer que l'apporteur a joint le client ».
   - Pourquoi c'est un problème : B1 relie maintenant ce clic à l'affirmation « j'ai parlé (pas seulement laissé un message) ». C'est faux dans un sens comme dans l'autre. Un apporteur qui accepte l'offre avant d'appeler, ce qui est l'usage prévu, est poussé à ne pas cliquer. Un apporteur qui a seulement essayé clique « J'ai essayé ». Cette action ne vérifie pas le régime : elle ne fait que journaliser, l'offre expire à `gardeJusquAt`, et l'apporteur PERD la demande. C'est contraire à la règle « il a essayé, il ne perd pas le client ».
   - Le défaut existait déjà en partie : le routage vers le clic garde est antérieur. B1 l'aggrave par le libellé et par le bouton d'essai.
   - Correction attendue : dans `VueDemandes`, ne pas rendre `BoutonRappel` pour une ligne de régime garde (ou y rendre `CarteGarde`, comme la V10). Dans `indiquerEssaiPersonneAction`, lire `regime` et refuser `REGIME_GARDE`. Ajouter un test.

2. **MOYEN : texte contradictoire juste sous le bouton.**
   - Où : `demandes/BoutonRappel.tsx:53-64` et `demandes/textes-demandes.ts:30`.
   - Ce qui se passe : la phrase « Pas de réponse ? Ne cliquez pas : Axion-IA.com rappellera le client. » est affichée juste sous le bouton « J'ai essayé, pas de réponse ». Elle dit de ne pas cliquer précisément dans le cas où ce bouton sert.
   - Correction attendue : placer cette phrase dans le `<details>` de « J'ai parlé au client », ou la reformuler (« Pas de réponse ? Ne cliquez pas sur "J'ai parlé au client" »).

3. **MOYEN : aucun retour visible après « J'ai essayé ».**
   - Où : `demandes/actions.ts:199-201` et `demandes/BoutonRappel.tsx:53-63`.
   - Ce qui se passe : en cas de succès, la page se recharge à l'identique. Rien ne change dans la carte et aucun message ne s'affiche. En cas de refus (débit, lien, interrupteur), le message est jeté.
   - Pourquoi c'est un problème : l'apporteur croit que rien n'est enregistré. Il reclique, ce qui multiplie les événements, ou il bascule sur « J'ai parlé au client », ce qui coupe la reprise d'Axion alors que le client n'a pas été joint.
   - Correction attendue : afficher un accusé « Noté : vous avez essayé le JJ/MM à HH h MM. Axion-IA.com rappellera le client. », lu depuis l'événement. On peut aussi réutiliser le cookie de `message-rappel.ts`.

4. **MOYEN : aucun garde-fou serveur sur l'état de la ligne.**
   - Où : `demandes/actions.ts:131-145`.
   - Ce qui se passe : l'action ne vérifie ni `rappelPersonneAt IS NULL`, ni `rappelAxionAt IS NULL`, ni l'état terminé ou repris, ni l'interrupteur `CLES_EQUIPE.fenetreRappel`. Seul l'affichage (`aucunAppelNote`) filtre.
   - Ce qui en découle : un POST rejoué journalise un « essai » APRÈS un « J'ai parlé » ou après l'appel d'Axion, ou quand la fonction est éteinte. Ce n'est sans effet sur l'argent que tant que personne ne lit l'événement. Mais c'est une preuve fausse au journal le jour d'un litige sur l'attribution.
   - Correction attendue : un `findFirst` avec `rappelPersonneAt: null, rappelAxionAt: null, repriseAt: null`, ou un refus neutre. Lire aussi l'interrupteur, comme l'action jumelle.

5. **BAS : course entre deux clics, et débit partagé.**
   - Où : `demandes/actions.ts:42-49`, `123` et `137`.
   - Ce qui se passe : deux clics « J'ai essayé » écrivent deux événements, sans dédoublonnage ni verrou. Il n'y a pas d'effet sur l'argent. Un clic « J'ai essayé » qui croise « J'ai parlé » ne crée aucun conflit, parce que les écritures sont indépendantes ; voir aussi le point 4.
   - En revanche, l'essai consomme la même clé de débit `apporteur-demandes:rappel:<ip>` (30 par 15 min). Des essais répétés bloquent donc le « J'ai parlé au client » légitime pendant 15 min. Axion rappelle alors un client déjà eu au téléphone.
   - Les événements répétés repoussent aussi les vraies lignes hors du journal de la fiche dans la console (`collaborateurs/[id]/page.tsx:54`, `take: 50` ; `textes-de-la-page-donnees.ts:50`, `take: 30`).
   - Correction attendue : un essai au plus par demande et par tranche de 15 min, ou un `upsert`, plus une clé de débit distincte.

6. **BAS : l'essai n'est vu par personne chez Axion.**
   - Où : `demandes/actions.ts:137-145`, par rapport à `server/equipe/demandes/file-rappel.ts`, `alertes-reprise.ts` et `features/apporteurs-reseau/alerte-telegram.ts:294`.
   - Ce qui se passe : la file de rappel et l'alerte Telegram ne lisent pas l'événement. L'alerte continue de dire « {prénom} n'a pas rappelé {entreprise} » alors que l'apporteur a essayé.
   - Ce n'est pas un risque pour l'argent, mais l'information prévue par B1 n'atteint pas la personne qui rappelle. Suite possible : un lot à part.

7. **BAS : deux tests ajoutés ne prouvent rien sur l'essai.**
   - Où : `src/server/equipe/demandes/__tests__/alertes-reprise.spec.ts:92-98` et `src/server/equipe/demandes/__tests__/reprise.spec.ts:91-96`.
   - Ce qui se passe : `ligne()` vaut déjà `rappelPersonneAt: null` par défaut (l. 34), et le cas de `reprise.spec.ts` répète T-R2. Aucun des deux n'appelle `indiquerEssaiPersonneAction`, ni n'écrit l'événement avant de faire passer la reprise. Ce sont des tests verts par construction.
   - Correction attendue : un test qui enchaîne l'action d'essai (DB simulée), puis `passerRepriseDemandes` et `passerAlertesDemandes`.

8. **BAS : le test d'isolation ne teste pas la demande d'un autre apporteur.**
   - Où : `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts:1949-1973`.
   - Ce qui est vérifié : la liste `ACTIONS` correspond exactement aux actions exportées. J'ai recompté les 40 fonctions `export async function` des modules `"use server"` sous `[id]/[jeton]` : elles sont toutes présentes, avec `indiquerEssaiPersonneAction` et `formulaireEssaiPersonne`. La boucle générique teste « id de B + jeton de A » et un jeton altéré. Elle ne teste PAS « lien valide de A + `demandeId` de B ».
   - Le code est sûr (filtre `apporteurId`), et le test unitaire `actions-rappel.spec.ts:166-177` vérifie le `where`. Mais il n'existe pas de preuve sur une vraie base, alors qu'il en existe une pour `formulaireGarde` (l. 1505-1535).
   - Correction attendue : ajouter le même cas pour `indiquerEssaiPersonneAction` et pour `indiquerRappelPersonneAction`.

9. **BAS : message de refus absent en V10, et cookie non consommé.**
   - Où : `_v10/VueDemandesV10.tsx:119-125` et `demandes/actions.ts:178-196`.
   - Ce qui se passe : la V10 ne passe pas `message` à `BoutonRappel`, donc le message de refus posé en cookie n'y est jamais affiché. Le cookie n'est pas effacé après lecture : il s'affiche encore à chaque rechargement pendant 30 s. Le contenu est sûr : texte fixe (`MESSAGE_*`, `T.refus`), clé `demandeId` comparée à l'id de la carte, cookie `httpOnly` et `sameSite=lax`.

10. **INFO : anciens tests modifiés.**
    - Fichiers : `entreprises-v10.spec.tsx`, `demandes-rappel.spec.tsx`, et trois maquettes (`entreprises-*-eteint*`, `offres-en-cours-doublon`).
    - Les changements se limitent au libellé (« J'ai rappelé le client » devient « J'ai parlé au client ») et à l'ajout de `formulaireEssaiPersonne` dans les maquettes de `../actions`. Aucune assertion n'a été affaiblie ni retirée pour faire passer la suite au vert.
    - À noter : l'état après clic dit toujours « Vous avez indiqué avoir rappelé ce client » (`textes-demandes.ts:21`). C'est cohérent avec la nouvelle sémantique (« parlé ») seulement si on lit « rappelé » comme « joint ».

## Ce qui a été vérifié sans constat

- `relances.ts` (arrêt `"rappele"` sur `rappelPersonneAt`), `reprise.ts`, `alertes-reprise.ts`, `garde.ts`, `suivi-garde.ts`, `lib/equipe/garde-demande.ts` et `alerte-telegram.ts` ne sont pas touchés par l'essai. Aucun ne lit `demande.essai_personne`.
- Aucune écriture de `rappelPersonneAt` ni de `rappelPersonneIssue` par l'essai : le test unitaire `actions-rappel.spec.ts:153-164` le vérifie.
- Lien « Mes demandes de contact » (`ma-page/page.tsx:273-277`) : il est derrière `equipe.acces_demandes_contact`, et la route `ma-page/demandes-contact/` existe.

Aucun fichier de la PR n'a été modifié par cette relecture.
