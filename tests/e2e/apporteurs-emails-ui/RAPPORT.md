# E-mails des apporteurs — vérification par l'écran (2026-12-04)

Branche `test/emails-apporteurs-parcours-ui` = `origin/main` + fusion locale de `fix/emails-apporteurs-gabarit-unique`,
`fix/emails-apporteurs-pieces-et-resiliation`, `fix/emails-apporteurs-envois-manquants`. **Aucun conflit** (les trois
fusions passent sans intervention). `fix/emails-adresses-en-erreur` : n'existait pas lors de la campagne 1 ; **fusionnée en campagne 2** (voir plus bas).
Outillage et méthode : `outillage/LISEZ-MOI.md`. Aucun e-mail réel : worker local → puits SMTP local.
Captures : `captures/` (`NN-….clair|sombre|mobile.png` pour chaque e-mail ; `apercu-*`, `31b-*`, `34-*`… pour la console).

## Tableau des scénarios

Légende : **ÉCRAN** = parcours piloté par le navigateur, e-mail réellement émis par le worker et lu dans le puits (objet,
habillage, pièces jointes vérifiés) ; **UNITAIRE** = couvert seulement par les tests unitaires des branches ; **NON TESTÉ**.

| Scénario                                                                                                                       | Résultat                 | Détail                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ouverture du dossier (lien)                                                                                                    | ÉCRAN (1.1)              | « Votre contrat d'apporteur, en ligne » ; habillage OK ; **aucune** pièce jointe (le contrat se lit en ligne)                                                              |
| Dossier signé : alerte interne + accusé                                                                                        | ÉCRAN (1.2)              | alerte interne « Dossier apporteur à vérifier » ; accusé « Votre dossier d'apporteur est bien reçu » avec **contrat signé PDF** joint (≈118 Ko, `%PDF-`)                   |
| Pièce refusée après signature                                                                                                  | ÉCRAN (1.3)              | « Votre dossier : des pièces à nous renvoyer », habillage OK, sans pièce jointe                                                                                            |
| Pièce refusée avant signature                                                                                                  | ÉCRAN, **constat** (1.4) | la fiche ne propose aucun bouton « À retransmettre » avant la signature : rien à tester à l'écran (voir `04-fiche-avant-signature.png`)                                    |
| Dossier « à compléter » / refus définitif                                                                                      | ÉCRAN (1.5, 1.6)         | e-mails reçus, note reprise, habillage OK                                                                                                                                  |
| Contresignature                                                                                                                | ÉCRAN (1.7)              | « Votre contrat est signé : à vous de jouer », **contrat PDF joint** ; fiche des commissions, livret et guide sont en lien « Mes documents », pas joints (le corps le dit) |
| Déclaration d'entreprise                                                                                                       | ÉCRAN (3.1)              | alerte interne « Entreprise déclarée » ; **rien** n'est envoyé à l'apporteur à ce stade                                                                                    |
| Réponses console : bien reçu / déjà connue / pas disponible / hors champ                                                       | ÉCRAN (3.1b ×4)          | bien reçu : « …elle vous est gardée 60 jours » à l'apporteur **+** « Test rep m'a parlé de vous » à l'entreprise ; autres : « Votre présentation de … » ; habillage OK     |
| Rendez-vous tenu → attribution                                                                                                 | ÉCRAN (3.2)              | e-mail d'attribution à l'apporteur reçu                                                                                                                                    |
| Commission qualifiée → autofacture                                                                                             | ÉCRAN (3.3)              | « Votre commission est facturée » avec `AXI-APP-….pdf` (≈30 Ko, PDF) ; alerte interne « À virer »                                                                          |
| « Virement fait »                                                                                                              | ÉCRAN (3.3)              | « Votre commission est virée »                                                                                                                                             |
| Suspension de commission                                                                                                       | ÉCRAN (3.4)              | « Une de vos commissions est suspendue »                                                                                                                                   |
| Manquement constaté                                                                                                            | ÉCRAN (2.5)              | e-mail « manquement » avec les faits saisis                                                                                                                                |
| Résiliation notifiée                                                                                                           | ÉCRAN (2.1)              | « Résiliation de votre contrat d'apporteur », habillage OK, sans pièce jointe                                                                                              |
| Résiliation, e-mail **non parti** (adresse en erreur)                                                                          | ÉCRAN (2.2)              | rien ne part ; la fiche dit « L'e-mail de notification n'est pas parti » + bouton « Renvoyer l'e-mail maintenant »                                                         |
| Résiliation, demande d'effacement                                                                                              | ÉCRAN (2.4)              | rien ne part                                                                                                                                                               |
| Résiliation, opposition (désinscription)                                                                                       | ÉCRAN (2.3)              | l'avis **part quand même** (contractuel) — voir « à trancher » ci-dessous                                                                                                  |
| Changement de compte : à confirmer → lien ouvert à l'écran → validation console → « compte changé »                            | ÉCRAN (4.1)              | l'IBAN n'est jamais en clair dans les e-mails                                                                                                                              |
| Changement de compte : demande expirée                                                                                         | ÉCRAN (4.2)              | e-mail « expirée » reçu au passage quotidien (horloge simulée en base)                                                                                                     |
| Candidature et accusé (`candidature-recue`)                                                                                    | NON TESTÉ                | formulaire public avec CV + Turnstile ; non monté dans le bac à sable                                                                                                      |
| Invitation à l'échange (24 h) et relances ; rappels, réservation, absence ; issue retenue / non retenue                        | NON TESTÉ (UNITAIRE)     | dépendent de Calendly (aucun lien `CALENDLY_APPORTEUR_URL`, aucun webhook en local) et du temps réel                                                                       |
| Relances Kbis                                                                                                                  | NON TESTÉ (UNITAIRE)     | déclenchées par le passage quotidien sur un dossier à Kbis manquant ; non préparé                                                                                          |
| Avenant : proposé / relance / acceptation (3 pièces)                                                                           | NON TESTÉ (UNITAIRE)     | écran « Proposer un avenant » repéré, non scénarisé faute de temps                                                                                                         |
| Relevé mensuel, vigilance, avoir client, non-commissionné                                                                      | NON TESTÉ (UNITAIRE)     | le relevé existe côté `apporteurs-ui/09` (jamais envoyé)                                                                                                                   |
| Compte bancaire refusé / bloqué                                                                                                | NON TESTÉ                |                                                                                                                                                                            |
| Adresse en erreur à l'ouverture du dossier, sur manquement, sur suspension ; « adresse à corriger » d'une entreprise présentée | NON TESTÉ                | seule la résiliation a été éprouvée (2.2)                                                                                                                                  |
| `fix/emails-adresses-en-erreur`                                                                                                | NON TESTÉ                | branche absente                                                                                                                                                            |

## Défauts et constats (code produit : NON corrigé, d'autres sessions s'en chargent)

1. **Fiche apporteur — libellé qui promet des pièces jointes** (`src/components/admin/apporteurs/fiche/BlocsFiche.tsx`,
   `suivi-envoi-contrat.ts`). Juste après « Envoyer le lien », le bloc « Contrat et documents » affiche « Contrat et
   documents envoyés le … (la fiche des commissions, le livret, le guide de démarrage et la fiche Loi IA) » et « Voir
   l'e-mail envoyé » ouvre « Le lien de votre espace d'apporteur — Aucune pièce jointe » ; l'e-mail réellement parti est
   « Votre contrat d'apporteur, en ligne », sans pièce. Rien n'est joint, ce que la fiche suggère. À confirmer par Will :
   libellé trompeur, ou documents censés partir à ce moment ?
2. **Téléphone « — » dans la console** pour des dossiers signés où le téléphone avait été saisi à l'étape 1 (constaté sur
   plusieurs dossiers ; peut venir de la relance du clic « Continuer » dans le test). À vérifier à la main : sans
   téléphone, la demande de changement de compte est refusée (état `sans-telephone`).
3. **Opposition** : l'avis de résiliation part malgré une opposition enregistrée (règle de `verdict-envoi.ts` : seules les
   sollicitations sont retenues). Probablement voulu (obligation contractuelle) ; à trancher explicitement.
4. **Déclaration d'entreprise** : aucun e-mail automatique à l'apporteur (3.1) ; il ne reçoit quelque chose qu'après la
   réponse de la console (« bien reçu », etc.). Voulu d'après le catalogue ; à garder en tête pour le texte « Nous vous répondons ».
5. **Plafond de 40 e-mails/heure** du worker (`email-worker.ts`, `limiter`) : sans erreur ni alerte, les e-mails restent
   « en attente ». Une salve (ex. avenant proposé à tous) peut dépasser le plafond et retarder la fin de la salve.
6. **`apporteurs-ui/05-commissions.spec.ts` (5.2)** ne remplit pas « Quatre derniers caractères de l'IBAN lus sur le RIB »
   avant « Virement fait » : à vérifier, non rejoué ici.
7. Environnement seulement (non-défauts) : le gabarit « compte à confirmer » exige un site en `https://` (sinon le job
   échoue « lienConfirmer et lienBloquer valides requis ») ; le logo des e-mails (URL de production) ne se charge pas hors
   ligne ; des alertes « [CRITIQUE] Alerte apporteur — Quotidien/Horaire » partent dans le bac à sable (passages « en
   retard »), non investiguées.

## Défauts du TEST corrigés en route

Plafond de 40 e-mails/h, compteurs de débit partagés (dossier, déclaration, changement de compte), session admin partagée
(ne jamais vider `auth:*`), clics perdus avant hydratation (`toPass`), faux positif de la regex « re çu » (décodage
RFC 2047 du puits), libellés « Envoyer » ambigus, dates du rendez-vous saisies à l'envers, champ « Quatre derniers
caractères », gardes SQL de la table des changements de compte (suspendues en base locale seulement).

---

# CAMPAGNE 2 (2026-12-04) — scénarios restants, téléphone, affichage mobile/tablette

Base : branche = campagne 1 + `origin/main` (a27c111a) + `fix/emails-apporteurs-pieces-et-resiliation` (40395584) +
`fix/emails-adresses-en-erreur` (016b0592). La fusion de `main` a donné 10 conflits (les correctifs « habillage
unique » et « pièces/IBAN » existent des deux côtés sous d'autres SHA) : résolus en prenant la version de `main`
(`-X theirs`), les deux autres fusions sans conflit. Aucun code produit modifié. Aucun e-mail réel (worker → puits SMTP
local) ; Postgres 16 + pgvector, Redis, faux services R2/SIRENE/ClamAV du bac à sable ; Turnstile : clés d'essai
publiques Cloudflare ; webhook ZeptoMail : clé locale `ZEPTOMAIL_WEBHOOK_KEY`. Specs : `05` à `13`.

## A. Scénarios

| Scénario                                                                                           | Résultat              | Détail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Candidature publique (`/fr/carrieres/candidature-spontanee`, CV PDF, Turnstile d'essai) + accusé   | ÉCRAN (06)            | « Candidature envoyée », accusé « Votre candidature est bien arrivée » reçu ; défaut n°9 (salutation)                                                                                                                                                                                                                                                                                                                                                                                             |
| Avenant : proposé → relance J+14 (date reculée en base) → accepté à l'écran (2 cases) → enregistré | ÉCRAN (07)            | objets : « Une mise à jour de votre contrat » ; « Rappel : la mise à jour de votre contrat » ; « Votre acceptation est enregistrée » avec **3 pièces jointes PDF non vides** : `Avenant-contrat-apporteur-Axion-IA.pdf` (20 677 o), `Contrat-apporteur-Axion-IA-version-2.8.pdf` (114 796 o), `Preuve-acceptation-avenant-Axion-IA.pdf` (3 462 o)                                                                                                                                                 |
| Relances Kbis (passage automatique, registre rendu muet, J+7)                                      | ÉCRAN + passage (08a) | demande « Votre dossier : un justificatif et on repart », relance « Petit rappel : votre justificatif » (une seule)                                                                                                                                                                                                                                                                                                                                                                               |
| Relances vigilance (demande puis relance J+15)                                                     | PASSAGE (08b)         | commission passée en base à 6 000 € « en attente de vigilance » (la grille réelle ne dépasse pas le seuil de 5 000 € avec une commande) ; demande puis relance « Deux documents pour vos commissions » ; défaut n°10                                                                                                                                                                                                                                                                              |
| Relevé mensuel                                                                                     | ÉCRAN (09)            | « Envoyer les relevés à tout le monde » : e-mail « Votre relevé de septembre 2026 : aucun mouvement » + PDF `REL-….pdf`. Un relevé fictif posé hors calcul est **bloqué** « données du mois modifiées » tant qu'on ne clique pas « Recalculer » (comportement voulu, pas un défaut) ; défaut n°11 (mise en page)                                                                                                                                                                                  |
| Compte bancaire **refusé** (console, motif)                                                        | ÉCRAN (10a)           | « Votre demande de changement de compte n'est pas acceptée », motif repris                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Compte bancaire **bloqué** (lien « Je n'ai rien demandé : bloquer »)                               | ÉCRAN (10b)           | « La demande de changement de compte est bloquée » ; **aucune alerte interne** dans le puits (défaut n°12)                                                                                                                                                                                                                                                                                                                                                                                        |
| Adresse en erreur : webhook signé (HMAC base64, clé d'essai)                                       | ÉCRAN (11)            | webhook 200 `{"type":"hard","rattache":false}` ; signature fausse ignorée ; pastille « adresse en erreur » dans « E-mails envoyés » ; résiliation : rien ne part, la fiche dit « n'est pas parti » ; avertissement au formulaire public « ce nom de domaine ne semble pas recevoir d'e-mails » (non bloquant) ; « Lever le blocage » → pastille disparue → « Renvoyer l'e-mail maintenant » → l'avis part. **Alerte interne au départ : aucune trouvée dans le puits** (défaut n°13, à confirmer) |
| Invitation à l'échange, rappels, réservation, absence (Calendly)                                   | **NON TESTÉ**         | le worker journalise « CALENDLY_APPORTEUR_URL absent ou invalide : aucune invitation automatique » ; il aurait fallu un lien factice + webhooks Calendly signés et l'horloge réelle ; non fait faute de temps                                                                                                                                                                                                                                                                                     |

## B. Téléphone « — » en console : **vrai défaut produit, pas le test** (reproduit, 05)

- B1 (saisie avant hydratation) et B2 (après) : le champ vaut 0612345678 et la base aussi → rien d'anormal quand React est prêt.
- **B5 (déterministe)** : scripts JS retenus (réseau lent), saisie du numéro, scripts libérés : le champ **affiche encore
  0612345678**, mais l'état React est resté `""` ; « Continuer » envoie `telephone=""` → `null` en base → console « — ».
  Cause : `useState(dossier.telephone ?? "")` (`src/app/apporteur/dossier/[id]/[jeton]/DossierEnLigne.tsx:159`), champ contrôlé
  (l. ~467), valeur envoyée depuis l'état (l. 197 et 272), et `enregistrerCoordonnees` écrit `null` si vide
  (`src/features/apporteurs-reseau/donnees.ts:466`). La saisie faite avant l'hydratation (téléphone lent, personne rapide)
  est visuellement conservée mais perdue. Correctif : lire la valeur du formulaire (`FormData(form)` / ref) au lieu de l'état,
  ou resynchroniser l'état au montage ; ne pas effacer un téléphone existant sur champ vide.
- B3 (parcours complet jusqu'à la signature) : le numéro a été conservé à la relance ; la perte constatée en campagne 1
  venait des tests qui remplissent avant hydratation. Conséquence réelle : « Changer de compte » devient « nous n'avons pas
  de numéro » (`sans-telephone`, vu sur l'accueil à 320 px).

## C. Affichage 320 / 375 / 768 px (spec 12 ; captures `captures/affichage/<largeur>-<écran>.png` ; JSON `resultats-*.json`)

Écrans mesurés à chaque largeur : espace apporteur (accueil, entreprises, commissions, mes commissions, documents, ma page,
aide, factures, stats, outils, challenge, avenant), dossier (étapes 1 et 2, recherche), formulaires publics (apporteur-affaires,
apporteur indépendant, candidature commerciale, candidature spontanée, commissions), console (apporteurs, fiche, entreprises,
commissions, relevés, changements de compte, E-mails envoyés, rendez-vous). **Aucun défilement horizontal** de l'espace
apporteur, du dossier ni des formulaires publics à 375 et 768 ; 28 e-mails distincts rendus à **320 px : aucun débordement**
(`captures/affichage/emails-320.txt`).

Défauts :

14. **Espace apporteur, barre d'onglets du bas à 320 px** : six onglets en `auto-cols-fr`, « Documents » dépasse le bord droit,
    « Entreprises/Commissions » et « Challenge/Documents » se touchent (`320-espace-accueil.png`, toutes les pages de l'espace).
    `src/app/apporteur/dossier/[id]/[jeton]/EspaceCadre.tsx:285-286`. Correctif : masquer les libellés ou passer à 5 entrées / défilement
    horizontal sous 360 px, `text-[10px]` + `truncate`.
15. **Console, « Rendez-vous »** : les deux barres de filtres (Vue / Type) ne défilent pas : page à 842 px à 375 (scrollH 467 à 375, 522 à 320, 74 à 768)
    (`375-console-rendez-vous.png`). `src/components/admin/ui/AdminFilterTabs.tsx:30` + `.admin-filter-tabs` (`src/app/admin.css`).
    Correctif : `overflow-x:auto` + `max-width:100%`, ou retour à la ligne.
16. **Console, fiche apporteur** : page de 905 px de large de plus à 320 (847 à 375, 446 à 768) ; la carte « Identité et activité »
    (`src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page.tsx:358`, ligne `Ligne` l. 138-143) s'élargit à son contenu
    (adresse e-mail longue sans `min-w-0`/`break-all`, boutons de correction). Correctif : `min-w-0` sur la grille parente,
    `break-all` sur la valeur.
17. **Console, E-mails envoyés** : bloc « État du webhook des rebonds » (`EtatWebhookRebonds.tsx:91`) déborde de 86 px à 320 et 31 px à 375
    (libellés `dt/dd` non repliés).
18. **Console, titre « Relevés … » tronqué** et colonne de titre étroite à côté du bouton « Préparer les relevés… » même à 1 280 px
    (`captures/a4-releve-apres-envoi.png`) ; `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/[periode]/page.tsx:60`.
19. **Cibles tactiles petites** : console, boutons d'icône 24×24 px, « Ctrl K » 55×30, liens « Voir toutes → » 16 px de haut ;
    pied de page public à 768 px : « Mentions légales / Confidentialité / Cookies » 21 px de haut ; un champ 195×24 / 215×28 dans les
    formulaires de candidature (à identifier : champ de recherche ou liste déroulante). L'espace apporteur lui-même ne présente aucune cible < 32 px.

## Défauts supplémentaires (campagne 2)

9. **E-mail d'accusé de candidature** : « Bonjour Camille Essai, » arrive **après** la première phrase (« Votre candidature au poste de… »)
   et avec le nom complet (`src/lib/email/templates/candidature-recue.tsx:78, 146-182`) — habillage commun non appliqué à ce gabarit
   (`a1-candidature-accuse.*.png`).
10. **Relance de vigilance indiscernable de la demande** : même objet « Deux documents pour vos commissions » et même texte
    (`variante: "premiere"`, `src/features/apporteurs-reseau/commissions.ts:244-250`) ; la relance Kbis, elle, dit « Petit rappel ».
11. voir 18 (mise en page des relevés).
12. **Compte bancaire bloqué par l'apporteur** : aucune alerte interne vue (une demande de blocage est un signal de fraude possible).
    À confirmer côté `changement-iban.ts` (aucun `enqueueEmail` interne repéré à la lecture).
13. **Adresse en erreur** : aucune alerte interne « retenue au départ » reçue dans le puits pendant la résiliation bloquée (le module
    `alerte-retenue-depart.ts` de la branche existe : vérifier qu'il couvre `apporteur-resiliation`, ou que l'alerte passe par la console seulement).

## Environnement / test (non-défauts)

Hydratation lente du serveur de dev : la liste « E-mails envoyés » n'applique pas `?q=` en dev à froid (le test passe par l'identifiant de la ligne) ;
`git push` bloqué par les hooks (typecheck ~5 min, lint : `console.log` interdit → `console.warn` dans les specs) ; Turnstile : seule la clé secrète d'essai
suffit côté serveur, le widget n'est pas chargé hors ligne.
