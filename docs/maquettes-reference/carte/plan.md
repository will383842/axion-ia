# Cartes de visite des apporteurs : plan technique (après validation de la maquette)

Maquette : `maquette-carte-visite.html` (même dossier). Rien n'est codé tant que Will n'a pas validé.

## 1. Ce que dit le code aujourd'hui (origin/main, 08/12/2026)
- Palette des pages : `src/lib/equipe/palette.ts`, `paletteDe(categoryAnswers)` lit `commun.presenteeComme`
  (« collaboratrice » → prune/or, « collaborateur » → vert/anis), **jamais le prénom ni une déduction** ; sinon `null` (neutre brique).
- Page publique d'un apporteur : `lireVuePageEquipeV2(dossier)` (`src/features/apporteurs-reseau/page-equipe-lecture.ts`)
  donne `etat` et `slug` ; QR déjà fabriqué côté serveur par `fabriquerQrPage(slug)`
  (`src/app/apporteur/dossier/[id]/[jeton]/ma-page/qr-page.ts`, paquet `qrcode`), adresse publique, **aucun paramètre de suivi**.
- **Aucun code de recommandation** n'existe (rien dans `ApporteurReseau` ni dans `src`) : l'apporteur déclare ses entreprises
  dans « Mes entreprises ». Le QR de repli pointe donc vers `${SITE_URL}/fr/journee-ia`, sans paramètre.
- Contrat v2, art. 22 bis.2 (licence de marque, dans les formes de la charte) et 22 bis.3 (« se présente comme apporteur
  d'affaires indépendant, jamais comme salarié ou représentant ») ; art. 8.3 : aucun prix, délai, résultat.

## 2. Données utilisées (et rien d'autre)
| Champ | Source | Règle |
|---|---|---|
| Prénom, nom | `ApporteurReseau.prenom/nom` | variante « prénom seul » au choix de l'apporteur |
| Téléphone | `ApporteurReseau.telephone` | ligne masquée s'il est vide |
| E-mail | `ApporteurReseau.email` | vérifier s'il est chiffré (`encryptPii`) avant lecture |
| Palette | `paletteDe(TeamMember.categoryAnswers)` si page en ligne | sinon neutre (brique/safran) |
| Accord (apporteur/apporteuse) | `accord` de la page, sinon choix dans l'onglet | jamais déduit du prénom |
| QR | `/fr/equipe/<slug>` si page en ligne, sinon `/fr/journee-ia` | sans suivi |
Aucune donnée bancaire, SIREN ni adresse. Le PDF n'est jamais mis en cache partagé (`private, no-store`, `noindex`).

## 3. Fichiers (un lot = une PR)
1. `src/features/apporteurs-reseau/carte-visite.ts` : modèle pur `modeleCarte(dossier, page, choix)` → textes, palette, URL du QR,
   taille du nom (barème par longueur : 13 pt, puis 11, puis 9,5 pt ; coupure au trait d'union). Tests : statut toujours présent,
   « Axion-IA.com » jamais « Axion-IA » seul, `formulesInterdites` + aucun « ! », aucun « Grenoble », aucune somme.
2. `src/features/apporteurs-reseau/carte-visite-pdf.tsx` : calqué sur `challenge-affiche-pdf.tsx` (`@react-pdf/renderer`,
   polices Manrope/Fraunces enregistrées par `registre-pdf`, couleurs de `COULEURS_MARQUE` ; ajouter les jetons « pep » prune/or/vert/anis
   au module miroir avec son test de parité). Deux sorties :
   - **imprimeur** : 2 pages de 91 × 61 mm (recto, verso), fond perdu 3 mm, traits de coupe ;
   - **planche A4** : 2 pages, 10 cartes jointives, marges 20/11 mm, traits de coupe (géométrie de la maquette).
   Dégradés et halos en `<Svg>` (`LinearGradient`, `RadialGradient`) ; arche en `<Path>` ; QR **vectoriel** : `QRCode.create(url)`
   → modules dessinés en `<Rect>` (net à toute taille, aucune image) ; logo : PNG haute définition existant ou chemins du SVG officiel.
3. Route `src/app/apporteur/dossier/[id]/[jeton]/supports/carte/pdf/route.ts` (`?format=imprimeur|planche&dl=1`), même garde
   que l'affiche : interrupteur, UUID, lien valide, dossier **signé**, hors mode restreint, dossier d'exemple exclu → sinon 404 neutre.
4. Onglet « Supports » de l'espace (`_vues/VueSupports.tsx`, composant serveur) : aperçu recto/verso en HTML/CSS (copie de la maquette),
   deux choix (nom complet / prénom seul ; apporteur / apporteuse si la page ne le dit pas), deux boutons de téléchargement.
   Interrupteur `CARTE_VISITE_ACTIVE` noté au registre des interrupteurs.

## 4. Budget Web Vitals (mesure avant/après)
- Le PDF se fabrique sur le serveur : 0 octet de JS client ajouté. L'onglet est un composant serveur sans état ; les choix passent
  par un formulaire GET (pas de `use client`).
- Avant/après : `next build --experimental-build-mode compile`, relever le First Load JS de `/apporteur/dossier/[id]/[jeton]` ;
  écart attendu : 0 KB. `pnpm bundle:check` doit rester vert ; `@react-pdf/renderer` jamais importé hors des routes PDF.
- CLS = 0 : l'aperçu a des dimensions fixes (mm) ; pas de police chargée à part (Manrope/Fraunces déjà servies).

## 5. Impression
- react-pdf sort du RVB : pour un imprimeur, conversion CMJN Fogra39 à prévoir (charte § 13.3 et § 13.10) ; épreuve papier avant diffusion.
- Planche A4 maison : imprimer à 100 %, papier 250-350 g ; le recto-verso maison décale souvent de 1 à 2 mm (marges de sécurité de 4,5 mm prévues).
- Coins arrondis 3 mm : option de découpe chez l'imprimeur ; la planche A4 reste à coins droits.

## 6. Chaîne d'agents (données personnelles + contrat)
Concepteur Opus pour valider ce plan → `eq-dev-backend` (lots 1-3) et `eq-dev-frontend` (lot 4) en parallèle → vérificateur Haiku
(typecheck, tests ciblés) → relecture Opus + auditeur données après CI verte (règle « données » : sans exception).

## 7. Décisions de Will (08/12/2026, soir) — font foi
- Mention « Apporteur d'affaires indépendant » GARDÉE sur la carte (contrat 22 bis.3).
- Couleurs : exemples 1 et 2 de la maquette (palette de la page de l'apporteur ; neutre marque sans page). Pas de couleur « par genre » devinée.
- NOM COMPLET (prénom + nom) sur la carte.
- QR : jamais une adresse figée. Le QR encode un lien STABLE et neutre, propre à l'apporteur (ex. `/c/<code-court>`, code aléatoire non devinable, sans donnée perso, sans suivi), résolu AU MOMENT DU SCAN :
  page en ligne → `/fr/equipe/<slug>` ; page absente, éteinte, bloquée, ou apporteur sorti du réseau (résilié, retiré, archivé) → page d'accueil `/fr` (redirection 302, jamais 404, jamais d'indice sur le motif).
  Ainsi une carte déjà imprimée reste valable et bascule toute seule sur l'accueil si l'activité s'arrête.
