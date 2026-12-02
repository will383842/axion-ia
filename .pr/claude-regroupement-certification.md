# Regroupement des 7 articles « certification » en « Bien choisir une formation IA »

## Constat

Les articles vivent **en base** (`articles` / `article_translations`). Les anciens slugs sont redirigés par
`article_slug_history` (consulté par `/fr/blog/[slug]` via `findArticleSlugRedirect`, uniquement si l'article
cible est publié) et le sitemap ne liste que les articles `published`. Pas de règle à ajouter dans `next.config.ts`.

## Changement

- Migration de **données** `20261202100000_regroupement_articles_choisir_formation_ia` : idempotente, sans
  `DELETE`/`DROP`, sans effet si l'article cible est absent.
  - réécrit l'article conservé `certification-formation-ia-professionnelle-france-2026` (titre « Bien choisir une
    formation IA », extrait, métas, corps, réponse directe ; faq / point clé / citation vidés) ;
  - inscrit les 6 anciens slugs dans `article_slug_history` vers lui ;
  - **archive** les 6 anciens articles (sortie du sitemap).
- Texte : ni certification, Qualiopi, CPF, OPCO, financement, ni Grenoble, ni exclusivité ; Axion IA = start-up avec collaborateurs.
- Test : `tests/unit/blog/regroupement-choisir-formation-ia.spec.ts`.

## À savoir / à vérifier avant fusion

- **Choix du slug conservé** : je n'ai pas accès à la base ; j'ai retenu l'article national générique. Si un autre des 7
  est le « meilleur » (trafic, liens), changer `v_cible_slug` et la liste `v_anciens` avant fusion.
- Le redirect applicatif est un `permanentRedirect` (**308**, équivalent d'un 301 pour Google), pas un 301 littéral.
- Pas d'envoi IndexNow (URL_DELETED / URL_UPDATED) depuis la migration : à faire depuis la console si souhaité.
- Les anciens articles restent en base (archivés) : retour arrière = remettre `status = 'published'` et retirer les lignes d'historique.
- Fenêtre app/worker : migration purement données, aucun contrat app↔worker touché.
- `pnpm-lock.yaml` : non touché.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
