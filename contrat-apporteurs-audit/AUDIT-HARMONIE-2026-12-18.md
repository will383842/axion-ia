# Audit d'harmonie front / back / console — 18/12/2026 (lecture seule, `main` @ cb5ab51c)

| # | Constat majeur | Gravité | Où | Lié à la règle d'appel ? |
|---|---|---|---|---|
| 1 | Le régime « offre de priorité » ne peut jamais démarrer : `regimeDemande` rend toujours non | Info (voulu, lot L8) | `src/server/equipe/demandes/garde.ts:98-103` | Oui (gelé) |
| 2 | Les interrupteurs sont **globaux** : aucun ne peut viser le seul apporteur de test | Haute (pilotage) | `src/server/equipe/interrupteurs.ts:131-176` | Non |
| 3 | Les commentaires disent « aucun écran n'écrit les interrupteurs » ; la console les écrit | Moyenne | `interrupteurs.ts:6`, `collaborateurs/page.tsx:107-108` | Non |
| 4 | 5 interrupteurs ne pilotent rien (aucun lecteur hors registre) | Moyenne | voir § 4 | Partiel |
| 5 | Délais « 4 heures / 9 h-19 h / 18 h / 11 h » écrits en dur à 8 endroits | Haute (réécriture) | § 2.B | Oui |
| 6 | Pastille de menu : double compte, et demandes acceptées qu'aucun écran ne solde | Haute | `src/server/admin/demandes-nav-counts.ts:34-41,107-111` | Oui |
| 7 | Écran « À traiter » : lien `?file=…` ignoré par la page cible | Faible | `apporteurs-compteurs-a-traiter.ts:115-117` / `collaborateurs/demandes/page.tsx:40` | Non |
| 8 | Refus muets dans l'espace : les messages d'erreur des actions sont jetés | Moyenne | `apporteur/.../demandes/actions.ts:141-147`, `garde-actions.ts:113-120` | Non (affichage) |
| 9 | Écart RGPD latent : l'écran « demandes de contact » ne masque pas une demande en régime avant acceptation | Moyenne (latent, cf. 1) | `src/server/equipe/demandes/acces-collaborateur.ts:64-113` vs `apporteur/.../demandes/lecture.ts:25` | Non |
| 10 | Un même acteur porte 4 noms (« Axion-IA.com », « la Société », « Axion IA », « Williams ») | Moyenne (charte) | § 2.C | Non |

Préfixes : `A` = `src/app/apporteur/dossier/[id]/[jeton]` ; `C` = `src/app/[locale]/(admin)/[adminPrefix]` ; `D` = `src/server/equipe/demandes`.

## 1. Parcours de bout en bout (demande arrivée → reprise)

| Étape | Écran / bouton | Ce que fait le back | Ce que voit la console | Interrupteur |
|---|---|---|---|---|
| 1. Arrivée | `/fr/equipe/<slug>/contact` (`src/app/[locale]/equipe/[slug]/contact/page.tsx:66`), formulaire `FormulaireEcrireA` | `submitContactEquipeAction` → `traiterContactUnifie` → `enregistrerDemandePage` (`src/features/unified-contact/traiter.ts:405`) ; échec ⇒ alerte Telegram (`:429`) ; copie interne toujours (`:435`) | Ligne dans « Demandes des pages » | `contact_page` (sous-page), promesse affichée si `informer_collaborateur` ET `fenetre_rappel` (`D/promesse.ts:18-23`) |
| 2. Décision | — | `decisionInformation` (`D/decision.ts:34-52`) : interrupteur → page provisoire → pause → accord v2/v3 → opposition → SIRET → entreprise libre ; écrit `teamMemberDemande` + évènement `demande.recue` (`D/enregistrer.ts:176-198`) | Colonne « informé » (`D/console.ts:110-118`) | `informer_collaborateur` (éteint ⇒ `non_envoye_interrupteur`) |
| 3. Notification | E-mail `apporteur-demande-via-page` (#7 avec / #17 sans coordonnées, `D/informer.ts:175`) | Fenêtre de rappel posée à la **mise en file** (`D/informer.ts:184-188`), pas à l'envoi réel | Statut d'envoi | `informer_collaborateur` + `fenetre_rappel` |
| 4. Espace | Accueil : encart + ligne « À faire » (`A/_vues/VueAccueil.tsx:693-700`, `A/_v10/VueAccueilV10.tsx:163,255`) → « Demandes reçues » (`A/demandes/page.tsx`) ; bouton « J'ai rappelé le client » (`A/demandes/BoutonRappel.tsx`) | `indiquerRappelPersonneAction` écrit `rappelPersonneAt` (`A/demandes/actions.ts:55-82`) | File : « Rappelé par {prénom} » (`D/file-rappel.ts:151`) | `fenetre_rappel` ; page 404 si `fenetre_rappel` et `garde_demandes` éteints (`A/demandes/page.tsx:68-73`) |
| 5. Échéance / reprise | — | Tâche `demandes-reprise` toutes les 5 min : `passerGardes` → `passerRepriseDemandes` → `passerAlertesDemandes` (`src/server/queue/queues.ts:316`) ; motifs `echeance`, `email_non_remis`, `sans_fenetre` (`D/reprise.ts:62-105`) | « Demandes reçues » (`src/components/admin/collaborateurs/FileRappel.tsx`) : « Rappelé · joint / pas joint », « Reprendre la main » | `fenetre_rappel` (reprise) ; `passerGardes` tourne même éteint (`D/garde.ts:694-718`) |
| 6. Alertes | — | Telegram à la reprise et +2 h ouvrées (`D/alertes-reprise.ts:35-123`) ; jamais pour `sans_fenetre` (`:19`) | Canal « clients » | `fenetre_rappel` |
| 7. Relances client | E-mail `entreprise-demande-page-relance` J+2 / J+7 ouvrés (`D/relances.ts:16-19,150`) | Tâche quotidienne `0 8 * * 1-5` | Motif d'arrêt (`D/file-rappel.ts:63-72`) | `relances_entreprise` (+ `depuis`) |
| 8. Attribution console | « Attribuer cette entreprise » (`C/collaborateurs/demandes/[id]/page.tsx`), « Affecter à {Prénom} » | `affecterDeForce` : présentation `confirmee`, réservation, journal, annonce (`src/features/apporteurs-reseau/affectation-forcee.ts:319-397`) | Bloc « Affectations faites par Williams » (`C/apporteurs/[id]/page.tsx:1129`) | `affectation_forcee` + super admin |
| 9. Données du collaborateur | `A/ma-page/demandes-contact/page.tsx` : liste, export, demande d'effacement | `D/acces-collaborateur.ts:121` (mise à l'écart, alerte) | — | `acces_demandes_contact` |

Écrans annexes : `C/collaborateurs/demandes/suivi` (offres de priorité, bouton unique « Nous l'avons appelé », `SuiviGarde.tsx:67-72`) ; `C/collaborateurs/[id]` « Mettre en pause l'information » (`InformationDemandes.tsx:35-63`, sans interrupteur) ; `C/apporteurs/reglages` (lecture seule, 4 clés) ; `C/apporteurs/interrupteurs` (bascule des 44 clés).

## 2. Incohérences

**A. Interrupteurs et console**
- Commentaires périmés « seule la commande écrit » : `interrupteurs.ts:6, 86-87, 303`, `src/components/admin/collaborateurs/EtatInterrupteursEquipe.tsx:2`, texte visible `C/collaborateurs/page.tsx:107-108` ; or `src/server/actions/apporteurs/interrupteurs.ts:99` écrit.
- Double trace à chaque bascule : `journaliser` (`actions/apporteurs/interrupteurs.ts:89`) + `activityLog` (`interrupteurs.ts:329-337`).
- L'écran des interrupteurs n'affiche que l'effet « allumé », jamais « éteint » (`src/features/apporteurs-reseau/console/interrupteurs-lecture.ts:61`) ; ni `REGLAGES_EQUIPE` ni la liste de forçage (`interrupteurs.ts:105-118`) ; 44 clés non groupées.
- Aucun contrôle de prérequis à l'allumage (ex. `examen_pages.vision` sans `examen_pages`, `provisoire_sur_carte` sans `page_provisoire`) : rien dans `actions/apporteurs/interrupteurs.ts` ni `cli/interrupteur.ts`.
- `C/apporteurs/reglages` : libellés différents du registre (`reglages-lecture.ts:26-49` vs `interrupteurs.ts:349,355,384`), commentaires « trois clés » (`:9`) et « pas encore dans la liste fermée » (`:68`) faux.
- `garde_demandes` marqué seulement « envois » alors qu'il décide d'une attribution (`interrupteurs-registre.ts:34`).

**B. Délais écrits en dur (à traiter DANS la réécriture, aucun texte proposé ici)**
- « 4 heures ouvrées… 9 h à 19 h » : `A/demandes/textes-demandes.ts:10` ; affiché même `fenetre_rappel` éteint (`A/_v10/VueDemandesV10.tsx:235-239`, `A/demandes/VueDemandes.tsx:150`).
- `src/features/apporteurs-reseau/alerte-telegram.ts:294-295` ; `src/lib/email/templates/contact-confirmed.tsx:79` ; `interrupteurs.ts:567-569` ; `src/features/apporteurs-reseau/affectation-demande-regles.ts:18,31` ; `A/_v10/textes-v10/avenant.ts:16-19` (gelé) ; `reglages-lecture.ts:31`.
- Constantes en double : 18 h `HEURE_PASTILLE` (`D/console.ts:38`) et `LIMITE_MEME_JOUR` (`src/lib/equipe/garde-demande.ts:35`).
- Promesse publique « 4 heures » calculée sans tenir compte du régime (`D/promesse.ts:18-23` vs `D/informer.ts:101`) ; #13 et écran client idem (`traiter.ts:457`, `src/server/contact/accuse-contact.ts:133`).

**C. États, statuts, libellés**
- `informe` : `non_envoye_page_provisoire` écrit (`D/decision.ts:41`) mais absent de la liste du schéma (`prisma/schema.prisma:20494`) ; `relancesMotif` : `retenu` écrit (`D/relances.ts:169`) absent du schéma, `interrupteur` au schéma mais absent de `MOTIFS_ARRET` ⇒ « motif non noté » (`D/file-rappel.ts:63-72`) ; `MotifReprise` sans `garde_doublon_clos` (`src/lib/equipe/etat-rappel.ts:144-152` vs `D/garde-repository.ts:44`).
- « non envoyé : information éteinte » (`D/console.ts:114`) vs « interrupteur éteint » (`interrupteurs.ts:497`).
- Présentation `confirmee` : « Protégée » en console (`C/apporteurs/[id]/page.tsx:165`) / « Confirmée » dans l'espace (`src/features/apporteurs-reseau/declaration-libelles.ts:33`).
- Acteur : « la Société » (`SuiviGarde.tsx:36-38,159`, `D/suivi-garde.ts:43-45`), « Axion IA » (`C/apporteurs/entreprises/file-attente/page.tsx:52`, `entreprises/page.tsx:585`), « Williams » (`C/apporteurs/[id]/page.tsx:1129`) au lieu de « Axion-IA.com » (règle d'or).
- Titre : « Demandes reçues » (`textes-demandes.ts:6`) / « Demandes de rappel » (`A/_v10/textes-v10/entreprises.ts:11,49`) / « Demandes des pages » (`C/collaborateurs/page.tsx:97`) / « Demandes de page non rappelées » (`apporteurs-compteurs-a-traiter.ts:75`).
- Offre close : « Offre terminée » (`textes-garde.ts:24`) / « caduque » (`interrupteurs.ts:386`) / « REPRISE » (`D/garde-repository.ts:8,42`).
- `fenetre_declaration_page` promet des phrases dans #7 que la charge ne porte jamais (`interrupteurs.ts:511` vs `D/informer.ts:143`) — avenant, gelé.
- Commentaire faux « Aucun émetteur à ce jour » (`src/lib/email/templates/apporteur-demande-via-page.tsx:48`) : `D/informer.ts:144` l'émet.
- Gabarits `garde-collaborateur-arrivee/-reprise` sans émetteur, `-creneau/-derogation/-annulee` encore enregistrés (`src/lib/email/templates/index.tsx:889-900`) — ne pas retirer (contrat app↔worker).

**D. Routes et compteurs**
- `?file=demandes-non-rappelees` ignoré : `Filtres` ne lit pas `file` (`C/collaborateurs/demandes/page.tsx:40`) ; la pastille « À traiter » reste sur la règle 18 h même fenêtre allumée (`apporteurs-compteurs-a-traiter.ts:21`), datée par `creeAt` alors que la liste lit `submittedAt` (`D/console.ts:434` vs `:654`).
- Pastille du menu : `compterDemandesARappeler` sans filtre de régime + `compterGardesAFaire` (`demandes-nav-counts.ts:34-41,107-111`) ⇒ double compte ; demandes acceptées comptées sans bouton pour les solder (`D/suivi-garde.ts:455`, `SuiviGarde.tsx:65`).
- La file de rappel ne filtre pas le régime : une offre en cours s'affiche « Axion-IA.com doit rappeler MAINTENANT » (`D/file-rappel.ts:90-91,207`).
- `A/ma-page/demandes-contact` : aucun lien entrant ; `VueMaPageV10` et `VueMonAvenantV10` jamais montés (V10, hors périmètre).
- Garde allumé + fenêtre éteinte : page « Demandes reçues » existe mais sans lien ni onglet (`A/demandes/lecture.ts:48`, `A/_v10/VueEntreprisesV10.tsx:39`).

## 3. Complexité pour l'usager

- **Apporteur** : même information deux fois sur l'accueil V10 (encart + « À faire ») ; deux listes des mêmes demandes (« Demandes reçues » et « demandes de contact ») ; confirmation en 2 clics dont « Annuler » recharge la page (`BoutonRappel.tsx:36-41`) ; aucun message après un refus (§ 1 n° 8) ; carte d'offre sans téléphone ni explication (`CarteGarde.tsx:101-115`) ; jargon « article 3.5 », « prise en charge », « pas déclarable », « SIRET à trouver » (`textes-garde.ts:25`).
- **Console** : 4 noms pour un écran, titre qui change avec l'interrupteur (`C/collaborateurs/demandes/page.tsx:109` vs `:169`) ; codes internes visibles (#1…#18, W26, G1, G6, PUB-1b, A5, §3, « 503 ») dans les libellés d'interrupteurs (`interrupteurs.ts:455-571`) ; journal brut `action · actor` (`C/collaborateurs/[id]/page.tsx:117`) ; « Reprendre la main » sans confirmation (`FileRappel.tsx:76-83`) ; formulaire d'attribution en 5 étapes, motif ≥ 15 caractères contrôlé seulement au cœur (`affectation-forcee.ts:187`), formulaire qui disparaît sans mot quand la liste est vide (`C/collaborateurs/demandes/[id]/page.tsx:94`) ; « Terminées (30 derniers jours) » masque aussi les ouvertes plus anciennes (`D/file-rappel.ts:208`).

## 4. Interrupteurs `equipe.*` (44) — recommandations

⚠️ Tous globaux (`SiteSetting`) : « apporteur de test » ne vaut que pour ceux dont l'effet n'apparaît que sur une action de la personne ou de la console. **M** = maintenant ; **A** = après le correctif cité ; **J** = jamais avant la nouvelle règle ; **G** = gelé / décision de Will.

| Interrupteur | Active | Prérequis / risque | Reco |
|---|---|---|---|
| `photo_auto` (+ `.vision`) | photo changée depuis l'espace, examinée puis publiée | appels modèle ; vision lue seulement si parent allumé | M (test, puis surveiller) |
| `chiffres_page` | bloc chiffres en console | appels Plausible | M |
| `anti_doublon` | mesure de ressemblance, constat | appels ; jamais bloquant | M |
| `redaction_choix` | choix à cliquer dans les questions | aucun | M |
| `controle_apres_publication` | contrôle 200/robots/canonique + alerte | n'agit qu'à une mise en ligne | M |
| `examen_pages` (+ `.vision`, `.relecture_ecriture`) | examen avant mise en ligne | appels modèle ; mise en ligne exige « prête » ou forçage (liste `publication_forcee` vide = personne) | A (renseigner la liste de forçage) |
| `invitation_groupee` | envoi groupé depuis la console | envois au clic seulement | M (prudence) |
| `kit_google_fiche_officielle` | carte Google du kit | lien de fiche renseigné | A (lien) |
| `ma_page_v2`, `redaction_auto`, `redaction_v3`, `preparation_auto`, `analyse_locale` | rédaction / préparation des pages | coûts modèle ; e-mail #6 v2 | A (recette sur la page de test, puis décision) |
| `invitation_auto`, `rappels` | e-mails #1 J+2, #2 J+5/J+12 | envois à tous les contresignés après `depuis` | A (recette « Ma page ») |
| `contact_page`, `mini_fiche_carte`, `bloc_regions`, `signalement_moteurs`, `logo_photo`, `llms_collaborateurs` | allumage public des pages | toutes les pages publiées ; `contact_page` crée des demandes | `contact_page` : J ; les 5 autres : G (allumage public) |
| `page_fondateur_v2`, `hubs_par_type`, `page_rejoindre`, `nouvel_arrivant` | pages publiques | visibles de tous | G |
| `accord_provisoire_signature`, `page_provisoire`, `provisoire_sur_carte` | page provisoire à la signature | ordre imposé (case → page → carte) non contrôlé | G (recette dans l'ordre) |
| `liste_pour_studio`, `etat_posts_studio` | API du Studio (503 éteint) | Studio prêt | A (Studio) |
| `apporteur_affiche_journee_ia` | affiche A4 | 4 conditions (`interrupteurs.ts:43-46`) | G |
| `anti_doublon_actif`, `modification_page`, `suivi_demande_page` | **aucun lecteur** | ne pilote rien (`chef/executer.ts:97` lit `anti_doublon`) | A (brancher ou retirer) |
| `accord_v3`, `affectation_auto_page` | **lus seulement par le registre** (`interrupteurs-registre.ts:27-28`) | « argent » | J |
| `informer_collaborateur`, `fenetre_rappel`, `garde_demandes`, `relances_entreprise`, `affectation_forcee`, `visio_rattachee` | circuit des demandes | règle en réécriture ; `fenetre_rappel` pilote aussi reprise, alertes, console, promesse client | J |
| `fenetre_declaration_page` | fenêtre de 10 jours de l'avenant | avenant | G |
| `acces_demandes_contact` | liste / export / effacement | écart RGPD latent (n° 9), aucun lien entrant | A (correctifs 5 et 6) |

## 5. Correctifs petits et indépendants de la règle d'appel (ordre conseillé, parallélisables)

| # | Correctif | Fichiers | Taille |
|---|---|---|---|
| 1 | Commentaires et texte « aucun écran n'écrit » remis au vrai | `interrupteurs.ts:6,86-87,303`, `EtatInterrupteursEquipe.tsx:2`, `C/collaborateurs/page.tsx:107-108` | XS |
| 2 | Une seule trace par bascule | `src/server/actions/apporteurs/interrupteurs.ts`, `interrupteurs.ts:ecrireInterrupteurEquipe` (+ test) | XS |
| 3 | Écran des interrupteurs : effet « éteint », regroupement par thème, sous-réglages en lecture, marque « non branché » | `interrupteurs-lecture.ts`, `interrupteurs-registre.ts`, `C/apporteurs/interrupteurs/page.tsx` | S |
| 4 | `reglages-lecture.ts` : libellés pris dans `LIBELLES_INTERRUPTEURS`, commentaires corrigés | `src/features/apporteurs-reseau/console/reglages-lecture.ts` | XS |
| 5 | Masquer les coordonnées d'une demande en régime non acceptée (écran + export) | `D/acces-collaborateur.ts`, réutiliser le filtre de `A/demandes/lecture.ts:25` | S |
| 6 | Lien vers « demandes de contact » depuis « Ma page » (sous `acces_demandes_contact`) | `A/ma-page/…` (vue v1) | XS |
| 7 | Afficher le message rendu par l'action au lieu de le jeter | `A/demandes/actions.ts:141-147`, `garde-actions.ts:113-120`, composants boutons | S |
| 8 | Listes d'énumérations alignées (commentaires du schéma, `MOTIFS_ARRET`, `MotifReprise`) — sans migration | `prisma/schema.prisma:20494,20509` (commentaires), `D/file-rappel.ts:63-72`, `src/lib/equipe/etat-rappel.ts:144-152` | S |
| 9 | « interrupteur éteint » / « information éteinte » : un seul libellé | `D/console.ts:114`, `interrupteurs.ts:497` | XS |
| 10 | Nom d'acteur unique « Axion-IA.com » dans la console | `SuiviGarde.tsx`, `D/suivi-garde.ts:43-45`, `file-attente/page.tsx:52`, `entreprises/page.tsx:585`, `C/apporteurs/[id]/page.tsx:1129` | S |
| 11 | « Protégée » / « Confirmée » : un mot (choix de Will) | `C/apporteurs/[id]/page.tsx:165,1096`, `declaration-libelles.ts:33` | XS |
| 12 | Libellés d'interrupteurs sans codes internes (hors clés des demandes) | `interrupteurs.ts` (`LIBELLES_INTERRUPTEURS`), spec associée | S |
| 13 | Journal de la fiche collaborateur en libellés lisibles | `C/collaborateurs/[id]/page.tsx:117` | S |
| 14 | Lien « À traiter » : retirer `?file=` ou le lire dans la page | `apporteurs-compteurs-a-traiter.ts:115-117` ou `C/collaborateurs/demandes/page.tsx:40` | XS |
| 15 | Textes inutilisés et commentaire faux du gabarit #7 | `textes-garde.ts:32,38`, `src/lib/equipe/promesse-reponse.ts:71`, `apporteur-demande-via-page.tsx:48` | XS |
| 16 | Contrôle de prérequis à l'allumage (enfant sans parent = refus) | `actions/apporteurs/interrupteurs.ts`, `cli/interrupteur.ts` | S |

**Laissés à la réécriture (ne pas toucher avant)** : délais en dur (§ 2.B), pastille et file de rappel (§ 2.D), « Reprendre la main », formulaire d'attribution, promesse publique, gabarits sans émetteur, textes V10 et avenant (gelés).
