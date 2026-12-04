// E2E a11y — LA CONSOLE ADMIN. Lot 5, « garde-fous durables ».
//
// 🔴 Le défaut : `a11y.spec.ts` couvre quinze pages, toutes PUBLIQUES. La
// console — celle où Will passe ses journées, et la seule surface dont dépend
// la certification — n'était mesurée nulle part. Zéro page admin sous axe-core.
//
// ⚠️ POURQUOI UN FICHIER ET UN TAG SÉPARÉS, et pas trois lignes ajoutées à la
// liste existante.
//
// Le job nightly `a11y-prod` lance `--grep @a11y` **contre la production**
// (`E2E_BASE_URL` pointe le site live). Ajouter des chemins admin à ce tag
// ferait tenter, chaque nuit, une CONNEXION EN PRODUCTION avec des
// identifiants de seed. Elle échouerait — et un gate qui rougit toutes les
// nuits pour une raison qui n'est pas la sienne finit ignoré. C'est
// littéralement l'avertissement écrit en tête de `a11y.spec.ts` : « un rouge
// qu'on n'arrive pas à qualifier finit ignoré. C'est comme ça qu'un gate
// meurt. »
//
// D'où : tag `@a11y-admin`, et un refus explicite de tourner contre une cible
// distante.

import AxeBuilder from "@axe-core/playwright";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { loginAsAdmin, ADMIN_PREFIX } from "./fixtures/admin-auth";

/**
 * Les trois surfaces que le plan désigne (Lot 5), plus celle qui porte le
 * parcours guidé.
 */
/**
 * 🔴 LOT 1 D'ÉLARGISSEMENT (2026-08-28) — de 4 écrans à 18.
 *
 * ## Le défaut que cet élargissement ferme
 *
 * Cette suite couvrait **4 pages sur 305**. Les 40 violations corrigées par #864
 * vivaient sur `/qualiopi/mode-auditeur` pendant que la suite visitait
 * `/qualiopi/mode-auditeur/signatures` — **un répertoire d'écart**.
 *
 * Et `contrast:check` ne pouvait pas les voir : il compare 42 paires de jetons
 * DÉCLARÉS, sur la palette publique, alors que la console se style avec
 * `--color-admin-*` à 4 131 endroits. Cinq violations de contraste et 48 cibles
 * tactiles trop petites vivaient dans cet écart (corrigées par #872).
 *
 * ## 🔑 Pourquoi ces 14-là et pas les 301 autres
 *
 * **On n'ajoute à une gate bloquante que du vert VÉRIFIÉ.** Les 14 ont été
 * mesurés à **0 violation serious/critical** juste avant d'être inscrits ici —
 * pas hier, pas « en principe ». Ajouter des écrans non mesurés ouvrirait un
 * rouge que personne ne peut fermer dans sa propre PR : c'est la doctrine du
 * dépôt, « seuil aligné d'abord, blocage ensuite ».
 *
 * ⚠️ Trois d'entre eux — `financements`, `alertes`, `cockpit-financier` —
 * portaient encore des violations la veille. Leur passage à 0 est le **témoin
 * positif** de ce lot : la mesure sait voir, elle ne rend pas 0 faute de sujet.
 *
 * ## Ce qui reste dehors
 *
 * ~287 pages. Le prochain lot devra les MESURER avant de les inscrire, et
 * corriger ce qu'il trouve **avant** de les rendre bloquantes. Ne jamais
 * inscrire un écran sur la foi d'un relevé ancien : le code bouge.
 */
const PAGES_ADMIN = [
  // Les 4 d'origine.
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/sessions`, label: "liste des sessions" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/a-traiter`, label: "à traiter" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/dossiers`, label: "dossiers" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/mode-auditeur/signatures`, label: "registre auditeur" },
  // Lot 1 — l'écran du certificateur en tête, c'est celui qu'il ouvre en premier.
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/mode-auditeur`, label: "mode auditeur" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/indicateurs`, label: "indicateurs" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/audits`, label: "audits" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/appreciations`, label: "appréciations" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/reclamations`, label: "réclamations" },
  // Le parcours réservation.
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/devis`, label: "devis" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/clients`, label: "clients" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/formations`, label: "formations" },
  { path: `/fr/${ADMIN_PREFIX}/contacts`, label: "contacts" },
  // Les finances — dont les trois corrigés par #872.
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/facturation`, label: "facturation" },
  {
    path: `/fr/${ADMIN_PREFIX}/qualiopi/financements`,
    label: "financements (48 cibles corrigées)",
  },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/alertes`, label: "alertes (4 contrastes corrigés)" },
  {
    path: `/fr/${ADMIN_PREFIX}/qualiopi/cockpit-financier`,
    label: "cockpit financier (1 contraste corrigé)",
  },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/baremes-opco`, label: "barèmes OPCO" },

  // ═══════════════════════════════════════════════════════════════════
  // LOT 2 D'ÉLARGISSEMENT (2026-09-13) — de 18 écrans à 216.
  //
  // Les 198 ci-dessous ont été MESURÉS, un par un, à 0 violation
  // serious/critical — pas « en principe », pas sur un relevé ancien. La
  // mesure a tourné en CI sur la pile complète (base semée, application
  // démarrée, connexion admin), en six lots, et chaque rapport a été vérifié
  // par son empreinte avant d'être compté.
  //
  // 🔑 CETTE VÉRIFICATION N'ÉTAIT PAS DU ZÈLE. Deux rapports sur six se sont
  // révélés être des COPIES d'un autre lot, produites par une chaîne qui
  // capturait le mauvais identifiant de run. Le décompte de fichiers disait
  // « six lots, terminé » ; la comparaison des routes DEMANDÉES aux routes
  // RELEVÉES disait que 80 écrans n'avaient jamais été regardés. Sans elle,
  // 80 écrans entraient ici sur la foi d'un relevé inexistant.
  //
  // ⛔ CE QUI RESTE DEHORS, ET POURQUOI. 25 écrans mesurés portent des
  // violations : ils sont listés dans la PR, avec leur famille. On ne les
  // inscrit PAS — la doctrine de cette suite est « du vert vérifié, jamais
  // une intention ». Les inscrire ouvrirait un rouge que personne ne peut
  // fermer dans sa propre PR.
  //
  // Les routes à segment dynamique (`[id]`) restent hors périmètre : elles
  // demandent une donnée de seed stable, ce qui est un lot en soi.
  //
  // −9 le 2026-09-19 : les neuf écrans vides de la banque d'images (analytics,
  // bulk-import, categories, licensing, seo-audit, settings, sitemap-status,
  // tags, taxonomy) sont SUPPRIMÉS avec leurs routes. Retirés ligne par ligne ;
  // library, quality, upload et usage-logs, qui existent, restent mesurés.
  // ═══════════════════════════════════════════════════════════════════
  { path: `/fr/${ADMIN_PREFIX}/2fa/setup`, label: "/2fa/setup" },
  { path: `/fr/${ADMIN_PREFIX}/activity-logs`, label: "/activity-logs" },
  { path: `/fr/${ADMIN_PREFIX}/alerts`, label: "/alerts" },
  { path: `/fr/${ADMIN_PREFIX}/analytics`, label: "/analytics" },
  { path: `/fr/${ADMIN_PREFIX}/annonces`, label: "/annonces" },
  { path: `/fr/${ADMIN_PREFIX}/annonces/liens`, label: "/annonces/liens" },
  { path: `/fr/${ADMIN_PREFIX}/avis`, label: "/avis" },
  { path: `/fr/${ADMIN_PREFIX}/blog`, label: "/blog" },
  { path: `/fr/${ADMIN_PREFIX}/blog/new`, label: "/blog/new" },
  { path: `/fr/${ADMIN_PREFIX}/calendrier`, label: "/calendrier" },
  { path: `/fr/${ADMIN_PREFIX}/calendrier/heatmap`, label: "/calendrier/heatmap" },
  { path: `/fr/${ADMIN_PREFIX}/calendrier/reschedule`, label: "/calendrier/reschedule" },
  { path: `/fr/${ADMIN_PREFIX}/candidatures`, label: "/candidatures" },
  { path: `/fr/${ADMIN_PREFIX}/case-studies`, label: "/case-studies" },
  { path: `/fr/${ADMIN_PREFIX}/case-studies/new`, label: "/case-studies/new" },
  { path: `/fr/${ADMIN_PREFIX}/catalogue-imprime`, label: "/catalogue-imprime" },
  { path: `/fr/${ADMIN_PREFIX}/categories`, label: "/categories" },
  { path: `/fr/${ADMIN_PREFIX}/categories/new`, label: "/categories/new" },
  { path: `/fr/${ADMIN_PREFIX}/chatbot`, label: "/chatbot" },
  { path: `/fr/${ADMIN_PREFIX}/chatbot/conversations`, label: "/chatbot/conversations" },
  { path: `/fr/${ADMIN_PREFIX}/chatbot/escalades`, label: "/chatbot/escalades" },
  { path: `/fr/${ADMIN_PREFIX}/chatbot/prompt`, label: "/chatbot/prompt" },
  { path: `/fr/${ADMIN_PREFIX}/chatbot/reglages`, label: "/chatbot/reglages" },
  { path: `/fr/${ADMIN_PREFIX}/coaching`, label: "/coaching" },
  { path: `/fr/${ADMIN_PREFIX}/coaching/seances`, label: "/coaching/seances" },
  { path: `/fr/${ADMIN_PREFIX}/connaissances`, label: "/connaissances" },
  { path: `/fr/${ADMIN_PREFIX}/connaissances/nouvelle`, label: "/connaissances/nouvelle" },
  { path: `/fr/${ADMIN_PREFIX}/console-editoriale`, label: "/console-editoriale" },
  {
    path: `/fr/${ADMIN_PREFIX}/console-editoriale/achat-media`,
    label: "console-editoriale · achat-media",
  },
  { path: `/fr/${ADMIN_PREFIX}/console-editoriale/analyse`, label: "/console-editoriale/analyse" },
  {
    path: `/fr/${ADMIN_PREFIX}/console-editoriale/calendrier`,
    label: "console-editoriale · calendrier",
  },
  { path: `/fr/${ADMIN_PREFIX}/console-editoriale/equipe`, label: "/console-editoriale/equipe" },
  { path: `/fr/${ADMIN_PREFIX}/console-editoriale/idees`, label: "/console-editoriale/idees" },
  {
    path: `/fr/${ADMIN_PREFIX}/console-editoriale/mediatheque`,
    label: "console-editoriale · mediatheque",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/console-editoriale/publications`,
    label: "console-editoriale · publications",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/console-editoriale/publications/nouvelle`,
    label: "console-editoriale · publications · nouvelle",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/console-editoriale/recherche`,
    label: "console-editoriale · recherche",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/console-editoriale/reglages`,
    label: "console-editoriale · reglages",
  },
  { path: `/fr/${ADMIN_PREFIX}/contacts/appels`, label: "/contacts/appels" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/autres`, label: "/contacts/autres" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/calendly`, label: "/contacts/calendly" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/candidatures`, label: "/contacts/candidatures" },
  {
    path: `/fr/${ADMIN_PREFIX}/contacts/candidatures/pilotage`,
    label: "contacts · candidatures · pilotage",
  },
  { path: `/fr/${ADMIN_PREFIX}/contacts/clients`, label: "/contacts/clients" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/commercial`, label: "/contacts/commercial" },
  {
    path: `/fr/${ADMIN_PREFIX}/contacts/commercial/nouveau`,
    label: "contacts · commercial · nouveau",
  },
  { path: `/fr/${ADMIN_PREFIX}/contacts/conferences`, label: "/contacts/conferences" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/investisseurs`, label: "/contacts/investisseurs" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/messages`, label: "/contacts/messages" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/partenariats`, label: "/contacts/partenariats" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/presse`, label: "/contacts/presse" },
  { path: `/fr/${ADMIN_PREFIX}/contacts/rendez-vous`, label: "/contacts/rendez-vous" },
  {
    path: `/fr/${ADMIN_PREFIX}/contacts/rendez-vous/calendrier`,
    label: "contacts · rendez-vous · calendrier",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen`, label: "/content-gen" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/author/manon`, label: "/content-gen/author/manon" },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/brand-voice-drift`,
    label: "content-gen · brand-voice-drift",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/campaigns/new`, label: "/content-gen/campaigns/new" },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/citations-backfill`,
    label: "content-gen · citations-backfill",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/cities-coverage`,
    label: "content-gen · cities-coverage",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/cities-order`, label: "/content-gen/cities-order" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/city-coverage`, label: "/content-gen/city-coverage" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/city-equity`, label: "/content-gen/city-equity" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/costs`, label: "/content-gen/costs" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/coverage`, label: "/content-gen/coverage" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/coverage/new`, label: "/content-gen/coverage/new" },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/coverage/presets`,
    label: "content-gen · coverage · presets",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/embeddings`, label: "/content-gen/embeddings" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/external-links`, label: "/content-gen/external-links" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/geo/batches`, label: "/content-gen/geo/batches" },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/geo/batches/new`,
    label: "content-gen · geo · batches · new",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/geo/coverage-table`,
    label: "content-gen · geo · coverage-table",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/geo/history`, label: "/content-gen/geo/history" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/hero-images`, label: "/content-gen/hero-images" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/jobs`, label: "/content-gen/jobs" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/kb-readonly`, label: "/content-gen/kb-readonly" },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/keyword-strategy`,
    label: "content-gen · keyword-strategy",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/keyword-tracking`,
    label: "content-gen · keyword-tracking",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/landing-variants`,
    label: "content-gen · landing-variants",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/monitoring`, label: "/content-gen/monitoring" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/news`, label: "/content-gen/news" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/observatoire`, label: "/content-gen/observatoire" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/onboarding`, label: "/content-gen/onboarding" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/orchestrator`, label: "/content-gen/orchestrator" },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/orchestrator/adhoc`,
    label: "content-gen · orchestrator · adhoc",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/publications`, label: "/content-gen/publications" },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/publications-status`,
    label: "content-gen · publications-status",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/quality`, label: "/content-gen/quality" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/queue`, label: "/content-gen/queue" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/review-queue`, label: "/content-gen/review-queue" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/rss`, label: "/content-gen/rss" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/rss/import`, label: "/content-gen/rss/import" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/rss/new`, label: "/content-gen/rss/new" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/settings`, label: "/content-gen/settings" },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/audience-mix`,
    label: "content-gen · settings · audience-mix",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/banned-phrases`,
    label: "content-gen · settings · banned-phrases",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/batches`,
    label: "content-gen · settings · batches",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/benefit-gate`,
    label: "content-gen · settings · benefit-gate",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/coverage-distribution`,
    label: "content-gen · settings · coverage-distribution",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/kb-ingest`,
    label: "content-gen · settings · kb-ingest",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/kill-switch`,
    label: "content-gen · settings · kill-switch",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/llms-txt`,
    label: "content-gen · settings · llms-txt",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/policies`,
    label: "content-gen · settings · policies",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/providers`,
    label: "content-gen · settings · providers",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/qa-policies`,
    label: "content-gen · settings · qa-policies",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/quality-loop`,
    label: "content-gen · settings · quality-loop",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/search-intent-distribution`,
    label: "content-gen · settings · search-intent-distribution",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/settings/seed-initial`,
    label: "content-gen · settings · seed-initial",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/content-gen/similarity-monitor`,
    label: "content-gen · similarity-monitor",
  },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/templates`, label: "/content-gen/templates" },
  { path: `/fr/${ADMIN_PREFIX}/content-gen/templates/new`, label: "/content-gen/templates/new" },
  { path: `/fr/${ADMIN_PREFIX}/devis`, label: "/devis" },
  { path: `/fr/${ADMIN_PREFIX}/devis/new`, label: "/devis/new" },
  {
    path: `/fr/${ADMIN_PREFIX}/documents-interventions/destinataires`,
    label: "documents-interventions · destinataires",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/documents-interventions/import`,
    label: "documents-interventions · import",
  },
  { path: `/fr/${ADMIN_PREFIX}/emails-envoyes`, label: "/emails-envoyes" },
  { path: `/fr/${ADMIN_PREFIX}/emails/gabarits`, label: "/emails/gabarits" },
  { path: `/fr/${ADMIN_PREFIX}/factures`, label: "/factures" },
  { path: `/fr/${ADMIN_PREFIX}/faq`, label: "/faq" },
  { path: `/fr/${ADMIN_PREFIX}/faq/new`, label: "/faq/new" },
  { path: `/fr/${ADMIN_PREFIX}/help`, label: "/help" },
  { path: `/fr/${ADMIN_PREFIX}/help/new`, label: "/help/new" },
  { path: `/fr/${ADMIN_PREFIX}/image-bank`, label: "/image-bank" },
  { path: `/fr/${ADMIN_PREFIX}/image-bank/library`, label: "/image-bank/library" },
  { path: `/fr/${ADMIN_PREFIX}/image-bank/quality`, label: "/image-bank/quality" },
  { path: `/fr/${ADMIN_PREFIX}/image-bank/upload`, label: "/image-bank/upload" },
  { path: `/fr/${ADMIN_PREFIX}/image-bank/usage-logs`, label: "/image-bank/usage-logs" },
  { path: `/fr/${ADMIN_PREFIX}/imprimes`, label: "/imprimes" },
  { path: `/fr/${ADMIN_PREFIX}/infra`, label: "/infra" },
  { path: `/fr/${ADMIN_PREFIX}/infra/backups`, label: "/infra/backups" },
  { path: `/fr/${ADMIN_PREFIX}/login`, label: "/login" },
  { path: `/fr/${ADMIN_PREFIX}/newsletter`, label: "/newsletter" },
  { path: `/fr/${ADMIN_PREFIX}/offres-emploi`, label: "/offres-emploi" },
  { path: `/fr/${ADMIN_PREFIX}/offres-emploi/new`, label: "/offres-emploi/new" },
  { path: `/fr/${ADMIN_PREFIX}/options`, label: "/options" },
  { path: `/fr/${ADMIN_PREFIX}/paiements`, label: "/paiements" },
  { path: `/fr/${ADMIN_PREFIX}/planning`, label: "/planning" },
  { path: `/fr/${ADMIN_PREFIX}/planning/charge`, label: "/planning/charge" },
  { path: `/fr/${ADMIN_PREFIX}/planning/hub`, label: "/planning/hub" },
  { path: `/fr/${ADMIN_PREFIX}/planning/pipeline`, label: "/planning/pipeline" },
  { path: `/fr/${ADMIN_PREFIX}/planning/previsionnel`, label: "/planning/previsionnel" },
  { path: `/fr/${ADMIN_PREFIX}/planning/timeline`, label: "/planning/timeline" },
  { path: `/fr/${ADMIN_PREFIX}/podcast`, label: "/podcast" },
  { path: `/fr/${ADMIN_PREFIX}/presse`, label: "/presse" },
  { path: `/fr/${ADMIN_PREFIX}/presse/communiques`, label: "/presse/communiques" },
  { path: `/fr/${ADMIN_PREFIX}/presse/communiques/import`, label: "/presse/communiques/import" },
  {
    path: `/fr/${ADMIN_PREFIX}/presse/communiques/nouveau`,
    label: "presse · communiques · nouveau",
  },
  { path: `/fr/${ADMIN_PREFIX}/presse/couverture`, label: "/presse/couverture" },
  { path: `/fr/${ADMIN_PREFIX}/presse/couverture/nouveau`, label: "/presse/couverture/nouveau" },
  { path: `/fr/${ADMIN_PREFIX}/presse/kit-media`, label: "/presse/kit-media" },
  { path: `/fr/${ADMIN_PREFIX}/presse/kit-media/upload`, label: "/presse/kit-media/upload" },
  { path: `/fr/${ADMIN_PREFIX}/qr-codes`, label: "/qr-codes" },
  { path: `/fr/${ADMIN_PREFIX}/qr-codes/avis`, label: "/qr-codes/avis" },
  { path: `/fr/${ADMIN_PREFIX}/qr-codes/catalogue`, label: "/qr-codes/catalogue" },
  { path: `/fr/${ADMIN_PREFIX}/qr-codes/general`, label: "/qr-codes/general" },
  { path: `/fr/${ADMIN_PREFIX}/qr-codes/new`, label: "/qr-codes/new" },
  { path: `/fr/${ADMIN_PREFIX}/qr-codes/pages`, label: "/qr-codes/pages" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi`, label: "/qualiopi" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/clients/new`, label: "/qualiopi/clients/new" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/config`, label: "/qualiopi/config" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/conformite`, label: "/qualiopi/conformite" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/emails`, label: "/qualiopi/emails" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/entrees`, label: "/qualiopi/entrees" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/formateurs`, label: "/qualiopi/formateurs" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/formation-engine`, label: "/qualiopi/formation-engine" },
  {
    path: `/fr/${ADMIN_PREFIX}/qualiopi/formation-engine/validations`,
    label: "qualiopi · formation-engine · validations",
  },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/incidents`, label: "/qualiopi/incidents" },
  {
    path: `/fr/${ADMIN_PREFIX}/qualiopi/mode-auditeur/emargement`,
    label: "qualiopi · mode-auditeur · emargement",
  },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/moyens`, label: "/qualiopi/moyens" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/offres`, label: "/qualiopi/offres" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/pilotage`, label: "/qualiopi/pilotage" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/remuneration`, label: "/qualiopi/remuneration" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/revue-direction`, label: "/qualiopi/revue-direction" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/rgpd`, label: "/qualiopi/rgpd" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/stagiaires`, label: "/qualiopi/stagiaires" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/stagiaires/new`, label: "/qualiopi/stagiaires/new" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/veille`, label: "/qualiopi/veille" },
  { path: `/fr/${ADMIN_PREFIX}/qualiopi/vente/new`, label: "/qualiopi/vente/new" },
  { path: `/fr/${ADMIN_PREFIX}/reservations`, label: "/reservations" },
  { path: `/fr/${ADMIN_PREFIX}/settings/new`, label: "/settings/new" },
  { path: `/fr/${ADMIN_PREFIX}/site-explorer`, label: "/site-explorer" },
  { path: `/fr/${ADMIN_PREFIX}/site-explorer/anomalies`, label: "/site-explorer/anomalies" },
  { path: `/fr/${ADMIN_PREFIX}/site-explorer/apercus`, label: "/site-explorer/apercus" },
  {
    path: `/fr/${ADMIN_PREFIX}/site-explorer/apercus/surcharge`,
    label: "site-explorer · apercus · surcharge",
  },
  { path: `/fr/${ADMIN_PREFIX}/societe`, label: "/societe" },
  { path: `/fr/${ADMIN_PREFIX}/submissions`, label: "/submissions" },
  { path: `/fr/${ADMIN_PREFIX}/synchro-crm`, label: "/synchro-crm" },
  { path: `/fr/${ADMIN_PREFIX}/users`, label: "/users" },
  { path: `/fr/${ADMIN_PREFIX}/users/new`, label: "/users/new" },
  { path: `/fr/${ADMIN_PREFIX}/web-vitals`, label: "/web-vitals" },

  // ═══════════════════════════════════════════════════════════════════
  // CONSOLE DES APPORTEURS (refonte, lot 10, 2026-12-04) — 14 écrans statiques.
  //
  // ⚠️ NON MESURÉS AU MOMENT DE L'INSCRIPTION. La doctrine de cette suite est « du vert
  // vérifié, jamais une intention » ; la session qui a écrit ces lignes n'avait ni base ni
  // application démarrée. Le plan de la refonte demande pourtant l'inscription, et le
  // parcours `apporteurs-ui/17-console-toutes-les-pages.spec.ts` passe axe sur les mêmes
  // pages. AVANT de passer la PR en « prête » : mesurer ces 14 routes (A11Y_ROUTES, tag
  // @a11y-mesure, voir `a11y-admin-mesure.spec.ts`) et RETIRER ci-dessous toute ligne qui
  // porte une violation serious/critical — jamais l'inverse.
  //
  // Les routes à segment dynamique (fiche, relevé d'une période, challenge, demande de
  // changement de compte) restent hors périmètre : elles demandent une donnée de seed.
  // ═══════════════════════════════════════════════════════════════════
  { path: `/fr/${ADMIN_PREFIX}/apporteurs`, label: "apporteurs · liste" },
  { path: `/fr/${ADMIN_PREFIX}/apporteurs/entreprises`, label: "apporteurs · entreprises" },
  {
    path: `/fr/${ADMIN_PREFIX}/apporteurs/entreprises/file-attente`,
    label: "apporteurs · entreprises · file d'attente",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/apporteurs/entreprises/annulations`,
    label: "apporteurs · entreprises · annulations",
  },
  { path: `/fr/${ADMIN_PREFIX}/apporteurs/commissions`, label: "apporteurs · commissions" },
  {
    path: `/fr/${ADMIN_PREFIX}/apporteurs/commissions/journal`,
    label: "apporteurs · commissions · journal",
  },
  { path: `/fr/${ADMIN_PREFIX}/apporteurs/releves`, label: "apporteurs · relevés" },
  { path: `/fr/${ADMIN_PREFIX}/apporteurs/challenges`, label: "apporteurs · challenges" },
  {
    path: `/fr/${ADMIN_PREFIX}/apporteurs/challenges/nouveau`,
    label: "apporteurs · challenges · nouveau",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte`,
    label: "apporteurs · changements de compte",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte/nouvelle`,
    label: "apporteurs · changements de compte · nouvelle",
  },
  {
    path: `/fr/${ADMIN_PREFIX}/apporteurs/reprise-empreintes-iban`,
    label: "apporteurs · reprise des empreintes IBAN",
  },
  { path: `/fr/${ADMIN_PREFIX}/apporteurs/registre`, label: "apporteurs · registre" },
  {
    path: `/fr/${ADMIN_PREFIX}/apporteurs/modeles-emails`,
    label: "apporteurs · modèles d'e-mails",
  },
] as const;

/**
 * Les identifiants de seed sont-ils fournis ?
 *
 * 🔴 En CI ils ne le sont pas : la suite Playwright y tourne SANS base seedée,
 * dans une étape `continue-on-error`. Trois issues possibles, une seule
 * honnête :
 *
 *   · échouer  → du bruit rouge permanent dans une étape non bloquante, qu'on
 *     apprend à ignorer — et le jour où le test a raison, personne ne regarde ;
 *   · passer   → PIRE : le rapport déclarerait la console vérifiée alors
 *     qu'aucune page n'a été ouverte ;
 *   · SAUTER explicitement → le rapport dit « skipped », ce qui est la vérité.
 */
function identifiantsFournis(): boolean {
  return (
    (process.env["ADMIN_SEED_EMAIL"] ?? "") !== "" &&
    (process.env["ADMIN_SEED_PASSWORD"] ?? "") !== ""
  );
}

/**
 * La cible est-elle locale ?
 *
 * 🔴 Garde de sécurité, pas de confort. Ce fichier SE CONNECTE : le laisser
 * pointer une base distante ferait taper des identifiants sur un environnement
 * qui n'est pas le nôtre.
 */
function urlDeBase(): string {
  return process.env["E2E_BASE_URL"] ?? "http://localhost:3000";
}

function cibleLocale(): boolean {
  const base = urlDeBase();
  return base.includes("localhost") || base.includes("127.0.0.1");
}

test.describe("a11y console admin WCAG 2.2 AA @a11y-admin", () => {
  // 🔴 2026-08-22 — UN DÉLAI PLUS LONG QUE SON BUDGET NE PEUT JAMAIS EXPIRER.
  //
  // Famille de défauts symétrique de celle corrigée la veille. Un `timeout:`
  // soigneusement choisi, avec un message qui nomme la cause, est INATTEIGNABLE
  // si le budget du test qui l'englobe est plus court : c'est le budget qui
  // rend le verdict, et son message ne nomme rien.
  //
  // 🔑 Règle : le budget d'une suite doit être STRICTEMENT supérieur au plus
  // grand délai qui vit dedans — helpers importés compris. Verrouillé par
  // `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts`.
  //
  // Ici : 90 s était INFÉRIEUR au délai de connexion hors CI — `loginAsAdmin`
  // attend `baseSemeeAttendue() ? 60_000 : 180_000`. En local, le budget tuait
  // le test AVANT que le diagnostic (URL atteinte + texte de l'écran) puisse
  // être rendu. C'est précisément là où l'on débogue que la cause disparaissait.
  test.describe.configure({ timeout: 300_000 });

  // 🔴 2026-08-28 — UNE CONNEXION PAR ÉCRAN A FAIT TOMBER HUIT TESTS VOISINS.
  //
  // Cette suite se connectait une fois PAR test. À 4 écrans, personne ne l'a
  // remarqué. En passant à 18, elle a épuisé le limiteur anti-force-brute de
  // l'écran de connexion — « Trop de tentatives. Réessayez dans 15 minutes. » —
  // et les HUIT parcours Qualiopi qui tournaient après elle sont morts sur un
  // écran verrouillé. Gate B rouge, `main` verte sur le même code : les échecs
  // étaient entièrement notre conséquence.
  //
  // 🔑 Le défaut n'était pas dans le limiteur, qui a fait exactement son
  // travail. Il était dans une suite qui consommait une ressource PARTAGÉE
  // proportionnellement à sa taille, sans que rien ne le dise. Élargir une
  // couverture, c'est augmenter une consommation.
  //
  // On se connecte donc UNE fois par worker et on réutilise la session : 4
  // connexions au lieu de 18, et le coût cesse de croître avec la liste.
  //
  // ⚠️ `browser.newContext()` n'hérite PAS du `baseURL` de la configuration —
  // seule la fixture `page` le reçoit. Sans le passer ici, tous les
  // `goto("/fr/…")` relatifs échoueraient. On le dérive de la même source que
  // `cibleLocale()` ci-dessus, pour qu'un changement d'URL ne puisse pas rendre
  // les deux incohérents.
  let contextePartage: BrowserContext | undefined;
  let pagePartagee: Page;

  test.beforeAll(async ({ browser }) => {
    // 🔴 LE `describe.configure` VINGT LIGNES PLUS HAUT NE COUVRE PAS CE CROCHET.
    //
    // Son budget de 300 s s'applique aux TESTS ; un `beforeAll` garde le défaut
    // de `playwright.config.ts`, soit **30 s**. Or `loginAsAdmin` attend
    // `baseSemeeAttendue() ? 60_000 : 180_000` : le crochet dispose donc de
    // trente secondes pour une opération qui en coûte soixante à cent quatre-vingts.
    //
    // 🔑 C'est la MÊME famille que celle décrite en tête de cette suite — « un
    // délai plus long que son budget ne peut jamais expirer » — et elle a été
    // corrigée ici sur les TESTS en laissant le CROCHET armé. Mesuré le
    // 2026-09-03 : « "beforeAll" hook timeout of 30000ms exceeded », trois tests
    // tombés, et le message n'accusait pas la connexion.
    //
    // ⚠️ Depuis que `loginAsAdmin` rejoue une session partagée, ce crochet passe
    // le plus souvent en une seconde — il ne se connecte vraiment que s'il est le
    // premier de son worker. Le piège n'a donc pas disparu : il est devenu
    // INTERMITTENT, et dépend de l'ordre des tests. C'est pire qu'un rouge franc.
    //
    // `console-editoriale.spec.ts` porte déjà ce remède, et sa raison écrite.
    test.setTimeout(300_000);

    contextePartage = await browser.newContext({ baseURL: urlDeBase() });
    pagePartagee = await contextePartage.newPage();
    await loginAsAdmin(pagePartagee);
  });

  test.afterAll(async () => {
    await contextePartage?.close();
  });

  test.skip(
    !cibleLocale() || !identifiantsFournis(),
    "Cible locale ET identifiants de seed requis : le nightly mesure la prod en " +
      "lecture seule, sans authentification.",
  );

  for (const { path, label } of PAGES_ADMIN) {
    test(`${label} — 0 violation serious/critical @a11y-admin`, async () => {
      // La session vient du `beforeAll` : une connexion par worker, pas une par
      // écran. Si elle avait échoué (base non semée), `beforeAll` aurait déjà
      // fait rougir la suite en nommant la cause.
      const page = pagePartagee;

      const response = await page.goto(path);
      const status = response?.status() ?? 0;
      expect(status, `Aucune réponse exploitable sur ${path}`).toBeGreaterThanOrEqual(200);
      expect(status, `Statut inattendu sur ${path}`).toBeLessThan(400);

      // 🔴 CANARI — obligatoire, et DIFFÉRENT de celui des pages publiques.
      //
      // `a11y.spec.ts` vérifie `header[data-tone]`, qui n'existe que sur le
      // header PUBLIC : le réutiliser ici échouerait sur toutes les pages
      // admin. Sans canari du tout, une redirection vers `/login` renverrait
      // 200, axe analyserait un formulaire de connexion — presque sans
      // violation — et le job déclarerait la console conforme. Un gate doit
      // d'abord prouver QU'IL EST SUR LA BONNE PAGE.
      //
      // 🔴 2026-08-21 — CE CANARI N'AVAIT JAMAIS PU PASSER.
      //
      // Il visait `nav[aria-label="Navigation admin"]`. Ce libellé existe bien —
      // mais il est porté par un `<aside>` (`AdminSidebarNav.tsx`), et le `<nav>`
      // qu'il contient porte « Sections admin ». Le sélecteur croisait donc une
      // balise et un libellé qui ne se rencontrent jamais : les QUATRE tests de
      // ce fichier échouaient sur « element(s) not found », sans qu'aucune page
      // admin n'ait jamais été analysée par axe.
      //
      // 🔑 Un canari écrit de mémoire est un canari mort. Celui-ci a été posé
      // pour empêcher un faux vert et il produisait un rouge permanent — le
      // même résultat pratique : personne n'apprend rien de ce fichier. On vise
      // désormais le RÔLE et le NOM ACCESSIBLES, qui sont ce que le canari veut
      // vraiment prouver (« la navigation de la console est là »), et qui
      // survivent à un changement de balise.
      await expect(
        page.getByRole("navigation", { name: "Sections admin" }),
        `navigation de la console absente sur ${path} — page probablement non rendue`,
      ).toBeVisible();
      // …et qu'on n'a pas été renvoyé au login malgré tout.
      expect(new URL(page.url()).pathname, `Redirigé hors de ${path}`).not.toContain("/login");

      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {
        console.warn(`[a11y-admin] ${path} — networkidle non atteint en 15 s`);
      });

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
        .analyze();

      const bloquantes = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );

      if (bloquantes.length > 0) {
        console.error(
          `[a11y-admin] ${path} — ${bloquantes.length} violations bloquantes :`,
          bloquantes.map((v) => ({ id: v.id, impact: v.impact, help: v.help })),
        );
      }
      expect(bloquantes, `0 violation serious/critical attendue sur ${path}`).toEqual([]);

      const mineures = results.violations.filter(
        (v) => v.impact === "moderate" || v.impact === "minor",
      );
      if (mineures.length > 0) {
        console.warn(
          `[a11y-admin] ${path} — ${mineures.length} mineures/modérées (revue) :`,
          mineures.map((v) => ({ id: v.id, impact: v.impact })),
        );
      }
    });
  }
});
