# Consigne S3 : corrections de l'audit SEO/GEO des pages équipe (routine 533)

Dépôt PUBLIC : aucun montant, secret, chiffre de trafic, ni nom de personne en dehors de ceux qui figurent déjà dans le code. Branche NOUVELLE `fix/equipe-audit-seo-l11`, partie de `origin/main`. PR en BROUILLON, titre `fix(equipe): audit SEO/GEO L11`. Toujours écrire « Axion-IA.com » en entier.

## Interdits
- Ne touche PAS : `FicheWilliams.tsx`, `src/proxy.ts`, `admin-nav.ts`, le JSON-LD Organization, les fichiers du blog, `Dockerfile*`, `.github/`, `prisma/`, `src/server/equipe/interrupteurs*.ts`.
- `HeroCollaborateur.tsx` le moins possible.
- Ne change pas les mots « 2026 » ni « start-up ».
- Ne change pas le comportement des redirections : un slug inconnu, retiré, en pause ou suspendu garde son **307** vers Axion-IA.com (décision de Will, jamais de 404).

## À faire (cherche les fichiers avec `git grep` sous `src/app/[locale]/equipe`, `src/components/equipe`, `src/lib/equipe`, `src/server/equipe` et les routes de sitemap d'images)
1. **Toutes tailles d'organisations.** Hub `/fr/equipe` : chaque « TPE et PME » devient « TPE, PME, ETI, associations et fédérations », ou une forme courte équivalente là où la place manque. Si le badge « TPE et PME » de la fiche du fondateur vient d'une donnée hors de `FicheWilliams.tsx`, corrige la donnée ; s'il est écrit en dur dans `FicheWilliams.tsx`, n'y touche pas et note-le dans le rapport.
2. **Page `/fr/equipe/<slug>/contact`** (noindex) :
   - le canonical pointe vers elle-même, ou il est retiré ;
   - og:url pointe vers `/contact` ;
   - og:image est l'image de la fiche, pas celle du hub.
3. **Hub, « Mis à jour » visible et dateModified du JSON-LD** : prendre la date la plus récente des fiches listées. Prévoir une valeur de repli fixe si la liste est vide.
4. **Hub, « Qui dirige »** : ajouter une ligne neutre « Siège à Grenoble, interventions partout en France ». Ne rien ajouter sur les fiches des villes.
5. **aria-label des cartes du hub** : utiliser le libellé du rôle accordé (« Collaboratrice » ou « Collaborateur ») au lieu d'un texte fixe.
6. **Une seule chaîne d'alt pour la photo d'un collaborateur** : « Portrait de <Prénom>, collaborat<rice|eur> Axion-IA.com à <Ville> ». Elle vaut pour le hub, la vignette qui porte l'information (garder `alt=""` seulement pour les vignettes purement décoratives en double d'un texte voisin) et la légende `image:caption` ou `image:title` du sitemap d'images. Mets-la dans UNE fonction partagée. Ajoute aussi le `lastmod` manquant de l'entrée du fondateur dans le sitemap `images-equipe.xml`.
7. **Fiche collaborateur** :
   - « X ans de métier » : ajoute le domaine SEULEMENT s'il existe dans les données, sans rien inventer ;
   - supprime les doublons dans la liste des villes desservies (dédoublonnage, sans tenir compte de la casse ni des accents).
8. **Meta description d'une fiche** : le prénom n'y figure qu'une fois ; elle cite la Journée IA, la formation et l'intégration, et toutes tailles d'organisations ; 140 à 160 caractères. Teste-la sur la donnée de Nantes.
9. **Hub** : « aident les entreprises à passer à l'IA » devient une formule où l'IA est un moyen, par exemple « aident les dirigeants à gagner du temps grâce à l'IA ». Nettoie aussi le sélecteur `speakable` de la fiche : seulement des sélecteurs qui existent dans le DOM.
10. **Blocs d'offre communs sur chaque fiche** : s'ils dépassent environ 80 mots chacun, raccourcis-les et ajoute un lien vers la page de l'offre. Ne supprime aucune offre.
11. **Petite correction** : si l'ancienne adresse d'image `…-l2-256.avif` peut renvoyer une 301 vers `…-256.avif` SANS toucher à `src/proxy.ts` (route d'images de l'équipe ou `next.config`), fais-le. Sinon, note-le dans le rapport.

## Tests
- `pnpm exec tsc --noEmit`, puis `pnpm exec vitest related --run <fichiers touchés>` et `pnpm exec vitest run tests/unit/ci`.
- Prettier et ESLint sur les fichiers touchés.
- Ajoute ou mets à jour les tests unitaires : alt partagé, dédoublonnage des villes, meta description, dateModified du hub, canonical de `/contact`.
- Jamais `--no-verify`.

## Livraison
- Pousse la branche et ouvre la PR en BROUILLON, avec un corps court et la liste des 11 points (fait ou non fait, et pourquoi).
- Écris le rapport `RAPPORT.md` sur la branche `verdict/audit-l11-equipe`, partie de main : n° de PR, tête, fichiers, tests lancés.
