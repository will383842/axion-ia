# LOCAL-1O : verdict

Branche `claude/local-souplesse` (commit dd5f034ce), partie de local-socle.

## Fait
- Un nombre suivi de communes, km², km2, « habitants par km² », « hab./km² » ou du mot-clé d'un autre indicateur n'est plus une valeur concurrente (unicité, nombre plus proche, phrases voisines, reste du bloc).
- Une série du même indicateur avec une autre année explicite, dans une phrase voisine, est acceptée.
- Le point final d'une phrase n'est plus collé à sa proposition ; le « 2 » de « km2 » n'est plus lu comme un nombre.
- Sans unité, avec le mot-clé du même indicateur, ou avec la même année : refus inchangé.

## Tests réels
- `pnpm exec vitest run src/server/equipe/fiche-departement` : 5 fichiers, 299 tests verts (6 acceptés et 2 refusés ajoutés ; ceux de 1M et 1N inchangés et verts). Aucun test existant rougi.
- Prettier et ESLint sur le dossier : propres.

## Incertain
- Types (`tsc`) et Gate A non lancés ici.
- La liste d'unités est fermée : « habitants/km² » écrit sans espaces autour de la barre est accepté, d'autres écritures de densité restent refusées.
