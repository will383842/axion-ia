RECETTE : À CORRIGER

# Recette réelle de la page provisoire (branche `feat/page-provisoire` + `origin/main`)

Date : 2026-12-16. Dépôt public : toutes les données sont fictives (prénoms inventés, adresses en `exemple.invalid`), aucun secret, aucun montant.

## Comment l'essai a été fait

- Branche jetable locale depuis `origin/feat/page-provisoire` (tête `3832ebab2f`), puis fusion de `origin/main` (tête `c1f53774a2`). **Un seul conflit**, dans `src/features/apporteurs-reseau/page-provisoire-regles.ts` (import de `departements` + fonction `departementsProposes`) : résolu en gardant les deux côtés. Rien n'a été poussé sur une branche `feat/*`, aucune PR n'a été touchée.
- PostgreSQL 16 + pgvector et Redis locaux, `prisma migrate deploy` (toutes les migrations passent, y compris `20261216110000_page_provisoire_affectation_suivi`), graine de dev, application lancée avec `next dev --webpack`.
- Faux R2 / faux registre SIRENE / faux ClamAV du dépôt (`tests/e2e/apporteur-parcours-complet/outillage/faux-services.mjs`) ; aucun appel réseau réel, aucun e-mail envoyé.
- Interrupteurs `equipe.accord_provisoire_signature`, `equipe.page_provisoire`, `equipe.provisoire_sur_carte`, `equipe.contact_page` allumés **en local seulement** (base locale).
- Navigateur : Playwright / Chromium, 390 px puis 1280 px. Parcours joués : signature du contrat par le navigateur, contresignature et retrait par la console (admin de dev), page publique, carte, QR, formulaire « Écrire à ».
- Quatre dossiers fictifs : A (case cochée + ville), B (aucune case cochée, interrupteurs à ce moment-là éteints), C (case cochée, département seul), D (case proposée mais non cochée, interrupteurs allumés).

## Verdict en deux lignes

Le socle tient (accord enregistré, page en ligne en `noindex`, carte, QR, retrait par la console, 404 net quand les interrupteurs sont éteints, aucune page sans case cochée). **Mais la page provisoire n'est jamais créée avec des données réelles (D1, bloquant)**, le formulaire « Écrire à » refuse tous les messages (D2, bloquant, présent aussi sur `main`), et trois promesses faites à la personne ne sont pas tenues (D3, D4, D6).

## Défauts

### D1 — BLOQUANT — la page provisoire n'est jamais créée : le prénom est lu chiffré

- **Reproduire** : interrupteurs allumés ; faire signer un dossier avec la case cochée ; le contresigner dans la console ; ouvrir `/fr/equipe/<prenom>-<ville>` → 404, table `team_members` vide, aucune erreur visible. Appel direct de `creerPageProvisoire(<id>)` → `{ cree: false, motif: "prenom_refuse" }`.
- **Cause** : `src/features/apporteurs-reseau/page-provisoire.ts:146` passe `dossier.prenom` et `dossier.nom` tels que lus en base à `prenomPourLaPage`. Ces colonnes sont chiffrées au repos (`enc:v1:…`, comme le fait déjà `decryptPii(dossier.email)` ligne 173 et comme le font `alerte-vigilance.ts:45` ou `attribution-annonce.ts:92`). Le chiffré ne passe pas la règle « lettres seulement » de `validerPrenom` (`src/lib/equipe/regles.ts`, motif `caracteres`) → refus systématique. Les tests unitaires ne l'ont pas vu (je n'ai pas relu leurs données ; très probablement des prénoms en clair).
- **Correctif essayé en local (non poussé)** : `decryptPii(dossier.prenom)` et `decryptPii(dossier.nom)` avant l'appel. Avec lui, tout le reste du parcours fonctionne (slug `alice-villeurbanne`, `carla-rhone`). Le filet quotidien `rattraperPagesProvisoires` passe par la même fonction : il échouerait de la même façon.
- À vérifier aussi : `src/features/apporteurs-reseau/page-equipe.ts:219` (même appel `prenomPourLaPage` sur `dossier.prenom` ; je n'ai pas joué « Ma page » de bout en bout).

### D2 — BLOQUANT — « Écrire à <prénom> » : « Champs invalides. » à chaque envoi (aussi sur `main`)

- **Reproduire** : sur une page en ligne, « Écrire à Alice », remplir nom, entreprise, e-mail, message, cocher le consentement, envoyer → message « Champs invalides. », aucune ligne créée.
- **Cause** : `src/features/unified-contact/traiter.ts:241` lit `formData.get("ville")`, qui rend `null` quand le champ n'existe pas (le formulaire `FormulaireEcrireA` n'envoie pas de ville). Le schéma `src/features/unified-contact/schema-equipe.ts:27` (`ville: z.preprocess(videEnIndefini, z.string()…optional())`) ne traite que la chaîne vide, pas `null` → erreur Zod « Expected string, received null ». Le même code est sur `origin/main` (commit `ceccadb2b4`), donc les pages **publiées** sont touchées aussi : à confirmer par quelqu'un qui connaît le dernier commit qui a fonctionné.
- **Correctif essayé en local** : `formData.get("ville") || undefined`. Avec lui : la demande est enregistrée (`details.equipe.slug`, `source = equipe:<slug>`), et l'écran de confirmation dit bien « Votre message arrive chez Axion-IA.com. Axion-IA.com vous répond. » sans promettre de transmission à la personne.
- Limite : le widget Turnstile ne se charge pas ici (hôte bloqué) ; le code laisse passer sans jeton (journalisé), donc l'essai n'est pas biaisé.

### D3 — MOYEN — la page de département ne montre pas la personne, contrairement à ce qui est promis

- **Reproduire** : page provisoire en ligne et `provisoire_sur_carte` allumé ; ouvrir `/fr/implantations/auvergne-rhone-alpes/departement/69` → la personne n'y figure pas (alors qu'elle est bien sur la carte `/fr/equipe`).
- **Cause** : la page de département lit `listPublishedMembers()` (`src/app/[locale]/implantations/[region]/departement/[code]/page.tsx:89`), qui ne contient que les fiches publiées ; seule `carte-source.ts` a été étendue aux provisoires.
- **Pourquoi c'est un défaut** : le texte d'accord montré à la signature dit « sur la carte de France de l'équipe et sur la page de mon département » ; la description de l'interrupteur (`src/server/equipe/interrupteurs.ts`) dit « sur la carte et sur la page de son département » ; le texte RGPD (`page-provisoire-textes.ts:99`) idem. Soit on ajoute la personne à cette page, soit on retire la promesse des trois textes.

### D4 — MOYEN — retrait « depuis mon espace » impossible pour une page provisoire

- **Reproduire** : dossier signé, page provisoire en ligne ; depuis le lien personnel, ouvrir `/apporteur/dossier/<id>/<jeton>/ma-page/retirer` (390 et 1280 px) → « Lien invalide — Ce lien ne fonctionne plus ». Aucune entrée « retirer » nulle part dans l'espace pour cette page.
- **Cause** : `src/app/apporteur/dossier/[id]/[jeton]/ma-page/retirer/page.tsx:51-60` n'accepte que les états de « Ma page » (`en_ligne`, `apercu_*`, `en_relecture`) ; l'état « provisoire » n'y est pas géré. Rien dans cette branche n'ajoute de bouton de retrait côté espace.
- **Pourquoi c'est un défaut** : le texte d'accord dit « je peux retirer cette page à tout moment, depuis mon espace ou en écrivant à Axion-IA.com » ; le texte RGPD dit « depuis votre espace ». Seul le chemin « en écrivant » et la console fonctionnent. À trancher : bouton dans l'espace, ou texte à corriger. (Dimension RGPD : retrait du consentement aussi facile que sa donnée.)

### D5 — FAIBLE — « Carla, à Rhône » : article manquant quand seul le département est affiché

- **Reproduire** : accord avec département seul (69) ; ouvrir la page : titre « Carla, à Rhône · Axion-IA.com », titre de page « Carla, à Rhône », phrase de description « Carla, à Rhône, a rejoint… ».
- **Cause** : `src/features/apporteurs-reseau/page-provisoire-regles.ts:215, 235, 237` : `à ${endroit}` avec `endroit` = nom du département sans article. Les fonctions `duDepartement` / `nomDepartementSansArticle` existent déjà et sont utilisées ailleurs sur la même page (« département du Rhône »). Rendu attendu : « dans le Rhône ». Avec une ville : « Alice, à Villeurbanne (Rhône) » est correct.

### D6 — FAIBLE à MOYEN — éteindre l'interrupteur laisse la personne sur la carte jusqu'à 1 h

- **Reproduire** : page en ligne et visible sur `/fr/equipe` ; passer `equipe.page_provisoire` et `equipe.provisoire_sur_carte` à éteint (base) ; la page et « Écrire à » donnent aussitôt 404 (bon), le QR mène à `/fr` (bon), mais `/fr/equipe` garde la pastille de la personne (lien vers une 404) tant que le cache n'a pas expiré.
- **Cause** : la carte est mise en cache (`unstable_cache`, `revalidate: 3600`, `src/lib/equipe/carte-source.ts:28`), et l'écriture d'un interrupteur (`src/server/equipe/interrupteurs.ts`, `ecrireInterrupteurEquipe`) ne purge pas l'étiquette de la carte. À confirmer en production : en dev, le cache est persistant sur disque, donc l'effet observé peut être plus long ici que chez vous. Le retrait par la console, lui, purge bien (la pastille disparaît).

### D7 — INFORMATION — le geste de retrait de la console est dans l'onglet « Fin »

- Le bloc « Page sur le site / Retirer la page et couper les demandes » n'apparaît que dans l'onglet `?onglet=fin` de la fiche (`apporteurs/[id]/page.tsx`, composant `OngletFin`). Sur l'onglet par défaut d'un dossier signé (« activité »), rien n'indique qu'une page est en ligne ; l'onglet « Page équipe » affiche « Brouillon (non publiée) » pour une page provisoire en ligne. Pas bloquant, mais peut induire en erreur la personne qui répond à une demande de retrait.

## Ce qui a été vérifié et est BON

- **Accord à la signature** (390 et 1280 px) : la case est absente interrupteur éteint, présente allumé, décochée au départ ; département obligatoire si cochée (bouton « Signer » désactivé sans département, et sans commune quand « ville » est cochée) ; commune inconnue → message clair, la signature n'a pas lieu ; commune trouvée (table `communes_geo` renseignée) → accord écrit avec département et code INSEE ; aucune ligne d'accord si la case n'est pas cochée. Pas de défilement horizontal.
- **Contresignature** : avec case cochée → fiche `provisoire` créée (une fois D1 contourné), avatar (pas de photo), slug figé ; **sans case** (dossiers B et D) → aucune fiche, aucune page, `/fr/equipe/<prenom>-<lieu>` en 404 (règle D19).
- **Page en ligne** : 200, `robots: noindex, follow`, canonique propre, avatar à initiale, « Arrivé(e) en <mois> », aucun nom de famille / téléphone / e-mail, aucun mot « provisoire » public, bouton « Écrire à <prénom> », pas de défilement horizontal à 390 comme à 1280 px.
- **Carte** : la personne figure sur `/fr/equipe` (point cliquable « Alice, Collaborateur, Villeurbanne », lien vers sa page) ; avec `provisoire_sur_carte` allumé seulement.
- **QR** `/c/<code>` : mène à la page provisoire ; code inconnu → `/fr` ; après retrait → `/fr`.
- **Retrait par la console** : « Retirer la page et couper les demandes » (motif démission) → fiche `retire`, `provisoire_en_ligne_at` vidé, accord marqué retiré, 404 immédiat, QR → `/fr`, message « Page retirée, demandes coupées » avec le rappel des posts à retirer à la main.
- **Interrupteurs éteints** : page, « Écrire à » → 404 ; QR → accueil ; case absente à la signature (aucune trace côté signature). Seule exception : la carte en cache (D6).
- **Cas sans questionnaire « Ma page » rempli** : les personnes A et C n'ont jamais ouvert « Ma page » ; leur adresse publique affiche bien la page générique (avatar, prénom, lieu), pas une 404 ni un brouillon.
- **Message « Écrire à »** (avec le correctif local de D2) : enregistré chez Axion-IA.com, rattaché au `slug`, rien n'est annoncé comme transmis à la personne.
- Migrations additives : appliquées sans erreur sur une base vide.

## Ce que je n'ai PAS pu essayer

- Mise en ligne réelle (cache ISR en production, purge Cloudflare, IndexNow) : essai en `next dev` seulement ; la durée de vie des caches (D6) est à confirmer sur un déploiement.
- Expiration à 90 jours de la page provisoire, rattrapage quotidien par le worker (`rattraperPagesProvisoires`, `passage-quotidien.ts`) : pas de worker lancé (`BULLMQ_DISABLED=true`) ; ce chemin partage `creerPageProvisoire` et subit donc D1.
- E-mails (accusé de signature, invitation à « Ma page », réponse à une demande) : file désactivée, rien n'est parti ; les messages « la file des e-mails ne répond pas » vus à la contresignature viennent de ce choix.
- « Ma page » (questionnaire) de bout en bout et la bascule provisoire → page validée (adresse conservée, redirections 308) : non joués.
- Carte « France entière » avec beaucoup de points, filtre par rôle, mini-fiche (interrupteur `mini_fiche_carte` laissé éteint).
- Téléchargement des supports (carte de visite PDF, fiche) pour une personne provisoire : la page `/supports` répond « réservée aux apporteurs dont le contrat est signé » pour mon dossier de test alors qu'il est signé ; je n'ai pas pu dire si c'est lié à mon dossier fictif (pièces sans contenu, dossier sans photo) ou à la branche, donc je ne le classe pas en défaut.
- Rendu sur vrais téléphones, lecteurs d'écran, Safari : seulement Chromium sans émulation tactile.
- Turnstile réel (hôte injoignable depuis ce banc).
- `dev server` : redémarré plusieurs fois par la limite de mémoire de la machine d'essai (hors sujet pour le produit) ; une table `communes_geo` vide fait refuser toute ville choisie ; elle est renseignée en production seulement si l'import a été joué (à vérifier côté exploitation).

## Écarts de banc, à ne pas lire comme des défauts

- Mon premier lot de dossiers fictifs avait l'adresse chiffrée à tort (artefact de mes données, corrigé) ; la limite de débit du dossier a dû être vidée dans Redis entre deux essais ; un faux certificat auto-signé a été donné à Node pour le faux R2.
- Une commande SQL de mon banc a écrasé les valeurs de tous les réglages de la base locale ; la graine a été rejouée et les quatre interrupteurs remis à la main (base jetable).
