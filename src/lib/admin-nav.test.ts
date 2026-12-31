import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { IMPRIMES } from "@/content/imprimes";
import { QR_CATEGORIES } from "@/features/admin-qr-codes/categories";
import {
  ADMIN_ENTREE_GENERATEUR,
  ADMIN_LIENS_EPINGLES,
  ADMIN_LIENS_STUDIO,
  ID_TRAME_ECHANGE_APPORTEUR,
  buildAdminNav,
  findActiveNavHref,
  ADMIN_NAV_GROUP_LABELS,
  ADMIN_NAV_GROUP_ORDER,
  QUALIOPI_POLE_ORDER,
  QUALIOPI_POLE_LABELS,
  DOCUMENTS_POLE_ORDER,
  DOCUMENTS_POLE_LABELS,
  GROUP_POLE_ORDER,
  GROUP_POLE_LABELS,
} from "./admin-nav";

describe("buildAdminNav SSOT", () => {
  it("« Sécurité » n'est pas au menu d'un rôle qui ne peut pas l'ouvrir", () => {
    const hrefs = (securite?: boolean) => buildAdminNav("x", { securite }).map((i) => i.href);
    expect(hrefs(false)).not.toContain("/fr/x/securite");
    expect(hrefs()).toContain("/fr/x/securite");
  });

  it("returns 162 items (snapshot count — +5 console chatbot ADR-CB-07, +20 Qualiopi T0-T16, +1 RGPD T19, +1 Formateurs R9, +1 Stagiaires R10, +1 Config Qualiopi, +2 carrières, +6 Documents interventions dont Importer un kit, +3 Coaching 1-to-1, content_gen refonte UX 2026-06-16 = 30 items en 6 pôles, +1 Observatoire IA suivi 2026-06-17, +2 sous-items Documents interventions #125 (implementations/sites-web) non répercutés sur ce snapshot, +3 Salle de presse #140 (Vue d'ensemble · Communiqués · Kit média), +1 Couverture médias 2026-06-23 (CRUD retombées presse) — réconciliation du snapshot resté à 110 ; /orchestrator et /queue fusionnés → pas d'entrée nav, redirections seules ; +1 Photos hero Unsplash 2026-06-24 (rattrapage backfill content-gen/publier) ; +1 Backfill citations 2026-06-26 (content-gen/publier, rattrapage bloc Sources) ; +1 Actualités (news RSS) 2026-07-01 (pôle Lancer, contrôle volume news/jour)) ; +1 Annonces recrutement 2026-08-23 (pôle ops, provenance des candidatures commerciales) ; +1 Tiime 2026-08-24 (pôle Finances, LIEN EXTERNE vers notre plateforme agréée de facturation électronique) ; +1 Dépliant formations 2026-08-25 (sous-onglet des Imprimés, dérivé de IMPRIMES) ; −1 Entrées récentes 2026-08-27 (quatrième porte pour lire une demande — redirige en 308 vers la Boîte de réception) ; +1 Pilotage du recrutement 2026-09-04 (vue de Candidatures livrée par #968, jusque-là sans entrée de menu) ; +1 Liens de campagne 2026-09-04 (fabrique le lien UTM à diffuser — « Annonces » dit ce qu'il a rapporté, celle-ci le construit); +1 Nouveau contact apporteur 2026-09-04 (première porte de création qui parte de la CONSOLE — les six autres étaient publiques) ; −1 Nouveau contact apporteur 2026-09-19 (devenue le bouton « Ajouter » de la liste Apporteurs) ; −9 écrans vides de la banque d'images 2026-09-19 (retirés avec leurs routes) ; +1 État des fonds OPCO 2026-10-04 (lot OPCO A5, masqué sous Catalogue) ; +3 Réseau d'apporteurs 2026-10-05 (démarrage manuel : Apporteurs, Entreprises présentées, Commissions) ; +1 Tunnel apporteurs 2026-10-06 (onglet Tunnels : entonnoir et coût) ; +1 Interrupteurs formateurs 2026-10-10 (lot S0-ter, masqué sous Formateurs) ; +1 E-mails non rangés 2026-12-28 ; +1 Envois à vérifier 2026-12-30 ; +1 Sécurité 2026-12-30", () => {
    const items = buildAdminNav("admin-test-prefix");
    // Base 131 − 14 module Prospection retiré 2026-07-08 (#278) = 117.
    // Refonte messagerie 2026-07-09 : 3 groupes distincts sortis de « main » /
    // des onglets internes — Contacts (messages écrits : Tous, Clients, Presse,
    // Partenariats, Investisseurs), Rendez-vous (Appels Calendly), Recrutement
    // (Candidatures aux offres + Messages recrutement). +6 items vs base 117 = 123.
    // 2026-07-12 : groupe Recrutement FUSIONNÉ dans Contacts (décision Will) —
    // mêmes 2 items, déplacés de groupe, ±0.
    // +2 (2026-07-09) : « RV téléphonique » (liste unifiée) + « Calendrier RDV »
    // dans le groupe Rendez-vous. = 125.
    // +1 (2026-07-09) : « Planning » — calendrier unifié des prestations
    // (formations collectives + coaching 1-to-1), groupe main / sous-groupe
    // agenda. Distinct du « Calendrier » booking, vestige masqué. = 126.
    // +1 (2026-07-09) : « Charge formateurs » — taux d'occupation mensuel par
    // formateur (cockpit de pilotage). = 127.
    // +1 (2026-07-09) : « Prévisionnel » — CA planifié/réalisé, encaissements
    // attendus, reste à facturer, impayés (cockpit de pilotage). = 128.
    // +1 (2026-07-09) : « Rémunération formateurs » — run mensuel, relevés
    // d'honoraires et anomalies (pilier C du commissionnement). Groupe qualiopi,
    // sous-groupe formations, à côté de « Formateurs ». = 129.
    // +2 (2026-07-09) : « Hub de pilotage » (signaux des 3 piliers : sessions non
    // staffées, conflits, formateurs non conformes en mission, surcharge, relevés
    // en attente, anomalies) et « Timeline ressources » (formateur × jours du
    // mois). Groupe main / sous-groupe agenda, avec les autres vues cockpit. = 131.
    // +1 (2026-07-10) : « Pipeline commercial » — entonnoir Devis → Session →
    // Facture, âge des affaires bloquées et fuites nommées. 5e vue du pilier A. = 132.
    // +1 (2026-07-10) : « Audits IA » — 3ᵉ type de prestation (missions d'audit
    // affectables + rémunérées), groupe qualiopi / sous-groupe formations. = 133.
    // +1 (2026-07-12) : « Facturation (Hub) » — pilotage unifié des 5 activités
    // (page gatée FACTURATION_HUB_ENABLED), groupe qualiopi / commercial. = 134.
    // +1 (2026-07-13, Lot 2) : « Moyens pédagogiques » — inventaire off.17/18/19,
    // groupe qualiopi / registres (snapshot non réconcilié au merge). = 135.
    // +1 (2026-07-13, Lot 3) : « Entrées récentes » — pont appel/contact → CRM,
    // groupe qualiopi (snapshot non réconcilié au merge). = 136.
    // +1 (2026-07-13, Lot 4) : « Incidents » — registre des incidents (pilotage),
    // groupe qualiopi / sous-groupe registres. = 137.
    // +1 (2026-07-13, Lot 5) : « Barèmes OPCO » — référentiel OPCO centralisé et
    // versionné, groupe qualiopi / sous-groupe commercial. = 138.
    // +1 (2026-07-13, Lot 6.3) : « Cockpit financier » — marge par session/formation,
    // heures & coût par formateur, groupe qualiopi / sous-groupe formations. = 139.
    // +2 (2026-07-13) : « Facture directe » (facturation/new) + « Plans récurrents »
    // (facturation/plans), écrans du Hub facturation, groupe qualiopi / commercial. = 141.
    // +1 (2026-07-18) : « QR codes & liens » — QR dynamiques pilotables
    // (/qr/<slug> → redirection éditable + scans), groupe ops. = 142.
    // +1 (2026-07-21) : « Demandes de podcast » — demandes de tournage déposées
    // sur la page publique /podcast (+ QR du flyer), groupe contacts. = 143.
    // +1 (2026-07-26, audit certification F60) : « Emails à valider » — corbeille
    // de relecture des emails commerciaux avant envoi (relance d'impayé, devis,
    // facture, contrat). Groupe qualiopi / sous-groupe administration, à côté
    // des Alertes. = 144.
    // −1 (2026-07-29, refonte « Boîte de réception ») : les groupes Contacts (8)
    // et Rendez-vous (3) — 11 entrées pour 4 objets réels — deviennent un seul
    // groupe de 10 entrées : 5 canaux visibles (Tout, Appels réservés, Messages,
    // Candidatures, Demandes de podcast) + 5 vues filtrées de Submission
    // conservées hors sidebar (`parent`) pour ⌘K et les favoris. Les 3 anciennes
    // routes RDV deviennent de simples redirections et sortent de la nav. = 143.
    // +1 (2026-08-01, refonte console phase 1) : « 🔴 À traiter » — la porte
    // d'entrée de la console Qualiopi (signatures en attente, e-mails à valider,
    // relances, alertes), pôle a_traiter en tête du groupe. = 144.
    // +1 (2026-08-01, refonte console phase 2) : « 📁 Dossiers (pipeline) » — la
    // vue « où en est chaque affaire ? », une ligne par dossier à statut dérivé,
    // pôle dossiers juste après À traiter. = 145.
    // −10 (2026-08-01, audit UX phase 2 — structure) :
    //   −1 « Vue d'ensemble » (/qualiopi) : doublon du pipeline, route → 308.
    //   −1 « Conformité » (/qualiopi/conformite) : fusionnée dans « Conformité
    //      & mode auditeur » (même matrice sous deux entrées), route → 308.
    //   −7 module Booking mort (Calendrier, Réservations, Options 48h, Devis,
    //      Factures, Paiements, Échéanciers) : même masqués par `parent`, ils
    //      polluaient ⌘K sous les mêmes noms que les vrais modules — routes →
    //      308 vers planning/dossiers/devis Qualiopi/hub facturation/plans.
    //   −1 « Base de connaissances (consultation) » (kb-readonly) : doublon de
    //      « Connaissances », route → 308. = 135.
    // +1 (2026-08-02) : Rapprochement bancaire (import relevé Finom, groupe
    // finances) = 136.
    // +1 (2026-08-05, vente phase 0) : « Nouvelle vente » — wizard guidé
    // client → formation → devis → session → checklist, en tête du pôle
    // Catalogue & vente (groupe qualiopi). = 137.
    // +2 (2026-08-14, catégories de Messages remontées dans la sidebar) :
    // « Conférences » et « Autres » n'existaient que comme filtre interne à
    // l'écran Messages ; elles ont désormais leur route, comme les 6 autres
    // catégories. = 143.
    // +1 (2026-08-14, lot L5 observabilité) : « Synchro CRM » (groupe ops) —
    // santé de l'outbox site → Axion CRM Pro : dernier succès, file d'attente,
    // abandons définitifs, écart de réconciliation, rejeu d'une ligne. = 144.
    // +3 (2026-08-15, sous-onglets QR du catalogue remontés dans la sidebar) :
    // « QR du catalogue », « QR avis du catalogue » et « QR dans le catalogue »
    // remplacent la rangée de chips qui vivait dans l'en-tête de l'écran QR.
    // Chacun pointe une vraie route enfant : usePathname ne porte pas la query
    // string, donc des entrées en `?category=` n'auraient jamais été
    // surlignées. = 147.
    // +1 (2026-08-16, « Catalogue imprimé ») : écran de relecture des faits du
    // livre — prix, durée, format — avant tirage KDP. Le catalogue papier est
    // distribué en main propre, un prix faux ne se corrige pas ; depuis le
    // branchement SSOT (scripts/export-catalogue-kdp.ts) ces valeurs viennent
    // du site, cet écran les montre telles qu'elles partiront à l'impression.
    // Niveau 1 et non sous-onglet des QR : les QR ne sont qu'un composant du
    // livre. = 148.
    // +1 (2026-08-17, « Carte de visite & divers ») : la catégorie `general`
    // existait dans le SSOT `QR_CATEGORIES` depuis l'origine, mais n'avait NI
    // page NI entrée ici — les entrées de niveau 2 étaient recopiées à la main,
    // et la copie avait divergé. Les deux QR de la carte de visite (`vc`, `wa`)
    // n'avaient donc aucun tiroir et ne se voyaient que dans la liste racine,
    // parmi 45 QR de catalogue. Les 4 sous-onglets DÉRIVENT désormais de
    // `QR_CATEGORIES` : ce décompte suivra automatiquement toute catégorie
    // ajoutée, et `categories.spec.ts` refuse une route sans page. = 149.
    // 2026-08-17 : 149 → 152. L'onglet isolé « Catalogue imprimé » est remplacé
    // par le hub « Imprimés » et ses trois sous-onglets (catalogue A4, flyer A5,
    // livre KDP), soit −1 +4 = +3. Les sous-onglets sont DÉRIVÉS de `IMPRIMES`
    // (src/content/imprimes.ts) : ce décompte suivra tout imprimé ajouté.
    // +1 (2026-08-18, « Aperçus de partage », sous « Toutes les URLs ») :
    // recensement OG du 2026-08-17. Aucun écran ne montrait ce que le site sert
    // quand on partage un lien — `site_routes` connaissait le titre, la meta
    // description et le H1, et rien de la vignette. L'entrée vit sous
    // l'explorateur d'URLs et non dans `settings/` : même inventaire, même
    // inspecteur, même RBAC. = 153.
    // +7 (2026-08-26, groupe « Société & conformité ») : le dossier de
    // référencement fournisseur — vue d'ensemble, identité, et cinq rubriques
    // de pièces (légales, organisme de formation, commercial, audit & méthode,
    // RGPD & sécurité). Distinct du groupe « Documents », qui porte les kits de
    // prestation et des fichiers sans date de péremption ; ici l'essentiel des
    // pièces périme, et c'est ce que l'écran surveille. = 163.
    //
    // 🔴 −1 le 2026-08-27 : « Entrées récentes » retirée (quatrième porte pour
    // lire une demande, cf. UNE-SEULE-PORTE.md). = 162.
    // +1 (2026-09-04, « Pilotage du recrutement », indenté sous Candidatures) :
    // l'écran existait depuis la PR #968 et n'était atteignable QUE par un
    // bouton à l'intérieur de l'écran Candidatures — donc introuvable pour qui
    // ne l'ouvrait pas d'abord. Ce compteur ne l'aurait jamais signalé : il
    // compte les entrées de menu, pas les routes sans entrée. = 165.
    // +1 (2026-09-04, « Nouveau contact apporteur », indenté sous Commercial) :
    // six portes créaient un contact, toutes publiques ; celle-ci est la
    // première qui parte de la console. = 166.
    // +4 (2026-09-06, stubs `image-bank` : Taxonomie, Audit SEO, Licences, État
    // du sitemap) : quatre écrans d'attente vides identiques à cinq autres qui,
    // eux, avaient leur entrée depuis toujours. Ils n'étaient atteignables qu'en
    // tapant leur URL, et la garde réciproque les absolvait par simple préfixe.
    // `parent` est posé comme sur leurs cinq frères : ils restent MASQUÉS de la
    // barre latérale — ce compteur monte donc de 4 sans qu'aucune entrée
    // n'apparaisse à l'écran. C'est voulu, et c'est la raison pour laquelle il
    // faut lire ce nombre comme un inventaire du SSOT, pas comme un compte de ce
    // que la barre affiche. = 170. (Les neuf sont retirés le 2026-09-19, plus bas.)
    // +1 (2026-09-13, « Salariés », nouveau pôle « Équipe ») : Axion-IA embauche
    // désormais hors formation — secrétaire, marketing, développeur web. Un
    // contrat de travail engage l'ENTREPRISE, pas la certification : l'écran
    // vit donc hors de Qualiopi, et c'est le premier pôle créé depuis
    // « Société ». Jusque-là les contrats ne vivaient que sur la fiche de
    // chaque personne, rangée sous « Qualiopi → Formateurs » : savoir qui était
    // sous contrat demandait d'ouvrir les fiches UNE PAR UNE. = 171.
    // +1 (2026-09-19, « Devenir apporteur d'affaires », sous-onglet des Imprimés
    // DÉRIVÉ de IMPRIMES) : le document de présentation envoyé à toute personne
    // intéressée par le réseau d'apporteurs. = 172.
    // −1 (2026-09-19, « Nouveau contact apporteur ») : ce n'était pas un canal
    // mais un GESTE sur la liste des apporteurs. Il devient le bouton « Ajouter »
    // de cette liste, là où on le cherche — la route ne change pas. = 171.
    // −9 (2026-09-19, écrans vides de la banque d'images : analytics,
    // bulk-import, categories, licensing, seo-audit, settings, sitemap-status,
    // tags, taxonomy) : neuf entrées qui ne menaient qu'à « cet écran n'existe
    // pas encore ». Retirées ENSEMBLE avec leurs routes et leur composant :
    // en garder une partie aurait gardé l'arbitraire que le +4 du 2026-09-06
    // venait de supprimer. = 162.
    // +1 (2026-09-23, « À traiter ») : la boîte triait par PROVENANCE et ne
    // disait nulle part ce qui attendait une réponse. C'est la question du
    // matin ; elle méritait la deuxième place, juste après « Tout ». = 163.
    // ±0 (2026-09-23, groupe Finances « action avant lecture ») : « Cockpit
    // financier » et « Tiime » sont déplacés en fin de groupe (ordre « chaud
    // avant froid », jusque-là jamais appliqué à Finances faute de pôles) ;
    // « Facture directe » (un formulaire, pas une catégorie) est masquée de
    // la sidebar par `parent` — même motif que les sept onglets de la Boîte
    // de réception ci-dessus. `parent` retire l'item du RENDU sidebar mais
    // le laisse dans `buildAdminNav` : ce compteur ne bouge PAS. « Plans
    // récurrents », vraie liste, reste une entrée à part entière — seul son
    // bouton dupliqué sur le Hub (`facturation/page.tsx`) est retiré, hors
    // SSOT. = 163.
    // +1 (2026-09-23, Guide IA entreprise) : sous-onglet des Imprimés, dérivé
    // de IMPRIMES — le PDF promis par /guide-ia existe enfin. 163 + 1 = 164.
    // +1 (2026-09-25, Fiches offertes) : sous-onglet des Imprimés, dérivé de
    // IMPRIMES — les 3 fiches promises en message privé par Instagram et
    // Facebook (FICHE, FUITES, PLAN). 164 + 1 = 165.
    // +1 (2026-09-24, lot L3, « Demandes du guide ») : une demande du guide
    // n'est pas un abonnement ; l'écran qui dit si le guide est parti, ouvert,
    // cliqué, transmis au CRM. La fiche abonné n'a pas d'entrée. 165 + 1 = 166.
    // +1 (2026-09-26, « Monteurs & vidéastes », indenté sous Candidatures) :
    // les deux offres vidéo freelance avec les tarifs en colonnes — la seule
    // vue qui compare des prix sans ouvrir chaque fiche. 166 + 1 = 167.
    // +1 (2026-09-27, Dossier intervenant) : sous-onglet des Imprimés, dérivé
    // de IMPRIMES — le dossier de conférencier de Williams, envoyé aux
    // organisateurs d'événements qui ont répondu. 167 + 1 = 168.
    // +1 (2026-09-28, Trame de l'échange découverte apporteur) : sous-onglet
    // des Imprimés, dérivé de IMPRIMES — document INTERNE, téléchargeable par
    // la seule route console `/api/admin/imprimes/<id>/<fichier>`. 168 + 1 = 169.
    // +1 État des fonds OPCO (lot OPCO A5, 2026-10-04) : 169 + 1 = 170.
    // +1 Conformité RGPD (2026-10-10, groupe Société & conformité).
    // +1 Audit de l'existant du blog (lot L10, 2026-10-24, pôle content_gen/qualite) : 177 + 1 = 178.
    // +1 lien externe Usine à contenu (Studio) (2026-11-20, groupe content) : 178 + 1 = 179.
    // +1 Garantie Journée IA (suivi des remboursements, 2026-11-25, groupe finances) : 179 + 1 = 180.
    // +1 Challenges apporteurs (2026-11-27, groupe apporteurs) et +1 Questionnaire Baromètre 2027 (groupe content_gen) : 180 + 2 = 182.
    // +1 Relevés mensuels apporteurs (2026-11-27, groupe apporteurs, lot 3e).
    // +1 Collaborateurs (fiches publiques de l'équipe, 2026-11-27, groupe content) : 183 + 1 = 184.
    // +1 Pilotage SEO & IA (P8, 2026-11-27, groupe content_gen) : 184 + 1 = 185.
    // +1 Porte qualité (observation, 2026-11-28, groupe content_gen).
    // Deux ajouts fusionnés : 184 + 2 = 186 ; + « Chaîne éditoriale » (C14) = 187.
    // +2 AX-1 (2026-12) : « Usine à contenu (Studio) » devient trois liens Studio : 187 + 2 = 189.
    // +2 L6/L7 (2026-12, groupe content) : « Avis collaborateurs » et « Réglages des avis » : 189 + 2 = 191.
    // +4 L14 (2026-12, groupe content) : demandes clients, demandes collaborateurs, prestations sans
    // demande, effacement des avis d'une personne : 191 + 4 = 195.
    // +1 Plan 365 (pôle Qualité & coûts, 2026-12-05) : sujets reportés, en reprise, bloqués, périmés : 196.
    // +1 Demandes reçues (DEM-1j, 2026-12, groupe content) : 196 + 1 = 197.
    // C1 « Visibilité » (2026-12-07) : +1 entrée de 1er niveau (route content-gen/pilotage) ; −1
    // « Pilotage SEO & IA » (même route, déplacée), −1 « Statistiques & SEO » (analytics → 308),
    // −1 « Suivi des positions » (keyword-tracking → 308) : 197 + 1 − 3 = 195.
    // +1 « Adresses interdites » (2026-12-08, sous les réservations Calendly) : 195 + 1 = 196.
    // +1 « Cartes de visite apporteurs » (sous-onglet QR, dérivé de `QR_CATEGORIES`) : 196 + 1 = 197.
    // +1 « Commandes » (2026-12-14, épinglée dans le groupe content) : 197 + 1 = 198.
    // +1 « Planche 2027 » (2026-12-17, lot E0 des e-mails 2027, sous E-mails)
    // et +1 « Plan 2027 (pilotage) » (2026-12, pôle Qualité & coûts) : 198 + 2 = 200.
    // +1 Backlinks : 200 + 1 = 201.
    // F155 (2026-12-20) : −37 entrées du générateur de contenu (groupe `content_gen`, hors
    // « Questionnaire Baromètre 2027 » passé dans `content`), +1 « Console contenus » : 201 − 37 + 1 = 165.
    // Puis −1 : « Console contenus » devient l'entrée épinglée « Générateur de contenus » (hors groupes).
    // +1 « Présence du jour » (2026-12-22, sous Backlinks) : 164 + 1 = 165.
    // +1 « Refonte du site » (2026-12-25, groupe Technique, lecture seule) : 165 + 1 = 166.
    // −1 : ancienne plaquette « Devenir apporteur d'affaires » retirée (2026-12-30) : 168 − 1 = 167.
    // +1 « Sécurité » (groupe Technique, lecture seule) : 167 + 1 = 168.
    // +1 « Envois à vérifier » (super_admin, admin) : 168 + 1 = 169.
    expect(items.length).toBe(169);
  });

  it("prefixes all INTERNAL hrefs with /fr/<adminPrefix>", () => {
    // 🔴 2026-08-24 — cet invariant a rougi à l'ajout du premier lien EXTERNE
    // (Tiime, notre plateforme agréée). Il n'avait pas tort : jusque-là, toute
    // entrée de nav était une route de cette application. On ne l'affaiblit
    // donc pas — on le rend CONSCIENT des deux natures, et on exige de chacune
    // ce qui lui correspond.
    const items = buildAdminNav("admin-test-prefix");
    const internes = items.filter((it) => it.external !== true);

    // Contre-témoin : si `external` était posé partout par erreur, la boucle
    // ci-dessous n'examinerait plus rien et passerait au vert.
    expect(
      internes.length,
      "presque toutes les entrées doivent rester INTERNES — un `external` posé " +
        "en masse viderait cet invariant de sa substance",
    ).toBeGreaterThan(items.length - 10);

    for (const it of internes) {
      expect(it.href.startsWith("/fr/admin-test-prefix"), `href interne : ${it.href}`).toBe(true);
    }
  });

  it("les liens EXTERNES sont des URL absolues https, jamais des routes internes", () => {
    // Le pendant du test ci-dessus. Un `external: true` posé sur une route
    // interne produirait un `target="_blank"` sur notre propre application —
    // et un `http://` en clair exposerait la navigation.
    const externes = buildAdminNav("admin-test-prefix").filter((it) => it.external === true);

    for (const it of externes) {
      expect(it.href.startsWith("https://"), `lien externe : ${it.href}`).toBe(true);
      expect(
        it.href.startsWith("/fr/admin-test-prefix"),
        `\`external: true\` sur une route interne : ${it.href}`,
      ).toBe(false);
    }
  });

  it("covers all groups in ADMIN_NAV_GROUP_ORDER", () => {
    const items = buildAdminNav("admin-test-prefix");
    const groups = new Set(items.map((it) => it.group));
    for (const g of ADMIN_NAV_GROUP_ORDER) {
      expect(groups.has(g)).toBe(true);
    }
  });

  it("ADMIN_NAV_GROUP_LABELS covers all groups", () => {
    for (const g of ADMIN_NAV_GROUP_ORDER) {
      expect(ADMIN_NAV_GROUP_LABELS[g]).toBeDefined();
    }
  });

  it("has unique hrefs (no drift)", () => {
    const items = buildAdminNav("p");
    const hrefs = items.map((it) => it.href);
    const unique = new Set(hrefs);
    expect(unique.size).toBe(hrefs.length);
  });

  // Refonte UX 2026-07-08 : les onglets Qualiopi sont regroupés en 5 pôles
  // (accordéon sidebar). On verrouille que CHAQUE item qualiopi porte un pôle
  // valide — sinon il disparaîtrait du rendu en pôles (groupItems.filter).
  it("chaque item qualiopi porte un subGroup dans QUALIOPI_POLE_ORDER", () => {
    const items = buildAdminNav("p").filter((it) => it.group === "qualiopi");
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) {
      expect(it.subGroup, `« ${it.label} » sans pôle`).toBeDefined();
      expect(QUALIOPI_POLE_ORDER as ReadonlyArray<string>).toContain(it.subGroup);
    }
  });

  it("QUALIOPI_POLE_LABELS couvre tous les pôles de QUALIOPI_POLE_ORDER", () => {
    for (const p of QUALIOPI_POLE_ORDER) {
      expect(QUALIOPI_POLE_LABELS[p]).toBeDefined();
    }
  });

  // Refonte UX 2026-07-08 : le groupe Documents est découpé en 2 pôles.
  it("chaque item documents-interventions porte un subGroup dans DOCUMENTS_POLE_ORDER", () => {
    const items = buildAdminNav("p").filter((it) => it.group === "documents-interventions");
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) {
      expect(it.subGroup, `« ${it.label} » sans pôle`).toBeDefined();
      expect(DOCUMENTS_POLE_ORDER as ReadonlyArray<string>).toContain(it.subGroup);
    }
  });

  it("DOCUMENTS_POLE_LABELS couvre tous les pôles de DOCUMENTS_POLE_ORDER", () => {
    for (const p of DOCUMENTS_POLE_ORDER) {
      expect(DOCUMENTS_POLE_LABELS[p]).toBeDefined();
    }
  });

  // Garde générique : pour TOUT groupe déclaré dans GROUP_POLE_ORDER
  // (main, content_gen, qualiopi, documents, image-bank), chaque item du groupe
  // doit porter un subGroup listé ET étiqueté — sinon il disparaît du rendu en
  // pôles (groupItems.filter). Couvre tous les groupes à pôles d'un coup.
  it("tout item d'un groupe à pôles porte un subGroup valide + étiqueté", () => {
    const items = buildAdminNav("p");
    for (const [group, poleOrder] of Object.entries(GROUP_POLE_ORDER)) {
      const groupItems = items.filter((it) => it.group === group);
      expect(groupItems.length, `groupe ${group} vide`).toBeGreaterThan(0);
      const labels = GROUP_POLE_LABELS[group as keyof typeof GROUP_POLE_LABELS];
      for (const it of groupItems) {
        expect(it.subGroup, `« ${it.label} » (${group}) sans pôle`).toBeDefined();
        expect(poleOrder as ReadonlyArray<string>).toContain(it.subGroup);
        expect(labels?.[it.subGroup as string], `pôle ${it.subGroup} sans libellé`).toBeDefined();
      }
    }
  });

  // Refonte UX 2026-07-08 : le module Prospection interne est retiré de la nav
  // (doublon avec l'appli externe Axion CRM Pro ; retiré aussi du type
  // `AdminNavGroup` par #278 → le type garantit déjà son absence). Verrou
  // runtime complémentaire (cast string car "prospection" n'est plus dans le type).
  it("le groupe prospection n'est plus dans la nav", () => {
    const items = buildAdminNav("p");
    expect(items.some((it) => (it.group as string) === "prospection")).toBe(false);
    expect(ADMIN_NAV_GROUP_ORDER as ReadonlyArray<string>).not.toContain("prospection");
  });

  // Fusion 2026-07-12 (décision Will) : le groupe « Recrutement » avait été
  // fusionné dans « Contacts ». 🔴 DÉCISION REMPLACÉE le 2026-09-28 (demande
  // Will, menu rangé par fréquence d'usage) : les deux pipelines qui vivaient
  // dans la boîte de réception — apporteurs et candidatures emploi — ont
  // chacun leur groupe, parce que « Apporteurs » et « Candidatures » côte à
  // côte se lisaient l'un pour l'autre. Les URLs, elles, n'ont pas bougé.
  it("apporteurs et candidatures emploi ont chacun leur groupe, sous leurs URLs d'origine", () => {
    const items = buildAdminNav("p");
    const candidatures = items.find((it) => it.label === "Candidatures emploi");
    expect(candidatures?.group).toBe("recrutement");
    expect(candidatures?.href).toBe("/fr/p/contacts/candidatures");
    expect(ADMIN_NAV_GROUP_LABELS.recrutement).toBe("Recrutement salariés");
    const apporteurs = items.find((it) => it.label === "Candidats apporteurs");
    expect(apporteurs?.group).toBe("apporteurs");
    expect(apporteurs?.href).toBe("/fr/p/contacts/commercial");
    expect(ADMIN_NAV_GROUP_LABELS.apporteurs).toBe("Apporteurs d'affaires");
    // Les libellés nus, ambigus, ne reviennent pas. « Apporteurs » est permis depuis le
    // 07/10 (décision de Will) : la liste des apporteurs ACTIFS, dans le groupe « Apporteurs
    // d'affaires », loin des « Candidatures emploi » qui ont leur propre groupe.
    expect(items.find((it) => it.label === "Apporteurs")?.group).toBe("apporteurs");
    for (const ambigu of ["Recrutement", "Candidatures"]) {
      expect(
        items.some((it) => it.label === ambigu),
        ambigu,
      ).toBe(false);
    }
  });

  // ── Refonte « Boîte de réception » 2026-07-29 ───────────────────────────
  //
  // Ces tests verrouillent la décision, pas la mise en forme : le problème
  // corrigé (une entrée de sidebar par TABLE plutôt que par canal d'entrée)
  // revient tout seul dès qu'on ajoute un écran sans y penser.
  describe("boîte de réception unifiée", () => {
    const items = buildAdminNav("p");
    // Ce que la barre latérale rend dans le groupe : ni les entrées masquées
    // (`parent`), ni l'entrée épinglée en tête de barre (`epingle`).
    const visible = items.filter(
      (it) => it.group === "contacts" && it.parent == null && it.epingle !== true,
    );

    it("le groupe « rendez-vous » n'existe plus", () => {
      expect(items.some((it) => (it.group as string) === "rendez-vous")).toBe(false);
      expect(ADMIN_NAV_GROUP_ORDER as ReadonlyArray<string>).not.toContain("rendez-vous");
      // « Boîte de réception » → « Contacts & demandes » le 2026-09-28.
      expect(ADMIN_NAV_GROUP_LABELS["contacts"]).toBe("Contacts & demandes");
    });

    // 🔴 Révision Will 2026-08-14 : les catégories de Messages REVIENNENT dans
    // la sidebar, indentées sous leur parent (`navLevel: 2`), au lieu d'être un
    // filtre interne à l'écran. Ce qui était banni le 2026-07-29, c'est une
    // entrée par TABLE au même rang que les canaux — pas une hiérarchie qui
    // montre à quel canal chaque vue appartient. Les canaux RACINE restent donc
    // au nombre de 4 (+ Messages), et tout ce qui est indenté est une catégorie.
    // Le titre disait « 5 canaux » depuis que « Podcast » était passé sous
    // Messages : la liste en vérifie 4, c'est elle qui fait foi.
    // 2026-09-23 : SIX racines, et deux nouveautés que l'ordre raconte.
    //   • « À traiter » vient en DEUXIÈME, juste après « Tout » : c'est la
    //     question du matin, et elle passe avant la provenance.
    //   • « Apporteurs » n'est plus indentée sous « Messages ». Un apporteur
    //     n'est pas une catégorie de courrier : c'est un pipeline, comme les
    //     candidatures, à côté desquelles il est désormais rangé.
    // 🔴 2026-09-28 — refonte du menu par fréquence d'usage (demande Will) :
    //   • « À traiter » est ÉPINGLÉE en tête de barre (bloc « Aujourd'hui ») ;
    //     elle garde son entrée ici, marquée `epingle`, hors de la liste ;
    //   • « Tous les messages » ouvre le groupe, « Tout ce qui arrive » et la
    //     liste complète des réservations Calendly suivent — les prochains
    //     appels ont leur poste épinglé (« Rendez-vous ») ;
    //   • apporteurs et candidatures emploi ont leur propre groupe.
    //   • 2026-12-28 : « E-mails non rangés » vient juste après « À traiter ».
    it("rend 5 entrées racine, e-mails non rangés en tête ; « À traiter » est épinglée", () => {
      expect(visible.filter((it) => (it.navLevel ?? 0) === 0).map((it) => it.href)).toEqual([
        "/fr/p/contacts/emails-non-ranges",
        "/fr/p/contacts/envois-a-verifier",
        "/fr/p/contacts/messages",
        "/fr/p/contacts",
        "/fr/p/contacts/appels",
      ]);
      const aTraiter = items.find((it) => it.href === "/fr/p/contacts/a-traiter");
      expect(aTraiter?.group).toBe("contacts");
      expect(aTraiter?.epingle).toBe(true);
    });

    // 🔴 2026-09-04 — cette assertion s'appelait « les 8 catégories de Messages »
    // et lisait `navLevel === 2`. Les deux ne sont pas la même chose : `navLevel`
    // dit « indenté », jamais « indenté SOUS QUI ». Tant que Messages était le
    // seul canal à avoir des enfants, la confusion ne coûtait rien ; « Pilotage
    // du recrutement » (enfant de Candidatures) la rend fausse.
    //
    // La correction ne se contente pas d'allonger la liste : elle BORNE chaque
    // enfant entre son canal et le canal suivant. L'ancienne version ne
    // vérifiait qu'une borne basse (« après Messages ») — une catégorie de
    // Messages glissée sous Candidatures serait passée au vert alors qu'elle
    // paraîtrait appartenir aux candidatures.
    it("chaque entrée indentée est rendue sous LE canal auquel elle appartient", () => {
      // 2026-09-23 : les SEPT catégories de Messages avaient été masquées par
      // `parent` (six vides, « Autres » répétait « Messages »). 2026-09-28 :
      // « Demandes clients » revient, à la demande de Will ; les six autres
      // restent masquées (test « URLs historiques » ci-dessous).
      const enfants = visible.filter((it) => (it.navLevel ?? 0) > 0);
      expect(enfants.map((it) => it.label)).toEqual(["Demandes clients"]);

      // La sidebar est une liste à plat que seule l'indentation hiérarchise :
      // un enfant paraît appartenir au dernier canal racine qui le précède.
      const racines = visible
        .map((it, index) => ({ it, index }))
        .filter(({ it }) => (it.navLevel ?? 0) === 0);
      const canalDe = (enfant: (typeof visible)[number]) =>
        racines.filter(({ index }) => index < visible.indexOf(enfant)).at(-1)?.it.href;

      for (const enfant of enfants) {
        expect(canalDe(enfant), enfant.label).toBe("/fr/p/contacts/messages");
      }
    });

    it("les vues de Candidatures sont indentées sous « Candidatures emploi »", () => {
      const recrutement = items.filter((it) => it.group === "recrutement" && it.parent == null);
      expect(recrutement.map((it) => [it.label, it.navLevel ?? 0])).toEqual([
        ["Candidatures emploi", 0],
        ["Monteurs & vidéastes", 1],
        ["Suivi des candidatures", 1],
        ["Offres d'emploi", 1],
      ]);
    });

    // Le cœur du problème d'origine : trois entrées pour la même table
    // `calendly_events`, dont la première renvoyait au détail de la troisième.
    it("les 3 anciens onglets RDV ont disparu de la nav", () => {
      for (const gone of [
        "/fr/p/contacts/rendez-vous",
        "/fr/p/contacts/rendez-vous/calendrier",
        "/fr/p/contacts/calendly",
      ]) {
        expect(
          items.some((it) => it.href === gone),
          gone,
        ).toBe(false);
      }
    });

    // Les URLs des vues filtrées n'ont PAS bougé en revenant dans la sidebar :
    // ⌘K, les favoris et les liens externes déjà posés restent valides. C'est
    // tout l'intérêt de `navLevel` — indenter sans déplacer.
    // 🔑 L'INTENTION DE CETTE GARDE N'A PAS CHANGÉ : ces URLs restent valides,
    //    pour ⌘K, les favoris et les liens déjà posés. Ce qui change est le
    //    MOYEN. Le 2026-09-23 elles ont quitté la barre latérale — six ne
    //    contenaient rien depuis le 6 juillet, « Autres » répétait « Messages »
    //    — mais elles portent `parent` au lieu d'être supprimées : la palette
    //    se construit sur `buildAdminNav`, donc une entrée retirée du menu
    //    disparaîtrait AUSSI de la recherche. Masquer, jamais faire disparaître.
    it("les vues filtrées de Submission gardent leurs URLs historiques", () => {
      // « Demandes clients » (/contacts/clients) n'est plus dans cette liste :
      // elle est revenue dans la barre latérale le 2026-09-28, sans `parent`.
      // Son URL ne bouge pas — c'est le test de l'ensemble des href qui le dit.
      expect(items.find((it) => it.href === "/fr/p/contacts/clients")?.parent).toBeUndefined();
      for (const href of [
        "/fr/p/contacts/presse",
        "/fr/p/contacts/partenariats",
        "/fr/p/contacts/investisseurs",
        "/fr/p/contacts/conferences",
        "/fr/p/contacts/autres",
        "/fr/p/podcast",
      ]) {
        const hit = items.find((it) => it.href === href);
        expect(hit, href).toBeDefined();
        expect(hit?.parent, href).toBe("/fr/p/contacts/messages");
      }

      // 🔑 `/contacts/commercial` a quitté le niveau 2 le 2026-09-23, mais son
      //    URL reste dans la nav — et c'est toute l'intention de cette garde.
      //    La palette ⌘K se construit sur `buildAdminNav` : une entrée retirée
      //    du menu disparaît AUSSI de la recherche, et la route ne serait plus
      //    joignable qu'en tapant l'adresse. Indenter ou désindenter, oui ;
      //    faire disparaître, non.
      // 2026-09-28 : elle vit désormais en tête du groupe « Apporteurs
      //    d'affaires », au ras du groupe (niveau 0), jamais sous « Messages ».
      const apporteurs = items.find((it) => it.href === "/fr/p/contacts/commercial");
      expect(apporteurs).toBeDefined();
      expect(apporteurs?.group).toBe("apporteurs");
      expect(apporteurs?.navLevel ?? 0).toBe(0);
    });

    // « Tout » est un préfixe de tous les autres : sans priorité au préfixe le
    // plus long, chaque sous-page surlignerait « Tout » dans la sidebar.
    it("les sous-pages ne rebasculent pas sur « Tout »", () => {
      expect(findActiveNavHref(items, "/fr/p/contacts")).toBe("/fr/p/contacts");
      expect(findActiveNavHref(items, "/fr/p/contacts/appels")).toBe("/fr/p/contacts/appels");
      expect(findActiveNavHref(items, "/fr/p/contacts/appels/abc123")).toBe(
        "/fr/p/contacts/appels",
      );
      expect(findActiveNavHref(items, "/fr/p/contacts/messages/xyz")).toBe(
        "/fr/p/contacts/messages",
      );
    });
  });
});

// ─── Finances : action avant lecture (2026-09-23) ──────────────────────────
//
// Le groupe Finances n'a pas de pôles (`GROUP_POLE_ORDER`) : `AdminSidebarNav`
// rend ses items dans l'ordre BRUT de `buildAdminNav()`, sans tri. Avant ce
// correctif, l'ordre était Cockpit financier (un rapport en lecture seule) →
// Tiime (un lien externe, aucune action possible dans l'appli) → Facturation
// (Hub) (le vrai centre d'action). Ces verrous empêchent qu'un rapport ou un
// lien externe se réinstallent en tête du groupe, et qu'un formulaire de
// création (masqué par `parent`) redevienne une catégorie de menu à part
// entière.
describe("groupe Finances — action avant lecture (2026-09-23)", () => {
  const items = buildAdminNav("p");
  const visibles = items.filter((it) => it.group === "finances" && it.parent == null);

  it("« Facturation (Hub) » ouvre le groupe ; « Cockpit financier » et « Tiime » le ferment", () => {
    // Contre-témoin : si le groupe perdait ou gagnait un item (masquage en
    // trop, doublon), l'assertion d'ordre échouerait pour la mauvaise
    // raison — on borne donc d'abord la population.
    expect(visibles.length).toBe(7);
    expect(visibles.map((it) => it.label)).toEqual([
      "Facturation (Hub)",
      "Plans récurrents",
      "Rapprochement bancaire",
      "Alertes financement (sessions)",
      "Garantie Journée IA (remboursements)",
      "Cockpit financier",
      "Tiime — facturation électronique",
    ]);
  });

  it("« Facture directe » est masquée de la sidebar mais reste dans le SSOT (⌘K, breadcrumb)", () => {
    // « Facture directe » n'est qu'un formulaire de création — le Hub porte
    // déjà ce même geste en bouton. `parent` la retire du RENDU sidebar sans
    // la retirer de `buildAdminNav` : elle reste joignable par ⌘K, favoris et
    // breadcrumb, comme les sept catégories de Messages plus haut.
    const factureDirecte = items.find((it) => it.href === "/fr/p/qualiopi/facturation/new");
    expect(factureDirecte).toBeDefined();
    expect(factureDirecte?.parent).toBe("/fr/p/qualiopi/facturation");
    expect(visibles.some((it) => it.label === "Facture directe")).toBe(false);
  });

  it("« Plans récurrents » n'est PAS masquée : une vraie liste garde sa place au menu", () => {
    // Contrairement à « Facture directe », c'est une vraie LISTE — elle
    // mérite sa propre entrée stable. Seul son bouton dupliqué sur le Hub
    // (`facturation/page.tsx`) a été retiré, hors SSOT : ce test ne peut pas
    // le voir, et ce n'est pas son rôle.
    const plans = items.find((it) => it.href === "/fr/p/qualiopi/facturation/plans");
    expect(plans).toBeDefined();
    expect(plans?.parent).toBeUndefined();
  });
});

// ─── Menu rangé, sans écrans vides (2026-09-19) ────────────────────────────
//
// Chaque libellé dit ce que l'écran CONTIENT, pas la table qu'il lit ni
// l'historique de sa création. Ces verrous rougissent si un ancien nom revient.
describe("menu rangé, sans écrans vides (2026-09-19)", () => {
  const items = buildAdminNav("p");
  const base = "/fr/p";
  const parLibelle = (label: string) => items.find((it) => it.label === label);

  it("les anciens libellés ne reviennent pas", () => {
    for (const ancien of [
      "Recrutement",
      "Pilotage du recrutement",
      "Clients",
      "Tunnel de prospects",
      "Annonces recrutement",
      "Nouveau contact apporteur",
    ]) {
      expect(parLibelle(ancien), ancien).toBeUndefined();
    }
  });

  it("chaque renommage garde son URL", () => {
    // Libellés du 2026-09-28 (« Apporteurs » → « Candidats apporteurs »,
    // « Suivi des candidatures emploi » → « Suivi des candidatures », rangé
    // sous « Candidatures emploi » dans « Recrutement salariés »).
    expect(parLibelle("Candidats apporteurs")?.href).toBe(`${base}/contacts/commercial`);
    expect(parLibelle("Suivi des candidatures")?.href).toBe(
      `${base}/contacts/candidatures/pilotage`,
    );
    expect(parLibelle("Demandes clients")?.href).toBe(`${base}/contacts/clients`);
    expect(parLibelle("Tunnel diagnostic & simulateur")?.href).toBe(`${base}/tunnels/prospects`);
    expect(parLibelle("Provenance des annonces")?.href).toBe(`${base}/annonces`);
    const reseau = parLibelle("Réseau de partenaires");
    expect(reseau?.href).toBe(`${base}/qualiopi/partenariats`);
    expect(reseau?.group).toBe("qualiopi");
  });

  it("la newsletter vit dans « E-mails », et le groupe « engagement » n'existe plus", () => {
    const newsletter = parLibelle("Newsletter");
    expect(newsletter?.group).toBe("emails");
    expect(newsletter?.href).toBe(`${base}/newsletter`);
    expect(items.some((it) => (it.group as string) === "engagement")).toBe(false);
    expect(ADMIN_NAV_GROUP_ORDER as ReadonlyArray<string>).not.toContain("engagement");
    expect(Object.keys(ADMIN_NAV_GROUP_LABELS)).not.toContain("engagement");
  });

  it("les demandes du guide vivent dans « E-mails », juste après la newsletter (lot L3)", () => {
    const demandes = parLibelle("Demandes du guide");
    expect(demandes?.group).toBe("emails");
    expect(demandes?.href).toBe(`${base}/newsletter/demandes-guide`);
    // Visible dans la barre latérale : pas de `parent`, sinon elle serait
    // masquée et l'écran ne serait atteignable que par l'URL.
    expect(demandes?.parent).toBeUndefined();
    const emails = items.filter((it) => it.group === "emails").map((it) => it.label);
    expect(emails.indexOf("Demandes du guide")).toBe(emails.indexOf("Newsletter") + 1);
  });

  it("les offres d'emploi sont rangées sous Candidatures, plus dans Contenu", () => {
    const offres = parLibelle("Offres d'emploi");
    // Groupe « Recrutement salariés » depuis le 2026-09-28, indentée sous
    // « Candidatures emploi » qui y est au niveau 0.
    expect(offres?.group).toBe("recrutement");
    expect(offres?.navLevel).toBe(1);
    expect(offres?.href).toBe(`${base}/offres-emploi`);
  });

  it("les 9 écrans vides de la banque d'images sont retirés, les 4 vrais restent", () => {
    const hrefs = new Set(items.map((it) => it.href));
    for (const vide of [
      "analytics",
      "bulk-import",
      "categories",
      "licensing",
      "seo-audit",
      "settings",
      "sitemap-status",
      "tags",
      "taxonomy",
    ]) {
      expect(hrefs.has(`${base}/image-bank/${vide}`), vide).toBe(false);
    }
    // Contre-témoin : retirer tout le groupe passerait aussi l'assertion
    // ci-dessus.
    for (const vrai of ["", "/library", "/upload", "/quality", "/usage-logs"]) {
      expect(hrefs.has(`${base}/image-bank${vrai}`), vrai || "/image-bank").toBe(true);
    }
  });
});

describe("findActiveNavHref — résolution sidebar (anti-rebascule)", () => {
  const items = buildAdminNav("p");
  const base = "/fr/p";
  const groupOf = (href: string | null) => items.find((it) => it.href === href)?.group ?? null;

  it("null pathname → null", () => {
    expect(findActiveNavHref(items, null)).toBeNull();
  });

  it("racine admin résout le Tableau de bord, pas une sous-page", () => {
    expect(findActiveNavHref(items, base)).toBe(base);
    expect(groupOf(findActiveNavHref(items, base))).toBe("main");
  });

  // ── Bug 2026-06-23 : clic « Communiqués » / « Kit média » rebasculait sur
  //    « Activité quotidienne » (groupe main) car ces routes ne matchaient
  //    aucun item en exact. On verrouille : chaque route presse (page ET
  //    sous-éditeur) reste dans le groupe « presse ».
  it("pages de liste presse → item exact + groupe presse", () => {
    for (const sub of [
      "/presse",
      "/presse/communiques",
      "/presse/kit-media",
      "/presse/couverture",
    ]) {
      const active = findActiveNavHref(items, `${base}${sub}`);
      expect(active).toBe(`${base}${sub}`);
      expect(groupOf(active)).toBe("presse");
    }
  });

  it("éditeurs presse (sans entrée de nav) → rattachés au parent, groupe presse", () => {
    const cases: Array<[string, string]> = [
      ["/presse/communiques/nouveau", "/presse/communiques"],
      ["/presse/communiques/abc-123", "/presse/communiques"],
      ["/presse/kit-media/upload", "/presse/kit-media"],
      ["/presse/couverture/nouveau", "/presse/couverture"],
      ["/presse/couverture/abc-123", "/presse/couverture"],
    ];
    for (const [path, expectedParent] of cases) {
      const active = findActiveNavHref(items, `${base}${path}`);
      expect(active).toBe(`${base}${expectedParent}`);
      expect(groupOf(active)).toBe("presse");
      // Surtout PAS le Tableau de bord (racine) ni le groupe main.
      expect(active).not.toBe(base);
      expect(groupOf(active)).not.toBe("main");
    }
  });

  it("le plus long préfixe gagne (jamais le parent court)", () => {
    const active = findActiveNavHref(items, `${base}/presse/communiques/nouveau`);
    expect(active).toBe(`${base}/presse/communiques`);
    expect(active).not.toBe(`${base}/presse`);
  });
});

// ─── Audit UX phase 2 (2026-08-01) — verrous de non-régression ──────────────
describe("phase 2 structure — verrous", () => {
  const items = buildAdminNav("p");
  const base = "/fr/p";
  const hrefs = new Set(items.map((it) => it.href));

  it("les 7 routes booking mortes ne sont plus dans la nav (ni sidebar ni ⌘K)", () => {
    for (const dead of [
      "/calendrier",
      "/reservations",
      "/options",
      "/devis",
      "/factures",
      "/paiements",
      "/echeanciers",
    ]) {
      expect(hrefs.has(`${base}${dead}`), `${dead} devrait avoir disparu`).toBe(false);
    }
  });

  it("🔴 « Entrées récentes » ne revient pas — une seule porte pour lire une demande", () => {
    // Retirée le 2026-08-27. Elle refaisait l'union « appels + messages » que la
    // Boîte de réception fait déjà : quatre portes pour un seul geste, dont deux
    // lectures des mêmes tables sans moyen de départager quand elles divergent.
    //
    // ⚠️ Ce test verrouille les DEUX sens. Sans la seconde assertion, retirer
    // AUSSI la Boîte de réception le laisserait vert : « aucune porte » passe
    // exactement comme « une seule porte ».
    expect(
      hrefs.has(`${base}/qualiopi/entrees`),
      "« Entrées récentes » est revenue dans la nav — voir UNE-SEULE-PORTE.md",
    ).toBe(false);
    expect(
      hrefs.has(`${base}/contacts`),
      "la porte CANONIQUE (Boîte de réception) a disparu : il n'en reste aucune",
    ).toBe(true);
  });

  it("les doublons fusionnés (Vue d'ensemble, Conformité, kb-readonly) sont sortis de la nav", () => {
    expect(hrefs.has(`${base}/qualiopi`)).toBe(false);
    expect(hrefs.has(`${base}/qualiopi/conformite`)).toBe(false);
    expect(hrefs.has(`${base}/content-gen/kb-readonly`)).toBe(false);
    // Les cibles canoniques, elles, existent toujours.
    expect(hrefs.has(`${base}/qualiopi/dossiers`)).toBe(true);
    expect(hrefs.has(`${base}/qualiopi/mode-auditeur`)).toBe(true);
    expect(hrefs.has(`${base}/connaissances`)).toBe(true);
  });

  it("F155 · le générateur de contenu n'a plus aucune entrée de menu, hors « Visibilité » et un seul lien", () => {
    expect(items.some((it) => (it.group as string) === "content_gen")).toBe(false);
    const hrefsGenerateur = items
      .map((it) => it.href)
      .filter((h) => h.includes("/content-gen") && !h.endsWith("/content-gen/pilotage"));
    expect(hrefsGenerateur).toEqual([]);
    // Plus aucune entrée de groupe ne porte /contenus : l'accès est l'entrée épinglée.
    expect(items.filter((it) => it.href === `${base}/contenus`)).toHaveLength(0);
    expect(items.some((it) => it.label === "Console contenus")).toBe(false);
  });

  it("« Générateur de contenus » : entrée épinglée en tête, hors groupe, vers /contenus, une seule fois", () => {
    expect(ADMIN_ENTREE_GENERATEUR.label).toBe("Générateur de contenus");
    expect(ADMIN_ENTREE_GENERATEUR.href).toBe("/contenus");
    // Hors groupes : absente de buildAdminNav, où aucune entrée ne porte ce libellé ni cette adresse.
    expect(items.filter((it) => it.label === "Générateur de contenus")).toHaveLength(0);
    expect(items.filter((it) => it.href.endsWith("/contenus"))).toHaveLength(0);
    // Première du menu : rendue avant « Aujourd'hui » et tous les groupes.
    const src = readFileSync("src/components/admin/ui/AdminSidebarNav.tsx", "utf8");
    const iEntree = src.indexOf("ADMIN_ENTREE_GENERATEUR.href");
    expect(iEntree).toBeGreaterThan(0);
    expect(iEntree).toBeLessThan(src.indexOf("Aujourd&apos;hui"));
    expect(iEntree).toBeLessThan(src.indexOf("ADMIN_LIENS_EPINGLES.commandes"));
    // Une seule fois dans tout le rendu de la barre.
    expect(src.match(/ADMIN_ENTREE_GENERATEUR\.href\}`\}/g)).toHaveLength(1);
  });
});

// ─── Menu rangé par fréquence d'usage (2026-09-28) ─────────────────────────
/*
 * Menu de la console rangé par fréquence d'usage (2026-09-28).
 *
 * Demande de Will : « la console est mal organisée ». Le menu comptait 17
 * groupes et ~150 entrées visibles ; ce qui servait rarement était en haut
 * (sept écrans de planification en tête), les e-mails en 15e position, les
 * imprimés rangés dans « Ops & monitoring », et plusieurs libellés en double
 * (« Tableau de bord » ×4, « Vue d'ensemble » ×4…).
 *
 * La refonte ne touche QUE le menu : aucune page supprimée, aucune URL
 * changée, aucun écran fusionné. Ces verrous le prouvent.
 */

const BASE = "/fr/p";

/**
 * Les `href` du menu AVANT la refonte, relevés sur `origin/main` (94e515211)
 * par `buildAdminNav("p")`, sans le préfixe `/fr/p`.
 *
 * 🔑 Les sous-onglets DÉRIVÉS de `IMPRIMES` et de `QR_CATEGORIES` n'y sont pas
 *    recopiés : ils sont recalculés depuis leur source ci-dessous. Sans quoi un
 *    imprimé ajouté ailleurs (la trame de la PR #1193, par exemple) ferait
 *    rougir ce test sur `main` sans qu'aucune entrée n'ait été perdue.
 */
const HREFS_AVANT_REFONTE: ReadonlyArray<string> = [
  "",
  "/planning/hub",
  "/planning",
  "/planning/timeline",
  "/planning/charge",
  "/planning/pipeline",
  "/planning/previsionnel",
  "/commandes",
  "/backlinks",
  "/presence",
  "/contacts",
  "/contacts/a-traiter",
  "/contacts/emails-non-ranges",
  "/contacts/appels",
  "/contacts/appels/interdits",
  "/contacts/messages",
  "/contacts/clients",
  "/contacts/presse",
  "/contacts/partenariats",
  "/contacts/investisseurs",
  "/contacts/conferences",
  "/podcast",
  "/contacts/autres",
  "/contacts/commercial",
  "/contacts/candidatures",
  "/contacts/candidatures/video",
  "/contacts/candidatures/pilotage",
  "/offres-emploi",
  "/tunnels",
  "/tunnels/prospects",
  "/tunnels/vente",
  "/tunnels/apporteurs",
  "/connaissances",
  "/content-gen/campaigns/new",
  "/content-gen/coverage/presets",
  "/content-gen/orchestrator/adhoc",
  "/content-gen/news",
  "/content-gen/audit-blog",
  "/content-gen/onboarding",
  "/content-gen",
  "/content-gen/coverage",
  "/content-gen/jobs",
  "/content-gen/observatoire",
  "/barometre-questionnaire",
  "/collaborateurs",
  "/collaborateurs/demandes",
  "/content-gen/review-queue",
  "/content-gen/publications",
  "/content-gen/publications-status",
  "/content-gen/hero-images",
  "/content-gen/citations-backfill",
  "/content-gen/coverage-map",
  "/content-gen/cities-order",
  "/content-gen/city-coverage",
  "/content-gen/cities-coverage",
  "/content-gen/city-equity",
  "/content-gen/geo",
  "/content-gen/geo/coverage-table",
  "/content-gen/quality",
  "/content-gen/chaine-editoriale",
  "/content-gen/plan-365",
  "/content-gen/plan-2027",
  "/content-gen/porte-qualite",
  "/content-gen/costs",
  "/content-gen/similarity-monitor",
  "/content-gen/brand-voice-drift",
  "/content-gen/embeddings",
  "/content-gen/external-links",
  "/content-gen/settings",
  "/content-gen/rss",
  "/content-gen/templates",
  "/content-gen/pilotage",
  "/content-gen/landing-variants",
  "/content-gen/author/manon",
  "/blog",
  "/categories",
  "/case-studies",
  "/avis",
  "/avis/collaborateurs",
  "/avis/demandes/clients",
  "/avis/demandes/collaborateurs",
  "/avis/sans-demande",
  "/avis/reglages",
  "/avis/effacement",
  "/faq",
  "/help",
  "/qualiopi/a-traiter",
  "/qualiopi/dossiers",
  "/qualiopi/vente/new",
  "/qualiopi/formations",
  "/qualiopi/formation-engine",
  "/qualiopi/formation-engine/validations",
  "/qualiopi/sessions",
  "/qualiopi/formateurs",
  "/salaries",
  "/coaching/formateurs",
  "/qualiopi/remuneration",
  "/qualiopi/formateurs/interrupteurs",
  "/qualiopi/audits",
  "/qualiopi/stagiaires",
  "/qualiopi/offres",
  "/qualiopi/clients",
  "/qualiopi/devis",
  "/qualiopi/facturation",
  "/qualiopi/facturation/new",
  "/qualiopi/facturation/plans",
  "/qualiopi/facturation/rapprochement",
  "/qualiopi/financements",
  "/garanties-journee-ia",
  "/qualiopi/cockpit-financier",
  "https://apps.tiime.fr/companies/635824/home",
  "https://studio.axion-ia.com",
  "https://studio.axion-ia.com/usine",
  "https://studio.axion-ia.com/calendrier",
  "/qualiopi/baremes-opco",
  "/qualiopi/etat-des-fonds",
  "/qualiopi/indicateurs",
  "/qualiopi/pilotage",
  "/qualiopi/appreciations",
  "/qualiopi/reclamations",
  "/qualiopi/mode-auditeur",
  "/qualiopi/veille",
  "/qualiopi/partenariats",
  "/qualiopi/sous-traitants",
  "/qualiopi/moyens",
  "/qualiopi/incidents",
  "/qualiopi/revue-direction",
  "/qualiopi/config",
  "/qualiopi/interrupteurs",
  "/qualiopi/rgpd",
  "/qualiopi/alertes",
  "/qualiopi/emails",
  "/documents-interventions/formations",
  "/documents-interventions/un-a-un",
  "/documents-interventions/audit",
  "/documents-interventions/implementations",
  "/documents-interventions/sites-web",
  "/documents-interventions/autres",
  "/documents-interventions/destinataires",
  "/documents-interventions/import",
  "/societe",
  "/societe/identite",
  "/societe/pieces-legales",
  "/societe/organisme-formation",
  "/societe/commercial",
  "/societe/audit-methode",
  "/societe/rgpd-securite",
  "/conformite-rgpd",
  "/coaching",
  "/coaching/seances",
  "/image-bank",
  "/image-bank/library",
  "/image-bank/upload",
  "/image-bank/quality",
  "/image-bank/usage-logs",
  "/presse",
  "/presse/communiques",
  "/presse/kit-media",
  "/presse/couverture",
  "/chatbot",
  "/chatbot/escalades",
  "/chatbot/conversations",
  "/chatbot/prompt",
  "/chatbot/reglages",
  "/web-vitals",
  "/emails/gabarits",
  "/emails/planche-2027",
  "/emails-envoyes",
  "/newsletter",
  "/newsletter/demandes-guide",
  "/site-explorer",
  "/site-explorer/apercus",
  "/refonte",
  "/infra",
  "/infra/backups",
  "/alerts",
  "/securite",
  "/apporteurs",
  "/apporteurs/entreprises",
  "/apporteurs/commissions",
  "/apporteurs/releves",
  "/apporteurs/challenges",
  "/annonces",
  "/annonces/liens",
  "/synchro-crm",
  "/qr-codes",
  "/imprimes",
  "/users",
  "/activity-logs",
  "/settings",
  "/2fa/setup",
];

const absolu = (h: string) => (h.startsWith("https://") ? h : `${BASE}${h}`);

describe("menu rangé par fréquence d'usage (2026-09-28)", () => {
  const items = buildAdminNav("p");

  it("aucune entrée perdue ni ajoutée : l'ensemble des href est EXACTEMENT celui d'avant", () => {
    const attendus = new Set([
      // F155 : les entrées du générateur ont quitté le menu (sauf « Visibilité »), remplacées
      // par le seul lien « Console contenus ».
      ...HREFS_AVANT_REFONTE.filter(
        (h) => !h.startsWith("/content-gen") || h === "/content-gen/pilotage",
      ).map(absolu),
      ...IMPRIMES.map((i) => `${BASE}/imprimes/${i.id}`),
      `${BASE}/contacts/envois-a-verifier`,
      ...QR_CATEGORIES.map((c) => `${BASE}/qr-codes/${c.route}`),
    ]);
    const reels = new Set(items.map((it) => it.href));
    // Contre-témoin : une liste vide des deux côtés serait « égale ».
    expect(attendus.size).toBeGreaterThan(150);
    expect(
      [...reels].filter((h) => !attendus.has(h)),
      "entrées apparues",
    ).toEqual([]);
    expect(
      [...attendus].filter((h) => !reels.has(h)),
      "entrées perdues",
    ).toEqual([]);
    // Aucun doublon ne se cache derrière l'égalité des ensembles.
    expect(items.length).toBe(reels.size);
  });

  it("les groupes suivent l'ordre d'usage demandé", () => {
    expect(ADMIN_NAV_GROUP_ORDER.map((g) => ADMIN_NAV_GROUP_LABELS[g])).toEqual([
      "Visibilité",
      "Clients",
      "Contacts & demandes",
      "Apporteurs d'affaires",
      "Recrutement salariés",
      "E-mails",
      "Formations & prestations",
      "Coaching 1-to-1",
      "Finances",
      "Imprimés & QR",
      "Contenu du site",
      "Tunnels",
      "Planification",
      "Espace presse",
      "Chatbot",
      "Banque d'images",
      "Documents",
      "Société & conformité",
      "Équipe",
      "Technique",
    ]);
  });

  it("aucun libellé en double, ni dans la barre ni dans la palette ⌘K", () => {
    // La palette montre TOUTES les entrées, masquées comprises : l'unicité se
    // vérifie donc sur l'ensemble, pas seulement sur ce que rend la barre.
    const vus = new Map<string, string>();
    const doublons: string[] = [];
    for (const it of items) {
      const deja = vus.get(it.label);
      if (deja) doublons.push(`« ${it.label} » : ${deja} et ${it.href}`);
      else vus.set(it.label, it.href);
    }
    expect(doublons).toEqual([]);
  });

  it("chaque renommage du menu garde son URL", () => {
    const renommages: ReadonlyArray<[string, string]> = [
      ["Toutes les réservations (Calendly)", "/contacts/appels"],
      ["Candidats apporteurs", "/contacts/commercial"],
      ["Candidatures emploi", "/contacts/candidatures"],
      ["Pilotage", "/planning/hub"],
      ["Occupation", "/planning/timeline"],
      ["Affaires en cours", "/planning/pipeline"],
      ["Générateur de formations", "/qualiopi/formation-engine"],
      ["Vitesse du site", "/web-vitals"],
      ["Tous les messages", "/contacts/messages"],
      ["Chatbot — accueil", "/chatbot"],
      ["Presse — vue d'ensemble", "/presse"],
    ];
    for (const [label, href] of renommages) {
      expect(items.find((it) => it.label === label)?.href, label).toBe(`${BASE}${href}`);
    }
    for (const ancien of [
      "Appels réservés",
      "Hub de pilotage",
      "Timeline ressources",
      "Pipeline commercial",
      "Formation Engine",
      "Web Vitals",
    ]) {
      expect(
        items.some((it) => it.label === ancien),
        ancien,
      ).toBe(false);
    }
    expect(Object.values(ADMIN_NAV_GROUP_LABELS)).not.toContain("Ops & monitoring");
    expect(Object.values(ADMIN_NAV_GROUP_LABELS)).not.toContain("Activité quotidienne");
  });

  it("une entrée épinglée est déclarée dans ADMIN_LIENS_EPINGLES — la barre la rend là", () => {
    const epinglees = items.filter((it) => it.epingle === true);
    // Contre-témoin : sans entrée épinglée, la boucle ne vérifierait rien.
    expect(epinglees.map((it) => it.href)).toEqual([
      `${BASE}/backlinks`,
      `${BASE}/contacts/a-traiter`,
      ADMIN_LIENS_STUDIO.studio,
      ADMIN_LIENS_STUDIO.usine,
      ADMIN_LIENS_STUDIO.calendrier,
      `${BASE}/commandes`,
    ]);
    // Relatif (ADMIN_LIENS_EPINGLES, préfixé) ou absolu (ADMIN_LIENS_STUDIO).
    const chemins = [
      ...Object.values(ADMIN_LIENS_EPINGLES).map((c) => `${BASE}${c}`),
      ...Object.values(ADMIN_LIENS_STUDIO),
    ];
    for (const it of epinglees) {
      expect(chemins, it.label).toContain(it.href);
    }
  });

  it("apporteurs : candidats, provenance, liens de campagne — sortis d'« Ops »", () => {
    const groupe = items.filter((it) => it.group === "apporteurs" && it.parent == null);
    const attendus = [
      `${BASE}/contacts/commercial`,
      `${BASE}/apporteurs`,
      `${BASE}/apporteurs/entreprises`,
      `${BASE}/apporteurs/commissions`,
      `${BASE}/apporteurs/releves`,
      `${BASE}/apporteurs/challenges`,
      `${BASE}/annonces`,
      `${BASE}/annonces/liens`,
    ];
    // La trame de l'échange (PR #1193) les rejoint dès qu'elle est dans IMPRIMES.
    if (IMPRIMES.some((i) => i.id === ID_TRAME_ECHANGE_APPORTEUR)) {
      attendus.push(`${BASE}/imprimes/${ID_TRAME_ECHANGE_APPORTEUR}`);
    }
    expect(groupe.map((it) => it.href)).toEqual(attendus);
  });

  it("imprimés et QR ont leur groupe ; « Technique » réunit Ops et Système", () => {
    const groupeDe = (href: string) => items.find((it) => it.href === `${BASE}${href}`)?.group;
    expect(groupeDe("/imprimes")).toBe("imprimes");
    expect(groupeDe("/qr-codes")).toBe("imprimes");
    for (const i of IMPRIMES.filter((x) => x.id !== ID_TRAME_ECHANGE_APPORTEUR)) {
      expect(groupeDe(`/imprimes/${i.id}`), i.id).toBe("imprimes");
    }
    for (const href of ["/web-vitals", "/alerts", "/users", "/settings", "/2fa/setup"]) {
      expect(groupeDe(href), href).toBe("ops");
    }
    expect(ADMIN_NAV_GROUP_ORDER as ReadonlyArray<string>).not.toContain("system");
  });
});

// 🔴 2026-09-30 — refonte « session de bout en bout », lot L4 (menu allégé).
//
// Constat de l'audit UX en production : « Formations & prestations » offrait
// 31 lignes et CINQ portes vers une même session. La rubrique n'en montre plus
// que 11 ; les vingt autres restent dans `buildAdminNav` (palette ⌘K, fil
// d'Ariane, URL) mais portent `parent`, que la barre latérale filtre.
describe("« Formations & prestations » : 10 entrées au plus (lot L4, 2026-09-30)", () => {
  const items = buildAdminNav("p");
  const qualiopi = items.filter((it) => it.group === "qualiopi");
  // Même filtre que `AdminSidebarNav` (it.parent == null), plus le tier : une
  // entrée `advanced` ne compte jamais parmi les entrées du mode simple.
  const visibles = qualiopi.filter((it) => it.parent == null && it.tier !== "advanced");

  it("la barre latérale en mode simple n'affiche que les 10 entrées décidées (« Clients (CRM) » est partie dans « Clients »)", () => {
    expect(visibles.length).toBeLessThanOrEqual(10);
    expect(visibles.map((it) => it.label).sort()).toEqual(
      [
        "À traiter — formations",
        "Sessions",
        "Affaires",
        "Devis",
        "Nouvelle vente",
        "Stagiaires",
        "Formateurs",
        "Catalogue",
        "Conformité & auditeur",
        "Réglages formations",
      ].sort(),
    );
  });

  it("une entrée masquée l'est aussi du RENDU : elle porte `parent`, pas seulement `tier`", () => {
    // `tier` n'est lu par aucun composant : seul `parent` retire une ligne de la
    // barre. Une entrée `advanced` sans `parent` resterait affichée.
    const trompeuses = qualiopi.filter((it) => it.tier === "advanced" && it.parent == null);
    expect(trompeuses.map((it) => it.href)).toEqual([]);
  });

  it("chaque entrée masquée a pour parent une entrée VISIBLE de la rubrique (fil d'Ariane)", () => {
    const hrefsVisibles = new Set(visibles.map((it) => it.href));
    const masquees = qualiopi.filter((it) => it.parent != null);
    expect(masquees.length).toBe(23);
    for (const it of masquees) {
      expect(hrefsVisibles.has(it.parent as string), `${it.label} → ${it.parent}`).toBe(true);
    }
  });

  it("aucune entrée n'est perdue : les 33 écrans restent trouvables par la palette ⌘K", () => {
    expect(qualiopi.length).toBe(33);
    // La palette cherche sur le libellé (cmdk) : une recherche par un mot du
    // libellé doit toujours retrouver l'écran masqué.
    const chercher = (q: string) =>
      items.filter((it) => it.label.toLowerCase().includes(q.toLowerCase())).map((it) => it.href);
    for (const [q, href] of [
      ["Veille", "/qualiopi/veille"],
      ["Pilotage Qualiopi", "/qualiopi/pilotage"],
      ["Demandes RGPD", "/qualiopi/rgpd"],
      ["Réclamations", "/qualiopi/reclamations"],
      ["E-mails à valider", "/qualiopi/emails"],
      ["Générateur de formations", "/qualiopi/formation-engine"],
      ["Barèmes OPCO", "/qualiopi/baremes-opco"],
      ["État des fonds", "/qualiopi/etat-des-fonds"],
      ["Rémunération formateurs", "/qualiopi/remuneration"],
      ["Interrupteurs formateurs", "/qualiopi/formateurs/interrupteurs"],
    ] as const) {
      expect(chercher(q), q).toContain(`/fr/p${href}`);
    }
  });

  it("Sessions ouvre le pôle des dossiers : c'est l'unique porte vers la fiche session", () => {
    const dossiers = visibles.filter((it) => it.subGroup === "dossiers");
    expect(dossiers[0]?.href).toBe("/fr/p/qualiopi/sessions");
  });
});

// ─── C1 · « Visibilité » : entrée de 1er niveau, visible en mode Simple ────────────────────────
describe("entrée « Visibilité » (C1)", () => {
  const base = "/fr/p";
  const items = buildAdminNav("p");
  const visibilite = items.find((it) => it.label === "Visibilité");

  it("pointe la route existante content-gen/pilotage, en 1er niveau, sans tier advanced", () => {
    expect(visibilite?.href).toBe(`${base}/content-gen/pilotage`);
    expect(visibilite?.group).toBe("visibilite");
    expect(visibilite?.tier).not.toBe("advanced");
    expect(visibilite?.parent).toBeUndefined();
    expect(visibilite?.subGroup).toBeUndefined();
  });

  it("est le premier groupe du menu", () => {
    expect(ADMIN_NAV_GROUP_ORDER[0]).toBe("visibilite");
    expect(ADMIN_NAV_GROUP_LABELS.visibilite).toBe("Visibilité");
  });

  it("« Pilotage SEO & IA » et « Statistiques & SEO » ne sont plus des entrées de menu", () => {
    const libelles = items.map((it) => it.label);
    expect(libelles).not.toContain("Pilotage SEO & IA");
    expect(libelles).not.toContain("Statistiques & SEO");
    // Une seule entrée vers la route : plus de doublon sous Génération > Réglages.
    expect(items.filter((it) => it.href === `${base}/content-gen/pilotage`)).toHaveLength(1);
  });

  it("les anciens écrans redirigés (analytics, keyword-tracking) n'ont plus d'entrée", () => {
    const hrefs = items.map((it) => it.href);
    expect(hrefs).not.toContain(`${base}/analytics`);
    expect(hrefs).not.toContain(`${base}/content-gen/keyword-tracking`);
  });

  it("C10 · aucune entrée « Couverture … » géographique ne reste au menu (F155)", () => {
    // « Couverture médias » (Salle de presse) n'est pas une couverture géographique.
    const couvertures = items.filter((it) => /^Couverture (?!médias)/.test(it.label));
    expect(couvertures).toEqual([]);
  });
});
