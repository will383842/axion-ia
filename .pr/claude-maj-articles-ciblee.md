# Mise à jour ciblée d'articles de blog déjà publiés (éteinte par défaut)

## Ce que ça fait

Un circuit qui réécrit, un par un, 8 articles déjà publiés (liste fermée dans le code) pour 2027,
sur le modèle de la réécriture des « cas ». Il ne change ni l'adresse (slug) ni les autres pages.

Les 8 articles : ai-act-impact-eti-france-2026, 3-quick-wins-ia-operationnels-2026,
audit-conformite-ai-act-france-2026, formation-ia-tourcoing-top-10,
formation-ia-saint-etienne-guide-pratique, formation-ia-houilles-pme, formation-ia-angers,
audit-conformite-ia-rgpd-gonesse. On peut en ajouter via `MAJ_ARTICLES_SLUGS` (virgules, 100 au plus au total).

## Réglages (variables d'environnement du worker)

- `MAJ_ARTICLES_ACTIVE` : éteint par défaut. Seule la valeur exacte `true` l'allume. Éteint, le passage sort avant toute base, Redis ou Claude.
- `MAJ_ARTICLES_PAR_JOUR` : 1 à 100, défaut 1.
- `MAJ_ARTICLES_PLAFOND_USD` : défaut 60.
- 3 essais au plus par article. File BullMQ `maj-articles`, cron tous les jours à 10 h 07 (Paris), posé toujours.
- Liste épuisée : « rien à faire », aucun appel payant.

## Comment un article est traité

1. **Intention de recherche déterminée AVANT l'écriture** (celle de l'article si elle existe, sinon devinée : ville dans l'adresse = locale, sinon informationnelle). Elle est donnée à la réécriture, puis vérifiée avec `validateIntentAlignment` (le validateur existant).
2. Réécriture : réponse directe de 40 à 60 mots, intertitres en questions, passages citables, sources réelles, FAQ seulement avec de vraies questions, liens internes limités aux pages qui existent.
3. Contrôles : mentions interdites (Qualiopi, OPCO, CPF, certification, financement, Grenoble, « Aucun gain garanti », « Williams seul »), liens vers `/fr/glossaire/base-vectorielle` et `/fr/guides/mettre-en-place-ia-pme` (en 404), réponse directe, 3 passages citables au moins, FAQ réelle, intention, puis `checkDoctrine`.
4. Écriture par le **même chemin sûr que les cas** : porte qualité, conformité, vérification des faits, verrou de 28 jours, journal. Si un contrôle refuse, l'ancien texte reste.

## Retour en arrière

Le journal d'écriture existant (`ecrireCorpsJournalise`) garde l'ancien corps de l'article avant chaque remplacement : on peut le restaurer depuis ce journal. Aucun second historique n'a été créé.

## Changements dans les fichiers existants

- `file-reecriture-cas-io.ts` : l'écriture sûre est extraite en fonction partagée `ecrireTexteSurPorteSure` (comportement des cas inchangé, ses 14 tests passent). Aucun second chemin d'écriture.
- `queues.ts`, `worker.ts`, `sentry-worker.ts` : nouvelle file, cron, démarrage du worker, étiquette Sentry.

## À savoir

- **Aucune migration Prisma.** Le suivi (essais, « déjà fait », coût du jour) est dans Redis, comme pour les cas. Si Redis est vidé, un article déjà mis à jour pourrait être repris : le verrou de 28 jours de la porte l'en empêche tant qu'il est actif.
- Contrat app/worker : aucune forme de tâche partagée (charge `{ tick }` seulement). Rien à ordonner entre app et worker.
- Pour l'intention « locale », les deux contrôles du validateur qui portent sur la page (JSON-LD, balises géo) ne sont pas reprochés au texte.
- Le JSON-LD Article + FAQPage et la date de mise à jour visible sont produits par la page, pas par ce circuit ; je n'y ai pas touché.
- Non touchés : prisma/migrations, package.json, .github/, isolation-check.ts, tests/unit/ci/.
- `pnpm-lock.yaml` : inchangé, pas de réinstallation.

## Tests

`src/server/content-gen/quality/__tests__/file-maj-articles.spec.ts` : liste fermée, interrupteur éteint = rien, liste vide = rien à faire, rejet de Qualiopi/OPCO/certification/CPF/Grenoble, ancien texte gardé en cas de refus (contrôle, doctrine, porte), rythme, plafond, quota, essais.
