#!/usr/bin/env tsx
/**
 * Qualiopi — Isolation check CI (miroir des autres checks d'isolation du repo).
 *
 * Garantit que tout le code Formation Engine + Qualiopi Manager vit
 * EXCLUSIVEMENT dans ses zones dédiées (cloisonnement, skill `reference/01` §2) :
 *
 *  - src/server/qualiopi/**
 *  - src/server/actions/qualiopi/**
 *  - src/app/[locale]/(admin)/[adminPrefix]/qualiopi/**
 *  - src/app/[locale]/(admin)/[adminPrefix]/formations/**
 *  - src/app/[locale]/formations/**          (fiches publiques, flag-gated)
 *  - src/app/[locale]/portail/**             (portail stagiaire)
 *  - src/app/api/qualiopi/**                 (route SSE alertes T15)
 *  - src/components/admin/qualiopi/**
 *  - src/server/queue/workers/qualiopi-*-worker.ts
 *  - prisma/seeds/qualiopi/**  ·  prisma/migrations/*_qualiopi_*
 *  - scripts/qualiopi/**  ·  src/scripts/qualiopi/**  ·  tests/qualiopi/**  ·  tests/e2e/qualiopi/**
 *  - docs/qualiopi/**  ·  src/types/qualiopi*
 *
 * + exceptions explicites (SSOT transverses qui RÉFÉRENCENT qualiopi)
 * + `CONSOMMATEURS_ASSUMES` : les surfaces qui importent le domaine, nommées
 *   une par une (voir le commentaire de cette constante).
 * Exit 1 si un fichier hors zone IMPORTE le module, ou si une exception est périmée.
 *
 * Usage : `pnpm qualiopi:isolation-check`.
 *
 * 🔴 2026-08-24 — cette ligne affirmait « câblé dans verify:all + pre-push ».
 * C'était FAUX pour `pre-push` (le hook ne l'a jamais appelé), et sans effet pour
 * `verify:all`, qui n'a lui-même aucun appelant : ni CI, ni hook, ni workflow.
 * Personne n'exécutait donc cette garde — et elle est passée de 24 violations le
 * 2026-07-30 à 58 le 2026-08-24 sans que rien ne rougisse. Le commentaire qui
 * décrit un câblage inexistant est pire que pas de commentaire : il fait croire
 * que la dérive serait détectée.
 * Elle est désormais appelée par le job `gate-a` de `.github/workflows/ci.yml`,
 * à côté de `content-gen:isolation-check` — le seul des trois qui était câblé,
 * et le seul qui était vert. `gate-a` est un contexte EXIGÉ par la protection
 * de `main` : à partir d'ici, la dérive rougit avant d'entrer.
 */

import { execSync } from "node:child_process";
import path from "node:path";

const ALLOWED_PATTERNS: ReadonlyArray<RegExp> = [
  /^src\/server\/qualiopi\//,
  /^src\/server\/actions\/qualiopi\//,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/qualiopi\//,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/formations\//,
  /^src\/app\/\[locale\]\/formations\//,
  /^src\/app\/\[locale\]\/portail\//,
  // Espace formateur collectif (étapes B et C du chantier émargement) : le
  // formateur consulte ses sessions de formation et recueille les signatures
  // des stagiaires sans téléphone, sur son propre poste. C'est un consommateur
  // ASSUMÉ du domaine qualiopi, au même titre que le portail stagiaire — pas
  // une fuite. Il n'importe que des lectures et l'action de signature ; la
  // politique de champs stagiaire (jamais d'e-mail, jamais de détail handicap)
  // est portée par `src/server/formateur/collectif-queries.ts`.
  // Restreint aux SESSIONS : c'est le seul usage réel. Ouvrir tout l'espace
  // formateur au domaine qualiopi serait plus large que nécessaire.
  /^src\/app\/\[locale\]\/espace-formateur\/sessions\//,
  /^src\/components\/espace-formateur\/Emargement/,
  // Espace client entreprise (ADR 0086, lot L4) : les services d'accès (liens, sessions, membres) lisent
  // du domaine la règle unique des rôles et l'empreinte des jetons. La lecture et les pièces (L7) sont
  // nommées une par une dans `CONSOMMATEURS_ASSUMES`. Aucune PAGE de l'espace n'y figure : elles ne
  // connaissent que le contrat de lecture.
  /^src\/server\/espace-client\/acces\//,
  /^src\/app\/\[locale\]\/verifier-attestation\//,
  /^src\/app\/api\/qualiopi\//,
  /^src\/components\/admin\/qualiopi\//,
  // Zone dédiée OUBLIÉE de cette liste jusqu'au 2026-08-24 : le hub de session
  // admin vit sous `features/`, pas sous `components/admin/`. Son unique fichier
  // signalé (`session-hub/ChecklistSession.tsx`) n'était pas une fuite — c'est
  // du code Qualiopi, dans un répertoire Qualiopi, que le motif ne couvrait pas.
  /^src\/features\/admin-qualiopi\//,
  // Composants PUBLICS Qualiopi (badge, bandeau, section mentions légales) —
  // surfaces de divulgation Phase B, flag-gated. Importés par le layout/footer/
  // mentions-légales QUI n'importent QUE depuis `@/components/qualiopi/`.
  /^src\/components\/qualiopi\//,
  /^src\/server\/queue\/workers\/qualiopi-.*-worker(\.spec)?\.ts$/,
  /^src\/server\/queue\/workers\/__tests__\/qualiopi-.*\.(spec|test)\.ts$/,
  /^prisma\/seeds\/qualiopi\//,
  /^prisma\/migrations\/\d+_(add_)?qualiopi_/,
  /^scripts\/qualiopi\//,
  // Scripts ponctuels du domaine exécutés DANS le conteneur worker (`tsx`) :
  // l'image worker copie `src/` mais pas `scripts/`. Même zone que la ligne
  // ci-dessus, à un autre emplacement pour être atteignable en production.
  /^src\/scripts\/qualiopi\//,
  /^tests\/qualiopi\//,
  /^tests\/e2e\/qualiopi\//,
  /^docs\/qualiopi\//,
  /^src\/types\/qualiopi/,
  // ── Exceptions explicites (SSOT transverses référençant qualiopi) ──
  // Nav admin SSOT — référence le groupe + routes /qualiopi & /formations.
  /^src\/lib\/admin-nav\.ts$/,
  // package.json — scripts qualiopi:seed / qualiopi:isolation-check.
  /^package\.json$/,
  // Workflow de seed prod Qualiopi (docker exec → prisma db execute des SQL boot).
  /^\.github\/workflows\/qualiopi-seed\.yml$/,
  // Layout admin + ⌘K — référencent les routes admin qualiopi.
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/layout\.tsx$/,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/AdminCommandPalette\.tsx$/,
  // Queues + worker entry — orchestrent les queues qualiopi (T6/T15).
  /^src\/server\/queue\/queues\.ts$/,
  /^src\/server\/queue\/worker\.ts$/,
  // Seed principal — peut importer le seed qualiopi.
  /^prisma\/seed\.ts$/,
  // Instrumentation Next — hook de boot qui déclenche le seed auto du référentiel qualiopi.
  /^src\/instrumentation\.ts$/,
  // Routing i18n — pathnames /formations (Phase B).
  /^src\/i18n\/routing\.ts$/,
  // ── Références transverses légitimes (coaching 1-to-1 + handicap) ──
  // Coaching 1-to-1 (conseil) : l'admin coaching consomme la couche qualiopi
  // coaching-1to1 (heures, facturation). Surfaces métier, pas une fuite.
  // (2026-08-10 : le module AFEST `coaching-afest/**` a été supprimé — décision Will.)
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/coaching\//,
  /^src\/components\/admin\/coaching\//,
  // Page publique d'accessibilité — référence le SSOT `HANDICAP_PARTENAIRES`
  // (relais handicap, indicateur 26), exposé par `qualiopi/legal/legal-mentions`.
  /^src\/app\/\[locale\]\/accessibilite\//,
];

/**
 * Les surfaces qui CONSOMMENT le domaine, fichier par fichier — un CLIQUET.
 *
 * ## Pourquoi cette liste existe, et pourquoi elle est nominative
 *
 * Cette garde a rougi sans discontinuer pendant des mois : 24 fichiers le
 * 2026-07-30, **58** le 2026-08-24. Elle n'était branchée nulle part — ni CI,
 * ni hook — et `verify:all`, la seule chose qui l'appelait, n'a elle-même aucun
 * appelant. Une garde que personne n'exécute ne garde rien : elle enregistre
 * la dérive au lieu de l'arrêter. Le contraste est net dans ce dépôt même —
 * `content-gen:isolation-check`, le seul des trois câblé en CI, est à **0
 * violation sur 11 268 fichiers**.
 *
 * Les 49 imports réels mesurés ne sont PAS des fuites : le domaine expose une
 * API transverse assumée (l'identité de certification s'affiche sur le site
 * public — c'est le critère 1 du RNQ ; les mentions légales alimentent contrats
 * et factures ; le planning lit formateurs, financements et lieux). Prétendre
 * rétablir un cloisonnement que l'architecture a dépassé depuis un an
 * demanderait de déplacer 49 fichiers, pour un gain nul.
 *
 * On acte donc l'état réel — mais **nominativement, pas par répertoire**. Une
 * exception par dossier serait un blanc-seing : le 50ᵉ consommateur entrerait
 * sans que personne ne le voie. Ici, tout NOUVEAU fichier qui importe le
 * domaine fait rougir la garde, y compris dans un dossier déjà représenté.
 * C'est ce que cette garde peut honnêtement promettre : pas « le domaine est
 * cloisonné », mais « aucune surface ne se met à le consommer sans décision ».
 *
 * ⚠️ Cette liste doit RÉTRÉCIR, jamais grandir. `main()` échoue si une entrée
 * n'importe plus rien : une exception périmée est une garde qu'on a desserrée
 * pour rien.
 */
const CONSOMMATEURS_ASSUMES: ReadonlySet<string> = new Set([
  // PDF des apporteurs demandés en rafale : l'essai rend la VRAIE autofacture (gabarit du domaine, que
  // l'apporteur réutilise) parmi les autres pièces, pour vérifier qu'aucune n'en dérègle une autre.
  "src/features/apporteurs-reseau/__tests__/pdf-en-rafale.spec.tsx",
  // Créneaux des candidats hors de la page « Appels » : le test lit la vraie liste de l'assistant de
  // devis (`listerSourcesPourQuiAction`) pour vérifier ce qu'un rédacteur y voit.
  "src/app/[locale]/(admin)/[adminPrefix]/contacts/appels/__tests__/creneaux-des-candidats-autres-surfaces.spec.ts",
  // Espace client entreprise, lecture et pièces (ADR 0086, lot L7) : le périmètre, la matrice des rôles et
  // l'assemblage des prestations sont des règles UNIQUES du domaine ; les recopier les ferait diverger, donc
  // montrerait à une entreprise les salariés d'une autre. Nommés un par un : un nouveau fichier se déclare.
  "src/server/espace-client/lecture/alerte-perimetre.ts",
  // Ce que chaque session a remis à ses inscrits : la règle et ses clauses sont celles du périmètre (REFONTE-472).
  "src/server/espace-client/lecture/informations.ts",
  "src/server/espace-client/lecture/perimetre.ts",
  "src/server/espace-client/lecture/pieces.ts",
  "src/server/espace-client/lecture/presentation.ts",
  "src/server/espace-client/lecture/prestations.ts",
  // Types seuls : le rôle et la vue des prestations.
  "src/server/espace-client/lecture/types.ts",
  // Type seul : la vue des prestations, d'où viennent les dates à venir (lot L9), et son test.
  "src/server/espace-client/lecture/dates.ts",
  "src/server/espace-client/__tests__/dates.spec.ts",
  // La date sûre de la trace borne aussi les projets : une seule constante, tenue par le périmètre (lot L9).
  "src/server/espace-client/lecture/passage.ts",
  // Les personnes ayant accès : la règle « qui est membre » et le nom à compléter ne se recopient pas (lot L10).
  "src/server/espace-client/lecture/personnes.ts",
  // Le nom du fichier servi suit la règle du domaine (`documents/nom-fichier`).
  "src/server/espace-client/pieces/servir.ts",
  // Le test des écrans parcourt tous les rôles du domaine.
  "src/server/espace-client/__tests__/presentation.spec.ts",
  // E-mail écrit à la main (lot 4) : une fiche d'essai n'écrit qu'aux adresses d'essai. La liste
  // blanche est une règle UNIQUE du domaine : la recopier la ferait diverger.
  "src/server/email-manuel/eligibilite.ts",
  // « Écrire à une nouvelle adresse » (F8) : la fiche prospect naît par la porte UNIQUE de création
  // des clients (`crm/porte-client`), jamais par une seconde porte à côté.
  "src/server/email-manuel/adresse-libre.ts",
  // Le worker de ces e-mails relit la même liste d’essai juste avant de donner l’e-mail au fournisseur.
  "src/server/queue/workers/email-manuel-worker.ts",
  // « La session a changé » (L5d) : les tests du gabarit et de sa relecture au départ lisent le
  // classement et l'empreinte d'état du domaine (règles uniques). Nommés un par un.
  "src/lib/email/templates/__tests__/session-changement.spec.tsx",
  "src/server/email/__tests__/relecture-au-depart.session-changement.spec.ts",
  // Sortie manuelle d'un envoi d'issue inconnue (S6-SORTIE, #4885) : le test vérifie que « parti »
  // libère bien le devis, avec la vraie règle du domaine (`emailDevisEnAttente`).
  "src/server/email/__tests__/trancher-issue-outbox.spec.ts",
  // Qui lit le corps d'un e-mail : la règle consomme le classement des gabarits « devis » ;
  // son test confronte les droits à ceux des pièces jointes.
  "src/server/email/droit-corps-email.ts",
  "src/server/email/__tests__/droit-corps-email.spec.ts",
  // Aperçu des pièces jointes d'un e-mail (I2-3, #4808, 24/12/2026) : l'écran et la route demandent à
  // `peutOuvrirPieceJointe` si le lecteur a droit au document. Règle UNIQUE du domaine : la recopier ici la
  // ferait diverger, donc ouvrirait un document à tort. Les deux tests lisent sa table de cas. Nommés un par un.
  "src/server/email/pieces-jointes-apercu.ts",
  "src/server/email/__tests__/pieces-jointes-apercu.spec.ts",
  "src/app/[locale]/(admin)/[adminPrefix]/emails/piece-jointe/[ref]/route.ts",
  "src/app/[locale]/(admin)/[adminPrefix]/emails/piece-jointe/[ref]/route.spec.ts",
  // Pilotage SEO (P-produit-4, 24/12/2026) : relais de l'adaptateur vers la fonction pure `parseCsvRows`,
  // déjà lue par les imports Search Console (en chemin relatif, donc non vue ici). Aucune donnée du domaine.
  "src/server/seo-pilotage/adaptateur/axion-server-qualiopi-presence-csv-utils.ts",
  // Recensement des pages (551, 25/12/2026) : `/certification-qualiopi` répond 404 selon les deux
  // interrupteurs de `config/flag`. Le recensement lit les MÊMES fonctions que ces
  // pages, sinon il les croit « à indexer ». Aucune donnée du domaine. N'importe que ce module. Nommé seul.
  "src/server/site-explorer/route-enumerator.ts",
  // Ventes du réseau vers le CRM (23/12/2026) — les factures d'essai ne doivent jamais partir : le filtre
  // `FACTURE_HORS_ESSAI` est la règle unique du domaine, la recopier ici la ferait diverger.
  // N'importe que ce module (`essai/perimetre`). Nommé seul.
  "src/server/crm-sync/ventes-reseau.ts",
  // Refonte 2027, lot P0 (17/12/2026) : route admin de SPÉCIMENS des PDF charte v2 (filigrane SPÉCIMEN,
  // données fictives, jamais émis). Elle rend les gabarits du domaine pour les montrer à Williams ; même
  // rôle que l'aperçu admin des devis. N'importe que ce module. Nommée seule.
  "src/app/api/admin/refonte-pdf/[piece]/route.ts",
  // Refonte 2027, lot P6c (17/12/2026) : les CGV et les guides du réseau en charte v2 se posent sur le cadre de
  // page du domaine (`charte/v2`, l'identité d'organisme en type) : une seule charte, jamais recopiée.
  // Fichiers neufs, jamais émis tant que l'interrupteur `cgv-guides` reste « ancienne ». Nommés un par un
  // (deux pièces et leurs deux tests) ; l'entrée disparaît si la bascule (PB) les range dans le domaine.
  "src/server/cgv-pdf-v2027.tsx",
  "src/server/__tests__/cgv-pdf-v2027.spec.tsx",
  "src/server/guides-reseau/guide-pdf-v2027.tsx",
  "src/server/guides-reseau/__tests__/guide-pdf-v2027.spec.tsx",
  // Campagne de tests par l'interface des apporteurs (27/11/2026) — l'outillage du bac à sable LOCAL pose
  // une identité d'organisme FICTIVE (SIRET, adresse du siège) par `setQualiopiConfig`, seule voie qui
  // chiffre le SIRET comme la production ; sans elle l'émission d'un avoir est refusée par la conformité.
  // Jamais joué par la CI (garde `APPORTEUR_BAC_A_SABLE`, base locale exigée). N'importe que ce module. Nommé seul.
  "tests/e2e/apporteurs-ui/outillage/monde.ts",
  // Garantie Journée IA : remboursement de la garantie, avoirs via `genererAvoirFacture` (voie unique) —
  // `lecture.ts` consomme donc vraiment la facturation qualiopi. Nommé seul.
  "src/server/garanties-journee-ia/lecture.ts",
  // Lien de signature non remis (S5, #4848, 24/12/2026) : quand l'e-mail échoue pour de bon, le lien est
  // retiré et le précédent rendu. La règle unique vit dans `documents/signature/lien-precedent` ; la recopier
  // ici la ferait diverger, donc laisserait un lien mort ou en trop. Les deux tests la lisent aussi. Nommés un par un.
  "src/server/email/lien-signature-echec.ts",
  "src/server/email/lien-signature-echec.spec.ts",
  "src/server/queue/workers/__tests__/email-worker.lien-signature-echec.spec.ts",
  // Garantie Journée IA, suivi des remboursements (PR 2/3, 25/11/2026) — la fiche et le formulaire de
  // création appellent les Server Actions du dossier (`actions/qualiopi/garanties-journee-ia`, gardées par
  // `requireAdminWrite` / `requireHabilitation("facturer")` du domaine, journal `ActivityLog` commun) : une
  // seule garde et un seul journal, jamais recopiés. N'importent que ce module du domaine. Nommés seuls.
  "src/app/[locale]/(admin)/[adminPrefix]/garanties-journee-ia/[id]/page.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/garanties-journee-ia/nouveau/page.tsx",
  // Signature renforcée du devis, lot 4 bis (07/11/2026) — ce test de garde RGPD (aucune table ne garde une
  // donnée personnelle en silence) lit `COLONNES_SCELLEES_DOCUMENT` (colonnes scellées de la signature,
  // `document-reconstruction`) : c'est la liste unique des colonnes que l'effacement ne touche pas ; la
  // recopier dans le test la ferait diverger. N'importe que ce module du domaine, rien d'autre. Nommé seul.
  "src/lib/__tests__/rgpd-aucune-table-n-echappe-en-silence.spec.ts",
  // Signature renforcée du devis, lot 4 bis (07/11/2026) — le passage périodique du worker (5 min,
  // toujours allumé) reprend les jetons d'horodatage RFC 3161 restés « en attente » quand l'autorité
  // était injoignable (`passerHorodatages`, import PARESSEUX). Une file dédiée pour une seule requête
  // toutes les 5 minutes serait plus de plomberie que de valeur. N'importe que ce module du domaine.
  "src/server/queue/workers/visio-balayage-worker.ts",
  // Synchro console ↔ CRM (étape 6, 26/10/2026) — le NAF qui revient du CRM doit recalculer
  // l'OPCO déduit EXACTEMENT comme la saisie en console (`inferOpcoDepuisTable`, `nomOpcoDuClient`,
  // `isOpcoId`) : une seule règle, jamais un OPCO saisi écrasé. Déplacer cette fonction dans
  // `src/server/qualiopi` ne change rien (la garde compte tout import du domaine) ; le fichier
  // n'importe que ces deux modules, rien d'autre. Nommé seul.
  "src/server/crm-sync/retour-dossier.ts",
  // Fiche client, lot 0 (29/10/2026) — le bloc « Devis et factures » a été DÉPLACÉ tel quel de la page
  // (zone qualiopi) dans `fiche/OngletDevisFactures.tsx` pour que les lots suivants ne touchent plus la
  // page : il lit le type `Client360` et `resteDuNetCents` (règle unique du reste dû). `fiche/montants.ts`
  // applique `TAUX_TVA_STANDARD` (SSOT de la TVA), jamais un taux recopié. Rien d'autre du domaine. Nommés seuls.
  "src/components/admin/dossier-client/fiche/OngletDevisFactures.tsx",
  "src/components/admin/dossier-client/fiche/montants.ts",
  // Espace client, lot L5 (ADR 0086, 27/12/2026) — l'onglet « Espace client » montre deux rapports en lecture
  // seule sur les inscriptions, factures et conventions (`crm/rapports-espace-client`) : ils appliquent la
  // clause du périmètre de l'espace, donc vivent dans le domaine. Rien d'autre n'en est importé. Nommé seul.
  "src/components/admin/dossier-client/fiche/OngletEspaceClient.tsx",
  // Fiche client, lot B5 (29/10/2026) — AJOUT À LA LISTE PARTAGÉE (d'autres lots y ajoutent aussi des
  // lignes) : nécessaire, ces deux fichiers lisent le domaine par les règles communes. La carte « Qui décide » dit « Financement : <OPCO> » avec la
  // MÊME règle que le reste de la console (`opcoDuClient`, `nomOpcoDuClient` : opco-referentiel), jamais
  // recopiée. Rien d'autre du domaine. Nommé seul.
  "src/components/admin/dossier-client/fiche/PersonnesDecision.tsx",
  // Même lot — « Noter le départ » trace l'action dans le journal d'audit commun (`logQualiopiActivity`,
  // `_guards`), comme `features/dossier-client/actions.ts`. Rien d'autre du domaine. Nommé seul.
  "src/features/dossier-client/fiche/depart-personne.ts",
  // Fiche client, lot B6 (30/10/2026) — profil et étiquettes tracent leurs actes dans le journal d'audit
  // commun (`logQualiopiActivity`, `_guards`), comme « Noter le départ ». Rien d'autre du domaine. Nommés seuls.
  "src/features/dossier-client/fiche/profil.ts",
  "src/features/dossier-client/fiche/etiquettes.ts",
  // Même lot — `fiche/contexte.ts` partage la lecture du client 360 entre la page et les emplacements
  // (`getClient360` sous `React.cache`) : une requête par affichage. Rien d'autre du domaine.
  "src/components/admin/dossier-client/fiche/contexte.ts",
  // Fiche client, lot B1 (29/10/2026) — la tuile « Reste à encaisser » doit afficher EXACTEMENT l'encours de
  // la fiche (`calculerEncoursDuCents`, règle unique du reste dû) et lit le type `Client360` ; la recopier
  // donnerait deux règles. Rien d'autre du domaine. Nommé seul.
  "src/features/dossier-client/fiche/lire-en-tete.ts",
  // Fiche client, pipeline alimenté par les devis envoyés (20/11/2026) — le montant doit être EXACTEMENT
  // celui du PDF du devis (`montantsDevis` + `computeTotauxFacture`, règle unique des totaux) : les
  // recopier donnerait deux règles. Lecture seule. Ce fichier et sa spec, nommés seuls.
  "src/features/dossier-client/fiche/pipeline-devis.ts",
  "src/features/dossier-client/fiche/__tests__/pipeline-devis.spec.ts",
  // Fiche client, lot B7 (29/10/2026) — l'argent de l'onglet Devis et factures (affichage seul) :
  // `resteDuNetCents` (règle unique du reste dû) et `estFactureOuverte` (source unique des statuts
  // ouverts). Ce fichier est le SEUL point d'entrée ; les cartes et tuiles passent par lui. Nommé seul.
  "src/features/dossier-client/fiche/argent-de-la-fiche.ts",
  // Fiche client, lot B3 (30/10/2026) — « Ajouter / Marquer faite / Rouvrir » une tâche trace l'action dans le
  // journal d'audit commun (`logQualiopiActivity`, `_guards`), comme `depart-personne.ts`. Rien d'autre
  // du domaine. Nommé seul.
  "src/features/dossier-client/fiche/taches.ts",
  // Chantier QNC, lot L05 — le libellé de la modalité « hybride » a UNE seule source
  // (`libelles-enumerations`, constante pure, sans lecture de base ni d'interrupteur) :
  // la fiche formation publique, la convocation et la console disent la même chose.
  // Les faits centralisés des formations n'importent que cette constante, rien d'autre
  // du domaine. Nommé seul, pas le répertoire.
  "src/content/formations/catalog-v2-facts.ts",
  // Vidéos du studio sur le site (lot W1, ADR 0070). Le site ne doit JAMAIS dire « certifié
  // Qualiopi » (ni citer CPF/OPCO) tant que les réglages ne l'autorisent pas : les gardes de
  // contenu de la réception lisent `isQualiopiCertificationObtenue()` et
  // `isQualiopiPublicDisclosureEnabled()` — rien d'autre du domaine — et les rejouent au rendu.
  "src/server/videos/gardes-contenu.ts",
  // Lot W4 — l'encart « En vidéo » des fiches de formation n'existe que si la divulgation de
  // l'organisme de formation est ouverte : `videoPourFormation()` lit `isQualiopiPublicDisclosureEnabled()`.
  "src/server/videos/encarts.ts",
  // Blog (audit du 24/10/2026, lot L1) — la doctrine de publication ne doit JAMAIS laisser passer
  // « Qualiopi », CPF ou OPCO tant que les réglages ne les autorisent pas, comme pour les vidéos.
  // Le contrôle du corps (`doctrine-check`) et la porte de surface du worker de génération
  // lisent `financementPublicCitable()` (financing.ts) — rien d'autre du domaine. Nommés seuls.
  "src/server/content-gen/quality/doctrine-check.ts",
  "src/server/queue/workers/content-gen-worker.ts",
  // Même lot — le studio lit ces mêmes deux réglages (booléens seulement) avant de générer :
  // `GET /api/interne/reglages-publics`. Il les relaie, il ne les recopie pas.
  "src/app/api/interne/reglages-publics/route.ts",
  // Chantier QNC, lot L11 — décision de Will : à l'effacement art. 17, la copie
  // d'un e-mail DE FORMATION est gardée 5 ans, adresse masquée. Savoir si un
  // envoi est « de formation » (rattaché à une session, hors facturation) et lire
  // l'interrupteur `qualiopi.dossier_session.actif` sont des règles du domaine :
  // l'effacement les appelle (`dossier-session/interrupteur`,
  // `dossier-session/rattachement-emails`, `socle/interrupteurs`), il ne les
  // recopie pas. Nommé seul, pas le répertoire.
  "src/lib/rgpd-erase.ts",
  // Même lot — la copie d'un e-mail passe en CRÉATION SEULE quand l'interrupteur
  // du dossier de session est `actif`. L'écrivain de la copie lit cet
  // interrupteur (`dossier-session/interrupteur`) et rien d'autre du domaine.
  "src/server/email/copie-envoi.ts",
  // Chantier QNC, lot L13 — documents de l'organisme archivés, jamais effacés.
  // Le module des documents de l'organisme (rubrique Société, hub Documents) vit
  // HORS du domaine ; il ne lit du domaine que l'interrupteur du socle L00
  // (`qualiopi.documents_organisme.actif`). Nommé seul : les écrans et actions
  // Société/hub importent ce module, jamais le domaine.
  "src/server/documents-organisme/documents-organisme.ts",
  // Dossier en ligne à jeton du FORMATEUR INDÉPENDANT (lot L5, ADR 0066 étape 5). Page
  // publique hors `[locale]`, jumelle du dossier apporteur : elle ne sait rien faire sans
  // le domaine qui porte la fiche `Trainer`, ses pièces, le contrôle registre et les règles
  // d'admission. Élargissement nommé fichier par fichier : la page, ses actions (chacune
  // relit le dossier PAR SON LIEN, interrupteur `dossier_en_ligne` compris), le composant
  // client (qui n'importe que les règles PURES du dossier et les actions) et son test.
  "src/app/formateur/dossier/[id]/[jeton]/page.tsx",
  "src/app/formateur/dossier/[id]/[jeton]/actions.ts",
  "src/app/formateur/dossier/[id]/[jeton]/DossierFormateur.tsx",
  "src/app/formateur/dossier/[id]/[jeton]/le-dossier-formateur-respecte-le-lexique.spec.ts",
  // Lot L6 — « Retrouver mon dossier » (F14) : même dossier, même interrupteur, l'action
  // n'envoie que le lien de la fiche dont l'adresse est ENREGISTRÉE, réponse toujours neutre.
  "src/app/formateur/dossier/retrouver/page.tsx",
  "src/app/formateur/dossier/retrouver/actions.ts",
  // Lot 4b — l'adaptateur MCP branche `qualiopi.conformite` sur `listAlertes()`
  // (la lecture persistée, PAS l'évaluateur). Inscrit NOMINATIVEMENT : un motif
  // de répertoire serait un blanc-seing pour tout fichier futur sous mcp/.
  "src/server/mcp/outils/qualiopi-conformite.ts",
  // Le harnais du lot 4b CHARGE le module pour vérifier que le symbole autorisé
  // existe encore (contrôle 3, cliquet des symboles). Il n'appelle rien : sans
  // ce chargement, une entrée morte dans la liste resterait verte pour toujours.
  "src/server/mcp/__tests__/harnais.spec.ts",
  // Lot S1 formateurs (ADR 0066) — la console coaching (dés)active un compte
  // formateur. `Trainer.actif` n'a désormais qu'UN écrivain, sous garde
  // (`formateurs-independants/activation.ts`) : cette action l'appelle au lieu
  // d'écrire la colonne en direct. Nommée seule, pas le répertoire.
  "src/server/actions/coaching-admin/formateurs.actions.ts",
  // Réseau d'apporteurs (2026-10-05) — l'autofacture de l'apporteur RÉUTILISE le gabarit PDF,
  //    l'identité de l'organisme et la construction de pièce d'autofacturation des formateurs
  //    (même pièce, vendeur et acheteur inversés) plutôt que d'en écrire une seconde. Nommés un par un.
  "src/features/apporteurs-reseau/autofacture-donnees.ts",
  "src/features/apporteurs-reseau/commissions.ts",
  // Primes payées sur la facture de la personne (2026-12-27, PR #5213) — la console affiche l'identité à
  //    écrire sur cette facture, lue à la source UNIQUE (`getOrganismeIdentite`, lecture seule), comme
  //    l'autofacture ci-dessus. Rien d'autre n'en est importé. Nommé seul.
  "src/components/admin/apporteurs/commissions/BlocFacturesRecues.tsx",
  // E-mail « prime validée » (éteint) : la même identité à écrire sur la facture de la personne, même source
  //    (`getOrganismeIdentite`, lecture seule). Rien d'autre n'en est importé. Nommé seul.
  "src/features/apporteurs-reseau/prime-validee-annonce.ts",
  // Encaissement rejeté (3-G3, PR #5184) — avant un versement, les encaissements de la facture client sont
  //    relus avec les règles du domaine (`dateDeSolde`, `ttcCents`, modules PURS), pour ne pas en écrire de
  //    secondes. Rien n'y est écrit. Nommé seul.
  "src/features/apporteurs-reseau/facturation.ts",
  // Primes d'apporteurs : « vente encaissée ? » relit le même dû TTC (`ttcCents`) que la facturation
  // des commissions, sans le recopier.
  "src/features/apporteurs-reseau/encaissement-des-primes.ts",
  // Signalements de présentation (2026-12-26, PR #5179) — un devis signé dont la facture non payée a été
  //    annulée par avoir est de nouveau « à facturer » : même règle que la console des devis
  //    (`factureEteinteSansPaiement`, lecture seule), pour ne pas en écrire une seconde. Rien d'autre
  //    n'en est importé. Nommé seul.
  "src/features/apporteurs-reseau/signalements-presentation.ts",
  // Entreprises déjà connues (2026-12-27, PR #5220) — un solde annulé par avoir reste à facturer : même
  //    règle que les signalements (`factureEteinteSansPaiement`, lecture seule). Nommé seul.
  "src/features/apporteurs-reseau/etablissement-presentation.ts",
  // Carte « Présenter un contact » (2026-12-27, PR #5297) — couleurs et polices de la marque lues à la
  //    source UNIQUE (`brand-tokens`, lecture seule), pour ne pas les recopier. Nommé seul.
  "src/features/apporteurs-reseau/supports/rendu/carte-presentation.tsx",
  // Réseau d'apporteurs (2026-12-04, PR #2961) — un e-mail d'argent qui ne part pas lève une alerte
  //    dans la console (`creerOuDedup`, import PARESSEUX) EN PLUS de l'e-mail interne : la panne de la
  //    file d'e-mails est précisément le cas où l'alerte par e-mail ne partirait pas. Voie unique du
  //    domaine, rien d'autre n'en est importé. Nommé seul.
  "src/features/apporteurs-reseau/envoi-argent.ts",
  // E-mail « après notre échange » (2026-12-08) — le clic du candidat sur le bouton « recevoir mon contrat »
  //    lève UNE alerte dans la console (`creerOuDedup`, import PARESSEUX) EN PLUS de l'e-mail interne : même
  //    motif que `envoi-argent.ts`, la panne de la file d'e-mails est le cas où seule l'alerte console tient.
  //    Voie unique du domaine, rien d'autre n'en est importé. Nommé seul.
  "src/features/commercial-application/demande-contrat.ts",
  // Producteur partners-sync des événements de devis, INT-T46-A (arbitrage de la coordination
  //    du 07/10) : il émet `devis.emis` et `devis.signe` vers Partners, et lit le prix public UNITAIRE
  //    d'une ligne par `resolveOffrePriceEur`, la source qui pré-remplit le PU HT du devis, et rien d'autre.
  "src/server/partners-sync/producteurs/devis.ts",
  // Passerelle « Recrutée → fiche formateur » (L10, paquet 4a des candidatures unifiées) : la fiche
  //    candidature crée la fiche formateur par `createTrainerAction`, l'action EXISTANTE, plutôt que
  //    d'écrire une seconde création de `Trainer` hors du domaine. Elle n'importe que cette action.
  "src/features/admin-job-applications/fiche-formateur-actions.ts",
  // Interrupteurs formateurs (lot S0-ter) : l'éditeur générique de réglages REFUSE les clés
  //    `formateurs.*`. Il n'importe que `estCleProtegee`, pour que le préfixe protégé ne soit
  //    écrit qu'une fois — une recopie divergerait et rouvrirait le contournement.
  "src/features/admin-settings/actions.ts",
  // Entrée des formateurs freelance (lot L0g, ADR 0066) : la nature de l'offre ne se lit que
  //    derrière l'interrupteur `formateurs.nature_offre`. Ces surfaces n'importent que
  //    `lireEtatsEntree` (lecture qui ne lève jamais) ; une seconde lecture des clés
  //    `formateurs.*` hors du module des interrupteurs est interdite (garde X3, règle 5).
  "src/app/[locale]/(admin)/[adminPrefix]/offres-emploi/[id]/page.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/offres-emploi/new/page.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/offres-emploi/page.tsx",
  "src/features/admin-job-offers/actions.ts",
  "src/server/careers/reponse-poste-pourvu.ts",
  // Formulaire du formateur indépendant (lot L0c-1) : mêmes règles, interrupteur
  //    `formateurs.formulaire_freelance` (pages publiques de l'offre et de candidature,
  //    action de dépôt) ; elles ne lisent que `lireEtatsEntree` et `lireEtatsFormateurs`.
  "src/app/[locale]/carrieres/[slug]/page.tsx",
  "src/app/[locale]/carrieres/[slug]/postuler/page.tsx",
  "src/features/job-application/actions.ts",
  // Groupe de menu « Formateurs freelance » (lot L0h) : interrupteur `formateurs.menu_freelance`,
  //    lu par la liste des candidatures (vue filtrée ; le gabarit de la console est déjà en zone).
  "src/app/[locale]/(admin)/[adminPrefix]/contacts/candidatures/page.tsx",
  "src/app/api/admin/candidatures/export/route.ts",
  // Modèles « formateur » du composeur (lot L0c-2) : `formateurs.modeles_composeur`, lu par
  //    la fiche de candidature (proposés) et l'action de réponse (revérifiés).
  "src/app/[locale]/(admin)/[adminPrefix]/contacts/candidatures/[id]/page.tsx",
  // Lot 5 (V1-A-4) — la tuile « Invitées, à décider » du suivi des candidatures : une lecture
  //    seule (`listerInvitationsADecider`) des faits de l'invitation formateur.
  "src/app/[locale]/(admin)/[adminPrefix]/contacts/candidatures/pilotage/page.tsx",
  "src/features/admin-job-applications/reply-actions.ts",
  // « Ajouter un candidat formateur » (lot L0c-3) : `formateurs.ajout_console`, et l'invitation F1
  //    par le module d'envoi des formateurs (`envois.ts`), jamais par une copie.
  "src/features/admin-job-applications/candidat-formateur-actions.ts",
  // Suivi de l'échange formateur (lots F-CAL-2 et U7-f) : `formateurs.suivi_echange`, lu par
  //    `lireEtatsEntree` (ne lève jamais) ; F3, F4 et l'issue partent par le module d'envoi
  //    des formateurs (`envois.ts`), jamais par une copie.
  "src/app/[locale]/(admin)/[adminPrefix]/contacts/appels/[id]/page.tsx",
  "src/features/admin-rendezvous/issue-formateur-actions.ts",
  "src/features/admin-rendezvous/issue-formateur-envoi.ts",
  "src/server/calendly/enrich.ts",
  "src/server/calendly/rappels-echange-formateur.ts",
  // Invitation à l'échange et réponses des formateurs (lots L-INV et CAMP-4) : le geste
  //    « J'ai répondu ailleurs » et le rattrapage F55 (envoi par le module d'invitation des
  //    formateurs, jamais par une copie) ; le relevé des candidatures appelle le rapprochement
  //    des réponses formateurs (import paresseux, interrupteur `formateurs.reponses_formateurs`).
  "src/features/admin-job-applications/invitation-formateur-actions.ts",
  "src/features/admin-job-applications/reponses-entrantes-candidature.ts",
  // Banc @formateurs — vérification n° 1 (équipe A) : le banc VÉRIFIE le domaine, il ne le
  //    réimplémente pas. L'allumage lit les règles de préalables et les empreintes de textes
  //    (`allumage.ts`) ; l'exécuteur appelle les actions et passages réels (`etapes-catalogue.ts`) ;
  //    trois specs lisent une règle PURE (motifs orange, version du gabarit, règle de mission).
  "tests/e2e/fixtures/formateurs/allumage.ts",
  "tests/e2e/fixtures/formateurs/serveur/etapes-catalogue.ts",
  "tests/e2e/formateurs/e09-registre-orange-et-muet.spec.ts",
  "tests/e2e/formateurs/e10-code-signature-et-contrat.spec.ts",
  "tests/e2e/formateurs/e12-nda-en-cours.spec.ts",
  // ── Surfaces PUBLIQUES : affichage de la certification et de l'identité
  //    légale. Obligation réglementaire (RNQ critère 1 — information du public).
  "src/app/[locale]/a-propos/page.tsx",
  "src/app/[locale]/apporteur-affaires-independant-formation-ia-entreprise/page.tsx",
  "src/app/[locale]/avis/page.tsx",
  "src/app/[locale]/certification-qualiopi/page.tsx",
  "src/app/[locale]/equipe/[slug]/page.tsx",
  "src/app/[locale]/memo-isere/page.tsx",
  "src/app/[locale]/secteurs/[secteur]/[activite]/page.tsx",
  "src/app/api/zeptomail/webhook/route.ts",
  "src/app/sitemap-images-services.xml/route.ts",
  "src/app/sitemap.ts",
  "src/components/formations/FormationDetailPage.tsx",
  // Encadré « Nos résultats sur cette formation » (RNQ indicateur 2, décision
  // du dirigeant du 01/10/2026) : surface PUBLIQUE qui affiche des agrégats
  // calculés par le domaine qualiopi (`resultats-publics`). Le composant et son
  // test lisent ces types et libellés ; aucun nom, client ni verbatim.
  "src/components/formations/ResultatsFormation.tsx",
  "src/components/formations/ResultatsFormation.spec.tsx",
  "src/components/nav/Footer.tsx",
  // Pied v2027 (refonte, derrière l'interrupteur) : même consommation que l'ancien pied, les constantes de la
  // déclaration d'activité (numéro et phrase obligatoire, art. L.6352-12). Aucun autre usage du domaine.
  "src/components/nav/v2027/FooterV2027.tsx",
  "src/components/recrutement/PartenaireLandingPage.tsx",
  // Landing du tunnel Facebook apporteurs (2026-09-03). MÊME MOTIF que la
  // ligne au-dessus : la bande de confiance affirme « certifié Qualiopi » et
  // « finançable OPCO », et ces deux littéraux sont gatés dans le fichier
  // même, à côté de l'appel au drapeau. Les y écrire sans lire le drapeau
  // serait illégal avant l'obtention du certificat.
  "src/components/recrutement/FacebookLandingPage.tsx",
  // Pages de recrutement des apporteurs (JUR-T03, 2026-09-29) : les mots-clés
  // « OPCO » et « financement formation » ne sont émis que si la certification
  // est obtenue (REQ-JUR-024). La page lit le drapeau et le passe au module de
  // contenu, qui n'en lit aucun.
  "src/app/[locale]/devenir-commercial-ia/candidature/page.tsx",
  "src/app/[locale]/devenir-commercial-ia/page.tsx",
  "src/server/content-gen/generators/blog-article.ts",
  // ── Boîte de réception (2026-08-27) : annote chaque demande entrante du
  //    client CRM au même e-mail, pour qu'on ne convertisse pas deux fois la
  //    même personne. Cette annotation était la seule valeur propre de l'écran
  //    « Entrées récentes », quatrième porte pour un seul geste, désormais
  //    fermée en 308 (UNE-SEULE-PORTE.md).
  //
  //    ⚠️ La surface consomme VRAIMENT le domaine, elle ne le duplique pas :
  //    `clientsParEmail()` est importée, jamais recopiée. Deux règles doivent
  //    rester communes aux deux appelants — comparaison insensible à la casse,
  //    et « le premier client créé gagne » sur un e-mail en double. Recopiées,
  //    elles auraient fini par désigner deux clients différents pour la même
  //    demande, sur deux écrans qui la montrent tous les deux.
  "src/app/[locale]/(admin)/[adminPrefix]/contacts/page.tsx",
  // ── Planning & pilotage admin : lisent formateurs, financements, lieux,
  //    prévisionnel. Surfaces métier assumées, comme `coaching/` au-dessus.
  "src/app/[locale]/(admin)/[adminPrefix]/planning/[type]/[id]/page.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/planning/ics/route.ts",
  "src/app/[locale]/(admin)/[adminPrefix]/planning/page.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/planning/previsionnel/page.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/planning/timeline/page.tsx",
  "src/features/admin-planning/charge-queries.ts",
  "src/features/admin-planning/detail.ts",
  "src/features/admin-planning/hub-queries.ts",
  "src/features/admin-planning/pipeline.ts",
  "src/features/admin-planning/queries.ts",
  "src/server/admin/dossiers-pipeline.ts",
  "src/server/admin/pilotage-dashboard.ts",
  "src/server/admin/qualiopi-nav-counts.ts",
  // V6-27 (#2246) : la spec du compteur vérifie que le délai demandé par le
  //   client masque bien la relance (fonction du domaine devis importée).
  "src/server/admin/qualiopi-nav-counts.spec.ts",
  // ── QNC L02 (mode essai) — deux sorties EXTERNES qui doivent reconnaître une
  //    pièce d'essai pour ne pas la laisser partir. Elles importent le prédicat
  //    UNIQUE (`essai/perimetre`) et le journal des sorties bloquées
  //    (`essai/sorties`), jamais une copie : une règle recopiée diverge. Nommées
  //    fichier par fichier, pas leur répertoire.
  //    · Axion Partners : aucun fait d'une facture, d'un avoir ou d'un paiement
  //      d'essai n'entre dans la file ;
  "src/server/partners-sync/producteurs/facturation.ts",
  //    · commissions d'apporteur : une facture d'essai ne fonde aucune commission.
  "src/features/apporteurs-reseau/passage-quotidien.ts",
  "src/features/apporteurs-reseau/presentations-mesure.ts",
  //    · prime du mois comprise (lots 4a/4b) : les ventes du mois qui attendent leur commission sont lues
  //      sur les factures, sans celles d'essai (`FACTURE_HORS_ESSAI`, lecture seule). Accord du propriétaire, 02/01/2027.
  "src/features/apporteurs-reseau/challenge-prime-comprise.ts",
  // ── Espace formateur & portail stagiaire : consommateurs assumés du domaine,
  //    au même titre que `[locale]/portail/` déjà autorisé plus haut.
  "src/app/[locale]/espace-formateur/page.tsx",
  // Cycle de vie du formateur (2026-09-03) : le formateur accepte ou refuse
  // une mission depuis son espace — le composant appelle l'action Qualiopi
  // qui enregistre la réponse. Même statut que `EmargementForm` : un seul
  // geste, aucune donnée de stagiaire.
  "src/components/espace-formateur/MissionReponseForm.tsx",
  "src/app/[locale]/espace-formateur/mission/[token]/page.tsx",
  "src/app/api/formateur/lettre-mission/[id]/route.ts",
  // « Ma rémunération » dans l'espace du formateur (2026-09-12). C'est la
  // réponse à une question qu'il pose forcément — « où est ma facture ? » —
  // et à laquelle rien ne répondait : une autofacture établie EN SON NOM ne
  // vivait que dans un e-mail, qui se perd.
  //
  // 🔑 La page ne consomme qu'UNE lecture, `listRelevesDuFormateur`, bornée au
  // `trainerId` de la session. Elle n'appelle aucune action, n'écrit rien, et ne
  // voit aucune donnée de stagiaire ni d'un autre formateur.
  //
  // ⚠️ La déplacer « en zone dédiée » reviendrait à loger une page de l'espace
  // formateur hors de l'espace formateur : la garde serait verte et
  // l'architecture fausse.
  "src/app/[locale]/espace-formateur/remuneration/page.tsx",
  // Son test : il lit le libellé C-1 du domaine pour prouver que la page l'affiche tel quel.
  "src/app/[locale]/espace-formateur/remuneration/__tests__/changement-iban-motif.spec.tsx",
  // Lot D2 (M10, 2026-10-12) : « Signaler un désaccord » sur une facture de
  // MISSION, formulaire de la page ci-dessus. L'action n'importe que
  // `signalerDesaccord`, qui revérifie côté serveur que le relevé appartient au
  // formateur de la SESSION (le cookie, jamais le formulaire).
  "src/server/actions/formateur/desaccord.actions.ts",
  // Lot G2 (2026-10-12) : le bilan de fin de formation, formulaires de la page de
  // la session. L'action n'importe que le service du bilan, qui revérifie côté
  // serveur que le formateur a animé la session et que le stagiaire en fait partie.
  "src/server/actions/formateur/bilan-fin-formation.actions.ts",
  // Lot L08 (2026-10-17) : la saisie de l'évaluation finale par le formateur, dans son
  // espace. L'action n'importe que le service de saisie, qui revérifie côté serveur
  // l'interrupteur, l'appartenance à la session, l'inscription et le verrou du dossier
  // (le cookie, jamais le formulaire). Le composant serveur affiche la vue que ce service
  // rend, et le fichier de messages n'importe que son TYPE d'issue.
  "src/server/actions/formateur/evaluation-finale.actions.ts",
  "src/components/espace-formateur/EvaluationFinaleFormateur.tsx",
  "src/server/formateur/evaluation-finale-messages.ts",
  // Lot L08 : questionnaire à chaud / à froid v2 du portail stagiaire. Le composant client
  // n'importe que le CONTENU pur et versionné des questions (aucune dépendance serveur) :
  // il ne pose aucune question que le contenu enregistré ne déclare.
  "src/components/portail/SatisfactionV2PortailForm.tsx",
  // Lots L11b-ux et L11h (2026-10-11) : la proposition chiffrée en six
  // lignes, composant serveur de la page d'une mission (rendue par l'accueil).
  // La coquille ne lit que l'interrupteur `formateurs.choix_cartes` et le
  // statut du formateur connecté, pour nommer le menu (« Mes missions »,
  // « Mes honoraires »). `VueMission` : la page d'une mission (lecture bornée
  // au `trainerId` de la session, `where: { id, trainerId }` ; deux actions qui
  // revérifient l'appartenance).
  "src/components/espace-formateur/VueMission.tsx",
  "src/app/[locale]/espace-formateur/_coquille.tsx",
  "src/components/espace-formateur/PropositionSixLignes.tsx",
  // Le test de l'écran de contresignature : il lit les DEUX mentions du domaine
  //    (stagiaire, formateur) pour prouver que l'écran montre celle du formateur, sans
  //    recopier un texte réglementaire dans le test.
  "src/components/espace-formateur/__tests__/emargement-groupe-texte-du-formateur.spec.tsx",
  // Lot E (M13, M12, M14) — « Mon dossier » de l'espace formateur : l'état des pièces
  //    suivies (règles L13), le dépôt par `deposerPieceFormateur` (antivirus, chiffrement)
  //    et la DEMANDE de changement de compte ou d'adresse, tous bornés au `trainerId` de la
  //    SESSION ; les issues passent par un code fermé (`messages.ts`, et son test).
  //    `acces-apres-fin.ts` ne lit que l'interrupteur `formateurs.fin_collaboration` : la
  //    même règle d'accès en lecture seule aux trois portes (lien, connexion, session).
  "src/app/[locale]/espace-formateur/dossier/page.tsx",
  "src/app/[locale]/espace-formateur/dossier/actions.ts",
  "src/app/[locale]/espace-formateur/dossier/messages.ts",
  "src/app/[locale]/espace-formateur/dossier/__tests__/messages.spec.ts",
  // Le test de l'action de changement d'IBAN : il lit les messages du circuit pour
  //    prouver que la fiche visée est celle de la SESSION (IDOR), jamais celle du formulaire.
  "src/app/[locale]/espace-formateur/dossier/__tests__/changement-iban-action.spec.ts",
  "src/server/formateur/acces-apres-fin.ts",
  // Espace ressources (REFONTE-523) : il est ouvert par le lien du formateur ; sa session
  //    doit tomber quand l'adresse du formateur change ou qu'il se déconnecte, donc il lit la
  //    même empreinte de session que l'espace formateur (`empreinteSessionFormateur`).
  //    Lecture seule d'une fonction pure, et ses deux tests.
  "src/app/[locale]/espace-ressources/connexion/[token]/route.ts",
  "src/server/ressources/guard.ts",
  "src/server/ressources/__tests__/annuaire-suit-l-adresse.spec.ts",
  "tests/unit/ressources/lien-ouvert-par-la-messagerie.spec.ts",
  // La route qui sert le PDF de cette page. Elle n'importe du domaine que
  // `nomFichierDocument` — la façon de NOMMER le fichier remis, qui doit être la
  // même partout : un même document téléchargé depuis la console et depuis
  // l'espace formateur ne peut pas arriver sous deux noms différents.
  //
  // 🔑 La garde d'accès y est une PROPRIÉTÉ, pas un rôle : le document doit
  // appartenir au formateur connecté, et son type figurer dans une liste fermée
  // (`TYPES_CONSULTABLES`). Un type hors liste répond 404, jamais 403 — un
  // formateur n'a pas à apprendre qu'un identifiant existe.
  "src/app/api/espace-formateur/documents/[id]/route.ts",
  // Contrat de travail du formateur SALARIÉ (2026-09-12). JUMELLE EXACTE de la
  // route ci-dessus, et pour la même raison : le salarié doit pouvoir LIRE la
  // pièce avant de signer la mention qui affirme qu'il l'a lue, puis recevoir
  // l'exemplaire signé. Le domaine qualiopi est ce qui produit et scelle cette
  // pièce ; aucune autre couche ne sait la rendre.
  //
  // 🔑 L'élargissement est le plus étroit possible : une seule route, un seul
  // type de pièce (`contrat_travail`, vérifié avant tout le reste), et la
  // titularité contrôlée sur l'ancre `trainerId` — la MÊME règle que l'action de
  // signature. Elle ne donne accès à rien d'autre du domaine.
  //
  // ⚠️ Sur un contrat de travail, la remise d'un exemplaire n'est pas une
  // commodité d'écran : c'est une obligation de l'employeur, et un CDD non
  // transmis dans les deux jours de l'embauche est requalifiable (L.1242-13).
  // Déplacer ce code « dans une zone dédiée » reviendrait à loger une route de
  // l'espace formateur ailleurs que dans l'espace formateur — la garde serait
  // verte et l'architecture fausse.
  "src/app/api/formateur/contrat-travail/[id]/route.ts",
  "src/components/portail/DemanderAccesForm.tsx",
  // 🔴 2026-08-24, cahier D3-3 — la phrase d'attestation que le stagiaire COCHE
  // était codée en dur dans ce composant, hors de `qualiopi/emargement/mentions`.
  // Elle échappait donc à la règle de versionnement que ce module impose : on
  // pouvait la réécrire sans incrémenter `mentionVersion`, et les empreintes
  // déjà scellées auraient pointé vers un texte qui n'existe plus.
  //
  // Le composant consomme donc désormais la SSOT des mentions. C'est un
  // élargissement ASSUMÉ, et le plus étroit possible : un seul libellé, depuis
  // un module de logique pure (aucun import Prisma, aucune horloge). Son jumeau
  // de l'espace formateur fait de même et vit déjà en zone autorisée
  // (`components/espace-formateur/Emargement*`).
  "src/components/portail/EmargementForm.tsx",
  "src/components/portail/EnqueteEntrepriseForm.tsx",
  "src/server/formateur/echeances-formateur.ts",
  "src/server/formateur/etapes-formateur.ts",
  // Liste des participants de l'espace formateur (2026-09-15, dette D4 de la
  // relecture #1095) : le drapeau « besoin d'adaptation déclaré » se lit au
  // prédicat PARTAGÉ de l'indicateur 10, importé et jamais recopié. Module pur,
  // un seul booléen rendu — c'est ce fichier qui porte la politique de champs.
  "src/server/formateur/collectif-queries.ts",
  // ── Dossier société (2026-08-26) : l'onglet « Société & conformité » affiche
  //    l'identité de l'organisme de formation — numéro de déclaration
  //    d'activité, numéro de certificat Qualiopi, adresse d'exercice, référent
  //    handicap. Ce sont des pièces que RÉCLAME un service achats de grand
  //    compte (checklist Délifrance, point 19), et elles n'existent qu'ici.
  //
  //    L'élargissement est le plus étroit possible : UNE page, en LECTURE
  //    SEULE, qui appelle `getOrganismeIdentite()` et rien d'autre du domaine.
  //    Elle ne lit ni session, ni stagiaire, ni indicateur, et n'écrit rien.
  //
  //    ⚠️ L'alternative — recopier ces lectures hors du domaine — aurait créé
  //    une seconde vérité sur le numéro de déclaration d'activité, que onze
  //    gabarits de documents lisent déjà depuis cette source. C'est exactement
  //    le motif que ce dépôt a payé quatre fois : un prédicat recopié diverge.
  "src/app/[locale]/(admin)/[adminPrefix]/societe/identite/page.tsx",
  // ── Fiche message (boîte de réception) : appelle `findClientByEmail()` et
  //    rien d'autre du domaine, pour proposer « Créer le devis » quand le
  //    client existe déjà (audit réservation 2026-08-26, P1-09) — le même
  //    appariement e-mail que qualiopi/entrees. L'alternative — recopier la
  //    requête hors domaine — aurait créé une seconde vérité sur « ce client
  //    existe-t-il ? », le motif payé quatre fois dans ce dépôt.
  "src/app/[locale]/(admin)/[adminPrefix]/submissions/_v2/SubmissionDetailContent.tsx",
  // ── E-mails : le pied de page porte les mentions légales, qui sont la SSOT
  //    du domaine (`qualiopi/legal`). (contract/invoice retirés avec le système
  //    Booking, 2026-08-26.)
  //
  //    2026-08-31 — l'import du domaine a ÉTÉ DÉPLACÉ, pas ajouté : les mentions
  //    vivaient dans `_layout.tsx` et sont descendues dans `legal-footer.ts`,
  //    module PUR dédié à l'identité légale du pied de page. Le layout garde son
  //    entrée parce qu'il lit toujours le drapeau de certification
  //    (`qualiopi/config/flag`) pour décider s'il affiche le lockup.
  //
  //    Ce que le pied de page emprunte au domaine est exactement DEUX
  //    constantes : `NDA_NUMERO` et `MENTION_NON_AGREMENT`. Elles ne sont pas
  //    décoratives — l'art. L.6352-12 C. trav. interdit de faire état de
  //    l'enregistrement sans préciser qu'il ne vaut pas agrément de l'État, et
  //    les e-mails d'Axion-IA portent des devis, des convocations et des
  //    relances : ce sont des documents commerciaux d'un organisme de
  //    formation. Les recopier hors du domaine créerait la seconde vérité que
  //    ce contrôle existe pour empêcher.
  "src/lib/email/legal-footer.ts",
  // ── Plan de production éditorial en PDF : n'emprunte au domaine que la
  //    PLOMBERIE du rendu — jetons de marque, polices, nettoyage d'espaces,
  //    extraction du texte pour les tests. Aucune lecture métier Qualiopi :
  //    ni session, ni stagiaire, ni indicateur. Ces utilitaires sont logés
  //    dans le domaine sans lui appartenir, comme `revues/sans-commentaires`
  //    plus bas.
  //
  //    ⚠️ Même arbitrage que là-bas : au troisième emprunteur de la plomberie
  //    PDF, la DÉPLACER vers une zone neutre plutôt que d'allonger cette
  //    liste. Trois exceptions pour une même plomberie ne sont plus des
  //    exceptions — c'est un module mal rangé.
  "src/server/editorial/plan-production-pdf.spec.tsx",
  "src/server/editorial/plan-production-pdf.tsx",
  // ── Registre RGPD en PDF (console Conformité RGPD, 2026-10-10) : même
  //    plomberie seulement — jetons, polices, nettoyage d'espaces. DEUXIÈME
  //    emprunteur : le prochain déplace la plomberie vers une zone neutre.
  "src/features/conformite-rgpd/registre-pdf.tsx",
  // ── Droits RGPD des formateurs indépendants (lot L16a, ADR 0066) : l'export
  //    art. 15 et l'effacement art. 17 lisent l'interrupteur
  //    `formateurs.dossier_en_ligne` par `interrupteurs.ts`, SEUL lecteur des
  //    clés du chantier (ADR 0066 (f)) — le recopier ici serait la faute que
  //    la garde X3 interdit. Lecture d'un réglage, aucune session ni indicateur.
  "src/lib/rgpd-formateur-independant.ts",
  // ── Workers & santé : rétention de preuve d'envoi, alertes.
  "src/server/email/health.ts",
  // ── Liste de suppression (audit e-mails 2026-09-02) : un envoi retenu
  //    (adresse à rebond dur, désabonnement) lève une alerte console via
  //    `alertes-service`, comme la santé ci-dessus — import DYNAMIQUE au point
  //    d'usage, pour ne pas charger le domaine (et next-auth derrière lui) dans
  //    tout ce qui enfile un e-mail. Même plomberie d'alerte que `health.ts` ;
  //    au troisième emprunteur, sortir `creerOuDedup` vers une zone neutre.
  "src/server/email/suppression.ts",
  // ── Demande d'effacement → mise à l'écart (décision de Williams du 11/11/2026) :
  //    l'alerte « à traiter à la main » est une alerte de la cloche, créée par
  //    `creerOuDedup` (code `rgpd_effacement_a_traiter`, au catalogue). Import
  //    DYNAMIQUE au point d'usage, comme `suppression.ts`. Aucun autre usage du domaine.
  "src/server/rgpd/ecarter-au-lieu-d-effacer.ts",
  // ── Relecture au départ (chantier formateurs indépendants, CAMP-1) : le
  //    worker relit, juste avant d'envoyer un e-mail formateur, les
  //    interrupteurs du chantier (`formateurs-independants/interrupteurs*.ts`,
  //    seuls lecteurs autorisés des clés `formateurs.*`, ADR 0066 (f)). Deux
  //    imports de LECTURE pure, sans écriture ni Next.
  "src/server/email/relecture-au-depart.ts",
  // Copie de convocation groupée (#4916, 24/12/2026), relue au départ : « inscription active », payeur et lieu
  // sont les règles du domaine ; les recopier ici laisserait partir une copie périmée. Nommé seul.
  "src/server/email/relecture-copie-convocation.ts",
  // ── Moteur commun des campagnes de relance (CAMP-3, 08 §12.3) : le passage
  //    lit les interrupteurs du chantier formateurs (seuls lecteurs autorisés des
  //    clés `formateurs.*`) et envoie par l'adaptateur des formateurs. Le registre
  //    déclare ses campagnes avec ces mêmes clés. La spec double ces modules.
  "src/server/relances/passer-campagnes.ts",
  "src/server/relances/registre-campagnes.ts",
  "src/server/relances/__tests__/passer-campagnes.spec.ts",
  //    Vérification n° 2 (V2-P-2) : la lecture des réponses des formateurs, sortie
  //    de `passer-campagnes.ts` pour être partagée avec la relecture au départ. Même
  //    import paresseux qu'avant (`etats-entree.ts`, lecture pure de l'interrupteur
  //    `formateurs.reponses_formateurs`).
  "src/server/relances/reponses-formateurs.ts",
  // ── Enregistreur des visios (chantier visio, PR 5 ; anti-doublon A3 de
  //    l'audit du 29/09) : les pannes techniques du circuit (témoin de clé,
  //    jeton qui expire, extension silencieuse) sont des alertes `visio.*` du
  //    catalogue, créées par `creerOuDedup` — l'audit INTERDIT une table ou un
  //    service d'alerte parallèle. Import de TYPE + import DYNAMIQUE au point
  //    d'usage, comme `suppression.ts`. ⚠️ C'est un emprunteur de plus de la
  //    même plomberie : le déplacement de `creerOuDedup` vers une zone neutre,
  //    annoncé ci-dessus, est désormais dû (hors de cette PR, signalé dans #1224).
  "src/server/visio/balayage-enregistreur.ts",
  // Sa garde : vérifie que chaque code `visio.*` levé est au catalogue.
  "tests/unit/ci/la-table-alertes-visio-reste-vide.spec.ts",
  // ── Circuit du compte rendu (chantier visio, PR 6). Deux arêtes, nommées :
  //    · `circuit.ts` crée ses alertes techniques (`visio.*`, au catalogue) par
  //      `creerOuDedup`, import DYNAMIQUE au point d'usage — même emprunt que
  //      l'enregistreur ci-dessus (l'audit A3 interdit un service parallèle) ;
  //    · `catalogue-ia.ts` lit les offres du site (`listOffres`) et le
  //      résolveur de prix (`resolveOffrePriceEur`) pour montrer le catalogue
  //      SANS prix à l'IA et chiffrer l'ébauche par le code (C4) : recopier le
  //      résolveur ferait diverger le prix d'un devis et celui d'une ébauche.
  "src/server/visio/circuit.ts",
  "src/server/visio/catalogue-ia.ts",
  // ── Sessions de l'enregistreur (2e vérification, N3) : une fenêtre hors
  //    accord arrivée après la transcription lève `visio.fenetre_tardive` par
  //    `creerOuDedup`, import DYNAMIQUE au point d'usage — même emprunt que
  //    `circuit.ts` et l'enregistreur ci-dessus, jamais un service parallèle.
  "src/server/visio/sessions.ts",
  // Sa garde : chaque code `visio.*` du circuit est au catalogue.
  "src/server/visio/__tests__/les-codes-d-alerte-du-circuit-sont-au-catalogue.spec.ts",
  // Ses gardes : le catalogue lit LA règle de tarif du site (`deriveTarifType`,
  // `resolveOffreEffectifFr`), et une alerte du circuit a un lien (`lienCible`).
  "src/server/visio/__tests__/le-catalogue-du-circuit-lit-les-regles-du-site.spec.ts",
  "src/server/visio/__tests__/une-alerte-du-circuit-mene-au-compte-rendu.spec.ts",
  // ── Worker d'import mensuel de la table SIRO (IDCC → OPCO), INT-T60-A :
  //    consommateur légitime du domaine (il remplit `idcc_opco`), arbitrage de
  //    la coordination Partners (issue 656, commentaire 5983099169).
  "src/server/queue/workers/opco-siro-import-worker.ts",
  "src/server/queue/workers/__tests__/opco-siro-import-worker.spec.ts",
  // ── Recherche admin : partage le garde d'habilitation `actions/qualiopi/_guards`.
  "src/server/actions/admin-recherche.ts",
  // ── Journal des e-mails (lot 3, 2026-09-02) : « Renvoyer » un échec est un
  //    acte d'écriture admin, gardé par le même `requireAdminWrite` que la
  //    console Qualiopi. Même emprunt que la recherche admin ci-dessus.
  "src/features/admin-emails/actions.ts",
  // ── Tests des surfaces ci-dessus. Un test qui ne peut pas importer ce qu'il
  //    teste ne teste rien.
  "src/content/formations/catalog-v2-minutage.test.ts",
  "src/content/formations/modules/enrichissements.test.ts",
  "src/server/admin/dossiers-pipeline.spec.ts",
  "src/server/formateur/echeances-formateur.spec.ts",
  "src/server/formateur/etapes-formateur.spec.ts",
  "src/server/queue/workers/__tests__/envoi-non-parti-aucune-trace.spec.ts",
  // L16b-2 — la notice « Formateurs indépendants » dit vrai : le test lit les durées et
  // les seuils (conservation, lien du dossier, statistiques) dans le domaine, au lieu
  // de les recopier. Une notice ne se vérifie pas sans lire ce qu'elle décrit.
  "src/content/__tests__/la-notice-dit-vrai-sur-les-formateurs-independants.spec.ts",
  // Compare le pied de page des e-mails aux SSOT dont il dérive — dont
  // `MENTION_NON_AGREMENT` et `NDA_NUMERO`. C'est le test qui empêche la
  // recopie : il ne peut pas vérifier la dérivation sans lire la source.
  "src/lib/email/legal-footer.spec.ts",
  // ── Gardes CI qui empruntent `sansCommentaires` au domaine.
  //
  //    Ce n'est PAS une dependance metier : `revues/sans-commentaires` est un
  //    utilitaire de TEXTE (retirer les commentaires d'une source avant de la
  //    fouiller), qui se trouve loge dans le domaine sans lui appartenir. Un
  //    cliquet statique en a besoin pour la meme raison que les autres : sans
  //    lui, il trouve ses propres commentaires et rend un vert imaginaire --
  //    defaut deja paye ici.
  //
  //    L'alternative etait de recopier le predicat, comme le font deja une
  //    dizaine de specs qui le redefinissent localement. C'est precisement ce
  //    qu'il ne faut pas faire : un predicat recopie diverge toujours, et ce
  //    depot l'a paye quatre fois. On assume donc l'arete, ecrite ici.
  //
  //    ⚠️ Le jour ou un troisieme emprunteur apparait, DEPLACER l'utilitaire
  //    vers une zone neutre (`src/lib/`) plutot que d'allonger cette liste :
  //    trois exceptions pour un meme symbole ne sont plus des exceptions.
  // ── Garde du PowerPoint projeté. Elle DOIT importer `TOUS_SUPPORT_TYPES`
  //    depuis le domaine : c'est la valeur qu'elle surveille. Lire la liste
  //    par une regex sur le fichier source serait plus faible — un extracteur
  //    trop malin nous a déjà menti trois fois le 2026-08-25 (un `[a-z-]+`
  //    aveugle aux chiffres, un comptage sur une base périmée, un filtre qui
  //    écartait un prérequis). La constante vit dans `supports/types.ts`, un
  //    module PUR : l'import ne tire aucun runtime, seulement une donnée.
  "tests/unit/qualiopi/le-ppt-projete-nest-jamais-genere.spec.ts",
  "tests/unit/ci/origine-de-prod-jamais-en-repli.spec.ts",
  // ── Interrupteurs formateurs sur Postgres réel (S0-ter, 2026-10-10). Le test
  //    appelle la Server Action TELLE QUELLE contre la vraie base : c'est ce
  //    qui a manqué quand une clé texte partait dans `activity_logs.target_id`
  //    (uuid). Il vit sous `tests/integration/`, seul dossier que lit
  //    `vitest.integration.config.ts` — pas sous `tests/qualiopi/`.
  "tests/integration/formateurs-interrupteurs/allumer-couper.spec.ts",
  // ── Même calque pour les interrupteurs du socle de signature (S6a).
  "tests/integration/formateurs-interrupteurs/signature-allumer-couper.spec.ts",
  // ── Envoi simultané d'un devis sur Postgres réel (B1, 2026-11-17). Le test appelle
  //    `sendDevisAction` TELLE QUELLE (verrou consultatif + écriture gardée) : copier la logique
  //    dans un double ne prouverait rien. Il vit sous `tests/integration/`, seul dossier que lit
  //    `vitest.integration.config.ts`. Tout ce qui sort de la base est simulé.
  "tests/integration/devis/envoi-concurrent-un-seul-envoye.spec.ts",
  // ── Versions concurrentes d'un devis sur Postgres réel (verrou de ligne sur la version
  //    remplacée). Le test appelle `marquerDevisEnvoye`, `prolongerValiditeDevisAction` et
  //    `acceptDevisAction` TELLES QUELLES : le verrou est une propriété de la vraie base, un double
  //    ne prouverait rien. Même raison, même dossier que le test d'envoi simultané ci-dessus.
  "tests/integration/devis/versions-concurrentes.spec.ts",
  // ── Garde de version d'une SIGNATURE de devis (garde-signature-version). Le test appelle la VRAIE
  //    `signerDocument` et la VRAIE `marquerDevisEnvoye` contre un vrai Postgres : le verrou de ligne
  //    est une propriété de la vraie base, un double ne prouverait rien. Même raison, même dossier
  //    que `versions-concurrentes.spec.ts` ci-dessus.
  "tests/integration/devis/signature-version-remplacee.spec.ts",
  // ── Courses entre un geste d'administration et une signature (REFONTE-429) et recette de la
  //    signature (REFONTE-426) : VRAIES actions et VRAI service contre un vrai Postgres, car les
  //    verrous de ligne sont une propriété de la vraie base. Même raison que ci-dessus.
  "tests/integration/devis/signature-defauts.spec.ts",
  "tests/integration/signature-recette/bout-en-bout.spec.ts",
  // ── Annulations automatiques pendant une signature (REFONTE-446) : VRAIS services contre un vrai
  //    Postgres, même raison que ci-dessus.
  "tests/integration/devis/annulations-sous-verrou.spec.ts",
  // ── Commande signée entre la réception d'une demande d'appel et la déclaration (Postgres réel). Le test
  //    appelle la VRAIE `factureCommissionneeParApporteur` (garde de l'avoir) après le passage quotidien réel :
  //    c'est elle qui doit voir la commission à venir. Même dossier que les tests ci-dessus, même raison.
  "tests/integration/apporteurs/commande-reception-appel-postgres.spec.ts",
  // ── Banc @formateurs, scénarios d'ARGENT (vérification 1, équipe C,
  //    2026-10-14). L'exécuteur `tsx` du banc appelle le code serveur RÉEL du
  //    paiement des formateurs (passage par mission, autofacture, virements,
  //    relances, IBAN) avec l'instant en paramètre : une copie de cette logique
  //    dans le test ne prouverait rien. Il ne fait que jouer des étapes et rendre
  //    leur résultat ; les specs constatent en base.
  "tests/e2e/fixtures/formateurs/argent-executer.ts",
  // ── Vérification n° 2, équipe A (argent, 2026-10-15). Même raison que
  //    l'exécuteur d'argent : l'exécuteur `tsx` des specs `v2a*` appelle trois
  //    services réels qu'il n'expose pas (« payer quand même », état des
  //    virements de mission, moteur d'alertes) ; le spec Vitest éprouve la règle
  //    pure du cumul URSSAF sans la recopier.
  "tests/e2e/fixtures/formateurs/v2a-executer.ts",
  "tests/unit/formateurs/v2/seuil-urssaf-cumul.spec.ts",
  // ── Banc @formateurs, scénarios missions (vérification n° 1, équipe B). Les
  //    specs ne nomment le domaine qu'en CHAÎNES, passées au processus `tsx` du
  //    banc ; ce module d'aides, chargé DANS ce processus, est le seul à
  //    l'importer : il produit un contrat-cadre réel d'une version antérieure
  //    (mêmes briques que `preparerContratCadre`, qui n'émet que la dernière)
  //    et rend un e-mail en file. Nommé seul, pas le répertoire.
  "tests/e2e/fixtures/formateurs/missions-aides-serveur.ts",
  // ── Dossier client (chantier visio, PR 3, 2026-09-29). La fiche `Client` est
  //    une donnée du CRM Qualiopi : le dossier client s'y greffe sans colonne
  //    nouvelle (ADR 0053). Trois arêtes, nommées, et pas une de plus :
  //    · les actions du dossier appellent la PORTE UNIQUE de création
  //      (`crm/porte-client.ts`, décision B18) et la garde d'écriture de la
  //      console — une seconde porte hors du domaine serait exactement le
  //      doublon que B18 interdit ;
  //    · la création d'un projet numérote dans la série `AXI-PRJ`, posée par la
  //      PR 2 dans `numbering/formats.ts` (hors des pièces officielles) ;
  //    · le script de reprise des contacts écrit la personne par la fonction
  //      unique `crm/contact-facturation.ts`.
  //    Les pages et leurs tests vivent, eux, sous `qualiopi/clients/[id]/`.
  "src/features/dossier-client/actions.ts",
  "src/features/dossier-client/creer-projet.ts",
  "scripts/visio/reprendre-contacts.ts",
  // ── Dossier client, PR 4 (2026-09-29). Trois arêtes de plus, même nature :
  //    · « Créer la fiche prospect » et le client fictif du pilote passent par
  //      la PORTE UNIQUE `crm/porte-client.ts` (B18 : aucune seconde porte) ;
  //    · la proposition de rangement compare les noms par la normalisation
  //      unique `crm/normaliser-nom.ts` (la même que l'anti-doublon), sans
  //      jamais écrire une fiche.
  "src/features/dossier-client/creer-prospect.ts",
  "src/features/dossier-client/rattacher.ts",
  // ── Fiche prospect créée toute seule au rendez-vous Calendly (2026-10-24) : elle
  //    passe par la MÊME porte unique `crm/porte-client.ts` (refus SIREN/motif
  //    compris) et lit les fiches proches par ses fonctions ; sa spec appelle la
  //    vraie porte. Aucune seconde porte, aucune table nouvelle.
  "src/features/dossier-client/fiche-auto.ts",
  // ── Fiche prospect créée toute seule depuis une DEMANDE écrite (2026-11-04) : même porte unique
  //    `crm/porte-client.ts` que `fiche-auto.ts`, mêmes fonctions de lecture des fiches proches ; sa
  //    spec appelle la porte (simulée à l'écriture). Aucune seconde porte, aucune table nouvelle.
  "src/features/dossier-client/fiche-demande.ts",
  // ── Effacement art. 17 d'un message relié à une fiche prospect (2026-11-05) : l'action écrit, APRÈS
  //    le commit, l'alerte `visio.fiche_de_message_efface` par `creerOuDedup` (qui absorbe une alerte
  //    déjà ouverte) ; la fiche n'est pas touchée. Une seule arête vers le service d'alertes.
  "src/features/admin-submissions/actions.ts",
  "src/features/dossier-client/__tests__/la-fiche-prospect-se-cree-toute-seule-depuis-une-demande.spec.ts",
  // ── « Créer la fiche prospect » depuis un message (lot L1b, 13/12/2026) : le geste manuel passe par la
  //    MÊME porte unique que le balayage (`assurerFicheDemande` → `crm/porte-client.ts`, aucune seconde
  //    porte) et la MÊME garde d'écriture de la console que `actions.ts` (`_guards` : `requireAdminWrite`).
  //    Une seule arête vers le domaine, l'action et son test. Nommés seuls.
  "src/features/admin-submissions/fiche-prospect-action.ts",
  "src/features/dossier-client/__tests__/creer-la-fiche-prospect-depuis-un-message.spec.ts",
  // ── Fiche client, lot B9 (29/10/2026) : « Préparer une relance » d'un devis envoyé. Une seule arête,
  //    la même que `actions.ts` : la garde d'écriture de la console et la trace d'audit
  //    (`_guards` : `requireAdminWrite`, `logQualiopiActivity`). L'action ne fait que garer un brouillon
  //    « à valider » (`email/outbox-service`) ; elle n'envoie rien. Nommée seule.
  "src/features/dossier-client/fiche/actions-relance-devis.ts",
  "src/features/dossier-client/__tests__/la-fiche-prospect-se-cree-toute-seule-au-rendez-vous-calendly.spec.ts",
  // ── Demandes du Tour France IA (2026-10-27, PR-2a) : deux arêtes, nommées seules.
  //    · `fiche.ts` : porte unique des fiches (`crm/porte-client.ts`: recherche des fiches proches,
  //      création, ajout d'une personne) et `NOM_A_COMPLETER` (`crm/contact-facturation.ts`) — aucune
  //      seconde porte, aucune table nouvelle ; une demande publique n'y écrit jamais seule.
  //    · `villes.ts` : `normaliserVille` (`crm/normaliser-nom.ts`), fonction PURE, la même
  //      normalisation que l'anti-doublon des fiches.
  "src/features/tour-de-france/fiche.ts",
  "src/features/tour-de-france/villes.ts",
  // ── Fiche complétée depuis la réponse du dirigeant au questionnaire (2026-10-25) :
  //    champs VIDES seulement ; le SIREN n'est JAMAIS posé (proposé à Will, qui le pose
  //    d'un clic par la porte unique), la personne passe par `ajouterPersonneAFiche`.
  //    Aucune seconde porte, aucune table nouvelle.
  "src/features/questionnaire-preaudit/completer-fiche.ts",
  "scripts/visio/pilote.ts",
  // ── Alertes visio (PR 4, correction anti-doublon A3, 2026-09-29) : AUCUNE
  //    table ni service d'alerte parallèle. Les alertes du circuit visio
  //    (codes `visio.*`) passent par le service unique `AlerteSysteme` +
  //    `creerOuDedup` (`alertes/alertes-service.ts`) et son catalogue. Une
  //    arête pour le module, une pour son double en mémoire et le test qui
  //    vérifie le dédoublonnage.
  "src/server/visio/alertes.ts",
  "src/server/visio/__tests__/_alertes-en-memoire.ts",
  "src/server/visio/__tests__/une-panne-du-balayage-ne-part-qu-une-fois-et-repart-si-l-envoi-echoue.spec.ts",
  // ── Faits Client vers Axion Partners (INT-T03, REQ-INT-007) : la spec du
  //    producteur APPELLE les vrais écrivains de Client du domaine
  //    (`updateClientAction`, la porte de création) pour prouver qu'ils émettent
  //    dans LEUR transaction. Un double de l'écrivain ne prouverait rien : c'est
  //    l'écrivain réel que le cliquet confronte. Le code de production ne
  //    dépend pas du domaine ; seule sa preuve l'importe.
  "src/server/partners-sync/__tests__/producteurs-client.spec.ts",
  // ── Export DAS 2 commun (lot L12h formateurs) : la route lit SON interrupteur
  //    `formateurs.das2_commun` par la lecture unique `interrupteur-allume.ts`
  //    (aucun autre fichier n'interprète une clé `formateurs.*`). Elle ne lit
  //    rien d'autre du domaine : l'export vit dans `server/paiements-sortants`.
  "src/app/[locale]/(admin)/[adminPrefix]/paiements-sortants/das2/export/route.ts",
  // Lot B des formateurs indépendants (de l'entrée à l'activation) :
  //  · la tuile « à faire le point » mène un échange formateur à ses issues et le
  //    formulaire commun le refuse — ils lisent l'interrupteur `suivi_echange` ;
  "src/app/[locale]/(admin)/[adminPrefix]/rendez-vous/page.tsx",
  "src/features/admin-rendezvous/suivi-actions.ts",
  "src/features/admin-rendezvous/__tests__/lot-b-retenu-ouvre-le-dossier-et-envoie-f5.spec.ts",
  //  · la page de réservation de l'échange : préremplissage par le jeton signé de F1/F7,
  //    et annonce de nos e-mails seulement s'ils partent (interrupteurs, textes validés) ;
  "src/app/[locale]/appel/page.tsx",
  "src/app/[locale]/appel/reserver/page.tsx",
  "src/server/calendly/annonces-echange-formateur.ts",
  //  · la page neutre du dossier mène à « Retrouver mon espace » quand le dossier est ouvert.
  "src/app/formateur/dossier/[id]/[jeton]/not-found.tsx",
  // E-mails en sommeil déjà en file (L9b, 17/11/2026) — le worker d'e-mails lit la seule fonction
  // `gabaritEnSommeil` (et le message associé) pour ne jamais envoyer un e-mail en sommeil déjà en file ;
  // il n'importe que ce module du domaine, rien d'autre. Son test fait de même. Nommés seuls.
  "src/server/queue/workers/email-worker.ts",
  "src/server/queue/workers/__tests__/email-worker.sommeil.spec.ts",
  // ── Fiche personne, lot L6 (13/12/2026) : l'état commercial (« fiche client liée », « à trancher »,
  //    « aucune ») se lit par `fichesDeLAdresse` et `findClientById`, le même appariement par adresse que la
  //    fiche message ci-dessus ; le recopier hors domaine créerait une seconde vérité sur « cette personne
  //    est-elle déjà client ? ». N'importe que ce module du domaine. Nommé seul.
  "src/app/[locale]/(admin)/[adminPrefix]/contacts/personne/[empreinte]/page.tsx",
  // Retrait d'une photo d'apporteur depuis la console (6-C1) : la page n'emprunte au domaine que la garde
  // commune des rôles, `requireHabilitation`. Elle ne lit ni n'écrit aucune donnée du domaine.
  "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/photos/actions.ts",
  // Même garde de rôle, sur la fiche de l’équipe (train 99) : l’action n’emprunte au domaine que
  // `requireHabilitation`. Elle ne lit ni n’écrit aucune donnée du domaine.
  "src/server/actions/equipe/apporteur-fiche-equipe.ts",
  // Relance de devis (B3) : ce test d'intégration appelle la VRAIE `approuverEmailAction` contre un vrai
  // Postgres, car le verrou de ligne est une propriété de la vraie base (comme ses voisins
  // `envoi-concurrent-un-seul-envoye`, `versions-concurrentes`, `signature-version-remplacee`). Nommé seul.
  "tests/integration/devis/relance-version-remplacee.spec.ts",
  // Réaffectation d'une inscription et retour d'une session en intra : les verrous et les courses
  // avec l'émission de facture ne se prouvent que sur un vrai Postgres, et Gate D ne lit que
  // `tests/integration/`. Le test appelle les vraies actions du domaine. Nommé seul.
  "tests/integration/verrou-dossier/reaffectations-postgres.spec.ts",
  // Recette console (FIN-3) : ce test appelle la VRAIE règle « fiche client incomplète » contre un
  // vrai Postgres, pour prouver que le filtre des essais n'écarte aucune vraie alerte. Nommé seul.
  "tests/integration/alertes/essais-et-fermeture-postgres.spec.ts",
  // Ce test appelle le VRAI balayage des alertes contre un vrai Postgres : une alerte fermée à la
  // main ne revient que si le fait a changé, ce que porte la base réelle. Nommé seul.
  "tests/integration/alertes/fermees-a-la-main-postgres.spec.ts",
  // Dates des pièces autour de minuit : le FEC et les émetteurs de factures, contre un vrai
  // Postgres. Nommés seuls.
  "src/lib/__tests__/dates-pieces.spec.ts",
  "tests/integration/dates-pieces/emissions-minuit.spec.ts",
  "tests/integration/dates-pieces/emetteurs-minuit.spec.ts",
  // Changement de type d'une fiche client (ADR 0086, point 7) : ce test appelle la VRAIE
  // `changerTypeClientAction` contre un vrai Postgres, car l'annulation commune du type et de sa trace
  // est une propriété de la vraie base ; un double ne prouverait rien. Il vit dans ce dossier parce que
  // Gate D le joue en entier. Nommé seul.
  "tests/integration/partners-sync/changement-type-client-trace.spec.ts",
  // E-mails en sommeil côté console (#4642) : liste, renvoi et état des gabarits lisent la seule
  // liste de `financements/sommeil` pour ne pas annoncer « actif » ni renvoyer un e-mail coupé ;
  // la recopier créerait une seconde vérité. Leurs tests font de même. Nommés seuls.
  "src/features/admin-emails/query.ts",
  "src/server/email/apercu/catalogue.ts",
  "src/server/email/apercu/catalogue.spec.ts",
  "src/server/email/apercu/__tests__/etat-des-gabarits.spec.ts",
  "src/lib/email/templates/aucun-gabarit-orphelin.spec.ts",
  "src/features/admin-emails/__tests__/le-bandeau-distingue-le-stock-de-la-panne.spec.ts",
  "src/features/admin-emails/__tests__/renvoyer-les-echecs-en-lot.spec.ts",
  "src/features/admin-emails/__tests__/renvoyer-un-echec.spec.ts",
  // #5139 : le test appelle les vraies actions d’approbation et de refus de la file retenue.
  "src/server/email/__tests__/retenue-des-ajouts.spec.ts",
  // #4928 et #4930 : tests qui lisent les vraies règles du domaine.
  "src/app/questionnaire/__tests__/l-alerte-interne-part-meme-pour-un-essai.spec.ts",
  "src/lib/email/templates/__tests__/session-changement.spec.tsx",
  "src/server/email/__tests__/relecture-au-depart.session-changement.spec.ts",
]);

/**
 * Marqueurs = symboles exportés UNIQUES du module qualiopi. S'ils apparaissent
 * hors zone, c'est une vraie fuite (pas un faux positif sur le mot « formation »
 * qui est omniprésent dans le repo). On NE marque PAS sur "qualiopi"/"formation"
 * génériques.
 */
const QUALIOPI_MARKERS: ReadonlyArray<string> = [
  "getQualiopiConfig",
  "setQualiopiConfig",
  "getAllQualiopiConfig",
  "logQualiopiActivity",
  "isQualiopiPublicDisclosureEnabled",
  "QUALIOPI_BRAND_COLORS",
  "QUALIOPI_CONFIG_REGISTRY",
  "QUALIOPI_BRAND_FONTS",
  "@/server/qualiopi/",
  "@/server/actions/qualiopi/",
];

/**
 * Une ligne qui crée une ARÊTE DE DÉPENDANCE — la seule chose que cette garde
 * ait à surveiller.
 *
 * ⚠️ Ne PAS tester `^\s*import` : un import multi-lignes porte son chemin sur
 * la ligne `} from "…"`, qui ne commence pas par `import`. Ce raccourci fait
 * passer de VRAIS imports pour de simples mentions — vérifié le 2026-08-24 sur
 * `src/app/sitemap.ts`, `equipe/[slug]/page.tsx` et `echeances-formateur.ts`.
 */
const EST_ARETE = /\bfrom\s*["']|\brequire\s*\(|\bimport\s*\(/;

function isPathAllowed(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  return ALLOWED_PATTERNS.some((re) => re.test(normalized));
}

function looksLikeQualiopi(filePath: string, content: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  if (isPathAllowed(normalized)) return false;
  // Docs / audit / skill / markdown : commentaires textuels OK.
  if (/^_AUDIT\//.test(normalized) || /\.md$/.test(normalized) || /^\.claude\//.test(normalized)) {
    return false;
  }
  // Modèles qualiopi attendus dans le schéma ; env vars qualiopi gérées à part.
  if (normalized === "prisma/schema.prisma") return false;
  if (normalized === "src/env.ts") return false;

  // 🔴 2026-08-24 — c'était `QUALIOPI_MARKERS.some((m) => content.includes(m))`.
  // La garde marquait donc sur une simple MENTION : un workflow YAML qui cite un
  // symbole en commentaire, une migration SQL, des specs qui passent un chemin à
  // `path.join()` pour LIRE le fichier — 9 des 58 signalements du jour. Une garde
  // qui interdit de CITER un symbole interdit de le documenter, et ce dépôt
  // documente ses correctifs en nommant ce qu'ils corrigent.
  // Ce qu'on surveille est l'arête de dépendance, pas le vocabulaire.
  return content
    .split("\n")
    .some((ligne) => EST_ARETE.test(ligne) && QUALIOPI_MARKERS.some((m) => ligne.includes(m)));
}

function listFiles(mode: "staged" | "all"): string[] {
  const cmd =
    mode === "staged" ? "git diff --cached --name-only --diff-filter=ACMR" : "git ls-files";
  try {
    return execSync(cmd, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  } catch {
    return [];
  }
}

async function main(): Promise<void> {
  const mode = process.argv.includes("--staged") ? "staged" : "all";
  const files = listFiles(mode);
  const violations: Array<{ file: string; reason: string }> = [];

  // Exceptions effectivement utilisées pendant ce passage — sert à détecter
  // celles qui ne servent plus (voir plus bas).
  const exceptionsUtilisees = new Set<string>();

  for (const f of files) {
    if (isPathAllowed(f)) continue;
    try {
      const content = await import("node:fs").then((m) =>
        m.promises.readFile(path.join(process.cwd(), f), "utf8"),
      );
      if (!looksLikeQualiopi(f, content)) continue;

      const normalized = f.replace(/\\/g, "/");
      if (CONSOMMATEURS_ASSUMES.has(normalized)) {
        exceptionsUtilisees.add(normalized);
        continue;
      }
      violations.push({
        file: f,
        reason: "Importe le domaine qualiopi hors des zones dédiées (cloisonnement).",
      });
    } catch {
      // binaire / illisible → skip
    }
  }

  // ── La liste d'exceptions doit RÉTRÉCIR ──────────────────────────────────
  // Une exception qui ne correspond plus à rien est une garde desserrée pour
  // rien : elle laisserait rentrer, sans un mot, un futur fichier portant le
  // même chemin. On ne peut le vérifier qu'en mode « all » : en `--staged`, la
  // plupart des fichiers ne sont simplement pas dans le lot examiné.
  const perimees =
    mode === "all" ? [...CONSOMMATEURS_ASSUMES].filter((f) => !exceptionsUtilisees.has(f)) : [];

  if (violations.length === 0 && perimees.length === 0) {
    console.log(
      `✅ [qualiopi:isolation-check] OK — ${files.length} fichiers scannés, ` +
        `0 violation, ${exceptionsUtilisees.size} consommateurs assumés (tous encore actifs).`,
    );
    process.exit(0);
  }

  if (violations.length > 0) {
    console.error(`❌ [qualiopi:isolation-check] ${violations.length} violation(s) :`);
    for (const v of violations) console.error(`  - ${v.file} : ${v.reason}`);
    console.error(
      "\n  Ce fichier importe le domaine Qualiopi depuis une surface qui ne le faisait pas.\n" +
        "  Deux issues, et une seule est un choix :\n" +
        "    · le code appartient au domaine  → le déplacer dans une zone dédiée ;\n" +
        "    · la surface le consomme vraiment → l'ajouter à CONSOMMATEURS_ASSUMES\n" +
        "      dans ce fichier, AVEC sa raison. Ce n'est pas une formalité : c'est la\n" +
        "      trace qu'on a décidé d'élargir la surface qui dépend du domaine.",
    );
  }

  if (perimees.length > 0) {
    console.error(
      `\n❌ [qualiopi:isolation-check] ${perimees.length} exception(s) PÉRIMÉE(S) — ` +
        "ces fichiers n'importent plus le domaine (ou n'existent plus) :",
    );
    for (const f of perimees) console.error(`  - ${f}`);
    console.error(
      "\n  Les retirer de CONSOMMATEURS_ASSUMES. Une exception qu'on garde « au cas où »\n" +
        "  rouvre la porte en silence au prochain fichier qui portera ce chemin.",
    );
  }

  process.exit(1);
}

main().catch((err) => {
  console.error("[qualiopi:isolation-check] FATAL:", err);
  process.exit(2);
});
