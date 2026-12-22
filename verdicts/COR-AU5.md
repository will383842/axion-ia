FAIT — `c650ccc9` sur `claude/au5-equipe-404` (PR #4524, brouillon ; origin/main fusionné, sans migration)

- Point 1 : `equipe-jamais-404.spec.ts` porte la règle du 22/12 (en tête et dans le `describe`) : 404 si jamais en ligne, 307 sinon.
- Point 2 : `equipe-publication` et `equipe-examen` attendent 404 sans `location` ; `equipe-hubs-type` aussi (oublié par la relecture).
- Point 3a : empreinte notée pour une page provisoire mise en ligne, dans tous les retraits et l'effacement (`aEteEnLigne`, colonne existante `provisoireGabarit`).
- Point 3b : `resoudreFicheEquipe` rend `retire` si la fiche, à son adresse actuelle ou ancienne, a été en ligne. Point 3c : un test par cas.
- Point 4 : `contact/` répond 404 pour un slug jamais en ligne ; base en panne : 307, jamais 404. Commentaires revus.
- En plus : changer en console l'adresse d'une page provisoire garde l'ancienne ; le kit « sans page » reste servi si cette page est éteinte ; libellé console « Absent (404) ».
- Tests : vitest 1 247 fichiers et 15 170 tests passés, 0 échec ; tsc, eslint (0 erreur), prettier OK. E2E relus, NON joués.
- Limite : rien n'enregistre qu'un hub par type a été en ligne ; éteint ou vidé, il répond 404. Idem pour un auteur désactivé.
