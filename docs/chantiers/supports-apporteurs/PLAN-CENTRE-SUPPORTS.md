# Centre « Mes supports » de l'espace apporteur : plan (09/12/2026, concepteur Opus, copié par axion-ia-59)

Le code a été lu sur origin/main le 09/12. S01 (carte) : `_CARTES-VISITE-APPORTEURS-2026-12-08\PLAN-EXECUTION.md` fait foi. DÉCISIONS DE WILL liées : UNE carte recto/verso séparés (pas de planche), PDF vectoriel haute qualité, palette de la page, pas de LinkedIn, phrase « Transformez votre entreprise par l'IA », allumage dès que fini.

## 1. Documents (A4 portrait 1 page recto sauf mention). Bloc « Votre contact » = prénom NOM, téléphone (masqué si vide), e-mail, QR `/c/<code>` (via `urlCarte`), mention contractuelle 8 pt. Aucune donnée de tiers, rien stocké.
| Id | Titre | Catégorie | Contenu (5 lignes) | Prio | État |
|---|---|---|---|---|---|
| S01 | Ma carte de visite | Me présenter | décidé le 08/12 | P0 | #3352 en ligne, #3355/#3356 en réécriture |
| S02 | Axion-IA.com : tous nos services en une page | Me présenter | start-up qui audite, forme, met en place, partout en France ; vedette Journée IA ; 4 tuiles Audit/Formation/Mise en place/Dirigeants ; un seul interlocuteur ; Diagnostic IA gratuit 45 min sans engagement | P1 | maquette |
| S03 | La Journée IA | Parler d'un sujet | dans vos locaux, audit le matin + formation l'après-midi (4 h) ; prix = `formatTierPrice(JOURNEE_IA_TIER)` (seul prix public) ; rapport complet ; garantie mot pour mot (`GARANTIE_PHRASE`, `CONDITION_GARANTIE`) ; « Tarif à jour : axion-ia.com/fr/journee-ia » + date de la fiche | P1 | maquette |
| S04 | La loi européenne sur l'IA | Parler d'un sujet | repris de `_APPORTEURS-DEMARRAGE-2026-10-05\fiche-loi-ia-entreprises.html` ; relecture AVOCAT exigée | P3 | plus tard, éteinte |
| S05 | Former vos équipes à l'IA | Parler d'un sujet | sur site, vos vrais dossiers ; générale/métier/secteur ; 4 h, 1 j, 2 j ; thèmes métiers et secteurs ; sur devis | P2 | maquette |
| S06 | L'audit IA | Parler d'un sujet | audit sur place 1 j ; ciblé (Solo/Standard/Avancé) ; stratégique PME ; ETI ; livrables ; sur devis (aucun montant) | P2 | maquette |
| S07 | Mettre l'IA au travail | Parler d'un sujet | pilote d'abord ; assistants/agents, chatbot, CRM-ERP, documents, intégrations, sans code ; missions PME/ETI/grand programme ; maintenance ; sur devis | P2 | maquette |
| S08 | Dirigeants : accompagnement et conférences | Parler d'un sujet | coaching, dirigeant 1-2 j, Vision IA stratégique, collaborateur, conférence ; sur devis | P3 | maquette |
| S09 | Sites web augmentés par l'IA | Parler d'un sujet | chatbot RAG, recherche sémantique, recommandation, sans refonte, Shopify/WooCommerce/PrestaShop/WordPress/Magento ; sur devis | P4 | maquette |
| S10 | Prochaine étape (A5) | Après un échange | merci ; Diagnostic IA gratuit 45 min ; 3 lignes à remplir à la main ; QR + contact | P2 | maquette |
| S11 | Mon aide-mémoire (pour l'apporteur seul) | Pour moi | 3 disques, la phrase qui suffit, quoi ne pas dire, « collaborateur Axion-IA.com », signaler une entreprise | P3 | maquette |
| S12 | Affiche du challenge du mois | Événements | existe : lien | P2 | existe |
| S13 | Mes outils en ligne | Me présenter | existe : lien | P2 | existe |
| S14 | Fiches pratiques à offrir (4 PDF publics) | Parler d'un sujet | audit charte AVANT de les lister | P3 | à auditer |
| S15 | Fiches par public (ETI/grands groupes, administrations) | — | aucune offre/page dédiée dans le code | P4 | plus tard |
| S16 | Rejoindre le réseau | Événements | PDF 3 pages (#3353) ; recrutement par un apporteur ? | — | décision Will |
Hors Supports (restent dans « Documents ») : contrat, commissions, livret, guide de démarrage.

## 2. Contraintes
Garde de la carte copiée (lireDossierOuAccueil, restreint, statut signé, dossier d'exemple ; écran « Réservé », jamais de 404 sur la page). PDF : @react-pdf/renderer, COULEURS_MARQUE, polices Manrope/Fraunces. QR : `urlCarte`/`assurerCodeCarte`, jamais de `"/c/` en dur dans src/app/apporteur. Prix : R7 `PRIX_PUBLICS_AFFICHES=false`, seule la Journée IA. Textes interdits : pas de prix hors Journée IA, pas de promesse de résultat, pas de financement/CPF/OPCO/certification/Qualiopi, jamais « agent commercial/représentant/salarié », pas de « ! », « générée par IA », « Aucun gain garanti », « mise en relation », « freelance », « Grenoble » mis en avant. « Axion-IA.com » jamais « Axion-IA » seul (sauf AXION IA SAS). Charte : paragraphes ≤ 40 mots, corps ≥ 10,5 pt (PDF), mention ≥ 8 pt, aucun bleu, pied « Axion-IA.com · AXION IA SAS », test niveaux de gris. Dépôt public : aucune commission ni marge.

## 3. Solution
Catalogue pur `supports/catalogue.ts` (id, catégorie, titre, mots-clés, publics, format, route, miniature, `valideeParWill`) ; un gabarit react-pdf pour toutes les fiches A4/A5 ; une route `supports/fiche/[cle]/pdf` (garde carte + interrupteur `APPORTEUR_SUPPORTS_FICHES_ENABLED` + liste blanche + valideeParWill + limite de débit) ; écran hub serveur sans JS client.

## 4. Écran « Mes supports »
H1 « Mes supports » ; recherche GET + pastilles de public ; sections : Me présenter, Parler d'un sujet, Après un échange, Événements et challenges, Pour moi ; carte = miniature WebP + format + « Pour qui » + « Télécharger le PDF » / « Imprimer » ; `<details>` « Commander ou imprimer » (guide imprimeur en ligne pas à pas, A4 maison, e-mail) ; console : même vue, liens inertes.

## 5. PR (aucune migration) — prérequis #3355/#3356 fusionnées
A `feat/supports-1-gabarit-journee-ia` (S03+S02, Opus : prix/garantie) ; B `feat/supports-2-ecran-hub` ; C1 S05+S06, C2 S07+S10, C3 S08+S11 (parallèles) ; D S04 (après avocat) ; E S14 (après audit). Allumage : registre interrupteurs + Will valide chaque fiche (`valideeParWill`).

## 6. Décisions à confirmer par Will (reco entre parenthèses)
1. « indépendant »/apporteur sur les fiches remises aux clients : garder en 8 pt au pied du bloc contact comme la carte. 2. Prix : seulement la Journée IA (1 490 € HT) + date, le reste « Sur devis ». 3. Loi IA : avocat avant allumage. 4. Fiches par public : plus tard. 5. « Rejoindre le réseau » dans l'espace : pas en V1. 6. Valider les textes S02, S03, S05-S11.
