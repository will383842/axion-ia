# Parcours apporteur et console : tests par l'interface des parcours non couverts (2026-12-04)

Suite de la relecture de la PR #2928 (« Parcours NON couverts »). Trois specs Playwright nouvelles dans
`tests/e2e/apporteurs-ui/` (29 tests), jouées dans le bac à sable local (Postgres 16 + pgvector, Redis, faux
R2 / SIRENE / ClamAV, `pnpm dev`, base `axion_e2e`). **Données fictives seulement (`@exemple.invalid`),
aucun e-mail réel : les tâches restent dans la file BullMQ locale, sans worker. Aucun service externe.**

Gate B pose `APPORTEUR_BAC_A_SABLE=1` (parcours 11) mais n'a ni R2, ni ClamAV, ni worker, ni file BullMQ allumée, ni
`PII_ENCRYPTION_KEY` de 64 hexadécimaux : les scénarios qui en dépendent se sautent un par un (voir « Passage en CI » en bas), les autres
tournent en CI.

## Ce qui est couvert

| Spec                              | Parcours                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Tests |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `14-roles-fiche-contrat-pieces`   | Les six rôles (`super_admin`, `admin`, `responsable_qualite`, `secretaire`, `editor`, `reader`), connexion réelle par l'écran avec un compte fictif par rôle, devant une fiche « à vérifier » portant un contrat signé et deux pièces : données personnelles ou masque, liens contrat / pièces, routes `contrat` et `pieces/[id]` (200 PDF ou 403), « Corriger les coordonnées » (super_admin seul), refus d'écriture de la qualité et du secrétariat (décision, « Conforme », dépôt) vérifiés **par leur effet** (statut et pièces en base inchangés, aucun e-mail en file) ; visiteur sans session. | 7     |
| `15-dossier-ferme-et-coordonnees` | Dossier **refusé** : dépôt refusé (0 pièce en base), plus d'envoi, lien d'espace mort. Contrat **résilié** : identité refusée, vigilance acceptée (la seule), lien mort sans argent dû, mode restreint avec une commission due. **Correction des coordonnées** (super_admin) : adresse seule sans confirmation, téléphone invalide, e-mail déjà pris, « Revenir », e-mail changé (demande d'IBAN ouverte fermée, `versionLien` +1, ancien lien mort, avis en file sur l'ancienne ET la nouvelle adresse), correction refusée sur un dossier refusé.                                                   | 14    |
| `16-espace-onglet-par-onglet`     | Espace apporteur **à 360 et 390 px** : chacun des 9 onglets lu pour son contenu (avec une commission due et une entreprise), aucune valeur cassée, aucun défilement horizontal ; barre d'onglets du bas (cibles de 44 px) ; « Besoin d'aide ? » (message trop court refusé, message correct en file) ; « Ma page sur le site » (refus sans photo, refus sans accord, envoi complet jusqu'à « en relecture »).                                                                                                                                                                                         | 8     |

Outillage ajouté à `outillage/monde.ts` et `campagne.ts` : comptes d'administration fictifs par rôle,
statuts `refuse` / `resilie` / `a_verifier`, contrat signé fictif (dans le faux R2), pièces fictives, commission
« due », demande d'IBAN ouverte, lecture de l'état d'une fiche en base. L'adresse postale du semeur est
désormais en clair, comme la colonne l'est en production (le semeur la chiffrait : la fiche affichait
`enc:v1:…`, défaut du semeur et non du produit).

**Chaque test peut rougir** : vérifié par mutation du code produit, puis rétabli. (a) `secretaire` ajouté à
l'acte « contresigner » → le test du secrétariat (14) rougit ; (b) `depotAutorise` rendu toujours vrai →
15.1 rougit ; (c) liste des pièces admises après résiliation vidée → 15.4 rougit.

## Défauts du produit trouvés (consignés, aucun test affaibli)

Chacun est porté par un `test.fail(true, …)` : l'assertion reste entière, et le test **rougira dès que le
défaut sera corrigé** (il faudra alors retirer le `test.fail`). Aucun défaut ne touche la sécurité : les
serveurs refusent bien ce que l'écran offre à tort.

### Défaut 1 — la fiche d'un dossier REFUSÉ offre le dépôt de pièce

- **Reproduction** : console → fiche d'un apporteur au statut `refuse` → le bloc « Déposer ou remplacer une
  pièce » est affiché (deux champs de fichier) avec le texte « La pièce déposée reste « à vérifier » ». Un dépôt
  est refusé par le serveur (« Ce dossier est fermé : on ne peut plus y ajouter de pièce. »).
- **Test** : `15.3` (avec un témoin sur dossier ouvert : sans lui, « zéro bloc » serait vrai avant le
  chargement à la demande du composant).
- **Piste** : `src/components/admin/apporteurs/fiche/PiecesVerification.tsx` (rend `DeposerPieceAdmin` sans
  tenir compte de `dossierFerme` / `depotAutorise`, `src/features/apporteurs-reseau/dossier-ferme.ts`).
- **Gravité** : faible (promesse trompeuse, pas de fuite ni d'écriture).

### Défaut 2 (CORRIGÉ par #2976, `test.fail` retiré) — le mode restreint d'un contrat résilié offre aussi le justificatif d'immatriculation

- **Reproduction** : apporteur `resilie` avec une commission `due` → son lien d'espace s'ouvre sur « Vos
  commissions restent dues » avec **deux** champs de dépôt : l'attestation de vigilance ET « Justificatif
  d'immatriculation (Kbis…) ». La règle écrite (`depotAutorise`, décision du 04/12/2026) n'admet après
  résiliation que la vigilance : un Kbis déposé serait refusé.
- **Test** : `15.7`.
- **Piste** : la vue du mode restreint de l'accueil (`_vues/VueAccueil.tsx`) liste les pièces manquantes sans
  filtrer par `depotAutorise`. Si le Kbis doit rester possible au-delà du seuil de 5 000 €, c'est la règle qu'il
  faut corriger, pas l'écran : **décision à prendre**.
- **Gravité** : moyenne (l'apporteur, souvent sans accès à la console, reçoit un refus après avoir préparé la
  pièce).

### Défaut 3 — la fiche d'un dossier REFUSÉ offre « Corriger les coordonnées »

- **Reproduction** : super_admin → fiche d'un apporteur `refuse` → le bouton est là ; l'enregistrement est
  refusé (« Cette fiche est retirée du réseau ou refusée : ses coordonnées ne se corrigent plus. »).
- **Tests** : `15.13` (le serveur refuse, rien ne change : passe) et `15.14` (l'écran ne devrait pas
  proposer : `test.fail`).
- **Piste** : `apporteurs/[id]/page.tsx` ~l. 380 : la condition n'inclut pas le statut.
- **Gravité** : faible.

### Défaut 4 (CORRIGÉ par #2976, `test.fail` retiré) — un nom d'entreprise un peu long fait défiler l'espace de côté sur téléphone

- **Reproduction** : apporteur avec une entreprise présentée nommée « Société d'Exploitation des
  Établissements Martin et Fils » (nom réaliste, avec des espaces), écran de 360 ou 390 px → **l'accueil**
  déborde (+ 190 à 220 px) et **« Mes entreprises »** aussi. Mesure : `scrollWidth − clientWidth`. Éléments en
  cause : la ligne `li` de l'accueil (`truncate` dans un élément de grille sans `min-w-0`,
  `_vues/VueAccueil.tsx` ~l. 448) et celle de `entreprises/page.tsx` (pastille « Confirmée jusqu'au … »
  `shrink-0`, nom qui ne se replie pas). Un nom court (« Dupont Conseil ») ne déborde pas.
- **Test** : `16.3` (`test.fail`) ; `16.1` (nom court, 9 onglets × 2 largeurs) passe.
- **Gravité** : moyenne : sur un téléphone, la page se décale et le texte se coupe.

## Constats sans défaut

- Qualité et secrétariat voient les boutons « Oui, contresigner », « À compléter », « Non, définitif » et
  « Conforme » (écran identique à celui de la direction) ; chacun est refusé par le serveur (« Réservé aux
  administrateurs. »), effet vérifié (14). Cela relève du même défaut de présentation que les 1 et 3 : l'écran
  n'adapte pas ses boutons au rôle. Non testé comme défaut : aucune règle écrite n'impose de les masquer.
- Un dossier **résilié** peut encore se faire corriger ses coordonnées (la phrase du refus ne cite que « retirée
  du réseau ou refusée ») : comportement cohérent avec l'argent encore dû, non testé.

## Ce qui reste NON couvert

- Aucun envoi réel (ZeptoMail, relais, e-mail effectivement reçu) : par construction.
- Rien de ces specs ne tourne en CI : une régression ne rougit que si le bac à sable est rejoué.
- Changement de RIB sous `APPORTEUR_CHANGEMENT_IBAN_ENABLED` éteint ; refus du changement de RIB côté console
  isolé (couvert seulement par le grand parcours rejoué à la main).
- Stats, Factures, Challenge : lus pour leur contenu, pas encore avec des factures émises ni un challenge actif.
- Les rôles ne sont testés que sur la fiche : pas sur les écrans « Commissions », « Relevés » ou « Comptes
  bancaires » de la console.

## Passage en CI (Gate B, 04/12/2026) — aucun défaut du produit, quatre causes d'environnement

Les parcours 14, 15 et 16, écrits en bac à sable local, ont rougi en Gate B (run de la PR #2970). Gate B n'a
ni stockage R2, ni antivirus, ni worker, ni file BullMQ allumée (`BULLMQ_DISABLED=true` au niveau du job),
ni clé PII valide. Aucune assertion n'a été retirée ni affaiblie ; ce qui ne peut pas tourner sans un
service absent est sauté avec la raison écrite (`r2Disponible`, `fileEmailsDisponible`, `clePiiValide`
dans `outillage/aides.ts`).

| Test                         | Cause                                                                                                                                                                                      | Traitement                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| 14.* (six rôles)             | `R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY missing` : le décor (contrat signé, pièces) s'écrit dans R2                                                                                       | parcours sauté en bloc si R2 absent                                                          |
| 15.4                         | la moitié « vigilance acceptée » écrit dans R2 (pièce jamais déposée)                                                                                                                      | scindé : 15.4 (identité refusée, tourne en CI) + 15.4b (vigilance, sauté sans R2)            |
| 15.12                        | `PII_ENCRYPTION_KEY` factice : l'IBAN fictif ne se chiffre pas ; et file d'e-mails éteinte                                                                                                 | sauté sans clé valide ou sans file                                                           |
| 16.5                         | file BullMQ éteinte : `enqueueEmail` ne met rien en file, l'écran répond « échec »                                                                                                         | scindé : 16.5 (message trop court refusé, tourne) + 16.5b (envoi, sauté sans file)           |
| 15.3 (`test.fail`, DÉFAUT 1) | **test faux, pas le produit** : la zone de dépôt est un `dynamic`, absente un instant après le rendu de la fiche ; l'absence était vue trop tôt (« Expected to fail, but passed » à froid) | attente du chargement + 4 s avant l'assertion d'absence ; `test.fail` et assertion inchangés |

Les parcours 14, 15.4b, 15.12 et 16.5b gardent leur couverture en bac à sable local.
