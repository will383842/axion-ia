// ─── PREUVES SOCIALES — règles d'affichage (2026-10-09) ─────────────────────
// Le bandeau de logos clients et les avis clients ont été retirés le 2026-10-09
// après un message de la DGCCRF (décision de Will). Les deux ne reviennent pas
// de la même façon.
//
// LOGOS — interrupteur MANUEL, ci-dessous. Une marque ne s'affiche qu'avec
// l'accord écrit du client, jamais automatiquement. Pour rallumer : remplir
// `CLIENT_LOGOS` (src/content/home-data.ts) avec des clients réels ayant donné
// leur accord écrit, déposer leurs SVG dans `public/logos/clients/`, puis passer
// `LOGOS_CLIENTS_AFFICHES` à `true` — sur décision de Will uniquement.
//
// AVIS — BOUTON GÉNÉRAL + seuil (lot L1). Les avis ne s'affichent que si le bouton
// général (console, Avis > Réglages, super_admin ; éteint par défaut, en cas d'erreur
// et au build) est allumé ET qu'au moins `BLOC_MIN_COUNT` (3) avis `status = published`
// existent : helper unique `avisPublies()` / `statsAvisPublies()`
// (src/server/reviews/presence.ts).
// - Bouton éteint ou moins de 3 avis : RIEN. Pages /avis (hub, facettes, détail), photos,
//   flux RSS en 404, sitemap-avis absent de sitemap-index, pas de bloc, pas de lien de
//   pied de page, pas de ligne d'avis dans les e-mails.
// - 3 ou 4 avis : les avis s'affichent, SANS note globale ni AggregateRating.
// - 5 avis ou plus (`AGGREGATE_MIN_COUNT`, src/lib/reviews/config.ts) : note
//   globale, étoiles et AggregateRating JSON-LD.
// La bascule purge les caches (tag, pages, edge) : effet sous environ 1 minute.
//
// DÉPÔT — /avis/deposer reste TOUJOURS ouvert (200), même avec 0 avis publié :
// c'est par ce formulaire qu'arrivent les nouveaux avis.
//
// ⛔ Les témoignages écrits en dur (pages implémentation, pages villes,
// `SocialProof`) et les faits du savoir tirés des anciens avis ont été SUPPRIMÉS,
// pas éteints : aucun réglage ne peut les rallumer. Seuls de vrais avis publiés
// servent de preuve sociale.

/** Bandeau de logos clients (accueil, villes, régions, pages service, fiches). */
export const LOGOS_CLIENTS_AFFICHES = false;

/**
 * CAS CONCRETS — interrupteur MANUEL (2026-11-08, audit d'harmonie, retrait juridique).
 *
 * Les 5 « cas concrets » de `src/content/case-studies.ts` sont des cas INVENTÉS
 * (clients, citations et chiffres fictifs) présentés comme « une mission Axion-IA.com
 * réellement livrée » : pratique commerciale trompeuse (L121-2, L121-4 du Code de la
 * consommation). Axion-IA.com n'a pas de client livré à ce jour.
 *
 * `false` : `/cas-concrets` (hub, fiche, secteur, flux RSS) répond 404 ; plus aucun
 * lien dans l'en-tête, le pied de page, les menus, le sitemap ni `llms.txt` /
 * `llms-full.txt`. Le contenu n'est PAS effacé : il reste dans `case-studies.ts`.
 *
 * Ne repasser à `true` que sur décision écrite de Williams, avec de vrais cas ayant
 * l'accord écrit du client. Un « exemple type » éventuel serait étiqueté « scénario
 * illustratif », sans nom ni chiffre attribué.
 * Témoin : `src/content/__tests__/cas-concrets-eteints.spec.ts`.
 */
export const CAS_CONCRETS_AFFICHES = false;
