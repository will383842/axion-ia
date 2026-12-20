# Finitions de l'avenant « option d'appel » et de la carte de demande

- Branche : `claude/appel-avenant` (PR brouillon #4203), tête `ee5b3d3f912ab8fa34967d53a4057787a3090828`, après fusion de la dernière `origin/claude/appel-assemblage` (sans conflit).
- Aucune migration, aucun interrupteur allumé, aucune suppression ajoutée dans `src/`. Texte de l'avenant, écrans V10, `ci.yml`, `Dockerfile`, `_layout.tsx` non touchés.
- Verdict : **BON AVEC RÉSERVES** (trois points à décider, voir « Reste »).

## Points faits

1. **Entrée dans l'espace** — `avenant-appel/EncartAvenantAppel.tsx`, placé dans l'accueil (les deux variantes de l'espace actuel) et dans la page des demandes. Interrupteur `equipe.avenant_appel` éteint, aucune proposition, refus, retrait ou lecture en panne : rien n'est rendu. Proposition en attente : « Une nouvelle proposition vous attend » + un seul bouton « Lire et répondre » vers `/avenant-appel`. Accepté : lien discret « Relire mon accord ». Le mécanisme d'annonce de l'avenant v1 (ligne « À faire maintenant » de l'accueil) n'est pas réutilisable : il lit une autre table et mène à `/avenant`. L'encart lit donc la table de l'avenant d'appel, comme la page `/avenant-appel`.
2. **Fin de l'avenant (art. 15.4)** — contrôle `avenantAppelFini` dans la transaction de la prise (`appel-gestes.ts`, sous verrou, lu avec `tx`, après le rejeu « déjà prise »). Refus `non_prenable` (« Cette demande ne peut pas être prise ici. Axion-IA.com s'en occupe. »), avec une trace sans donnée personnelle, rien d'écrit. La demande revient à l'équipe par le chemin existant : l'échéance (`passerEcheancesAppel`) la reprend à son heure limite, motif `appel_echu`. Aucun nouveau chemin. Une option déjà prise se poursuit (essai noté après la fin : testé). Préavis de la Société en cours (fin dans le futur) : la prise reste permise.
   - Texte relu avant de coder : l'art. 15.4 dit « Une proposition non prise s'éteint alors. Les options, réservations, attributions et commissions déjà nées gardent leurs effets. » — conforme au résumé de la consigne. Aucun écart.
3. **Demande attribuée au même apporteur** — nouvel état « attribuee » (`construire-appel.ts`, `appel-vue.ts`, `CarteAppel.tsx`) : « Cette demande est à vous. », bouton principal unique « Voir mon entreprise » vers la liste des entreprises de l'espace, téléphone seulement si le client a accepté d'être rappelé. `faitsDepuisEntreprise` non touché. Une reprise posée reste prioritaire.
4. **Clé `outbox-…`** — **oui, c'est possible** : une règle d'envoi « validation » nommant ce gabarit (ou une règle attrape-tout) parque le message en corbeille ; approuvé, il part sous la clé `outbox-<id>` et plus sous `avenant-appel-notif-<ligne>-…`, donc l'avenant ne prenait jamais effet. `envoiReussiDansLeJournal` reconnaît maintenant aussi la ligne du journal `sent` du même gabarit sous `outbox-<id>` d'une ligne de corbeille portant la clé d'origine de CETTE ligne d'avenant. Preuve non affaiblie : l'état de la corbeille seul ne prouve rien ; il faut la ligne `sent` avec `sent_at`. Un message parqué (à valider, approuvé) compte comme « en cours » dans la console (pas de second envoi).

## Tests réellement lancés (résultats réels)

- `pnpm build` (variables de build factices) puis `pnpm bundle:apporteur` : toutes les pages de l'espace sous leur plafond (135,2 Ko partagés).
- Chaque point : test écrit, puis correctif retiré une fois, test rougi, correctif remis :
  - point 1 : `avenant-appel/__tests__/encart.spec.tsx` (10 tests ; sans le contrôle d'interrupteur : 1 rouge) ;
  - point 2 : `tests/integration/apporteurs/appel-gestes-postgres.spec.ts`, 2 tests ajoutés (38 verts avec correctif ; sans : 1 rouge) — Postgres 16 local ;
  - point 3 : `demandes/__tests__/construire-appel-attribuee.spec.tsx` (6 tests ; sans le branchement : 4 rouges) ;
  - point 4 : `tests/integration/apporteurs/avenant-appel-postgres.spec.ts`, 1 test ajouté (8 verts ; sans le chemin corbeille : 1 rouge) — Postgres 16 local.
- `src/app/apporteur/dossier/[id]/[jeton]/demandes` en entier : 31 fichiers, 473 tests verts.
- `tests/unit/ci` en entier + `a11y/structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 251 fichiers verts, 1 sauté ; 2294 tests verts.
- `tsc --noEmit`, ESLint et Prettier : passés par le crochet de pré-commit sur chaque commit.

## Non joué

- `tests/e2e/apporteurs-ui/30-avenant-option-appel.spec.ts` et captures mobiles de l'encart et de la page : non joués (le bac à sable n'a pas servi le site complet avec ses données d'exemple ; l'encart n'est vérifié que par rendu serveur dans les tests ci-dessus).

## Reste (à décider par l'équipe)

1. **Coordonnées d'une demande attribuée dont l'offre n'avait jamais été prise** : la règle unique de masque (aussi utilisée par l'export) masque les coordonnées quand `appelPrisAt` est vide, et les masque aussi après l'heure limite si aucun contact n'est noté. La carte « à vous » les affiche donc seulement tant que cette règle les laisse visibles. Je n'ai pas modifié la règle partagée ; si l'attribution doit toujours donner les coordonnées, c'est une décision sur ce masque (et sur l'export).
2. **Fin du contrat (art. 15.5)** : le contrôle de prise ne couvre que la fin de l'avenant (15.4). Un contrat terminé n'est pas contrôlé à la prise par ce correctif.
3. **Offre non prise après la fin** : elle reste « ouverte » jusqu'à son heure limite (visible mais non prenable, puis reprise par l'échéance) ; elle ne revient pas à l'équipe instantanément, pour ne pas créer de nouveau chemin de reprise.
