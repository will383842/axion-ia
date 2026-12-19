# Relecture : claude/siret-apres-contact

**Tête relue : `11f1d198512c1fad843ea6c248e437152bcd6b18`** (diff contre `claude/parcours-corrections`, 5 commits, 11 fichiers).
Angle : exactitude, écrans, tests. Relecture seule : ni la branche ni une PR n'ont été modifiées.

## Verdict : BON AVEC RÉSERVES

Le calcul des jours ouvrés et le rejeu des contrôles du contact sont justes, et tout ce qui a été lancé est vert. Une réserve de fond : la liste « Rappels annoncés, sans nouvelles » ne reprend pas les exclusions de la liste voisine. Le reste est mineur.

## Constats (du plus important au moins important)

1. **Moyen — `src/server/equipe/demandes/rappels-sans-suite.ts:77-86`.** La requête ne filtre ni `d.issue = 'en_cours'` ni `d.campagne_exclue_at IS NULL` (elle n'écarte que le motif « effacement »), ni l'opposition. La liste voisine les filtre (`a-relancer.ts:175-176` et le bloc d'opposition juste après).
   - Scénario : une demande classée « sans suite » ou retirée des relances par l'équipe, dont la dernière ligne annonçait un rappel, réapparaît dans « Rappels annoncés, sans nouvelles ». L'équipe croit devoir la relancer alors qu'elle l'a déjà clôturée.
   - Correctif : ajouter `AND d.issue = 'en_cours' AND d.campagne_exclue_at IS NULL` et le `NOT EXISTS … suite = 'opposition'` de `a-relancer.ts`, avec un cas de test pour chacun dans `rappels-sans-suite-postgres.spec.ts`. Si l'omission est voulue, l'écrire dans l'en-tête du fichier.

2. **Mineur — `a-relancer/page.tsx:255`.** « sans nouvelle ligne depuis plus de cinq jours ouvrés » : « ligne » est un mot de journal, pas un mot du métier.
   - Correctif : « sans nouvelles depuis plus de cinq jours ouvrés ».

3. **Mineur — `a-relancer/page.tsx:266-275`, rendu à 360 px.** Le nom d'entreprise (`<p className="text-base font-semibold">`) n'a pas de `break-words` : un nom très long sans espace peut déborder de la carte. Le lien « Ouvrir la fiche » est seul sur sa ligne, avec une hauteur de ligne seulement.
   - Correctif : ajouter `break-words` au nom et `inline-block py-2` au lien.
   - Rendu non mesuré dans un vrai navigateur : constat tiré du code.
   - Règle `.admin-*` : la section n'emploie aucune classe `.admin-*`, donc aucune combinaison avec un utilitaire neutralisé. Un test le garde (`page.spec.tsx`, dernier cas).

4. **Mineur — `rappels-sans-suite.ts:43-46`.** Le décompte passe par `jourOuvreApresDemandes`, qui compte le 24 et le 31 décembre en jour entier, alors que le calendrier des demandes ferme ces après-midi. Aucune erreur : le rappel est jugé échu au plus tard un jour trop tard. À noter dans le commentaire, pas à corriger.

5. **Info — espace apporteur, phrase « Cette entreprise reste à vous jusqu'au… »** (`demandes/appel/textes-appel.ts:43`, affichée par `CarteAppel.tsx:253`). Le contenu de l'espace réserve `pb-28` (112 px) sous le contenu (`EspaceCadre.tsx:440`). La barre du bas fait 64 px, plus la zone de sécurité de l'appareil. Sous 360 px de large avec 5 onglets ou plus, elle monte à 88 px, plus la zone de sécurité. Un téléphone à encoche (environ 34 px) dépasse alors la réserve d'une dizaine de pixels. La phrase est dans la carte, suivie de la phrase « écrire » : elle ne peut pas être cachée. Seul le tout dernier élément de la page peut l'être.
   - Correctif optionnel : `pb-[calc(7rem+env(safe-area-inset-bottom))]`, comme `CadreV10.tsx:375`.
   - Non vérifié dans un navigateur.

## Ce qui est juste

- Jours ouvrés : jour de Paris, 5e jour ouvré après la date annoncée, échu seulement le lendemain. Le week-end, les fériés et le lundi de Pentecôte travaillé sont gérés. Le plancher SQL de 5 jours civils est un sur-ensemble sûr du calcul, et le tri ascendant ne perd pas de ligne sous la limite de lecture de 200.
- Réservation après le SIRET : même fonction `controlerEtReserverContact` que le geste « contact », date de la ligne du journal reprise, présentation créée dans la même transaction que la demande. Un conflit annule les deux. La trace est écrite après la transaction, avec des codes fermés.
- Liste vide, une ligne, au-delà de la limite, panne de lecture (la liste voisine reste affichée) et interrupteur éteint (aucune lecture) sont couverts. Textes en français simple, vouvoiement, aucun e-mail envoyé, aucune écriture.
- Aucun `.delete(` ajouté, aucune migration ni dépendance nouvelle.

## Tests lancés (résultats réels)

- `vitest run` sur le dossier de la page « à relancer », `src/app/apporteur/dossier` et `src/server/equipe/demandes` : 246 fichiers, 3 499 tests passés, 22 sautés.
- `tests/unit/ci` en entier, avec `structure-document`, `rate-limit`, `limites-connexion-admin` et `delai-interne-sous-le-budget` : 250 fichiers passés, 1 sauté (2 288 tests passés, 11 sautés).
- `tsc --noEmit` : sans erreur. Prettier et ESLint sur les 11 fichiers touchés : propres.
- **Non lancés : les 3 specs Postgres** (`siret-apres-contact-postgres`, `rappels-sans-suite-postgres`, `29-parcours-appel-complets`). Pas de base dans ce bac à sable. Leur contenu n'a donc pas été exécuté.

## Gardes cassées une fois, puis remises

1. `JOURS_OUVRES_RAPPEL` passé de 5 à 4 : **7 tests rougissent** dans `rappels-sans-suite.spec.ts`. La garde tient.
2. Contrôle `doute` / `non_retenue` retiré de `controlerEtReserverContact` : **aucun test hors base ne rougit** (3 007 passés dans `src/server/equipe/demandes` et `tests/unit/ci`). Seule la couverture Postgres la garde, et elle n'a pas pu être exécutée ici. Réserve : lancer les specs Postgres en CI avant de passer la PR en « prête », ou ajouter un test unitaire de cette branche.
