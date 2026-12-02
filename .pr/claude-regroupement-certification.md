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
  - **indexation** : `indexation_tier = 'tier_1_indexable'`, `published_at` gardé s'il existe sinon `now()` ;
  - **redirections existantes** des 6 archivés repointées vers la cible (`UPDATE article_slug_history`) ;
  - `body_text` et `reading_time` **recalculés** depuis le corps (plus de `NULL`) ;
  - **annexes neutralisées sans suppression** : alt d'image FR/EN, sources (`content_citations` fautives détachées : `article_id = NULL`), tags fautifs repointés vers des tags neutres, catégorie fautive repointée vers « Formation IA », traduction `en` réécrite.
- Texte : ni certification, Qualiopi, CPF, OPCO, financement, ni Grenoble, ni exclusivité ; Axion IA = start-up avec collaborateurs.
- Test : `tests/unit/blog/regroupement-choisir-formation-ia.spec.ts`.

## À savoir / à vérifier avant fusion

- **Décision à valider par Will — slug conservé** : `certification-formation-ia-professionnelle-france-2026` est gardé tel quel (pas de changement de slug, donc aucune perte d'URL). Il contient encore « certification » dans l'adresse ; le renommer relève de Will.
- **Autres articles « certification » NON touchés** : Roanne, Bagnolet, Villepinte, et les variantes `-2` à `-5`. Ils restent publiés avec leur texte actuel.
- **Sitemap : `quality_score` ≥ 70 aussi exigé** (`src/app/sitemap.ts`). La migration ne note pas l'article : elle émet un `NOTICE` si la cible est sous 70. À vérifier en base.
- Le slug de la traduction `en` de la cible n'est pas modifié (locale EN désactivée, redirigée en 301).

- **Choix du slug conservé** : je n'ai pas accès à la base ; j'ai retenu l'article national générique. Si un autre des 7
  est le « meilleur » (trafic, liens), changer `v_cible_slug` et la liste `v_anciens` avant fusion.
- Le redirect applicatif est un `permanentRedirect` (**308**, équivalent d'un 301 pour Google), pas un 301 littéral.
- Pas d'envoi IndexNow (URL_DELETED / URL_UPDATED) depuis la migration : à faire depuis la console si souhaité.
- Les anciens articles restent en base (archivés). Retour arrière : `rollback.sql` relit la table `regroupement_formation_ia_sauvegarde` (une ligne JSONB par ligne touchée : textes, articles, citations, tags, historique de slugs) et remet les textes, articles, citations, tags et historique d'avant ; rien n'est supprimé. Retour arrière non total par construction (pas de DELETE) : les liens vers les tags neutres et les 6 lignes d'historique ajoutées restent, sans effet visible.
- Fenêtre app/worker : migration purement données, aucun contrat app↔worker touché.
- `pnpm-lock.yaml` : non touché.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
