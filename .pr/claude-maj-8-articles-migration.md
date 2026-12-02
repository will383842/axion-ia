# Mise à jour 2027 de 8 articles de blog, par une migration de données

## Ce que ça fait

Le circuit « maj-articles » (BullMQ) n'a pas écrit ces articles. Cette PR pose directement leurs nouveaux textes en base, dans une seule migration : `20261202130000_maj_8_articles_2027`.

Les 8 articles (langue fr seulement, même adresse) : ai-act-impact-eti-france-2026, 3-quick-wins-ia-operationnels-2026, audit-conformite-ai-act-france-2026, formation-ia-tourcoing-top-10, formation-ia-saint-etienne-guide-pratique, formation-ia-houilles-pme, formation-ia-angers, audit-conformite-ia-rgpd-gonesse.

Les textes actuels ont été lus sur le site en ligne le 2026-12-02 (les 8 pages ont répondu). Chaque article est réécrit, pas seulement renommé en 2027 : réponse directe de 40 à 60 mots, intertitres en questions, trois sources réelles avec lien, FAQ limitée à de vraies questions, phrases de 20 mots au plus, vouvoiement.

## Choix de rédaction à relire

- **Tourcoing** : le « Top 10 » comparait des organismes avec des notes et des mentions de financement et de certification. Il devient « 10 points pour choisir », sans classement ni mention interdite. Le slug ne change pas.
- **Chiffres retirés** : les chiffres sans source vérifiable (satisfaction 4,8/5, établissements INSEE, « 3 à 7 non-conformités », part du chiffre d'affaires) ne sont pas repris.
- **AI Act** : le texte dit que la Commission a proposé en novembre 2025 de repousser certaines échéances du haut risque, et renvoie vers la page officielle. À revérifier avant la mise en ligne si l'état du texte a changé.
- **Sources** : seulement des adresses officielles de portée générale (EUR-Lex, Commission, CNIL, ANSSI, villes, CCI, INSEE). Je n'ai pas pu ouvrir chaque lien depuis cet environnement : à cliquer rapidement.
- Les liens internes sont limités à /fr, /fr/blog, /fr/contact, /fr/tarifs.

## Ce que fait la migration

1. Crée la table `maj_8_articles_sauvegarde` (slug, locale, ancien titre, ancien corps, ancien extrait, anciennes métadonnées) et la remplit **avant** toute modification. Un rejeu ne l'écrase pas.
2. Met à jour `article_translations` pour chaque slug en locale fr : `title`, `excerpt`, `meta_title`, `meta_description`, `body`, `body_json = NULL`, `updated_at`.
3. Recalcule `body_text` depuis le nouveau corps.
4. Met à jour `articles.updated_at` des 8 articles.
5. Remet à NULL `articles.faq_json` et `articles.direct_answer` (anciens, obsolètes), recalcule `articles.reading_time`, et détache les `content_citations` des 8 articles (`"articleId" = NULL`, lignes conservées ; leurs identifiants sont sauvegardés).

Rejouable sans effet de bord. Aucune suppression. La locale en n'est pas touchée. `rollback.sql` restaure textes, FAQ, « En bref », durée de lecture et rattache les citations depuis la sauvegarde (la table est conservée) ; à lancer avec psql ou `prisma db execute` (opérateur `?`).

## Contrat app/worker

Données seulement, aucun changement de schéma sur une table existante, aucune énumération. Les deux conteneurs sont compatibles dans les deux sens.

## À savoir

- Le journal du circuit sûr (verrou de 28 jours, porte qualité) n'est pas passé : ces textes ne sont pas passés par la porte qualité ni la vérification des faits automatique. Relecture humaine conseillée.
- La date « Publié le » n'est pas modifiée.
- Après la mise en ligne, les pages peuvent mettre jusqu'à une heure à se rafraîchir (ISR).
- `pnpm-lock.yaml` : inchangé, pas de réinstallation.

## Tests

- Nouveau `tests/unit/ci/migration-maj-8-articles-2027.spec.ts` : 8 slugs, aucun mot interdit, forme des corps, sauvegarde avant UPDATE, noms de colonnes présents dans `schema.prisma`.
- Les 6 tests de garde d'horodatage reçoivent le suffixe `_maj_8_articles_2027` (migration-annexes-versionnees, migration-challenges-primes, migration-controle-registre, migration-annulations-rendez-vous, releve-mensuel/migration-additive, contacts-guide-reseau-origine-optionnelle). Lancés avec le dossier `apporteurs-reseau` : 263 fichiers verts.
