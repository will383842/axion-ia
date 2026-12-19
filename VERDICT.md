BON AVEC RÉSERVES

# PR #4042 — relecture sécurité et RGPD (Sonnet)

Tête relue : `06e62b1f2d1b1e1295eeaede72c8e5c79415401d` (confirmée identique à la tête de la PR en fin de relecture). PR en brouillon, non modifiée, non fusionnée.

## Ce qui est vérifié, avec preuve

1. **Aucune donnée personnelle ni détail sensible** dans le SQL, le rollback, le schéma, les commentaires, les tests et la description. Recherche sur les lignes ajoutées du diff (adresses e-mail, numéros de téléphone, URL, hôtes, mots « secret / token / password ») : aucune occurrence réelle (seules des correspondances sur des noms de colonnes). Les données d'essai citées dans la description sont dites « sans donnée réelle ».
2. **Table neuve déclarée à l'export et à l'effacement** : `TeamMemberDemandeAppel` figure dans `EXCLUSIONS_EXPORT_DOSSIER` (`src/lib/rgpd-dossier-client.ts`) et dans `EXCEPTIONS_EFFACEMENT_DOSSIER` (`src/lib/rgpd-erase.ts`), avec motif « sans écrivain » et engagement de livraison au lot 8 avant le premier écrivain. Annotation `/// rgpd: dossier-client` présente sur le modèle. Colonnes nominatives (`personne_jointe`, `note`, `controle_motif`) annotées « chiffré ».
3. **Un futur écrivain fait rougir le test — prouvé** (puis retiré, arbre propre, `git status` vide) :
   - référence de base (2 fichiers de test, 38 tests) : verte ;
   - ajout temporaire de `src/lib/mut-ecrivain.ts` contenant `prisma.teamMemberDemandeAppel.create(...)` : test « une exception « sans écrivain » n'a pas d'écrivain » ROUGE, fichier fautif nommé ;
   - même fichier remplacé par du SQL brut `INSERT INTO "team_member_demande_appels"…` : ROUGE aussi ;
   - fichier retiré : retour au vert.
4. **Droits SQL** : la migration ne contient aucun GRANT, REVOKE, ni changement de propriétaire ; elle s'exécute avec le rôle de migration existant. Aucune clé étrangère, aucune énumération, aucun CHECK.
5. **Rollback sans destruction** : aucun DROP TABLE / DROP COLUMN ; seuls trois index sont supprimés (aucune donnée) ; la table est déplacée vers le schéma `retrait` (ou renommée en variante). Garde `RAISE EXCEPTION` en tête de transaction si le journal n'est pas vide ou si des demandes portent un état d'appel ou le régime `appel_v4` ; la colonne `regime` existe bien (migration `20261216230000_demandes_garde`). Les onze colonnes restent. Le test verrouille l'ensemble exact des instructions du rollback.
6. Ordre des migrations : `20261218100000` est postérieure à la dernière (`20261216230000`). Toutes les instructions sont rejouables (`IF NOT EXISTS`) ; les ajouts de colonnes nullables sans défaut ne réécrivent pas la table.

## Constats (aucun bloquant)

- **R1 — chiffrement non contraint par la base (faible).** `personne_jointe`, `note`, `controle_motif` sont des `TEXT` ; « chiffré » n'est qu'un commentaire. Rien dans cette PR ne l'impose, ce qui est normal sans écrivain, mais la garantie repose entièrement sur le lot 8. À reprendre explicitement à la revue du premier écrivain (écriture uniquement via la fonction de chiffrement ; test qui refuse une écriture en clair).
- **R2 — identifiants « jamais un nom » non contraints (faible).** `saisi_par`, `controle_par`, `campagne_exclue_par` sont des `VARCHAR(64)` libres ; la règle « identifiant d'administrateur » est un commentaire. Même remarque : à tenir au lot 8.
- **R3 — `appel_contact_id` (faible).** UUID sans clé étrangère vers un contact : à l'effacement d'un contact, la valeur reste dans la demande. Seul, il n'identifie personne, mais la neutralisation du lot 8 devrait le prévoir (le motif d'effacement de `TeamMemberDemande` indique déjà « codes et dates seulement »).
- **R4 — garde du rollback non verrouillée (informatif).** La vérification « journal vide » et le `SET SCHEMA` sont dans la même transaction, mais sans `LOCK TABLE` explicite. Pas de perte de données possible (le déplacement emporte les lignes déjà validées et prend un verrou exclusif) ; seule une écriture concurrente pourrait être refusée ou échouer proprement. Sans conséquence tant qu'aucun écrivain n'existe.
- **R5 — vérification non rejouée par moi (limite).** Je n'ai pas rejoué la migration sur un Postgres : les affirmations de la description (rejeu, refus du double envoi, rollback refusé/accepté) sont reprises de l'auteur. Rejoués ici : Vitest (migration + RGPD, 38 tests verts) et la mutation d'écrivain ci-dessus. Les mutations de longueur de type annoncées par la description n'ont pas été refaites.
- **R6 — verrou d'index (informatif).** `CREATE INDEX` non concurrent sur `apporteur_affectations_forcees(demande_id)` et `team_member_demandes` : verrou en écriture le temps de la construction ; négligeable à cette taille, à garder en tête si ces tables ont grossi.

## Conclusion

Rien ne s'oppose à la suite : le schéma est additif, le rollback ne détruit rien, la table est déclarée à l'export et à l'effacement, et le test rougit bien pour tout écrivain. Les réserves R1 à R3 sont des engagements à faire tenir au lot 8, avant le premier écrivain.
