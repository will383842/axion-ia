À CORRIGER

Relecture finale de la PR #4524, commit `c650ccc9`, contre `origin/main` (`2bf2015f`). Un seul point bloquant.

**Bloquant : une ancienne adresse d'une fiche effacée passe en 404.** `src/server/equipe/retrait/retrait.ts:485-487` (`effacerDefinitivement`) note l'empreinte de `m.slug` seulement, puis supprime la ligne : `previousSlugs` est perdu. Une page déplacée (changement de ville, D4/D10) puis effacée a donc son ancienne adresse en 404 (307 sur `main`), et cette adresse peut être redonnée à une autre personne.
Preuve : test sonde (non commité), fiche avec une ancienne adresse puis effacement : 1 empreinte notée au lieu de 2.
Correction : dans la même transaction, `noterRedirection` pour `m.slug` et chaque entrée de `m.previousSlugs` ; un test.

**Points 1 à 4 de REL-AU5**
- 1 (garde CI), 2 (E2E), 4 (`contact/`, base en panne = 307) : corrigés.
- 3 (pages provisoires) : corrigé pour l'adresse actuelle (retraits, extinction, effacement) et pour l'ancienne tant que la fiche existe.

**Intacts** : fiche du fondateur (traitée avant toute lecture), redirections permanentes (`deplace`, ancien hub), plan du site. Les 404 et les adresses retirées restent `noindex`.
**E2E** : `equipe-publication` et `equipe-examen` sont cohérentes (fiches semées jamais en ligne : 404 sans `location`) ; `equipe-hubs-type` et `equipe-repli-contact` aussi. Relues, non jouées.

**Non bloquant**
- Hub par type éteint ou vidé après avoir été en ligne, auteur désactivé : 404 (307 avant). Hors de la lettre de la règle ; à confirmer par Will.
- Page provisoire retirée avant cette PR (sans empreinte), puis redemandée avec une autre adresse (`page-equipe.ts:393-405`) ou effacée avant : ancienne adresse en 404. Cas rare, lu dans le code.
- Commentaire périmé « jamais de 404 » : `src/lib/equipe/repli-fiche-regles.ts:5`.

**Vitest** : equipe et sitemaps 5 651, apporteurs-reseau 7 390, tests/unit/ci 2 330 : 15 371 passés, 0 échec. CI de la PR non rendue (brouillon, runs annulés).
