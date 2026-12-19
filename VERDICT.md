BON AVEC RÉSERVES

# Relecture argent et données — PR #4108 (`claude/filet-propre-entreprise`)

- Tête relue : `41176591ebf82688e6e8a95c57e7763abb6ac378`
- Base : `claude/commissions-memes-controles` (delta : 1 commit, 3 fichiers)
- Lu dans le contexte de `src/features/apporteurs-reseau/passage-quotidien.ts` (`etapeCommissions`), `commandes.ts`, `alerte-interne.ts`, `etablissement-presentation.ts`.
- La PR n'a pas été modifiée. Arbre de travail remis propre après les mutations.

## Vérifications jouées

| Contrôle                                                       | Résultat                                                                                                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `prisma generate`                                              | OK                                                                                                                                    |
| `tsc --noEmit` (NODE_OPTIONS 13 Go)                            | 0 erreur                                                                                                                              |
| `vitest related passage-quotidien.ts`                          | 792/793 ; l'unique échec (`delai-client-fiche.spec.tsx`, délai de 5 s dépassé sous charge, sans lien avec le delta) passe rejoué seul |
| Nouvelle suite `passage-commissions-propre-entreprise.spec.ts` | verte                                                                                                                                 |

Mutations ciblées (suites `propre-entreprise` + `controles`) :

| Mutation                                                           | Issue                                                 |
| ------------------------------------------------------------------ | ----------------------------------------------------- |
| relecture sous verrou retirée                                      | tuée                                                  |
| relecture sous verrou faite avec `prisma` au lieu de `tx`          | tuée                                                  |
| contrôle du parrain retiré                                         | tuée                                                  |
| cas « tous les candidats sont l'entreprise » neutralisé            | tuée                                                  |
| contrôle juste avant l'écriture (chemin direct) retiré             | tuée                                                  |
| garde « commission déjà née » retirée                              | tuée                                                  |
| alerte du premier contrôle retirée                                 | tuée                                                  |
| `p.siren` retiré du premier contrôle                               | survit (redondant : relu au contrôle avant écriture)  |
| panne du premier contrôle traitée comme « pas la même entreprise » | survit (redondant : le contrôle avant écriture relit) |

## Points tenus

- Règle du même SIREN appliquée sur les trois chemins d'écriture de la commission de commande : direct (`passage-quotidien.ts:2025`), sous verrou (`:2084`, relu avec `tx` APRÈS `pg_advisory_xact_lock`, prouvé par mutation), et décision console (le choix console passe par le contrôle de `:1845`).
- Seul le même SIREN déclenche : `sirenNet` (`:1281`) exige 9 chiffres + clé de Luhn ; vide ou invalide ne vaut jamais égalité ; aucun autre critère (groupe, nom, adresse).
- Aucune ligne « à attribuer » ouverte pour l'entreprise de l'apporteur : le contrôle de `:1845` précède le calcul de `aOuvrir`, la ligne « Société première » (`:2117`) n'est atteinte qu'après le contrôle sous verrou.
- Commission déjà née jamais touchée : garde `deja.has` (`:1844`, mutation tuée) ; aucune écriture `update` ajoutée.
- Part du parrain : pas de part si le filleul est l'entreprise (le `continue` précède la part) ; pas de part si c'est l'entreprise du parrain (`:2155`), la commission du filleul reste créée.
- Panne de lecture : chaque lecture du SIREN est suivie d'un `continue` ; rien n'est créé, la commande est rejouée au passage suivant (tests de panne présents pour les quatre lectures). Aucun chemin où une panne crée, aucun chemin où elle perd définitivement (la commande n'est marquée nulle part).
- Alerte : une par commande, clé stable (`:1313`) ; `alerteInterne` vérifie `emailLog` (`dejaEnvoye`) avant d'enfiler, ne lève jamais, et repart au passage suivant si l'envoi a échoué. Texte sans nom, SIREN ni coordonnée.
- Client sans SIREN ni SIRET valide : `siren` nul ⇒ aucune commission (inchangé). Client sans SIREN mais SIRET de devis valide : SIREN tiré du SIRET, comparé (test présent).
- Autres créateurs de `commissionApporteur` (grep `create/createMany/upsert`) : `avoir-client.ts:661` (complément d'une commission déjà née), `facturation.ts:150`, `resiliation.ts:900`, `manquement.ts:143` (reprises / imputations d'une ligne existante), `actions-primes-console.ts:275` (prime de challenge, sans commande), `commission-test.ts:117` (commission de test). Aucun ne crée de commission sur une commande client : le passage quotidien est le seul créateur concerné. Aucun `INSERT` brut.

## Réserves

### R1 — Ligne « à attribuer » mixte : un candidat de l'entreprise qui commande reste proposé en console — gravité MOYENNE (commission légitime perdue)

- Où : `passage-quotidien.ts:1725-1742` ; décision définitive `etablissement-presentation.ts:396`.
- Preuve : quand une partie seulement des candidats est l'entreprise qui commande, la ligne s'ouvre avec TOUS les candidats (comportement voulu et testé : « la ligne s'ouvre avec les deux »). La console n'indique pas qu'un candidat est l'entreprise qui commande. Si ce candidat est choisi, le passage n'écrit rien (contrôle de `:1845`) et la décision ne peut plus être changée (`decideeAt` déjà posé ⇒ « déjà attribuée »). Le candidat légitime ne peut plus être retenu : perte définitive, sans retour possible.
- Correctif : retirer de `candidats` les présentations dont l'apporteur a le même SIREN avant `ouvrirAAttribuer` (le filtre est déjà calculé dans `tousPropres`), ou à défaut marquer ces candidats dans la console et refuser leur choix côté serveur dans `attribuerCommande`.

### R2 — Contrôle « avant écriture » du chemin direct hors transaction — gravité FAIBLE (concurrence)

- Où : `passage-quotidien.ts:2025-2040` puis `ecrire(prisma)`.
- Preuve : la relecture et la création sont deux requêtes distinctes ; un SIREN écrit sur la fiche de l'apporteur entre les deux laisse naître la commission. De même, sous verrou (`:2084`), le verrou porte sur le SIREN de la présentation, pas sur la fiche de l'apporteur : l'écriture du SIREN de l'apporteur ne le prend pas, la relecture sous verrou ne ferme donc qu'une fenêtre plus étroite, pas toute la fenêtre. Fenêtre de quelques millisecondes ; le commentaire « relu APRÈS le verrou : il a pu être renseigné pendant l'attente » est exact, mais ne garantit pas l'exclusion.
- Correctif (si une garantie stricte est voulue) : faire la relecture et la création dans une même transaction avec `SELECT … FOR SHARE` sur la ligne de l'apporteur (ou le même verrou consultatif pris par l'écriture du SIREN de l'apporteur). Sinon, documenter la fenêtre résiduelle.

### R3 — Alerte possiblement doublée quand la commande change de facture clé — gravité FAIBLE

- Où : clé `apporteur-commande-propre-entreprise-${factureCleId}` (`:1313`) ; `factureCleId` = dernière facture émise de la commande (`commandes.ts:125`).
- Preuve : une facture refaite sous le même devis (ou un solde émis plus tard) change `factureCleId` ; une seconde alerte part pour la même commande. Même comportement que l'alerte « à attribuer » existante ; pas de répétition quotidienne.
- Correctif : clé sur l'identifiant du devis quand il existe (`devis:<id>`), sinon sur la facture.

### R4 — Part du parrain refusée sans alerte — gravité FAIBLE (traçabilité)

- Où : `passage-quotidien.ts:2155`.
- Preuve : quand l'entreprise du parrain commande, la part n'est pas créée et aucune alerte ni trace n'est posée ; le test le fige (« aucune alerte »). La règle « une alerte par commande » n'est donc tenue que pour l'apporteur direct. Choix défendable, à confirmer.
- Correctif : soit confirmer explicitement ce silence, soit réutiliser `alerterPropreEntreprise` avec une clé distincte (`…-parrain-<factureCleId>`).

### R5 — Deux mutations survivent par redondance — gravité NIT (tests)

- Le premier contrôle (`:1845`) peut ignorer `p.siren`, ou traiter une panne comme « pas la même entreprise », sans qu'aucun test ne rougisse : le contrôle avant écriture rattrape dans les deux cas. Le comportement reste juste ; mais si le contrôle avant écriture était un jour retiré, plus rien ne protégerait ces deux cas.
- Correctif : un test où la seule lecture en panne est celle du premier contrôle ET où la vigilance/l'alerte « à attribuer » n'est pas déclenchée ; un test où seul `p.siren` (et non le SIREN du client) correspond, avec le chemin sous verrou.

## Conclusion

Aucune commission interdite ne naît sur les chemins couverts (direct, sous verrou, décision console, plusieurs factures, devis remplacé, client sans SIREN), aucune commission déjà née n'est modifiée, les pannes de lecture ne créent rien et ne perdent rien définitivement, l'alerte part une fois. Réserve principale : R1, perte définitive possible d'une commission légitime par une décision console sur une ligne mixte.
