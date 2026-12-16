# Verdict de relecture D (une passe, contre origin/main du 16/12/2026)

## seo/p-technique-9 — CORRIGEE

304 conditionnel des 20 plans (ETag du corps, Last-Modified = plus récent lastmod, If-Modified-Since ignoré) : juste ; les routes `force-static` restent sans effet de bord. Défaut corrigé : la branche était en conflit avec P-sitemap-4 (#3824) sur 5 routes. Fusion de main poussée, 503 de panne gardé, 200 passé par l'assistant ; le test d'assistant admet le 503 brut de l'index. 280 tests liés, Prettier et ESLint verts.

## seo/p-sitemap-1 — BONNE

Mesure quotidienne des plans contre les limites (50 000 adresses, 50 Mo non compressés, 1 000 images par page ; internes 40 000 / 40 Mo / 800), alerte une fois par palier, ré-armée à la baisse, éteinte par défaut. Données : chemins de plans et nombres. Tests ciblés verts, aussi sur l'arbre fusionné avec main.

## seo/p-images-5 — CORRIGEE

Portrait fondateur à une seule URL (fichier déjà présent dans `public/illustrations`), module doublons/orphelines en lecture seule. Défaut corrigé : 5 tests rouges (meta-v8-alt-images, formations-listing-titres-et-alts-fondateur) lisaient encore l'ancien chemin ; le garde du graphe collaborateur vérifie aussi la nouvelle URL. 591 tests liés verts. Collision avec la PR 3436 (fermée sans fusion, branche gardée) : aucun fichier commun, aucune mention du portrait dans son diff ; les plans d'images lisent le manifeste, donc la nouvelle URL suivra si ses morceaux sont repris. Le module doublons n'est branché sur aucune tâche (mesure à brancher plus tard).

## seo/p-ia-13 — CORRIGEE

Sonde entité mensuelle (API registre, JSON-LD, llms, Wikidata en simple constat), éteinte par défaut, libellés fixes. Dépendance à la PR 3429 (fermée sans fusion) : aucune, la sonde ne lit que `/fr`, que 3429 ne touchait pas. Défauts corrigés : (1) l'auteur non-fondateur recevait `/{locale}/a-propos#slug`, un identifiant par locale et distinct de sa fiche ; il reçoit `/fr/equipe/<slug>#person`, l'identifiant canonique, testé identique en FR et EN ; (2) la tâche `entite` manquait au catalogue de l'écran Aujourd'hui (test rouge). 242 + 125 tests verts.

## seo/r2-pages-eteintes — CORRIGEE

`/avis/deposer` et `/avis/charte` en noindex quand les avis sont éteints (ISR, jamais d'exception, absentes des plans quand éteints). Défaut corrigé : une fois fusionnée avec main, le garde de lecture du code rougissait (`sitemap-avis` appelle désormais `avisPubliesStrict()`). Fusion de main et motif élargi poussés ; 38 tests verts.

## seo/p-dc-7 — BONNE

Échantillon stratifié « Explorée, non indexée » (30 adresses par famille et par semaine, tirage reproductible, intervalle de Wilson), quota `familles` de 50 pris sur la rotation seulement si allumé, état coverageState anglais bien classé. Chemins publics seulement. 276 tests verts, aussi sur l'arbre fusionné.

## seo/p-ia-10 — BONNE

Étalonnage mensuel du score de citabilité (phi, intervalle de Fisher, indéterminé sous 30 pages citées, retrait proposé après 3 mois sans effet, jamais appliqué). Panne avalée sans bloquer les notes. Tests etalonnage, tache et écran verts.

## À savoir pour la fusion

- p-sitemap-1, p-ia-13 et p-dc-7 ajoutent chacune une tâche en fin de liste (worker, queues, catalogue, test de planification) : la deuxième et la troisième fusionnées auront un conflit textuel simple à résoudre (garder les trois noms, ajuster les tranches du test).
- Non joué : `src/server/seo-pilotage/citabilite/__tests__/score.spec.ts` boucle dans cet environnement, aussi sur main (hors périmètre de ces branches). Types complets (`tsc`) non joués ; la CI fait foi.
