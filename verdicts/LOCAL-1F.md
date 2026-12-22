VERDICT : FAIT (3 défauts sur 4 ; le 4e petit point est réservé)

# LOCAL-1F, branche `claude/local-1f` (partie de `origin/claude/local-socle`)

Fait, un commit poussé par défaut, dossier `src/server/equipe/fiche-departement/` seulement :

1. Listes plafonnées : `controlerFiche` coupe secteurs/métiers/villes/chiffres aux maxima de `schema.ts` (constantes `MAX_*` partagées) ; `essais` borné à 0-100 ; `enregistrerFiche` rend `raison: "forme_invalide"` si `FicheDepartementSchema` rejette. Tests : 13 villes (coupé à 12, fiche relisible), essais 5000, écriture refusée.
2. Secteur prouvé : table fermée `MOTS_SECTEURS` (16 secteurs) ; motif `secteur_absent_de_l_extrait`. Le test qui publiait trois secteurs sur un même extrait est corrigé (un extrait par secteur) ; deux tests ajoutés.
3. Petit : valeur entière et extrait « 7,0 % » acceptés (test, avec 70,0 et 7,5 refusés).

Résultats réels : `pnpm vitest run src/server/equipe/fiche-departement` → 5 fichiers, 185 tests verts (la relecture en comptait 6 fichiers, 174 tests : l'écart de fichiers n'est pas expliqué, tous les fichiers du dossier sont passés). Typecheck et hooks pre-commit passés à chaque commit, sans --no-verify. Push avec `CLAUDE_CODE_REMOTE=true`, sans force.

Non fait, volontairement :

- « Crédit épuisé après la première réponse non marqué » : le correctif est dans `appel-recherche.ts`, que la consigne interdit de toucher (autre robot). À reprendre sur `claude/local-socle`.
- Bloquant 3 (plafond par appel) : hors périmètre (`appel-recherche.ts`, `plafonds.ts`).
- Petits restants (note seulement) : `MOTIF_SIREN` refuse un grand montant groupé par 3 chiffres (rare) ; `lireEtatFiche` rend `null` sur panne base (orchestrateur) ; pas de `jobId` unique par département ; adresse après redirection `web_fetch` non vérifiée.

Incertain : les mots-clés de `MOTS_SECTEURS` sont des choix à relire (trop larges : « commerce », « droit », « tech » ; trop étroits : un extrait qui décrit un secteur sans le nommer sera refusé, ce qui est le sens voulu). Aucun appel API réel, aucune migration.
