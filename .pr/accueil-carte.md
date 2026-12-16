## Accueil : « Une équipe partout en France »

Section serveur pur sur `/fr` qui réutilise la carte de France du chantier équipe (`CarteFrance`).

- `lireEquipeAccueil()` (`carte-source.ts`) : `membresIndexablesEquipe` puis `fichePublique` ; même étiquette de cache que les autres cartes. Base absente, stub ou en échec : `[]`.
- `EquipePartoutEnFrance` : carte + liste, lien vers `/equipe`. Aucune fiche : ne rend rien.
- Prénom et ville seuls, aucune photo, aucun nom de famille, rien en dur. Zéro JS client ajouté ; ratio du cadre réservé (CLS 0) ; section placée sous la ligne de flottaison.
- Tests : `equipe-accueil.spec.ts`, `equipe-partout-en-france.spec.tsx` (multi-profils, vocabulaire, serveur pur).

Non mesuré ici : `next build` + `bundle:check` (à lancer par `pnpm pre-pr`). Typecheck complet non rejoué (OOM local), Gate A le fait.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011KcQpLNUSE4ungFe8NzE1b
