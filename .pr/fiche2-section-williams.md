## Section « L'équipe d'Axion-IA.com » sur la page de Williams

`/fr/equipe/williams` liste désormais chaque collaboratrice et collaborateur publié : prénom, ville (si elle est publique), lien vers sa fiche. Aucune photo.

- `src/lib/equipe/section-williams.ts` (pur) : éléments de la section et JSON-LD `ItemList` d'`@id` `…/fr/equipe/williams#equipe`, sans `worksFor` ni `employee`. La liste passe par `membresIndexablesEquipe` (filtre public du hub, du plan et de `llms` : ni Williams, ni Manon, ni slug technique, ni fiche refusée ou au slug réécrit), puis prénom et slug viennent de `fichePublique`. Écarte aussi les doublons et les prénoms vides ; la ville passe par `villePublique` (ville non consentie ou saisie libre = rien).
- `SectionEquipeWilliams` : composant serveur, lien par `@/i18n/navigation`, ville en 16 px, aucun JS client ; liste vide ou lecture en échec = rien (ni titre, ni JSON-LD). Posé dans les deux gabarits de la page (v2 et historique).
- Revalidation : `revaliderFicheEquipe` (publication, retrait, modification) et `revaliderPagesEquipeApresMiseEnLigne` revalident `/fr/equipe/williams` ; `/fr/equipe/williams` est dans la liste unique `cheminsPublicsFiche` (4ᵉ position, avant les extras), donc le retrait par le worker (`revaliderFicheDepuisLeWorker`) la met à jour aussi ; plus d'appel séparé.
- Vocabulaire : « collaboratrices et collaborateurs » ; aucun « apporteur », « indépendant », « réseau », « commercial » dans le rendu ni le JSON-LD (testé).

## Tests

- Nouveau `src/components/equipe/__tests__/section-williams.spec.tsx` : profils féminin, masculin, neutre, hors métropole (974), hors France, prénom et ville très longs, ville masquée, fondateur, doublon, prénom vide ; rendu sans photo ; JSON-LD ; liste vide.
- `revalider.spec.ts`, `revalider-distant.spec.ts`, `zone.spec.ts` : la page de Williams dans la liste unique, y compris par le worker.
- Passent : `src/components/equipe`, `src/lib/equipe`, `src/app/[locale]/equipe`, `vitest related`. ESLint propre sur les fichiers touchés.

## À vérifier par la CI

- `pnpm typecheck` n'a pas pu tourner dans l'environnement de travail (arrêt mémoire, exit 134) : types non vérifiés localement.
- Budget First Load JS (75 Ko gz) : composant serveur sans client JS, `next/link` déjà dans le socle ; `bundle:check` non lancé ici.
- `pnpm-lock.yaml` : inchangé.
