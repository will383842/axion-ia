# VERDICT LOCAL-1 : socle de la fiche locale par département

Branche de code : `claude/local-socle` (dernier commit : fusion de `origin/main`). Pas de PR ouverte (le pilote le fait).

## Fait (PR1, points 1.1 à 1.8)

- 1.1 `schema.ts` : schéma Zod de la fiche, `slugFicheDepartement`, `codeValide` (forme canonique stricte : `2A` oui, `2a`, `99`, `../x` non), secteurs en liste fermée (clé = libellé de `SECTOR_IA_OPPORTUNITIES` simplifié), chiffres en liste fermée avec libellé fixe.
- 1.2 `domaines.ts` : liste blanche, https seul, domaine exact ou sous-domaine, refus des identifiants et des ports.
- 1.3 `controle.ts` : pur. Retire tout élément dont une condition manque (URL blanche et page réellement lue, texte lisible, extrait retrouvé après normalisation, département cité ou code dans l'URL, chiffre : valeur dans l'extrait, année dans la page et ≤ 6 ans, périmètre ; métier dans l'extrait ; ville connue ou preuve ; Grenoble réservé au 38 ; consignes hostiles refusées). Seuil 3/3/2/2.
- 1.4 `cle-compte-a.ts` : sonde `GET /v1/models`, en-tête `anthropic-organization-id`, préfixe d'au moins 8 caractères, mémoire de l'index seul (10 min). `anthropic-keys.ts` non modifié.
- 1.5 `appel-recherche.ts` : Sonnet 5.5 sans temperature, `web_search_20260318` et `web_fetch_20260318` bornés, domaines et `allowed_callers`, sortie JSON fermée (repli par l'outil client `rendre_fiche` si l'API refuse le format avec les outils), 3 reprises `pause_turn`, 240 s, pages cumulées, en-tête d'organisation relu à chaque réponse (`compte_inattendu`), une seule clé, aucune rotation.
- 1.6 `plafonds.ts` : réglage `SiteSetting` `equipe.fiches_departement_plafonds` ({ jourUsd, moisUsd, parAppelUsd }), absent ou incomplet = 0 = aucune recherche ; réservation sous verrou consultatif dans `CostLedger` (rôle `fiche_departement`), solde au coût réel, libération à 0.
- 1.7 `stockage.ts` : lecture, état, enregistrement transactionnel (décision « ne pas écraser » prise dans la transaction), liste des départements publiés. Aucune migration, `expiresAt` jamais posé, `reviewDueAt` à 12 mois.
- 1.8 Interrupteurs `equipe.fiches_departement`, `equipe.fiches_departement_affichage`, `equipe.pages_generiques_indexees` : clés, libellés, registre console (thème, risque « argent » pour la recherche, « Non branché » tant qu'aucun lecteur n'existe), commande du pilote (rafraîchissement des pages à la bascule de l'affichage et de l'indexation). Prérequis d'allumage de l'indexation (affichage ET page provisoire) : le mécanisme de `main` (`PREREQUIS_ALLUMAGE`) a été étendu pour accepter une liste de parents.
- Fusion de `origin/main` faite (conflits dans `cli/interrupteur.ts` et son test résolus en gardant les deux apports ; pas de rebase, pas de push forcé).

## Pas fait / volontairement hors périmètre

- PR2 à PR4 (tâche du worker, déclenchement, affichage, indexation, textes légaux).
- Le fichier `revalider-pages-provisoires.ts` cité par le plan n'existe pas : la revalidation vit dans `cli/interrupteur.ts` (modifié là).
- `lireFichePubliee` etc. ne sont lues par rien encore (prévu PR2/PR3).
- Aucun appel réel à une API : tout est simulé.

## Tests lancés (résultats réels)

- `vitest` : `src/server/equipe` + console des interrupteurs + page des interrupteurs + `etat-fonctions-pages` : 136 fichiers, 1736 passés, 61 ignorés (existants), 0 échec (après fusion).
- Tests neufs `fiche-departement/__tests__` (6 fichiers, 100 tests) : passés. Vérifié par mutation que 5 règles du contrôle font bien rougir leur test si on les neutralise (extrait, année dans la page, valeur, page lue, fenêtre d'années ; la dernière a nécessité un test plus net).
- Prettier : propre. ESLint : 0 erreur (1 avertissement `no-console` déjà présent dans `cli/interrupteur.ts`).
- `tsc --noEmit` (13 Go) : propre après fusion et régénération de Prisma.
- `pnpm pre-pr` : lancé puis interrompu pour fusionner ; ses étapes Prettier, ESLint, types et gardes statiques (admin-nav, zod, isolation, inertie) étaient vertes avant l'interruption ; Vitest lié et build non terminés. La CI fait foi.

## Points incertains

- Non vérifiés en réel : l'en-tête d'organisation sur `GET /v1/models`, la compatibilité `output_config.format` + outils web avec Sonnet 5.5, la lisibilité HTML des pages officielles, le coût réel.
- `urlsDepart(code)` : deux adresses INSEE de départ écrites de mémoire, jamais ouvertes. À contrôler sur un département (une page rendue en JavaScript sera rejetée par le contrôle).
- Clé de secteur dérivée du libellé (`SECTOR_IA_OPPORTUNITIES` n'a pas de champ clé) : renommer un libellé change la clé.
- Contrôle du nom du département : « mot entier » sans lettre ni tiret autour ; un département cité seulement par un synonyme n'est pas reconnu (rejet prudent).
- Le contrôle « page cite le département » accepte un code dans l'adresse (`DEP-01`) même si le texte parle d'un autre département : conforme au plan, à garder en tête.
- Pas de test sur une vraie base pour le verrou consultatif (simulé par sérialisation).
- Aucun montant, identifiant d'organisation, clé ni nom de personne dans le code, les tests ou ce verdict.
