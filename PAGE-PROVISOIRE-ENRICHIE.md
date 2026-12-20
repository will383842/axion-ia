# Page provisoire d'un collaborateur : la rendre plus riche (maquette + code, rien d'allumé)

Contexte : `src/components/equipe/provisoire/ProfilProvisoire.tsx` (rendu dans `src/app/[locale]/equipe/[slug]/page.tsx`) et le gabarit de texte `src/lib/equipe/provisoire-page.ts`. Aujourd'hui : avatar à initiales, titre « Prénom, Ville », 1 à 3 lignes de faits, bouton « Écrire à Prénom ». C'est trop maigre pour une entreprise qui arrive dessus.

But : ajouter, SOUS l'en-tête actuel et AVANT le bouton (le bouton est aussi répété en bas), un bloc COMMUN à toutes les pages provisoires qui présente ce qu'Axion-IA.com apporte à une entreprise. Règles :
- Lis d'abord `docs/charte/CHARTE-AXION-IA-COM.md` : elle fait foi. Pages visuelles d'abord, peu de texte. Écrire « Axion-IA.com » en entier.
- Ne rien inventer sur la personne. Le bloc ne parle que d'Axion-IA.com, avec des faits déjà présents sur le site : réutilise les composants et textes existants (cherche le composant qui présente les verticales ou offres sur l'accueil ou les pages équipe) plutôt que d'écrire du neuf. Aucun prix en dur (tarifs : `pricing.ts` seulement, et ici de préférence aucun prix).
- Interdits : jamais « Grenoble », jamais « Aucun gain garanti », aucune image IA, aucun faux témoignage ni logo client, rien sur une vérification de l'apporteur.
- Ne touche pas : `FicheWilliams.tsx`, `HeroCollaborateur.tsx`, les fichiers du blog, la page finale publiée (seul le rendu provisoire change). L'adresse de la page ne change pas.
- Poids : composant serveur, aucun JavaScript client ajouté. `pnpm bundle:check` doit rester vert. CLS = 0.
- Accessibilité : titres hiérarchisés, contrastes, cibles ≥ 44 px.
- Tests : mets à jour ou ajoute le test de rendu de `ProfilProvisoire` (présence du bloc, aucune donnée de personne dedans) ; tsc, eslint, tests unitaires touchés.
- Capture : si l'environnement le permet, une capture de la page provisoire de test à 390 px et 1280 px dans la PR (comptes de test seulement, aucune donnée réelle).

PR BROUILLON vers main, branche `claude/page-provisoire-enrichie`. Verdict dans `VERDICT.md` sur la branche neuve `verdict/page-provisoire-enrichie` : `FAIT — PR n° X, tête Y` + ce qui a été joué.
