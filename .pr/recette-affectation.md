RECETTE : À CORRIGER

# Recette réelle de l'affectation et du suivi (`feat/affectation-suivi` + `origin/main`)

Date : 2026-12-16. Dépôt public : données fictives (prénoms inventés, adresses en `exemple.invalid`, SIRET inventés), aucun secret, aucun montant.

## Comment l'essai a été fait

- Branche jetable locale depuis `origin/feat/affectation-suivi` (tête `2dc84d6cb3`) puis fusion de `origin/main` (tête `ad3f66eba0`). **4 conflits**, tous « la branche ajoute, `main` n'a pas la ligne » : `affectation-demande-regles.ts` (constante d'origine, deux motifs), `rgpd-dossier-client.ts`, `rgpd-erase.ts` (neutralisation des notes), `interrupteurs.ts` (libellé). Résolus en gardant le côté de la branche. La fusion n'est pas validée : le hook `pre-commit` (types) manque de mémoire sur la machine d'essai, aucun contournement utilisé. Aucune branche `feat/*` ni PR touchée.
- PostgreSQL 16 + pgvector, Redis, `prisma migrate deploy` (toutes les migrations passent, dont `20261216110000_page_provisoire_affectation_suivi`), graine de dev, `next dev --webpack`. File d'e-mails allumée sans worker (sinon « non_envoye_erreur » : voir écarts). Chromium / Playwright à 390 et 1280 px.
- Dossiers fictifs avec colonnes personnelles **chiffrées** (prénom, nom, e-mail, téléphone) comme en production : Alice et Bruno (avenant `demandes-page-v2` accepté en base, sans écran d'acceptation), Carla (sans avenant). Pages publiées posées directement (le socle provisoire n'est pas l'objet : D1 et D2 de la recette #3823 n'ont donc pas été rencontrés pour D1 ; D2 contourné en local par `formData.get("ville") || undefined`, non poussé).
- Interrupteurs allumés en local seulement : `contact_page`, `informer_collaborateur`, `affectation_auto_page`, `suivi_demande_page`, `fenetre_rappel` (+ les trois du socle). Demandes envoyées par le vrai formulaire « Écrire à ».

## Verdict en deux lignes

Le cœur tient : réservation datée de la réception, antériorité d'une autre personne, expiration à 4 h ouvrées, gestes, SIRET complété en console, cloisonnement, interrupteurs éteints. **Mais une demande sans SIRET est réservée sans que la personne puisse rien y faire (D1), et les refus du formulaire de suivi sont muets (D2).**

## Défauts

### D1 — MOYEN — demande sans SIRET : « réservée » mais aucun moyen d'agir, et la priorité expire sans bruit

- **Reproduire** : écrire à Alice depuis sa page sans SIRET (accord de publication v2 et avenant accepté) ; ouvrir `/apporteur/dossier/<id>/<jeton>/demandes` (390 et 1280 px). La carte dit « Une demande est arrivée le 16/12 » puis « Cette entreprise vous est réservée… Axion-IA.com lui répond et vous tient informé(e) », **sans formulaire** : ni geste, ni champ SIRET. Trois jours plus tard (date de réception reculée en base), l'ouverture de l'écran passe la demande à `perdue`, sans que la personne ait pu faire quoi que ce soit.
- **Cause** : `src/app/apporteur/dossier/[id]/[jeton]/demandes/SuiviDemande.tsx:17` (branche `!d.avecCoordonnees` : une phrase, pas de formulaire). Or `decision.ts` ne rend `avec_coordonnees` que si le SIRET est connu et l'entreprise libre : toute demande SANS SIRET est sans coordonnées. Le champ SIRET du formulaire (`SuiviDemande.tsx:97`, « SIRET saisi par la personne ») n'est donc **jamais atteignable** pour le cas pour lequel il est écrit ; seul le chemin « complété en console » fonctionne (essayé : la réservation naît bien datée de la réception).
- **Correctif proposé** : soit afficher, pour une demande sans SIRET affectée, un petit formulaire réduit (champ SIRET seulement, sans coordonnées de l'entreprise) ; soit retirer la promesse « vous tient informé(e) » et le champ mort, et dire que la console complète le SIRET. À trancher avec Will (la personne n'ayant pas les coordonnées, un « geste » n'aurait pas de sens ; le SIRET, si).

### D2 — MOYEN — formulaire de suivi : un refus n'affiche aucun message

- **Reproduire** : sur une demande réservée, cocher « Je rappellerai l'entreprise » sans date (ou avec une date passée), « Noter » → la page se recharge à l'identique, rien n'est écrit, aucune explication (« Indiquez la date… » / « La date de rappel doit être dans le futur. » existent mais ne sont jamais montrés). Même effet pour un SIRET invalide.
- **Cause** : `actions-suivi.ts:88-90`, `formulaireSuivi` appelle `noterSuiviAction` et jette son résultat (`ResultatSuivi.message`) ; le formulaire est natif, sans état.
- **Correctif proposé** : rendre le message (paramètre de requête ou `useActionState`), au moins pour `rappel_manquant`, `rappel_dans_le_passe`, `siret_invalide`, `note_trop_longue`.

### D3 — FAIBLE — une note sans espace déborde de l'écran à 390 px

- **Reproduire** : noter un geste avec une note de 280 caractères sans espace (ex. une longue adresse) ; `/demandes` à 390 px → défilement horizontal (largeur de défilement 2411 px). Avec des espaces normaux : aucun débordement.
- **Cause** : `SuiviDemande.tsx:40`, l'élément `<li>` de la liste des gestes sans `break-words`.
- **Correctif proposé** : classe `break-words` (ou `[overflow-wrap:anywhere]`) sur cet élément.

## Ce qui a été vérifié et est BON

- **Avec SIRET** : demande d'Alice → `provisoire`, présentation `reservee` datée de la réception (même minute que la demande), accord de la règle « rendez-vous » posé. Ni écran ni e-mail promis à l'entreprise au-delà de « votre message arrive chez Axion-IA.com ».
- **Sans SIRET** : `provisoire` sur la demande, aucune présentation. **SIRET complété en console** (« Compléter », 1280 et 390 px, sans débordement) → présentation `reservee` datée de la RÉCEPTION (pas de l'heure du clic), ligne d'événement `demande.siret_complete` (identifiant d'administrateur, jamais un nom).
- **Deux personnes, même entreprise** : Bruno écrit après Alice sur le même SIRET → `aucune`, sans présentation, et il ne voit **ni** le nom de l'entreprise **ni** celui d'Alice (« Une demande est arrivée… Axion-IA.com s'en occupe »).
- **Sans avenant v2** (Carla) : `aucune`, aucune présentation ; l'espace n'affiche aucune phrase d'affectation.
- **Priorité expirée** (réception reculée de 3 jours, aucun geste) : à l'ouverture de l'écran, `perdue` ; la présentation passe `terminee` (close, pas supprimée) ; la demande sans SIRET passe aussi `perdue`.
- **Gestes** : « Je rappellerai » avec date future + choix → écrit, **ne garde pas** l'entreprise ; « J'ai joint » (+ choix, note) → `gardee`, présentation toujours `reservee`, phrase « vous reste réservée ». Note rognée à 280 caractères côté champ. Les trois gestes s'affichent dans « Ce que vous avez noté ».
- **Cloisonnement** : l'espace de Bruno ne montre rien d'Alice (essayé à l'écran) ; `enregistrerGeste` filtre par `apporteurId` et `affectation` non nulle (`suivi-demande-page.ts`, relu : un geste sur la demande d'un autre rend « interdit »). Essai direct de la fonction par script : non abouti (le script se bloquait hors Next) ; le refus est donc lu dans le code, non joué.
- **Interrupteurs éteints** (`affectation_auto_page` et `suivi_demande_page`) : nouvelle demande sans affectation ni présentation ; espace d'Alice sans formulaire ni phrase de réservation ; console « L'affectation automatique des demandes de page est éteinte : aucune réservation n'est créée. » (200, pas de 404).
- Console « Affectations et suivi » : rendue à 1280 et 390 px, sans débordement ; rubriques « SIRET à compléter », « À trancher », « Aucune suite notée 5 jours ouvrés après le rappel annoncé ».
- Migration additive : appliquée sans erreur sur base vide.

## Ce que je n'ai PAS pu essayer

- Les gestes « Attribuer » / « Libérer » d'un cas `a_trancher` en console : aucun cas n'a pu être produit (il faut une égalité d'horodatage ou un contrôle « déjà cliente » impossible).
- Entreprise « déjà cliente » à la réception (pièces commerciales antérieures) et collaborateur en préavis ou ayant retiré son accord à la page provisoire.
- Alerte « aucune suite 5 jours ouvrés après le rappel annoncé » : seul l'état vide a été vu.
- Refus serveur d'une note de plus de 280 caractères (le champ rogne côté navigateur ; la règle est dans `validerNoteSuivi`, couverte par les tests unitaires, non rejouée à la main).
- RGPD (export, effacement des notes) ; e-mails (file sans worker) ; worker ; Turnstile ; vrais téléphones, lecteurs d'écran, Safari.
- Fenêtre « Message reçu à 19 h 00 » : l'heure affichée est arrondie à la hausse (demande reçue à 18 h 54, affichée 19 h 00) ; probablement voulu, non vérifié.

## Écarts de banc, à ne pas lire comme des défauts

- Il a fallu allumer `equipe.fenetre_rappel` (préexistant) et poser `publicationConsentVersion` sur l'accord v2 pour que l'espace et le « informer » fonctionnent ; un interrupteur sans date `depuis` compte comme éteint (comportement voulu).
- Avec `BULLMQ_DISABLED=true` toutes les demandes sortent en `non_envoye_erreur` ; la file doit être active (sans worker).
- Le formulaire « Écrire à » refuse tout sans le contournement de D2 (défaut connu, hors périmètre).
- Le serveur de développement est tombé une fois par manque de mémoire ; la première requête après un redémarrage dépasse 30 s.
