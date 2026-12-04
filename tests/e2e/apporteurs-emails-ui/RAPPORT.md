# E-mails des apporteurs — vérification par l'écran (2026-12-04)

Branche `test/emails-apporteurs-parcours-ui` = `origin/main` + fusion locale de `fix/emails-apporteurs-gabarit-unique`,
`fix/emails-apporteurs-pieces-et-resiliation`, `fix/emails-apporteurs-envois-manquants`. **Aucun conflit** (les trois
fusions passent sans intervention). `fix/emails-adresses-en-erreur` : **n'existe pas** sur le dépôt, aucune PR — non fusionnée.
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
