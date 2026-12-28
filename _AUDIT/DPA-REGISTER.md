# DPA Register — AXION IA SAS

**Responsable** : AXION IA SAS (RCS Grenoble, SIREN 108 018 631), représentée par Will, président · contact RGPD = `contact@axion-ia.com`
**Désignation DPO** : pas d'obligation formelle (RGPD art. 37 — AXION IA SAS
a un dirigeant unique, < 250 employés, pas de profilage à grande échelle).
Will agit comme **DPO de fait** : toute demande RGPD passe par
`contact@axion-ia.com`.
**Tenue** : ce fichier sert de registre RGPD art. 30 (registre des activités
de traitement) côté sous-processeurs. Révision trimestrielle minimum.
**Statut juridique** : RGPD (UE) 2016/679, droit français (CNIL compétente).

---

## 1. Synthèse — sous-processeurs déclarés

| #   | Sous-processeur            | Finalité                             | Localisation            | DPA    | Base légale transfert      | Statut          |
| --- | -------------------------- | ------------------------------------ | ----------------------- | ------ | -------------------------- | --------------- |
| 1   | Hetzner Online GmbH        | VPS + Storage Box backups offsite    | Allemagne (Frankfurt)   | papier | UE intra-zone              | 🟡 à signer     |
| 2   | Cloudflare, Inc.           | CDN + DDoS + Turnstile captcha **+ stockage objet R2 : toutes les pièces de l'organisme, images de signature, relevés de connexion, sauvegardes chiffrées ; avec l'accord des participants, son chiffré des visioconférences, 30 jours au plus (ligne 24)** | États-Unis (endpoint global) | accepté | SCC + EU-US DPF            | ✅ **DPA accepté le 2026-05-09** — et il détient les pièces |
| 3   | Telegram FZ-LLC            | Notifications admin (Bot API)        | Émirats Arabes Unis     | aucun  | Art. 49 + minimisation PII | ✅ ADR 0010     |
| 4   | Sentry (Functional Software) | Crash reporting + traces           | SaaS région UE (`ingest.de.sentry.io`) | online | SCC + EU-US DPF | 🟡 à signer     |
| 5   | Plausible (self-hosted)    | Analytics anonymes                   | Allemagne (VPS Hetzner) | NA     | UE intra-zone              | ✅ self-hosted  |
| 6   | Uptime Kuma (self-hosted)  | Monitoring uptime                    | Allemagne (VPS Hetzner) | NA     | UE intra-zone              | ✅ self-hosted  |
| 7   | OpenAI, LLC                | LLM contenus (GPT-4o) — content-gen  | États-Unis              | online | SCC + EU-US DPF + ZDR      | 🟡 à signer     |
| 8   | Anthropic PBC              | LLM contenus (Claude) — content-gen  | États-Unis              | online | SCC + EU-US DPF            | 🟡 à signer     |
| 9   | Perplexity AI, Inc.        | Recherche temps-réel — content-gen   | États-Unis              | online | SCC + EU-US DPF            | 🟡 à signer     |
| 10  | Unsplash Inc.              | Recherche images stock — content-gen | Canada                  | online | Décision d'adéquation UE   | 🟡 à signer     |
| 11  | Voyage AI, Inc.            | Embeddings KB (voyage-3-lite)        | États-Unis              | online | SCC + EU-US DPF            | 🟡 à signer     |
| 12  | Stripe Payments Europe Ltd | Paiements (Checkout + Radar)         | Irlande (UE) + USA      | online | SCC + EU-US DPF            | 🟡 à accepter   |
| 13  | OSM Foundation (Nominatim) | Géocodage villes saisies             | UK + UE                 | NA     | Décision d'adéquation UE   | ✅ usage public |
| 14  | DocuSeal (self-hosted)     | **Actif : contrats d'apporteurs.** Devis : usage historique (un seul devis, avant le 30/07/2026, conservé) | Allemagne (VPS Hetzner) | NA     | UE intra-zone              | ✅ self-hosted  |
| 14b | Signature maison Axion-IA (procédé interne) | Signature électronique maison (IP hachée, image de signature, identité, empreinte) | Hetzner (DB) + Cloudflare R2 | NA | UE intra-zone | ✅ interne |
| 14c | FreeTSA (freetsa.org) — autorité d'horodatage RFC 3161 (gratuit) | Horodatage du sceau d'une signature de devis : **empreinte SHA-256 seule** | Allemagne (éditeur, Wurtzbourg) ; serveurs aux États-Unis | NA — aucune donnée personnelle | Sans objet | ✅ sans objet (voir §7octies) |
| 15  | Microsoft Corporation      | Clarity analytics qualitatifs UX     | États-Unis (Azure)      | online | SCC + EU-US DPF            | 🟡 à signer     |
| 16  | Calendly LLC               | Prise de RDV /appel + capture event  | États-Unis (AWS)        | accepté | SCC                       | ✅ DPA accepté 2026-08-28 |
| 17  | Zoho Corporation (ZeptoMail) | Relais SMTP transactionnel — TOUS les e-mails sortants | Union européenne (`smtp.zeptomail.eu`) | signé | UE intra-zone | ✅ DPA signé |
| 18  | LinkedIn Ireland Unlimited | Insight Tag — reciblage publicitaire | Irlande (UE) + USA      | online | SCC + EU-US DPF            | ⚪ non activé   |
| 19  | Google Ireland Limited (Google Agenda) | Agenda de la console — lecture des rendez-vous, écriture des indisponibilités **et des rendez-vous** | Irlande (UE) + USA | ❌ aucun (compte Gmail grand public) | SCC | 🔴 **ACTIF sans DPA** — voir note |
| 20  | Google Ireland Limited (Google Meet) | Rendez-vous de découverte tenus en **visioconférence** | Irlande (UE) + USA | ❌ aucun (compte Gmail grand public) | SCC | 🔴 **ACTIF sans DPA** — voir note |
| 21  | Calendly LLC (Notetaker) | **Enregistrement et transcription** automatiques des rendez-vous en visio | États-Unis | accepté (DPA Calendly) | SCC | 🛑 **ÉCARTÉ par décision du 2026-09-01** — remplacé le 2026-09-29 par l'extension interne d'Axion-IA, voir ligne 24 ; le robot Calendly reste désactivé |
| 22  | Zoom Communications, Inc. | **Sessions de formation à distance** en visioconférence + rapport des participants (relevé de connexion) | États-Unis (régions paramétrables) | ❌ aucun (pas encore de compte) | SCC | ⚪ non activé — abonnement Pro à souscrire avant la 1re session |
| 23  | Meta Platforms Ireland Limited | Pixel Meta + API Conversions — mesure et reciblage de la campagne Facebook apporteurs (pages `/apporteur-affaires*` uniquement, après consentement) | Irlande (UE) + USA | online | SCC + EU-US DPF | ⚪ non activé (`NEXT_PUBLIC_META_PIXEL_ID` absent) |
| 24  | OpenAI, LLC (comptes rendus de rendez-vous) | **Transcription** du son des visioconférences enregistrées **avec l'accord** des participants, puis **compte rendu** et extraction des faits du dossier client | États-Unis | online (même DPA que la ligne 7) | SCC + EU-US DPF | ⚪ **non activé** — ouverture après le préavis de 30 j aux clients actifs, la signature du DPA et la publication de la notice (voir fiche 5 bis) |
| 25  | Zernio (zernio.com) | Réponses aux commentaires et messages privés sur les réseaux sociaux de la page (parcours « mot → guide ») : ID et nom du compte, texte du commentaire, messages privés, e-mail si saisi | Espagne (ZERNIO SOFTWARE SL) ; serveurs Royaume-Uni et UE, certains sous-traitants aux États-Unis | DPA intégré aux CGU (version du 19/10/2026) | SCC par défaut (DPA §11.1) + EU-US DPF pour les sous-traitants certifiés ; Royaume-Uni : adéquation | DPA de Zernio intégré aux CGU (accepté à l'inscription) ; copie signée facultative (PDF de https://zernio.com/dpa à remplir et signer, sans renvoi) (voir fiche 7nonies) |

> 🆕 **Ligne 17 ajoutée 2026-08-20** (audit Qualiopi E2E, constat `D9-5-10`).
> ZeptoMail était en production depuis le **2026-08-16** et n'apparaissait NI
> dans ce registre, NI dans `/sous-processeurs` qui se déclare « liste
> exhaustive » (art. 13.1.e). Ce n'est pas un tiers accessoire : c'est le relais
> qui achemine **la totalité** des e-mails du site, et chaque envoi lui confie
> l'adresse du destinataire **et le corps complet du message** — convocations,
> conventions, attestations, liens personnels d'émargement, accusés de demande
> RGPD. Aucune minimisation n'est possible : c'est le message lui-même qui
> transite.
>
> 🔑 **Cause racine — et ce n'est PAS « on a oublié ».** La garde posée le
> 2026-07-26 après l'omission de Calendly est adossée à `src/lib/csp.ts`, décrite
> comme « le seul goulot qu'un tiers ne peut pas contourner pour charger ».
> L'affirmation est vraie des tiers qui chargent **dans le navigateur**, et
> fausse de tous les autres : un relais SMTP appelé depuis le worker BullMQ ne
> traverse aucune CSP. La garde couvrait donc une moitié de la surface en
> paraissant la couvrir entière — et rien ne le disait. C'est exactement le
> défaut que l'omission de Calendly avait censément fermé, reproduit un étage
> plus bas.
>
> Une seconde garde couvre désormais l'autre moitié :
> `src/content/__tests__/sous-traitants-serveur.spec.ts`, adossée aux **variables
> d'environnement serveur** de `src/env.ts` — tout tiers appelé depuis le serveur
> a besoin d'une URL ou d'un secret déclaré là. Chaque variable doit être
> rattachée à un sous-traitant OU porter une exemption écrite.
>
> ⛔ **ACTION WILL** — reporter ici l'**entité contractante exacte** telle qu'elle
> figure sur le DPA signé (le groupe Zoho contracte selon les régions via des
> entités distinctes). Le code ne prouve que la région de service
> (`smtp.zeptomail.eu` = datacentre UE) ; l'entité, elle, ne se lit que sur le
> contrat, et c'est elle qui détermine le cadre de transfert opposable.
>
> ⚠️ Zoho héberge par ailleurs la **boîte humaine** `contact@axion-ia.com`. Elle
> n'est pas listée sur la page publique, dont le périmètre déclaré est
> « l'app Axion-IA » : la boîte relève du registre art. 30 de l'organisme, pas
> des sous-traitants de l'application. Si le périmètre de la page devait être
> élargi, ce serait une décision à écrire — pas un oubli à corriger.
>
> 🆕 **2026-09-27 — l'application LIT désormais cette boîte** (lecture seule,
> OAuth `ZohoMail.messages.READ`) : le worker y reconnaît les réponses des
> candidats apporteurs à leur invitation (`src/server/zoho-mail/client.ts`). La
> boîte entre donc dans le périmètre de l'app ; même groupe Zoho, même région UE.
> L'entrée ZeptoMail de la page publique le mentionne. ⛔ **ACTION WILL** —
> vérifier que le DPA Zoho signé couvre aussi Zoho Mail (et pas seulement
> ZeptoMail), ou l'étendre.

> 🆕 **Ligne 18 ajoutée 2026-08-20** (renumérotée 17 → 18 à la fusion : la ligne 17 était prise par ZeptoMail, arrivé le même jour par une autre branche). LinkedIn Insight Tag intégré au code
> (`src/components/analytics/LinkedInInsight.tsx`) mais **non activé** : la
> variable `NEXT_PUBLIC_LINKEDIN_PARTNER_ID` n'existe pas en production, aucun
> compte LinkedIn Campaign Manager n'a été créé. Le composant rend `null` →
> **aucune requête, aucun cookie déposé à ce jour.** Il sert uniquement au
> reciblage publicitaire : la mesure d'audience reste Plausible (auto-hébergé,
> sans cookie), et l'attribution des réservations passe par les UTM lus côté
> serveur sur `/appel`. Gate consentement CMP identique à Clarity ; le pixel
> `<noscript>` du snippet officiel LinkedIn est **délibérément omis** parce
> qu'il se déclencherait sans passer par le consentement.
> ⛔ **Will, avant d'activer** : accepter le DPA LinkedIn, puis poser l'ID dans
> Coolify. Passer alors le statut de ⚪ à 🟡, puis ✅ une fois le DPA accepté.

> 🆕 **Ligne 19 ajoutée 2026-08-26**, en même temps que l'intégration Google
> Agenda de la console — c'est la garde `sous-traitants-serveur.spec.ts` qui a
> refusé la branche tant que `GOOGLE_CALENDAR_PRIVATE_KEY` n'était rattachée à
> rien. Calendly avait mis quatorze mois à figurer ici ; celui-ci n'a pas pu
> attendre une heure.
>
> 🔴 **ET C'EST LA LIGNE LA PLUS INCONFORTABLE DU REGISTRE.** L'agenda visé est
> un compte **Gmail grand public**. Les conditions consommateur de Google ne
> comportent AUCUN accord de sous-traitance au sens de l'art. 28 : un DPA
> n'existe que sur Google Workspace. Autrement dit, des noms et coordonnées de
> prospects transitent déjà par cet agenda — Calendly les y écrit depuis le
> 2026-05-26, indépendamment de cette intégration — **sans contrat de
> sous-traitance**. Le brancher à la console ne crée pas le problème, il le rend
> visible et le documente.
>
> ⛔ **Will** : la seule sortie propre est de basculer l'agenda professionnel sur
> **Google Workspace** (~6 €/mois), qui ouvre le DPA et les CCT. À défaut, cette
> ligne restera ❌ et un auditeur la trouvera.
>
> ✅ **DÉCISION DE WILL — 2026-08-28.** Agenda maintenu sur compte Google grand
> public. Écart art. 28 **identifié et assumé**, non subi. Mesures compensatoires :
> aucune donnée sensible dans les événements, volume limité (~20 événements
> glissants), suppression à 3 ans. **Bascule Google Workspace prévue en janvier
> 2027.** Cette ligne reste ❌ jusque-là, délibérément : la retirer rendrait le
> tableau public de transparence (art. 13.1.e) **faux**, alors que le traitement,
> lui, continuerait. Un écart piloté et daté se défend ; un traitement absent du
> registre, non.
>
> 🔴 **STATUT PASSÉ DE ⚪ À ACTIF LE 2026-08-28.** La phrase retirée disait
> « tant que les trois variables `GOOGLE_CALENDAR_*` ne sont pas posées en
> production, la console n'émet aucun flux : le statut reste ⚪ ». Elles sont
> posées, et le flux a été **mesuré** le 2026-08-27, événement témoin à l'appui :
> un événement écrit depuis la console ferme le créneau correspondant chez
> Calendly en **11 secondes**.
>
> Tant que le statut disait « non activé », l'absence de DPA pouvait se lire
> comme théorique — un risque en attente d'être créé. Elle ne l'est plus. Et le
> périmètre s'est élargi dans le même mouvement : depuis le 2026-08-27, la
> console ne pose plus seulement des plages d'indisponibilité (qui ne portent
> aucune donnée personnelle), elle **crée et modifie des rendez-vous**, avec le
> nom et le numéro de téléphone du contact. La colonne « Finalité » est corrigée
> en conséquence, et la fiche publique `subprocessors.ts` aussi — elle affirmait
> « aucune donnée nouvelle ne lui est transmise ».

> 🆕 **Ligne 16 ajoutée 2026-07-26** (lot L10 / constat X2). Calendly était en
> production depuis le 2026-05-26 — onze jours après le gel de la SSOT publique
> du 2026-05-15 — et n'apparaissait dans AUCUN des trois registres, pendant que
> `/sous-processeurs` se déclarait « exhaustive » (art. 13.1.e). Vérifié le
> 2026-07-26 : `curl -s https://axion-ia.com/fr/sous-processeurs | grep -ci
> calendly` → 0. Rien ne forçait la mise à jour lors de l'ajout d'un
> sous-traitant : c'est ce défaut de mécanisation, et non un critère d'inclusion
> trop étroit, qui est la cause racine. Un test Vitest
> (`src/content/__tests__/subprocessors-coherence.spec.ts`) échoue désormais si
> un hôte tiers est ajouté à `src/lib/csp.ts` sans entrée correspondante ici et
> dans la SSOT.
>
> 🔴 **ACTION WILL** — accepter le DPA sur https://calendly.com/dpa (acceptation
> au dashboard, même mécanisme que Cloudflare / Stripe / Sentry), puis passer
> cette ligne à « ✅ accepté » avec la date. Tant que ce n'est pas fait, un
> sous-traitant américain `active` sans DPA accepté est un écart art. 28.3.
>
> ⚠️ **Ligne 4 corrigée le même jour** : Sentry était déclaré self-hosted UE
> intra-zone, DPA « NA ». C'est le SaaS Sentry région UE
> (`ingest.de.sentry.io`, vérifié dans le HTML de production), ce que la SSOT
> publique déclarait déjà correctement. Le DPA est donc bien à signer.
>
> ✅ Entité corrigée le 29/09/2026 : reste de la bascule de juin. Le
> responsable est AXION IA SAS (droit français, CNIL compétente), comme
> dans `legal.ts` et `src/lib/identite-legale-ssot.ts`.

> ⚠️ **Backblaze N'EST PAS utilisé**. Le code utilise Hetzner Storage Box uniquement
> (`HETZNER_STORAGE_*` env vars). La mention Backblaze dans `src/content/legal.ts`
> Sprint 24/A1 doit être retirée — voir Action correctif §8 ci-dessous.

> 🆕 **Lignes 7-9 ajoutées 2026-05-14** (Pass B fix P0-3). Les 3 providers IA
> du content generator sont déclarés _avant activation prod_ — leurs clés API
> ne sont pas encore en Coolify env vars. Les DPA doivent être signés/acceptés
> avant que Will n'active `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`,
> `PERPLEXITY_API_KEY` en production.

> 🆕 **Lignes 10-14 ajoutées 2026-05-15** (Audit B5 fix P0-2/P0-3/P0-5).
> Cinq sous-processeurs supplémentaires ajoutés au registre RGPD art. 30 :
>
> - **Unsplash** (content-gen actif, DPA non signé → bloquant cutover).
> - **Voyage AI** (V1 = stub déterministe ; activation Sprint KB-13 lorsque
>   `VOYAGE_API_KEY` est ajoutée à Coolify env — DPA à signer avant).
> - **Stripe / OSM / DocuSeal** : déjà déclarés dans `src/content/subprocessors.ts`
>   (page publique `/sous-processeurs`) mais oubliés du registre interne art. 30.
>   La SSOT publique unique est désormais `src/content/subprocessors.ts` ; ce
>   registre interne lui correspond ligne à ligne (RGPD art. 30 + 28).

> 🆕 **Ligne 15 ajoutée 2026-05-15** (Méta-cert AGENT 21 P0-C — Microsoft
> Clarity remis en service en mode compliant). Le composant `Clarity` est
> désormais gaté sur consent CMP explicite (`CookieConsent` banner) avec
> stockage `localStorage` 13 mois (recommandation CNIL). Cookies `_clck` +
> `_clsk` déposés uniquement post-accept visiteur. Will doit signer le DPA
> Microsoft online (lien `documentationUrl` dans `subprocessors.ts`).
> Sans DPA signé, le statut `activationStatus` reste `pending_activation`
> dans la SSOT publique malgré la présence du code.

---

## 2. Hetzner Online GmbH (priorité 1 — bloquant cutover)

| Champ                     | Valeur                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| **Nom légal**             | Hetzner Online GmbH                                                                         |
| **Adresse**               | Industriestr. 25, 91710 Gunzenhausen, Allemagne                                             |
| **Finalité**              | Hébergement VPS CPX32 + Storage Box BX11 (backups offsite chiffrés AES-256)                 |
| **Données traitées**      | Toutes les données applicatives (DB Postgres, Redis, fichiers uploads, backups DB chiffrés) |
| **Localisation physique** | Datacenter Frankfurt (UE)                                                                   |
| **Garanties**             | ISO 27001, ISO 9001, BSI C5, EU-DSGVO compliant                                             |
| **DPA**                   | À signer (papier ou électronique)                                                           |
| **Lien template**         | https://docs.hetzner.com/de/dsgvo/ (FR/DE/EN)                                               |
| **Procédure**             | Connexion Hetzner Robot → Compliance → DSGVO/GDPR → Sign Auftragsverarbeitungsvertrag       |
| **Durée conservation**    | Liée au contrat (résiliation = 30 j de purge auto)                                          |
| **Statut**                | 🟡 **À SIGNER** par Will avant cutover                                                      |
| **Date signature**        | _(à compléter)_                                                                             |
| **Référence interne**     | _(à compléter — n° ticket Hetzner)_                                                         |

---

## 3. Cloudflare, Inc.

| Champ                     | Valeur                                                                        |
| ------------------------- | ----------------------------------------------------------------------------- |
| **Nom légal**             | Cloudflare, Inc.                                                              |
| **Adresse**               | 101 Townsend St, San Francisco, CA 94107, USA                                 |
| **Finalité**              | CDN + protection DDoS + Turnstile (captcha anti-spam formulaires) **et stockage objet Cloudflare R2** |
| **Données traitées**      | Réseau : IP visiteur, User-Agent, requêtes HTTP (logs CDN). **Stockage R2 : le contenu des pièces** — conventions, convocations, émargements, attestations, certificats, devis, factures, avoirs, exemplaires signés, supports (`documents/`, `supports/`) ; **images de signature manuscrite** (`emargement/…png`) ; **relevés de connexion CSV nominatifs** des sessions à distance (`presence/…`, nom + e-mail + horaires) ; kits d'intervention (`interventions/`) ; **sauvegardes chiffrées** — bases de données, Redis, Plausible, DocuSeal, banque d'images, l'archive des secrets d'exploitation, et `files/` : les volumes de la console, **dont les CV reçus par candidature** et les médias des avis |
| **Localisation physique** | Edge mondial pour le CDN. **Stockage R2 — relevé par Will au tableau de bord le 2026-09-20** : `axion-ia-backups` (créé le 2026-05-09, région **EEUR**, 1,61 k objets, 2,28 Go — le site) et `axion-audit-backups` (créé le 2026-08-28, région **WEUR**, 8,14 k objets, 49,7 Mo — l'application d'audit). Les deux en **juridiction « par défaut »**, joints par l'endpoint global `…r2.cloudflarestorage.com`. ⚠️ WEUR/EEUR sont des **indications de région, pas une garantie de résidence** : Cloudflare stocke en Europe de préférence, rien n'oblige les données à y rester. Compartiment ajouté depuis : `axion-ia-backups-base-immutable` (seconde copie quotidienne chiffrée de la base ; région et juridiction **à relever** au tableau de bord). La juridiction se choisit **à la création** et ne se modifie plus |
| **Garanties**             | DPA + clauses contractuelles types (SCC) + EU-US Data Privacy Framework (DPF) |
| **DPA**                   | Online, **accepté le 2026-05-09** (source : `docs/runbooks/R28-dpa-renewal.md`). Il couvre **aussi R2** : ce n'est pas un DPA « CDN » |
| **Lien**                  | https://www.cloudflare.com/cloudflare-customer-dpa/                           |
| **Procédure**             | Dashboard Cloudflare → Manage Account → Configurations → Privacy → Sign DPA   |
| **Durée conservation**    | Logs CDN : 30 j max. **Pièces R2 : 5 ans annoncés** (`DOCUMENT_RETENTION_YEARS`, imprimé sur les pièces ; `suppressionPrevueAt` en base). ⛔ **Aucune purge n'applique cette échéance aux PIÈCES** : `suppressionPrevueAt` n'est lu par aucun effacement (cf. `src/server/qualiopi/legal/retention-echeance.ts`). ⚠️ Ne pas confondre avec la rotation des SAUVEGARDES, qui existe bel et bien : `prune_r2` (`scripts/backup-lib.sh`) supprime par rang de récence — `files/` 14, `secrets/` 30, `postgres/hourly/` 24, `docuseal/` 24 — entre autres : `redis/`, `plausible/*` et `image-bank/` tournent aussi, selon `retention_for_type` (`scripts/backup-lib.sh`). La **seconde copie quotidienne de la base** (`axion-ia-backups-base-immutable`) ne tourne pas par script : verrou de 35 jours, expiration à 36 jours, réglés sur le bucket. Deux mécanismes distincts, un seul manque. Seules suppressions réelles : purge RGPD art. 17 des images de signature, rollback de signature, suppression admin d'une version, ZIP temporaire |
| **Statut**                | ✅ **ACCEPTÉ** — confirmé par Will le 2026-09-20. ⚠️ Ce registre a porté « à accepter » alors que l'accord existait : l'écart jouait en défaveur de l'organisme |
| **Date signature**        | **2026-05-09** — source : `docs/runbooks/R28-dpa-renewal.md` (« online accepté 2026-05-09 »). ⚠️ Une première rédaction portait « non retrouvée » : Will ne s'en souvenait pas et j'avais renoncé à chercher dans ce troisième registre. La date existait |

> ⚠️ **CE FICHIER EST DANS UN DÉPÔT PUBLIC** (`will383842/axion-ia`, visibilité
> `PUBLIC`, vérifié le 2026-09-20). Un registre art. 30 est une pièce INTERNE :
> il énumère par construction ce qui n'est pas encore en règle. Les écarts
> ci-dessous sont donc lisibles par n'importe qui, y compris par une personne
> qui voudrait s'en servir. Rien ici n'est exploitable techniquement : aucun
> identifiant, aucune clé, aucun point d'accès interne — les seules URL du
> fichier sont les pages publiques de DPA des prestataires. Mais ⛔ **la place de ce fichier est une
> décision à prendre** : le sortir du dépôt (par exemple sous
> `Projets/_PRIVE-HORS-DEPOT/`) ou assumer sa publication. Le constat précède
> cette livraison : le fichier portait déjà « ACTIF sans DPA » et une note sur
> une donnée de santé dans des sauvegardes.
>
> 🔴 **§3 RÉÉCRIT LE 2026-09-20.** Cette fiche n'a décrit pendant des mois que le
> réseau — « CDN + DDoS + Turnstile », « logs CDN 30 j ». Or **c'est Cloudflare
> qui détient les pièces** : conventions, attestations, factures, exemplaires
> signés, **images de signature manuscrite** et **relevés de connexion
> nominatifs**. Un auditeur lisant l'ancienne fiche aurait conclu que le
> prestataire ne voit que des adresses IP.
>
> **Pourquoi personne ne l'a vu** — deux angles morts, corrigés dans la même
> livraison :
> 1. l'entrée **Hetzner** de `src/content/subprocessors.ts` s'attribuait le
>    « stockage objet » : le lecteur qui cherchait où sont ses documents
>    trouvait le mauvais sous-traitant ;
> 2. **aucune variable `R2_*` n'était déclarée dans `src/env.ts`**, et la garde
>    `src/content/__tests__/sous-traitants-serveur.spec.ts` dérive sa liste de
>    ce fichier — R2 lui était structurellement invisible. Son filtre ne
>    reconnaissait d'ailleurs que les secrets et les URL : `R2_ACCOUNT_ID` et
>    `R2_ENDPOINT` n'auraient pas été recensés même déclarés. Mesuré : avant
>    correction, retirer R2 du classement laissait la garde **verte**.
>
> ✅ **VÉRIFIÉ PAR WILL LE 2026-09-20 — ces deux points ne sont plus des questions** :
> · **aucun accès public** sur les deux compartiments : pas de domaine
>   personnalisé, URL publique `r2.dev` **désactivée**, lecture par clés API S3
>   seulement. Le constat de plateforme rejoint celui du code, qui ne construit
>   aucune URL publique et ne lit jamais `R2_PUBLIC_BASE_URL` ;
> · **juridiction « par défaut » sur les deux**, régions EEUR et WEUR.
>   **Décision de Will du 2026-09-20 : on reste, et on l'écrit.** Migrer
>   supposerait de créer un compartiment en juridiction UE, d'y recopier 2,3 Go
>   et de basculer le code sur `…eu.r2.cloudflarestorage.com` — sans changer le
>   fait que le sous-traitant est américain. Ce qui protège ici, ce sont les
>   clauses contractuelles types, pas la géographie.
>
> ⛔ **RESTE À WILL, sur R2** :
> 1. ✅ **LE DPA EST ACCEPTÉ** (confirmé par Will le 2026-09-20). Ce reste a été
>    écrit comme « le seul vrai manque » alors que l'accord existait déjà : le
>    registre se trompait CONTRE l'organisme. L'obligation de l'**art. 28 §3**
>    — un traitement par un sous-traitant doit être régi par un contrat — est
>    donc satisfaite, et c'est ce contrat qui porte les clauses contractuelles
>    types du transfert hors UE, pour R2 comme pour le CDN.
>    📅 Date d'acceptation : **2026-05-09**, retrouvée dans
>    `docs/runbooks/R28-dpa-renewal.md`. Rien ne reste sur ce point ;
> 1bis. **déclarer les DEUX compartiments** s'ils relèvent du même responsable
>    de traitement — `axion-ia-backups` sert le site, `axion-audit-backups`
>    l'application d'audit. ⚠️ `R2_BUCKET_IMMUTABLE` figure dans le code et les
>    scripts, mais le relevé du 2026-09-20 ne montre **aucun compartiment
>    immuable**, et `scripts/restore-secrets-test-r2.sh` note qu'elle n'a jamais
>    été configurée : le miroir à Object Lock est un dispositif **prévu, pas
>    actif**. À trancher — l'activer, ou retirer du code ce qui le suppose ;
> 3. trancher **5 ans** (mentions imprimées sur les pièces) contre **10 ans**
>    (en-tête de `src/lib/r2-storage.ts`, obligation comptable CGI 242 nonies A)
>    pour les factures — les deux durées coexistent dans le dépôt ;
> 4. décider si l'échéance annoncée doit être **appliquée** : aujourd'hui elle
>    est écrite, imprimée, et jamais exécutée ;
> 5. arbitrer deux expositions constatées : les liens signés **14 jours**
>    envoyés par e-mail aux formateurs (`intervention-documents/notifications.ts`),
>    et le **miroir immuable sans `--delete`**, qui conserve une pièce effacée
>    de la source — ce qui touche directement le droit à l'effacement.

---

## 4. Telegram FZ-LLC

| Champ                     | Valeur                                                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nom légal**             | Telegram FZ-LLC                                                                                                                                 |
| **Adresse**               | 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ (UK) — opérations FZ-LLC Dubai                                                            |
| **Finalité**              | Notifications admin via Bot API (~14 messages/jour côté ops)                                                                                    |
| **Données traitées**      | **PII minimisée** (cf. ADR 0010) : email partiel `j****@acme.com`, initiales `J. D.`, téléphone partiel, sociétés en clair, dates/prix/IDs UUID |
| **Localisation physique** | Émirats Arabes Unis (EAU) — pays sans décision d'adéquation                                                                                     |
| **Garanties**             | Aucun DPA standard. **Base légale = RGPD art. 49.1.a (consentement explicite admin)** + minimisation PII (ADR 0010).                            |
| **DPA**                   | NA — pas de DPA standard pour Telegram Bot API                                                                                                  |
| **Procédure mitigation**  | ADR 0010 acté + helper `src/lib/pii-redaction.ts` + 14 sites patchés                                                                            |
| **Statut**                | ✅ **CONFORME** post-Sprint-24.1 (minimisation appliquée)                                                                                       |
| **Révision**              | Si volume > 100 msg/jour ou multi-utilisateur ops → migrer Mattermost UE (option B ADR 0010)                                                    |

---

## 5. OpenAI, LLC (content-gen — priorité 2 avant cutover RUN)

| Champ                     | Valeur                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nom légal**             | OpenAI, LLC                                                                                                                                                               |
| **Adresse**               | 3180 18th Street, San Francisco, CA 94110, USA                                                                                                                            |
| **Finalité**              | Génération de contenu éditorial (GPT-4o + gpt-4o-mini) — landing villes, blog, comparatifs, FAQ                                                                           |
| **Données traitées**      | Prompts éditoriaux (slug ville, audience size INSEE, organisation type, search intent). **Aucune PII client** (pas d'email/nom/téléphone dans les prompts).               |
| **Localisation physique** | États-Unis (option EU data residency activable sur compte Enterprise)                                                                                                     |
| **Garanties**             | DPA standard + SCC (annexe IV) + EU-US Data Privacy Framework (OpenAI inscrit DPF list)                                                                                   |
| **DPA**                   | Online — `https://openai.com/policies/data-processing-addendum`                                                                                                           |
| **Procédure**             | Platform OpenAI → Settings → Data Controls → Sign DPA. Activer **Zero Data Retention (ZDR)** si éligible (org Tier 4+).                                                   |
| **Durée conservation**    | API standard : 30 j abuse monitoring (puis purge). ZDR : 0 j.                                                                                                             |
| **Statut**                | 🟡 **À SIGNER** par Will avant activation `OPENAI_API_KEY` en prod                                                                                                        |
| **Date signature**        | _(à compléter)_                                                                                                                                                           |
| **Référence interne**     | _(à compléter — ID compte OpenAI)_                                                                                                                                        |
| **Risk note**             | Si demain les prompts incluent du contenu client (logs Sentry réinjectés, snippets feedback) → re-évaluer base légale + minimisation. V1 = prompts éditoriaux uniquement. |

> « Aucune PII client » vaut pour **cet usage éditorial seulement** : les comptes
> rendus de rendez-vous, eux, transmettent de la parole (fiche 5 bis, ligne 24).

---

## 5 bis. OpenAI, LLC (comptes rendus de rendez-vous — ligne 24)

| Champ                     | Valeur |
| ------------------------- | ------ |
| **Nom légal**             | OpenAI, LLC |
| **Finalité**              | Transcription du son des visioconférences enregistrées avec l'accord des participants (`gpt-4o-transcribe-diarize`), puis compte rendu et extraction des faits du dossier client (API Responses, `store: false`). Dictée d'un résumé après un rendez-vous téléphonique (6.1.f). |
| **Données traitées**      | Son des deux pistes (voix de Williams, voix des autres participants), texte transcrit, catalogue des offres sans prix. Personnes : prospects, clients, personnes mentionnées pendant l'échange (art. 14). |
| **Base légale**           | Consentement (6.1.a) pour l'enregistrement ; intérêt légitime (6.1.f) pour la dictée. |
| **Localisation physique** | États-Unis |
| **Garanties**             | DPA OpenAI + SCC + EU-US Data Privacy Framework |
| **Conservation chez OpenAI** | `/v1/audio/transcriptions` : **aucune** conservation. `/v1/responses` : journaux de lutte contre les abus **30 jours**, aucun état avec `store: false`. Pas d'entraînement sur les données d'API. Rétention zéro : à demander. |
| **Conservation chez Axion-IA** | Son chiffré (R2, ligne 2) : effacé à la validation du compte rendu, 30 jours au plus. Segments 12 mois. Comptes rendus et faits : prospect 3 ans après la dernière rencontre, client 5 ans après la dernière activité commune. Versions remplacées ou rejetées 90 jours. Preuves d'accord : fin du dossier + 5 ans. |
| **Accès**                 | Seuls Will et les administrateurs lisent comptes rendus, transcriptions et citations (A2). |
| **Statut**                | ⚪ **NON ACTIVÉ.** Conditions, dans l'ordre : **DPA signé** et partage pour l'entraînement désactivé (geste de Will, platform.openai.com → Settings → Organization → Data controls) ; notice lue et acceptée par Will, puis publiée (interrupteur `src/server/visio/visio-annonce.ts` ; sans lui, `ouvert` reste `pilote`, contrôlé par `src/server/visio/ouverture.ts`). Préavis de 30 jours : il ne retarde plus l'ouverture (décision du 29/09) ; les rencontres des clients actifs restent refusées tant qu'il court. |
| **Date signature**        | _(à compléter par Will)_ |
| **Analyse d'impact**      | Hors dépôt (Drive, dossier 00 Juridique — B16). |

---

## 6. Anthropic PBC (content-gen — priorité 2 avant cutover RUN)

| Champ                     | Valeur                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Nom légal**             | Anthropic PBC                                                                                         |
| **Adresse**               | 548 Market St, PMB 90375, San Francisco, CA 94104, USA                                                |
| **Finalité**              | Génération de contenu éditorial (Claude Sonnet/Opus/Haiku) — fallback OpenAI + multi-modèles V2       |
| **Données traitées**      | Idem OpenAI : prompts éditoriaux uniquement, pas de PII client                                        |
| **Localisation physique** | États-Unis (option AWS Bedrock EU activable via account-switch Bedrock)                               |
| **Garanties**             | Commercial DPA + SCC + EU-US Data Privacy Framework (Anthropic inscrit DPF list)                      |
| **DPA**                   | Online — `https://www.anthropic.com/legal/commercial-terms` → "Data Processing Addendum"              |
| **Procédure**             | Console Anthropic → Settings → Privacy → Sign DPA. Bedrock EU : changer endpoint vers `eu-central-1`. |
| **Durée conservation**    | API standard : 30 j abuse monitoring (commercial), opt-out training par défaut.                       |
| **Statut**                | 🟡 **À SIGNER** par Will avant activation `ANTHROPIC_API_KEY` en prod                                 |
| **Date signature**        | _(à compléter)_                                                                                       |
| **Référence interne**     | _(à compléter — ID compte Anthropic)_                                                                 |

---

## 7. Perplexity AI, Inc. (content-gen — priorité 2 avant cutover RUN)

| Champ                     | Valeur                                                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Nom légal**             | Perplexity AI, Inc.                                                                                                                     |
| **Adresse**               | 575 Market St, Floor 35, San Francisco, CA 94105, USA                                                                                   |
| **Finalité**              | Recherche temps-réel + citations sources (Sonar API) — enrichissement RSS, fact-checking V2                                             |
| **Données traitées**      | Requêtes éditoriales (slug, thématique). Réponses incluent URLs sources citées (CreativeWork JSON-LD). Pas de PII.                      |
| **Localisation physique** | États-Unis (pas d'option EU à date 2026-05)                                                                                             |
| **Garanties**             | DPA standard + SCC + EU-US Data Privacy Framework (Perplexity inscrit DPF list 2024)                                                    |
| **DPA**                   | Online — `https://www.perplexity.ai/hub/legal/dpa`                                                                                      |
| **Procédure**             | Account Perplexity API → Compliance → Sign DPA + accept SCC.                                                                            |
| **Durée conservation**    | API standard : 30 j (logs requêtes).                                                                                                    |
| **Statut**                | 🟡 **À SIGNER** par Will avant activation `PERPLEXITY_API_KEY` en prod                                                                  |
| **Date signature**        | _(à compléter)_                                                                                                                         |
| **Référence interne**     | _(à compléter — ID compte Perplexity)_                                                                                                  |
| **Note**                  | Si Perplexity n'offre pas EU data residency à l'horizon V2 et que les coûts ne le justifient pas, fallback OpenAI/Anthropic uniquement. |

---

## 7bis. Unsplash Inc. (content-gen — priorité 2 avant cutover RUN)

| Champ                     | Valeur                                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Nom légal**             | Unsplash Inc.                                                                                                           |
| **Adresse**               | 400 Atlantic Avenue, Suite 200, Montréal, QC H2Y 1H1, Canada                                                            |
| **Finalité**              | Recherche d'images stock libres de droits (attribution photographe) pour illustrations Articles content-gen             |
| **Données traitées**      | Mots-clés de recherche image (FR/EN) — **aucune donnée visiteur**                                                       |
| **Localisation physique** | Canada + USA (CDN global)                                                                                               |
| **Garanties**             | DPA standard + Décision d'adéquation UE-Canada (2001) couvrant le traitement principal                                  |
| **DPA**                   | Online — à signer depuis le dashboard Unsplash for Business / API                                                       |
| **Lien**                  | https://unsplash.com/privacy                                                                                            |
| **Procédure**             | Demander DPA via `https://unsplash.com/data-request` (contact `privacy@unsplash.com`)                                   |
| **Durée conservation**    | Logs API : 90 j                                                                                                         |
| **Statut**                | 🟡 **À SIGNER** par Will avant cutover RUN (avant que `UNSPLASH_ACCESS_KEY` ne soit ajouté en Coolify prod)             |
| **Date signature**        | _(à compléter)_                                                                                                         |
| **Référence interne**     | _(à compléter — ID compte Unsplash)_                                                                                    |
| **Risk note**             | Risque RGPD très faible (aucune PII visiteur transmise). DPA principalement formel pour conformité art. 28 du registre. |

---

## 7ter. Voyage AI, Inc. (content-gen — embeddings KB, activation différée)

| Champ                     | Valeur                                                                                                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nom légal**             | Voyage AI, Inc.                                                                                                                                                                                     |
| **Adresse**               | Palo Alto, CA, États-Unis                                                                                                                                                                           |
| **Finalité**              | Embeddings vectoriels (`voyage-3-lite`, 1024 dim) pour la base de connaissances éditoriale (recherche hybride dedup factory)                                                                        |
| **Données traitées**      | Texte éditorial **public uniquement** (hard gate code `EmbeddingConfidentialityRefusal` : entrées `confidential`/`secret` refusées)                                                                 |
| **Localisation physique** | États-Unis                                                                                                                                                                                          |
| **Garanties**             | DPA standard + SCC + EU-US Data Privacy Framework                                                                                                                                                   |
| **DPA**                   | Online — Voyage Console > Settings > Compliance                                                                                                                                                     |
| **Lien**                  | https://www.voyageai.com/privacy                                                                                                                                                                    |
| **Procédure**             | Console Voyage AI → Account → Sign DPA. Activer ZDR si proposé en option Enterprise.                                                                                                                |
| **Durée conservation**    | Embeddings : ne sont pas conservés par Voyage (computed-and-returned). Logs API : 30-60 j.                                                                                                          |
| **Statut**                | 🟡 **À SIGNER** par Will avant que `VOYAGE_API_KEY` ne soit ajouté en Coolify env (V1 = stub déterministe SHA-256, aucun appel sortant aujourd'hui — cf. `src/lib/knowledge/embeddings.ts` L21-55). |
| **Date signature**        | _(à compléter)_                                                                                                                                                                                     |
| **Référence interne**     | _(à compléter — ID compte Voyage AI)_                                                                                                                                                               |
| **Risk note**             | Risque RGPD nul tant que la clé n'est pas en Coolify env. **Bloquant cutover Sprint KB-13** (activation embeddings live).                                                                           |

---

## 7quater. Stripe Payments Europe Ltd

| Champ                     | Valeur                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Nom légal**             | Stripe Payments Europe Ltd                                                                                         |
| **Adresse**               | 1 Grand Canal Street Lower, Grand Canal Dock, Dublin, Irlande (UE)                                                 |
| **Finalité**              | Traitement des paiements (Checkout, webhooks), Stripe Radar anti-fraude, gestion des remboursements                |
| **Données traitées**      | Email, nom, montants facturés/payés, n° de facture, métadonnées booking. **Aucun numéro de carte** (Stripe-hosted) |
| **Localisation physique** | UE (Dublin, Frankfurt) avec réplication USA pour Radar                                                             |
| **Garanties**             | DPA standard + SCC + EU-US Data Privacy Framework (Stripe US inscrit DPF list)                                     |
| **DPA**                   | Online — Stripe Dashboard > Settings > Privacy & Compliance                                                        |
| **Lien**                  | https://stripe.com/legal/dpa                                                                                       |
| **Procédure**             | Dashboard Stripe → Settings → Privacy → Accept Data Processing Agreement                                           |
| **Statut**                | 🟡 **À ACCEPTER** depuis Stripe Dashboard (déclaratif côté Will)                                                   |
| **Date signature**        | _(à compléter)_                                                                                                    |

---

## 7quinquies. OpenStreetMap Foundation (Nominatim)

| Champ                     | Valeur                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Nom légal**             | OpenStreetMap Foundation                                                                                 |
| **Adresse**               | St John's Innovation Centre, Cowley Road, Cambridge, CB4 0WS, Royaume-Uni                                |
| **Finalité**              | Géocodage des villes saisies par les visiteurs (calcul buffer trajet Booking) — usage **public anonyme** |
| **Données traitées**      | Nom de ville en clair + code pays. **Aucune IP visiteur transmise** (proxy serveur).                     |
| **Localisation physique** | UE + Royaume-Uni                                                                                         |
| **Garanties**             | Royaume-Uni : décision d'adéquation UE-UK active. Politique de confidentialité OSM Foundation publique.  |
| **DPA**                   | NA — usage de l'API publique gratuite, pas de contrat commercial                                         |
| **Lien**                  | https://wiki.osmfoundation.org/wiki/Privacy_Policy                                                       |
| **Procédure mitigation**  | Cache local 30 j côté Axion-IA pour réduire les appels. Respect quota OSM (1 req/s).                     |
| **Statut**                | ✅ **CONFORME** (usage public anonyme + décision adéquation)                                             |

---

## 7sexies. DocuSeal Community (self-hosted) — ACTIF (contrats d'apporteurs) ; devis : usage historique (2026-11-06)

| Champ                     | Valeur                                                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Nom légal**             | Auto-hébergement (open-source DocuSeal Community Edition)                                                                               |
| **Adresse**               | Hébergement Hetzner Frankfurt (VPS dédié AXION IA SAS)                                                                                  |
| **Finalité**              | **Contrats d'apporteurs : usage actif.** **Devis : usage historique** — un seul devis a été signé par ce procédé avant le 30/07/2026 et il est conservé ; les nouveaux devis se signent par le procédé interne (section 7septies) |
| **Données traitées**      | Contrats d'apporteurs : nom, e-mail et signature des signataires, contenu signé, journal d'audit (horodatage, IP, navigateur), empreinte du PDF. Devis historique (un seul) : nom et e-mail du signataire, contenu signé, horodatage, empreinte du PDF |
| **Localisation physique** | Allemagne (UE) — auto-hébergé                                                                                                           |
| **Garanties**             | Pas de tiers extérieur (AXION IA SAS seul responsable). Backups chiffrés AES-256 sur Hetzner Storage Box.                               |
| **DPA**                   | NA — pas de sous-traitant externe                                                                                                       |
| **Lien**                  | https://www.docuseal.com                                                                                                                |
| **Statut**                | ✅ **CONFORME** (self-hosted UE). Preuve du devis historique : `scripts/export-docuseal-devis-historique.ts` (PDF signé + journal d'audit versés dans R2). |

## 7septies. Signature maison Axion-IA (procédé de signature électronique interne)

| Champ                | Valeur                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Nature**           | Procédé développé par Axion-IA, sans prestataire de signature tiers                                        |
| **Finalité**         | Signature des devis et documents contractuels ; le contrat est formé à la contresignature d'Axion-IA (CGV art. 6.2) |
| **Données traitées** | Adresse IP hachée, image de signature, identité du signataire, empreinte du document                       |
| **Localisation**     | Base : Hetzner (UE) ; pièces et images de signature : Cloudflare R2 (cf. section Cloudflare)               |
| **DPA**              | NA — pas de sous-traitant supplémentaire                                                                   |
| **Statut**           | ✅ **CONFORME** (interne, UE)                                                                              |

### 7septies.1 — Signature renforcée du devis à formules (lot 4 bis) : conservation et droits

| Donnée | Durée de conservation | Effacement / export (RGPD) |
| ------ | --------------------- | -------------------------- |
| `document_signatures` : `signataireNom`, `signataireEmail`, **`declarationNom`, `declarationFonction`**, `pouvoirDeclareAt`, `codeVerifieAt` | Durée de la preuve de signature (conservation du devis signé) | **Exception « colonne scellée »** (art. 17(3)(e), art. 1366 C. civ.) : ces colonnes entrent dans l'empreinte du sceau V4 ; les écraser ferait rendre `empreinte_invalide`. Déclarée dans `src/lib/rgpd-erase.ts` et `rgpd-aucune-table-n-echappe-en-silence.spec.ts`. |
| **`document_signature_codes`** (code **haché** HMAC, `jeton_id`, essais, instants) | **Pas de purge automatique** : aucune suppression logique n'est possible sans perdre la preuve que le code a été vérifié avant la signature ; la durée de conservation est donc **celle de la preuve de signature** du devis auquel la ligne se rattache. Le code n'est jamais lisible (HMAC à clé serveur, 6 chiffres, expiré après 10 min) ; `jeton_id` ne renvoie à l'adresse que via le jeton, dont l'adresse est pseudonymisée à l'effacement (`eraseSignatureTokensForEmail`). | Aucune donnée en clair : hors périmètre de l'effacement (« technique »). |
| `document_signature_echecs` (compteur d'échecs par pièce) | Idem : compteur et dates seulement, ni nom, ni adresse, ni code. | Hors périmètre (technique). |
| `document_signature_horodatages` (empreinte SHA-256 du sceau, jeton) | Durée de la preuve de signature | Aucune donnée personnelle en clair (empreinte non réversible). |

**Export RGPD de la personne** : il n'existe **aucun export des signataires de devis** (ni dans `rgpd-service.ts`
ni ailleurs) ; une demande d'accès d'un signataire se traite à la main, sur demande écrite à l'organisme, à partir de
`document_signatures` (nom, fonction, déclaration, adresse). Pas d'e-mail automatique. À ouvrir en lot dédié si
le volume le justifie.

---


## 7octies. Autorité d'horodatage RFC 3161 : FreeTSA (désignée le 19/11/2026) — lot 4 bis, 2026-11-07

| Champ                | Valeur                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Nature**           | Service GRATUIT d'horodatage (norme RFC 3161), autorité **FreeTSA**, désignée par le fondateur le 19/11/2026 : `https://freetsa.org/tsr`, racine privée posée dans `HORODATAGE_TSA_CA_PEM` (empreinte SHA-256 du FICHIER `cacert.pem` : `2151b61137ffa86bf664691ba67e7da0b19f98c758e3d228d5d8ebf27e044438` ; empreinte SHA-256 du CERTIFICAT racine : `A6:37:9E:7C:EC:C0:5F:AA:3C:BF:07:60:13:D7:45:E3:27:BB:BA:A3:8C:0B:9A:F2:24:69:D4:70:1D:18:AA:BC` (`openssl x509 -fingerprint -sha256`), valide du 13/03/2016 au 07/03/2041 ; certificat d'horodatage `tsa.crt` valide du 15/02/2026 au 02/02/2040) ; désactivé tant que `HORODATAGE_TSA_URL` et `HORODATAGE_TSA_CA_PEM` ne sont pas posées. **Consigne : poser `HORODATAGE_TSA_URL` et `HORODATAGE_TSA_CA_PEM` ENSEMBLE, sur le site ET sur le worker (l'URL seule = jetons toujours refusés).** |
| **Finalité**         | Horodater le sceau de la signature d'un devis (preuve que l'empreinte existait à l'instant du jeton)       |
| **Données traitées** | **Une empreinte SHA-256** (64 hexadécimaux, non réversible) et un nombre aléatoire. Ni nom, ni e-mail, ni montant, ni document. |
| **Localisation**     | Éditeur à Wurtzbourg (DE), serveurs aux États-Unis (Los Angeles, relevé du 19/11/2026) : **aucun transfert de données personnelles**, seule une empreinte SHA-256 part (HTTPS en production) ; aucune autorité par défaut dans le code — horodatage coupé tant que `HORODATAGE_TSA_URL` n'est pas posée           |
| **Sous-traitant ?**  | Non au sens de l'art. 28 RGPD : aucune donnée personnelle ne lui est confiée. Déclaré en transparence.     |
| **Dégradation**      | Autorité injoignable : la signature reste valable, le jeton est redemandé par le worker (sans plafond d'essais) |
| **Vérification**     | Un jeton n'est conservé que si sa signature CMS, l'usage `timeStamping` et la chaîne jusqu'à `HORODATAGE_TSA_CA_PEM` se vérifient ; réponse lue en flux, plafond 64 Ko |
| **Si l'autorité est désignée / change** | Corriger CETTE section et l'entrée de `src/content/subprocessors.ts` (nom, localisation, `active`) dans la même PR |
| **Statut**           | ✅ **SANS OBJET** (pas de données personnelles) — à reconfirmer si l'on transmet autre chose qu'une empreinte |

## 7nonies. Zernio (zernio.com) — parcours « mot → guide », 2026-11-14

| Champ                    | Valeur |
| ------------------------ | ------ |
| **Nom légal**            | ZERNIO SOFTWARE SL, TVA ESB88719281 (https://zernio.com/legal-disclosure, https://zernio.com/privacy-policy) |
| **Siège / pays**         | Carrer Mallorca 2A, 17230 Palamós, Girona, Espagne (UE) |
| **Finalité**             | Le Studio du fondateur utilise l'API de gestion des réseaux sociaux de Zernio pour lire les commentaires Facebook / Instagram sous les publications de la page, y répondre publiquement et envoyer des messages privés (parcours « mot → guide ») |
| **Données traitées**     | Identifiant et nom du compte de la personne qui commente, texte du commentaire, messages privés, adresse e-mail si la personne la saisit dans le message privé |
| **Base légale**          | Intérêt légitime (art. 6.1.f) : répondre à une demande faite en commentaire |
| **Localisation serveurs** | Pas de région unique ; via ses sous-traitants : Vercel (Londres, UK), PlanetScale (Londres, AWS eu-west-2), Cloudflare (stockage média Europe de l'Ouest, réseau mondial), Sentry (Allemagne), Tinybird (Londres), Axiom (États-Unis, Virginie). Source : https://zernio.com/subprocessors (25 sous-traitants, mise à jour du 09/10/2026, préavis de 14 jours) |
| **DPA**                  | Existe, intégré aux CGU : s'applique automatiquement à l'acceptation des CGU, sans signature séparée ; Zernio se déclare sous-traitant au sens de l'art. 28 ; version du 19/10/2026. Sources : https://zernio.com/dpa, https://zernio.com/tos (section 5) |
| **Cadre de transfert**   | DPA §11.1 : accord écrit du client, clauses contractuelles types par défaut. Liste des sous-traitants : EU-US Data Privacy Framework pour les certifiés, sinon clauses contractuelles types (module 3). Données aussi traitées au Royaume-Uni (décision d'adéquation) et aux États-Unis. La SSOT publique déclare `scc` (seule valeur du type couvrant ces transferts, comme Meta / OpenAI) |
| **Sous-traitants ultérieurs** | 25, liste publique https://zernio.com/subprocessors (mise à jour du 09/10/2026, préavis de 14 jours) |
| **Durée de conservation** | Suppression sous 10 jours ouvrés après la fin des services (DPA §9.1) ; sauvegardes 30 jours, journaux 90 jours (§9.3). La politique de confidentialité dit 30 jours après suppression du compte |
| **Exercice des droits**  | Formulaire de la politique de confidentialité (section 10) : https://zernio.com/privacy-policy |
| **Statut contrat art. 28** | DPA de Zernio intégré aux CGU (accepté à l'inscription) ; copie signée facultative (PDF de https://zernio.com/dpa à remplir et signer, sans renvoi) |
| **Points à vérifier**    | (1) l'annexe 2 vaut autorisation écrite des transferts prévus au §11.1 ; le DPF n'est cité que dans la liste des sous-traitants, pas dans le DPA ; (2) délais de conservation 10 jours ouvrés (DPA) contre 30 jours (politique de confidentialité) : noter l'écart et retenir le plus long dans la notice tant qu'il n'est pas levé |
| **Vérification**         | Pages officielles lues le 2026-11-14 par la session principale (URL ci-dessus) |

## 8. Action correctif Backblaze (clarification legal.ts)

`src/content/legal.ts` Sprint 24/A1 mentionne Backblaze comme sous-processeur.
**C'est une erreur** : le code n'utilise que Hetzner Storage Box pour les
backups offsite. Backblaze était mentionné dans des audits anciens.

**Action** : retirer la mention Backblaze de la section "Sous-processeurs"
FR + EN. Voir patch Sprint 24.1.

---

## 9. Procédure d'ajout d'un nouveau sous-processeur

1. **Avant ajout** :
   - Vérifier localisation (UE = automatique, hors UE = base légale requise).
   - Identifier finalité + minimisation PII applicable.
2. **Documentation** :
   - Ajouter ligne dans la table §1 ci-dessus.
   - Ajouter section dédiée (template §2/§3/§4).
   - Mettre à jour `src/content/legal.ts` (FR + EN).
3. **Signature** :
   - DPA online → screenshot daté + référence interne ticket.
   - DPA papier → scan PDF stocké chiffré (Storage Box `/legal/dpa/`).
4. **Communication** :
   - Si ajout post-cutover : notification utilisateurs newsletter + bandeau
     site (RGPD art. 13.3 — modification finalité/destinataires).
5. **Audit** :
   - Mise à jour de ce registre.
   - Activity log `prisma.activityLog` action `dpa.signed` ou `dpa.accepted`.

---

## 10. Procédure de droits RGPD utilisateur

Cf. `src/app/[locale]/mes-donnees/page.tsx` (page exposée) +
`/api/gdpr-export` (Sprint 24/D2) + Server Actions admin
`eraseSubmissionAction` / `eraseSubscriberAction` (Sprint 24/D1).

**Réponses standard** : 4 templates emails RGPD prêts dans
`docs/dpo-templates/` (Sprint 24.1).

---

## 11. Historique

| Date       | Événement                                                                                                                                                |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-05-09 | Création du registre (Sprint 24.1). 4 lignes à signer/accepter avant cutover.                                                                            |
| 2026-05-09 | ADR 0010 acté (minimisation PII Telegram Option A).                                                                                                      |
| 2026-05-14 | Pass B fix P0-3 : ajout OpenAI / Anthropic / Perplexity (3 sous-processeurs IA content-gen).                                                             |
| 2026-05-15 | Audit B5 fix P0-2/P0-3/P0-5 : ajout Unsplash / Voyage AI / Stripe / OSM / DocuSeal (5 lignes). SSOT publique unifiée sur `src/content/subprocessors.ts`. |
| 2026-09-15 | ⏳ **En attente de validation de Will.** Donnée de santé (art. 9) : le détail du besoin d'adaptation des positionnements répondus du 2026-07-26 au 2026-08-20 reste présent **en clair** dans les dumps PostgreSQL **chiffrés** (Hetzner Storage Box, R2) antérieurs à la date du passage du rattrapage (`docs/runbooks/R34-rattrapage-chiffrement-details-adaptation.md`), jusqu'à leur rotation (mensuels : ≤ 12 mois). Aucune purge de sauvegarde proposée. |
| 2026-09-29 | Entité corrigée le 29/09/2026 : reste de la bascule de juin. Responsable AXION IA SAS, droit français, CNIL compétente.                                   |
| 2026-09-29 | Chantier visio (PR 8) : ligne 24 et fiche 5 bis « OpenAI, LLC (comptes rendus de rendez-vous) », non activée ; doublon « 21 » renuméroté (Meta → 23) ; Notetaker « remplacé par l'extension interne » ; son chiffré des visios ajouté à la ligne 2 ; note datée du retour sur la décision du 2026-09-01. |
| 2026-11-14 | Ajout de Zernio (ligne 25, fiche 7nonies) : parcours « mot → guide ». Faits officiels vérifiés, DPA intégré aux CGU ; copie signée facultative (PDF de https://zernio.com/dpa à remplir et signer, sans renvoi). |
| 2026-12-28 | Cloudflare R2 (ligne 2) : seconde copie quotidienne chiffrée de la base dans `axion-ia-backups-base-immutable` (verrou 35 jours, expiration 36 jours). Même sous-traitant, mêmes données ; durée inférieure aux 12 mois des copies mensuelles. |
| _(date)_   | DPA Hetzner signé (Will). Référence : **\*\*\*\***\_**\*\*\*\***                                                                                         |
| 2026-05-09 | DPA Cloudflare accepté (Will). Couvre TOUS les services du compte, **R2 compris**. Source : `docs/runbooks/R28-dpa-renewal.md`. Date inscrite le 2026-09-20. |
| _(date)_   | DPA OpenAI signé + ZDR activé (Will). ID compte : **\*\*\*\***\_**\*\*\*\***                                                                             |
| _(date)_   | DPA Anthropic signé (Will). ID compte : **\*\*\*\***\_**\*\*\*\***                                                                                       |
| _(date)_   | DPA Perplexity signé (Will). ID compte : **\*\*\*\***\_**\*\*\*\***                                                                                      |
| _(date)_   | DPA Unsplash signé (Will). ID compte : **\*\*\*\***\_**\*\*\*\***                                                                                        |
| _(date)_   | DPA Voyage AI signé (Will) — avant ajout `VOYAGE_API_KEY` à Coolify env.                                                                                 |
| _(date)_   | DPA Stripe accepté (Will) — Stripe Dashboard.                                                                                                            |
| _(date)_   | Revue annuelle du registre (rappel : prévoir Q4 2026).                                                                                                   |
| _(date)_   | Renouvellement annuel DPA (rappel : revue trimestrielle minimum, signature ré-évaluée 1× /an).                                                           |

> 🆕 **Lignes 20 et 21 ajoutées le 2026-08-31**, en même temps que le code qui
> rend la visioconférence possible — et **avant** qu'un seul rendez-vous en
> visio existe. Déclarer après le premier, c'est déclarer en retard.
>
> **Ce qui est mesuré, et ce qui ne l'est pas.** Sur les 19 réservations de la
> base au 2026-08-31 : 14 portent le type Calendly `outbound_call`, 5 n'ont
> aucun type, et **aucune n'est une visioconférence**. L'event-type ne propose
> qu'un seul lieu, l'appel téléphonique. Les deux lignes sont donc **non
> activées** : le code sait reconnaître, afficher et annoncer une visio, mais
> rien ne peut en créer une tant que le lieu « Google Meet » n'est pas ajouté
> côté Calendly.
>
> ⛔ **CE QUI DOIT ÊTRE TRANCHÉ AVANT D'AJOUTER CE LIEU — ligne 21.**
>
> Le « Notetaker » de Calendly est **activé au niveau du compte** et réglé pour
> rejoindre automatiquement les réunions comptant des personnes extérieures. Le
> jour où un prospect réserve une visio, cet assistant **rejoindra la réunion,
> l'enregistrera et la transcrira**.
>
> Ce n'est pas la même chose que tenir le rendez-vous. Le rendez-vous se tient
> parfaitement sans enregistrement : l'enregistrement est un traitement
> **distinct**, qui suppose d'informer la personne et, en pratique, de recueillir
> son accord — d'où la base légale `6.1.a` (consentement) et non `6.1.b`, sur la
> ligne correspondante de `src/content/subprocessors.ts`. S'accorder 6.1.b ici
> reviendrait à se donner à soi-même une permission qu'on n'a pas demandée.
>
> Deux sorties, l'une comme l'autre acceptables, **mais il en faut une** :
>
> 1. **Désactiver le Notetaker** pour les rendez-vous prospects (réglage
>    Calendly, hors dépôt). La ligne 21 reste alors non activée, définitivement.
> 2. **Le garder**, et alors : annoncer l'enregistrement dans la description de
>    l'event-type, recueillir l'accord au moment de la réservation, et faire
>    passer la ligne 21 en actif — avec une durée de conservation des
>    enregistrements, qui n'existe aujourd'hui nulle part.
>
> ⚠️ Le réglage étant **au niveau du compte**, il ne concerne pas que les
> rendez-vous prospects : toute réunion en ligne comptant une personne
> extérieure est concernée aujourd'hui. Ce constat dépasse le périmètre de ce
> registre, mais il se signale ici parce qu'il se découvre ici.
>
> **Ligne 20 (Google Meet)** partage le constat de la ligne 19 : compte Gmail
> grand public, donc aucun accord de sous-traitance au sens de l'art. 28. La
> sortie est la même — la bascule vers Google Workspace, décidée par Will pour
> **janvier 2027**.

> 🆕 **Ligne 22 ajoutée 2026-09-20**, dans la livraison QUI ANNONCE ZOOM — pas
> après. Décision de Will du 2026-09-19 : les formations à distance se tiennent
> sur **Zoom**, l'outil de l'organisme, jamais celui du client (ADR 0048). La
> même livraison l'écrit sur les pages publiques et l'**imprime sur la
> convocation** remise au stagiaire, pendant que `/sous-processeurs` se déclare
> « liste exhaustive ». Déclarer après la première session, c'eût été répéter
> Calendly — absent de ce registre quatorze mois après sa mise en service.
>
> Ce qui transite : image, voix, nom affiché, adresse e-mail, adresse IP et
> horaires de connexion du stagiaire.
>
> 🔴 **Ce qui est CONSERVÉ — et qu'une première rédaction de cette note
> minimisait**, corrigé avant fusion sur relevé de la lentille sécurité : le
> rapport des participants est importé dans `/qualiopi/sessions/{id}/emargement`
> (`parse-zoom.ts`) **et le CSV d'origine est archivé tel quel cinq ans**
> (`ReleveConnexionImport.fichierOriginalPath`, obligation du cahier des
> charges) — il porte **le nom et l'adresse e-mail** de chaque participant. Les
> participants non rapprochés sont en outre stockés en base
> (`unmatched : [{ nom, email, dureeMin }]`). L'archivage est légitime, c'est la
> preuve d'assiduité ; le taire en promettant l'inverse ne l'était pas. ⛔ Une
> demande d'accès ou d'effacement doit couvrir **ces deux emplacements**.
> ⛔ Aucun enregistrement, aucune transcription : ordre permanent de Will du
> 2026-09-01, le même qui a écarté le Notetaker ligne 21.
>
> ⛔ **RESTE À WILL, le jour de la souscription** : accepter le DPA Zoom en
> ligne (il s'accepte au moment de l'abonnement), relever l'entité contractante
> et le cadre de transfert RÉELS du contrat, puis repasser cette ligne et
> `src/content/subprocessors.ts` en `signed` / `active`. Tant que c'est
> `pending`, la déclaration est au plus conservateur : entité américaine,
> clauses contractuelles types. P-19 § 5.3 : l'abonnement Pro est souscrit
> **avant la première session à distance**, aucune n'étant vendue à ce jour.

> 🔄 **2026-09-28 : Will revient sur la décision du 2026-09-01** (qui avait écarté
> tout enregistrement, ligne 21). Nouvelle voie, **ligne 24** : une extension
> interne enregistre la visio depuis le poste de Williams, le son est transcrit
> et le compte rendu rédigé par **OpenAI** (ordre de Will de la nuit du 28/09 :
> « le crédit API OpenAI »). En quoi elle répond aux **quatre motifs** du 01/09 :
>
> 1. **pas de robot** dans la réunion, rien au niveau du compte Calendly — le
>    Notetaker reste désactivé ;
> 2. **accord recueilli** : annonce orale au début, confirmée par un clic de
>    Williams et gardée comme preuve (`enregistrement_consentements`) ; rien
>    n'est envoyé avant l'accord ; sans accord sous 3 min, le son local est
>    détruit ;
> 3. **durée maîtrisée et codée** : son effacé à la validation du compte rendu,
>    30 jours au plus ; segments 12 mois ; dossier prospect 3 ans, client 5 ans ;
>    preuves d'accord fin du dossier + 5 ans (`src/lib/rgpd-erase.ts`, planifié
>    par `retention-purge-worker.ts`) ;
> 4. **transfert hors UE assumé** : le texte et le son partent aux États-Unis,
>    encadrés par les clauses contractuelles types et le DPF ; OpenAI ne conserve
>    pas le son transmis pour la transcription, garde le texte 30 jours au plus
>    dans ses journaux d'abus (`store: false`), n'entraîne pas ses modèles.
>
> **Ligne 20 (Google Meet)** : l'enregistrement ne passe pas par Google, mais le
> rendez-vous enregistré s'y tient ; le constat « sans DPA » (compte Gmail grand
> public) reste. **Analyse d'impact** : tenue **hors du dépôt** (Drive, dossier
> 00 Juridique, décision B16) — le dépôt est public.

> 🛑 **DÉCISION DE WILL — 2026-09-01 : « supprime tout enregistrement ».**
>
> Le Notetaker de Calendly est **désactivé**. Aucun rendez-vous, en visio comme
> au téléphone, n'est enregistré ni transcrit. La ligne 21 reste inscrite au
> registre pour garder la trace qu'un traitement possible a été **examiné puis
> écarté** — l'effacer ferait reposer la question à neuf au prochain réglage
> Calendly modifié par inadvertance.
>
> **Ce qui a motivé la décision, et qui vaut d'être conservé :**
>
> 1. Le réglage était **au niveau du compte**, réglé pour rejoindre
>    automatiquement les réunions comptant des personnes extérieures. Dès l'ajout
>    du lieu « Google Meet », il devenait capable d'enregistrer un rendez-vous
>    prospect sans que personne en soit informé.
> 2. Enregistrer les paroles d'une personne à son insu au cours d'un entretien
>    privé est un **délit** — art. 226-1 du Code pénal, un an d'emprisonnement et
>    45 000 € — indépendamment du RGPD.
> 3. **Calendly n'offre aucun réglage de durée de conservation.** Sa
>    documentation indique que les comptes rendus restent disponibles « aussi
>    longtemps que votre compte existe ». Une rétention à 30 jours aurait dû être
>    construite par nous, via `DELETE /meeting_recaps/{uuid}`, et surveillée.
> 4. Le stockage se fait dans des **centres de données aux États-Unis** (Google
>    et AWS), ce qui aurait ajouté un transfert de données de PAROLE, et non plus
>    seulement de coordonnées.
>
> ⚠️ La désactivation vaut pour **toute réunion en ligne avec une personne
> extérieure**, pas seulement les rendez-vous prospects.
>
> 🆕 **Ligne 20 passée en ACTIF le 2026-09-01.** Le lieu « Google Meet » a été
> ajouté à l'event-type : un prospect peut désormais réserver une visio. Ce qui
> déclenche la déclaration n'est pas qu'une visio ait eu lieu — la base en compte
> encore zéro — mais qu'une visio soit **réservable**. Attendre la première, ce
> serait déclarer après coup.
>
> La ligne 20 partage le constat de la ligne 19 : compte Gmail grand public, donc
> aucun accord de sous-traitance au sens de l'art. 28. Sortie identique — la
> bascule vers Google Workspace, décidée pour **janvier 2027**.