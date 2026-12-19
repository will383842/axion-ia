# Verdict — PR #4157 (versement différé pendant un examen)

**Verdict : BON AVEC RÉSERVES**

- Tête relue : `52602a2597` (branche `claude/versement-examen`), identique à la tête attendue. Diff lu contre `origin/main` (base commune `714c47115a`).
- Lecture seule : aucune PR modifiée, aucune écriture en base hors base de test jetable.

## Ce que la règle demande, et ce qui est tenu

| Règle                                                                                                            | Tenu ?                                                                                                                                                                                                                | Où                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Appel en examen (`controle = doute`) : l'autofacture part, seul le virement attend                               | Oui (hors compensation, voir R5)                                                                                                                                                                                      | `facturation.ts` : `lireAFacturer` n'écarte que les non retenus ; `marquerVerse` et `lireVirementsAFaire` écartent les deux |
| Appel non retenu : ni facturé ni versé                                                                           | Oui, s'il n'était pas encore facturé (voir R2)                                                                                                                                                                        | `facturation.ts:298-302`, `:1124`, `:1344`                                                                                  |
| Sans examen : résultats identiques                                                                               | Oui : `filtreHorsExamen([])` rend `{}` (requête d'avant) ; tables absentes → `examenDisponible()` faux → chemin d'avant                                                                                               | `examen-commission.ts:166-171`                                                                                              |
| Retenue déduite, aucune écriture, aucune migration, aucun interrupteur                                           | Oui                                                                                                                                                                                                                   | aucun fichier `prisma/`, aucune lecture d'`env`                                                                             |
| Facture mixte : virement partiel par complément, reliquat payé une seule fois                                    | Oui : complément TTC(pièce) − TTC(lignes retenues) − avoirs, puis TTC(reliquat) ; la somme retombe sur le TTC de la pièce                                                                                             | `suspenduesParNumero` + `aVirerPartielCents`                                                                                |
| Double versement impossible                                                                                      | Oui : `updateMany … statut: "due"` + contrôle du nombre d'écritures, dans la transaction                                                                                                                              | `facturation.ts:1352-1368`                                                                                                  |
| Examen ouvert entre lecture et écriture                                                                          | Oui : relecture sous verrou, comparaison `avant`/`lues`, refus                                                                                                                                                        | `facturation.ts:553-571`, `:1336-1350`                                                                                      |
| Affectation forcée exclue, présentation antérieure à l'appel exclue, autre ligne que `appelContactId` sans effet | Oui                                                                                                                                                                                                                   | `examen-commission.ts:94-98`                                                                                                |
| Plusieurs demandes pour une même présentation                                                                    | Oui : un examen sur l'une suffit ; un non retenu l'emporte                                                                                                                                                            | `examen-commission.ts:91-103`                                                                                               |
| Part du parrain                                                                                                  | Suit la présentation du filleul (la ligne du parrain porte le même `presentationId`, `passage-quotidien.ts:1588`)                                                                                                     | —                                                                                                                           |
| Primes (sans présentation)                                                                                       | Toujours payées (branche `presentationId: null` de `horsExamen`)                                                                                                                                                      | `examen-commission.ts:160-164`                                                                                              |
| Panne de lecture                                                                                                 | Fermée : seule l'absence de table/colonne (P2021/P2022) rend « rien en examen » ; toute autre panne est relancée, rien n'est payé                                                                                     | `examen-commission.ts:113-121`                                                                                              |
| Ordre des verrous                                                                                                | Facturation : verrou de série puis `FOR SHARE` des demandes (ordre par id) ; versement : `FOR SHARE` seul. Aucun chemin du dépôt ne verrouille une commission puis écrit `team_member_demandes` : pas de cycle trouvé | `examen-commission.ts:179-188`                                                                                              |

Autres lecteurs « à virer » vérifiés : console Commissions, paiements sortants (`server/paiements-sortants/virements.ts`), Telegram (`annonce`, `payer`, `rappels`, `suivi`) passent tous par `lireVirementsAFaire` / `marquerVerse` : couverts. DAS2 ne lit que `versee` : non concerné. Le worker passe par `facturerCommissionsDues` → `facturerApporteur` : couvert, aucun contrat app↔worker changé.

## Réserves (aucune ne fait sortir d'argent à tort)

**R1 — Espace de l'apporteur : « virement à venir » au montant entier.**
`src/features/apporteurs-reseau/espace-commissions-assemblage.ts:199-221` ne traite comme suspendues que `retenue` et le litige. Une ligne facturée en examen y est comptée « à virer » : l'apporteur voit un montant plus haut que le virement partiel réellement fait (la console, elle, montre le partiel).
_Correctif proposé :_ lire `etatExamenPresentations` dans l'assemblage et traiter `presentationId ∈ enExamen ∪ nonRetenues` comme une ligne suspendue (même chemin que le litige), sans en dire la raison à l'apporteur.

**R2 — Appel déclaré non retenu APRÈS la facturation : la ligne reste « due » pour toujours.**
Rien ne la neutralise (pas d'avoir) : elle n'est jamais versée (bien), mais elle reste comptée dans « Commissions à verser » (`src/server/admin/apporteurs-nav-counts.ts:105`, `src/server/admin/apporteurs-compteurs-a-traiter.ts:141`, `src/features/apporteurs-reseau/requetes-console.ts:71`), dans `argentEnJeu` (`retrait.ts:484`, un apporteur retiré garde son mode restreint) et, si non facturée, dans `solde-negatif.ts:67`. Si des avoirs dépassent le reste de la pièce, toute la pièce reste bloquée avec le message « examen ».
_Correctif proposé :_ dans le lot qui écrira la décision « non retenu », émettre l'avoir de neutralisation existant (`retenir`, `manquement.ts:105`) sur une ligne déjà facturée ; d'ici là, documenter le geste manuel.

**R3 — « Virement fait » sans numéro bloqué par une ligne en examen non facturée.**
`facturation.ts:1127-1139` : si l'apporteur a une ligne en examen écartée d'une compensation, `facturerApporteur` rend « attendent l'examen » et `marquerVerse` s'arrête là, sans confirmer les autres pièces déjà émises. Contournable en passant le numéro (console, Telegram le font).
_Correctif proposé :_ ne pas traiter ce refus précis comme bloquant (continuer vers les pièces déjà émises).

**R4 — Le contrat repose sur un écrivain qui n'existe pas encore.**
Aucun code de `main` n'écrit `regime = appel_v4` ni `controle` (`src/server/equipe/demandes/garde.ts:105`). La règle exige `recueAt` de la présentation **strictement égal** à `declareAt` de la ligne (`examen-commission.ts:98`) et un verrou exclusif sur la demande au moment de la décision (simulé seulement par le test, `examen-commission.ts:179-183`). Si le futur écrivain s'en écarte, la retenue devient muette : la ligne est **payée** pendant l'examen (échec ouvert).
_Correctif proposé :_ dans le lot de l'écrivain, un test qui crée la présentation et la ligne par le vrai code et vérifie `enExamen` non vide ; poser le `FOR UPDATE` de la demande dans la décision.

**R5 — Compensation : la ligne en examen n'est pas facturée du tout.**
`facturation.ts:341-363` l'écarte de l'autofacture quand les reprises la compenseraient (sinon elle passerait `versee` sans virement). Choix défendable (une compensation est un versement), mais c'est un écart à « l'autofacture part normalement » : décision à confirmer par Will.

## Points d'attention (hors code de la PR)

- Échéance contractuelle de 30 jours (art. 5.3) : une ligne facturée puis retenue par un examen peut la dépasser. Question de contrat, pas de code.
- Déjà vrai avec le litige : le virement bancaire est fait **avant** le clic « Virement fait ». Si un examen s'ouvre entre l'affichage et le clic, la confirmation est refusée (« montant changé ») alors que l'argent est parti ; à la fin de l'examen, le reliquat réapparaît. Risque de second paiement manuel si l'équipe ne le voit pas.
- Lecture de **toutes** les demandes `appel_v4` à chaque passage (`etatExamenPresentations(prisma)` sans `ids`) : sans effet aujourd'hui, à borner quand le volume montera.

## Ce qui a été joué

- `pnpm install`, `prisma generate`, `tsc --noEmit` (13 Go) : **0 erreur**.
- Postgres 16 local + pgvector, `prisma migrate deploy` : toutes les migrations passent.
- Intégration sur vrai Postgres `tests/integration/apporteurs/versement-pendant-un-examen.spec.ts` : **24/24 verts** (dont les deux ordres de course à deux connexions).
- Unitaires : les 6 specs touchées + les specs facturation/versement/virement/compensation/litige/avoir/parrainage du dossier : **29 fichiers, 377 tests verts**. (Le dossier entier `src/features/apporteurs-reseau` dépasse 15 min ici : non joué en entier.) Ces specs simulent `examenDisponible() = false` : elles prouvent « sans examen, comme avant », pas la règle.
- **10 mutations** contre le test d'intégration : **9 tuées**
  1. relecture du versement sans `enExamen` — tuée (4 tests)
  2. affectation forcée non exclue — tuée
  3. présentation antérieure non exclue — tuée
  4. `horsExamen` sans branche `presentationId: null` — tuée (2)
  5. non retenue facturée — tuée (2)
  6. console « à virer » sans retenue — tuée (3)
  7. compensation sans écarter l'examen — tuée
  8. complément TVA sans les lignes en examen — tuée (3)
  9. verrou `FOR SHARE` supprimé — tuée (4)
  10. « non retenu l'emporte sur l'examen » supprimé — **survit** : mutant quasi équivalent pour l'argent (les deux ensembles sont exclus du versement), seul le message change ; le test « disjoints » ne sème pas deux demandes contradictoires. Nit.
