## Accueil : la carte de l'équipe devient lisible sur téléphone (suite de #3758)

Constat au test réel à 390 px : « Choisissez un point » mais des points d'environ 5 px, non cliquables, sur une carte très pâle ; deux titres « partout en France » et deux cartes à la suite ; un grand compteur « 1 » pour une seule personne.

- **Points = vrais liens** vers la fiche (HTML, zone 44 px, rond 24 px terracotta cerclé d'ivoire et de mocha, fond de carte plus contrasté). Sans JS client. Prénom à côté quand il y a moins de 6 personnes ; l'emplacement est calculé au rendu (4 côtés essayés, étiquette omise si aucun n'est libre : jamais de chevauchement). Plusieurs personnes dans une ville : couronne en pixels ; au-delà de 6 : point « +N » vers la liste. Amas fusionnés à 80 unités (au lieu de 44) pour que les ronds ne se touchent pas.
- **Titres** : nouvelle section « Votre interlocuteur Axion-IA.com près de chez vous » ; ancienne section « Axion-IA.com disponible partout en France » (nom entier).
- **Compteur** masqué sous 5 personnes.
- Aucun nom de famille ni photo ; ratio du cadre inchangé (CLS 0), overlay en absolu.
- Tests : compteur, liens 44 px, étiquettes sans recouvrement, 200 personnes.

Non mesuré ici : `next build` + `bundle:check` (à lancer par `pnpm pre-pr`) ; typecheck complet non rejoué (OOM local), Gate A le fait.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011KcQpKDTRbNbrojXzSY8ST
