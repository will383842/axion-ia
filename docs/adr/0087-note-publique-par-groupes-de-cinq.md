# ADR 0087 — Note moyenne publique : jamais la note d'une personne

- **Statut** : accepté (demande du dirigeant)
- **Date** : 2026-12-27
- **Code** : `src/server/qualiopi/indicateurs/moyenne-publique.ts`
- **Complété par** : ADR 0086, « Moyenne publique » (sessions restituées à une entreprise)

## Contexte

La fiche publique d'une formation affichait la moyenne de satisfaction dès la première réponse, recalculée chaque heure. Avec une réponse, c'était la note d'une personne. De 5 à 6 réponses, la différence des deux moyennes donnait la sixième note. La synthèse annuelle de `/certification-qualiopi` attendait 5 réponses, mais laissait la même déduction au-delà.

## Décision

- Une moyenne de satisfaction publique ne porte que sur des groupes complets de `SEUIL_FIABILITE` (5) réponses : ordre stable (`reponduAt` croissant, puis `id`), les 5 × floor(n/5) premières, et c'est ce nombre-là qui est affiché.
- Moins de 5 réponses : aucune moyenne. La fiche écrit « La note moyenne s'affichera à partir de 5 avis. »
- La valeur est tronquée au dixième, jamais arrondie vers le haut.
- La même règle (`unitesDeLaFormation`, `notesRetenues`) sert la fiche (`resultats-publics-service.ts`) et la synthèse (`indicateurs-publics.ts`).
- Les groupes sont formés formation par formation, toutes années confondues. La synthèse d'une année ne garde que les groupes dont les cinq réponses sont dans l'année : elle ne publie donc que des groupes déjà formés pour les fiches, et comparer les deux pages ne donne la note de personne.
- Rien d'autre ne change : sessions, stagiaires accueillis, assiduité, date, accord de publication, Mode auditeur. La console garde toutes les réponses.
- Hors périmètre : les avis publiés un par un avec l'accord de leur auteur, et leur note agrégée.

## Limites connues

- L'ordre suit la date de réponse. Si une session passe « réalisée » après une autre, ou si une réponse est effacée, le groupe retenu peut changer sans que le nombre affiché change.
- Un groupe à cheval sur deux années n'entre dans aucune synthèse annuelle.
- La réussite et l'assiduité ne suivent pas cette règle.
