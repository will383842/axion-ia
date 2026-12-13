# L2b : finitions du composeur de réponse

Suite de la relecture de #3580 (lot L2, déjà fusionné) : points non bloquants N1 à N9. Le bloquant B1 (lien refusé à cause de `title`) était déjà corrigé dans `main`.

## Ce que ça change

- **N1** : le bouton actif de la barre (gras, lien…) garde sa classe `admin-button-ghost` (il manquait une espace).
- **N2** : si l'aperçu est refusé pour mise en forme ou texte vide, il le dit (« Corrigez le message avant d'envoyer ») au lieu de « L'envoi reste possible ».
- **N3** : un lien sans `https://` (ou `mailto:`, `tel:`) est refusé tout de suite, avec une phrase claire, au lieu d'un refus opaque à l'envoi.
- **N4** : le bouton « Déconnexion » du tableau de bord efface les brouillons du navigateur, comme celui de la barre latérale (petit composant client `BoutonDeconnexion`). Une session qui expire sans clic garde ses brouillons au plus 7 jours : accepté au sens d'A6.
- **N5** : « Envoi incertain : à vérifier dans ZeptoMail avant de renvoyer » sans le préfixe technique `[issue-inconnue]`.
- **N6** : les puces vides (modèle « Suivi intervention » laissé tel quel) sont retirées au rendu, dans `analyserCorps` : ni `<li>` vide, ni « - » seul ; l'aperçu montre donc ce qui part.
- **N7** : deux paragraphes dans une même puce sont séparés par un saut de ligne dans l'HTML, comme dans la partie texte.
- **N8** : test de l'aperçu d'un candidat apporteur : le jeton signé du lien d'opposition est dans l'envoi, absent de l'aperçu.
- **N9** : voir « Non vérifié ».

## Risque

Faible : aucun changement de contrat app/worker (charge de la file, gabarit, migration inchangés). Seul changement de comportement côté envoi : les puces vides ne partent plus.

## Retour arrière

Revert de la PR, sans effet de bord (aucune donnée).

## Non vérifié

Poste léger : ni `pnpm install`, ni tests, ni `typecheck`, ni `pnpm bundle:check` joués ici. La CI jugera ; `pnpm pre-pr` (N9) reste à jouer avant de fusionner. Le nouveau composant `BoutonDeconnexion` est minuscule et n'entre pas dans les bundles de la console.

## Hors périmètre

`ReplyHistory.tsx` et `reply-actions.ts` (autres lots), couleur des liens (L3a), sujet par défaut « Axion-IA » (L3b), validation du brouillon repris.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
