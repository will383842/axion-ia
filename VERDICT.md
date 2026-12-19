# Verdict G8 : comparaison de la PR #3825 (fermée) avec main, #4186 et #4189

- Tête relue de #3825 : `2108f59d7f` (fermée sans fusion).
- Références comparées : main `91e6bf60ba` ; `claude/appel-assemblage` (#4186) `fce0c7035e` ; `claude/parcours-corrections` (#4189) `a22577e0ef`.
- Verdict : **BON AVEC RÉSERVES** pour l'état actuel. Presque tout ce que #3825 apportait est couvert ou remplacé par la règle « appel réel » (régime `appel_v4`). Deux manques sont utiles et petits (n° 1 et n° 2 ci-dessous).
- Méthode : lecture seule du code, aucun test lancé. Les chemins sont relatifs à `src/`. Les numéros de ligne sont ceux de main, sauf mention contraire.

## Constat de départ

- Sur main, les règles pures de #3815 sont présentes (`features/apporteurs-reseau/affectation-demande-regles.ts`), avec les colonnes `affectation` et `team_member_suivis` et les deux interrupteurs `affectation_auto_page` et `suivi_demande_page` (`server/equipe/interrupteurs.ts:375-385`).
- Aucun code de production n'appelle ces règles. Seuls leur test et le registre des interrupteurs les citent.
- La table `team_member_suivis` n'est ni lue ni écrite. `lib/rgpd-erase.ts` n'en parle pas, ce qui est cohérent avec une table vide.
- La règle actuelle vit ailleurs : `server/equipe/demandes/*` (réception, gestes d'appel, échéance, alertes, gestes de l'équipe) et l'espace `apporteur/dossier/[id]/[jeton]/demandes/appel/*`.
- Les deux branches ajoutent des modules et des tests. Aucune ne reprend les fichiers de #3825 (`affectation-demande-page.ts`, `suivi-demande-page.ts`, `SuiviDemande.tsx`, `actions-suivi.ts`). Les deux interrupteurs restent sans emploi.

## Tableau des comportements

| # | Comportement de #3825 | Classement | Où, et pourquoi |
|---|---|---|---|
| 1 | Affectation d'une demande **sans SIRET** (posée sur la demande, sans présentation) | **Couvert en partie** | La demande sans SIRET naît « avec coordonnées » sous `appel_v4` (`demandes/enregistrer.ts:176-189`). L'offre est posée sans SIREN (`demandes/garde.ts:~540-560`, contrôle d'occupation sur « toute l'entreprise » si le SIRET est vide). Test : `tests/integration/apporteurs/appel-reception-postgres.spec.ts:258` (« sans SIRET : l'offre est posée »). Manque : voir n° 1. |
| 2 | Réservation **datée de la réception** (D13 révisée) | **Remplacé** | Sous la règle actuelle, la réservation naît au contact noté et porte la date de ce geste (`demandes/appel-reservation.ts:44` et `:64` ; appel de `reserverPresentation` avec `maintenant`, `demandes/appel-gestes.ts:718-725`). Le contact n'est possible que dans la fenêtre de l'offre ; passé l'heure limite, la demande revient à l'équipe (`demandes/echeance-appel.ts`). Une date de réception n'a plus de rôle. |
| 3 | Cède devant une **réservation antérieure** d'un autre ; prénom jamais révélé | **Remplacé** | Le contrôle d'occupation (`perimetreOccupe`, `occupeeParUnAutre`) se fait à la réception (`demandes/garde.ts:~545-560`, demande rendue à l'équipe) et à nouveau au contact (`demandes/appel-gestes.ts:704-716`, résultat `a_trancher`, journal gardé, aucune réservation). Aucun nom d'un autre n'est écrit. Tests : `appel-gestes-postgres.spec.ts`, `demandes/__tests__/garde-occupation-reservations.spec.ts`. |
| 4 | Tombe si l'entreprise était **déjà cliente à la réception** | **Remplacé** | `demandes/entreprise-libre.ts:17` rend « non libre » si une pièce, une présentation ou une prise en charge existe ; `demandes/decision.ts:48` écrit alors `sans_coordonnees_deja_suivie`, et aucune offre n'est posée. Tests : `demandes/__tests__/enregistrer.spec.ts:178-195`. Différence : le contrôle est fait à l'instant de la réception, pas « à la date de réception » reconstruite ; à la réception, les deux coïncident. |
| 5 | **Priorité de 4 h ouvrées**, jamais une obligation | **Remplacé** | La fenêtre est l'heure limite de l'offre (`garde_jusqu_at`) ou de l'option ou de l'essai (`appel_jusqu_at`). Au-delà, `demandes/echeance-appel.ts` reprend la demande, datée de la limite, avec prise en charge de la Société. Le geste décide, pas un délai calculé. |
| 6 | **Premier geste garde l'entreprise** (joint ou pas joint) ; un rappel « prévu » ne la garde pas | **Remplacé** | Le contact noté (`noterContactAppel`, `demandes/appel-gestes.ts:~600-760`) pose `appelEtat = contact` et la réservation. L'essai (appel sans réponse) prolonge seulement l'option. Un « rappel » est une suite du contact (`SUITES_CONTACT_APPEL`, `:73`). Tests : `appel-gestes-postgres.spec.ts` (main) ; branches : `29-parcours-appel-complets.spec.ts` (#4189). |
| 7 | **Suivi en 4 étapes** et écran « Où en est cette entreprise ? » dans « Demandes reçues » | **Remplacé** | Le suivi de la personne est la carte « appel » : `demandes/appel/CarteAppel.tsx`, `IlotAppel.tsx`, feuilles Contact, Essai et Message, `appel-vue.ts`. #4189 corrige les états de la carte et le bouton principal ; #4186 ajoute l'attribution et les messages de gestes. Même besoin, autre forme. |
| 8 | **Choix** (liste de 7 codes) et **note de 280 caractères** | **Remplacé** | Contact : moyen, suite, motif sans suite (listes fermées), personne jointe (≤ 120) et note (≤ 500) (`appel-gestes.ts:72-84`, `:131-132`). Les textes du journal passent par `preparerParoleAppel` (`demandes/parole-appel.ts`), comme l'exigent les consignes. |
| 9 | **SIRET saisi par la personne**, sinon complété en console | **Couvert en partie** | Console : `completerSiret` (`demandes/gestes-equipe.ts:380`), test `gestes-equipe-postgres.spec.ts` (main). Personne : aucune saisie (pas de champ SIRET dans `FeuilleContact.tsx` ni dans `contrat-appel.ts`) ; la règle actuelle dit « la Société cherche le SIRET » (`appel-gestes.ts:690`). Voir n° 1. |
| 10 | Réservation **créée à la saisie ou à la complétion du SIRET** | **Manquant** | `completerSiret` écrit seulement `siret`, `siretOrigine`, `siren` (`gestes-equipe.ts:460`) ; il ne crée aucune présentation ni réservation. Un contact noté sans SIRET reste donc sans réservation, même une fois le SIRET ajouté. Voir n° 1. |
| 11 | Alerte console **5 jours ouvrés après le rappel annoncé** sans suite | **Manquant** | Aucune alerte ne lit `suite_at` d'un contact (`alertes-appel.ts` : U1 à U4 portent sur l'échéance et la reprise ; `a-relancer.ts` liste les relances de l'équipe, pas les rappels de la personne ; `resume-du-jour.ts` de #4186 compte les demandes « toujours pas appelées »). Voir n° 2. |
| 12 | Console **« Affectations et suivi »** (3 listes : sans suite, SIRET à compléter, à trancher) | **Couvert en partie** | Le chemin `collaborateurs/demandes/suivi` existe sur main, mais pour une autre page (« Suivi des offres de priorité », `equipe.garde_demandes`). « SIRET à compléter » : fiche de la demande (`demandes/bloc-appel.ts`, `peutAjouterSiret`). « À trancher » : attribution d'une demande en cours d'appel (#4186, `features/apporteurs-reseau/attribution-appel.ts`, test `attribution-appel-postgres.spec.ts`). Pas de liste unique ; voir n° 1 et 2 pour ce qui compte. |
| 13 | Aucune statistique ni comparaison par apporteur | **Déjà couvert** | Gardes existantes `tests/unit/ci/*aucune-statistique-par-apporteur*` (#4186 en étend un) ; `resume-du-jour.ts` ne donne que des totaux. |
| 14 | Effacement RGPD des notes de suivi | **Sans objet aujourd'hui** | `team_member_suivis` n'est jamais écrite. Le journal d'appel est déjà couvert : `lib/rgpd-erase.ts:204` et `:3766` (`teamMemberDemandeAppel`), test `lib/__tests__/rgpd-erase-journal-appels.spec.ts`. À reprendre seulement si la table devient utilisée. |
| 15 | **Avenant v2** (`demandes-page-v2`) à proposer et accepter | **Remplacé** | Le régime dépend de l'avenant « appel » lu par `regimeDemande` (`demandes/garde.ts:158`). Aucun code de `demandes-page-v2` hors règles pures. Les textes d'avenant sont hors périmètre (consignes). |
| 16 | Notice de confidentialité FR/EN (dormante) | **Hors périmètre** | Texte juridique : décision du propriétaire et du DPO, non repris ici. |
| 17 | Lien `/contact?depuis=equipe-<slug>` qui écrit une demande, correction du suffixe `-email` | **Non vérifié** | Je n'ai pas relu `unified-contact/traiter.ts` ni `lib/equipe/source-contact.ts` : à ne pas compter comme couvert. |

## Manque utile n° 1 : un contact sans SIRET ne réserve jamais l'entreprise (lignes 1, 9, 10)

Scénario : une demande arrive sans SIRET, elle est offerte, la personne note un contact. Aucune réservation ne naît (`appel-gestes.ts:690`). L'équipe ajoute ensuite le SIRET (`gestes-equipe.ts:380`) : la demande est complétée, mais la réservation reste absente. La carte de la personne indique « fiche à compléter » (`appel-vue.ts:196`). Aucun code lu ne rattrape ce cas ensuite.

Plan court, sans migration :

- Fichiers : `server/equipe/demandes/gestes-equipe.ts` (`completerSiret`) ; réutiliser `reserverPresentation` (`demandes/appel-reservation.ts`) et les contrôles du contact (`appel-gestes.ts:689-725`), à extraire en fonction partagée plutôt que recopiés.
- Changement : quand la demande a déjà un contact noté par l'apporteur (`appel_contact_id`, sans présentation) et que le SIRET vient d'être ajouté, rejouer dans la même transaction Serializable le contrôle du contact (habilitation, présentation existante, occupation par un autre). Soit créer la réservation, soit poser `a_trancher`. Verrou en première requête, `maintenant` dans la fonction relancée, trace après la transaction. Refus net si la demande est déjà reprise par l'équipe.
- Variante moins coûteuse : ne pas toucher au geste, laisser la réservation à l'équipe via l'attribution existante (#4186) et le dire sur la fiche.
- Décision de fond à confirmer par le propriétaire : la date de la réservation (celle du contact ou celle de l'ajout du SIRET). La règle actuelle ne le dit pas ; je ne tranche pas.
- Tests : Postgres réel dans `tests/integration/apporteurs/gestes-equipe-postgres.spec.ts` (contact sans SIRET puis SIRET : réservation créée ; entreprise prise entre-temps : `a_trancher` ; rejeu : rien de plus ; reprise déjà posée : refus) ; test unitaire de la carte pour l'état « fiche à compléter ». Retirer chaque garde une fois et voir le test rougir.
- Saisie du SIRET par la personne (ligne 9) : demande un champ dans `FeuilleContact.tsx`, `contrat-appel.ts`, `appel-actions.ts` et `appel-gestes.ts`. Utile mais plus large ; seulement après la décision ci-dessus. Aucune migration : `siret` existe déjà.

## Manque utile n° 2 : rappel annoncé sans suite (ligne 11)

Scénario : la personne note un contact avec la suite « rappel » et une date (`suite_at`). Rien ne signale à l'équipe que cette date est passée de plus de 5 jours ouvrés sans nouvelle action. Utilité moyenne : la réservation protège déjà l'entreprise ; ce qui manque est le suivi, pas la réservation.

Plan court, sans migration :

- Fichiers : une lecture seule dans `server/equipe/demandes/` (nouveau fichier, sur le modèle de `a-relancer.ts`), `lib/equipe/jours-ouvres-demandes.ts` utilisé tel quel (non modifié), affichage dans la page « Demandes » de la console.
- Changement : lister les demandes `appel_v4` à contact noté dont la dernière ligne du journal a `suite = rappel` et `suite_at` + 5 jours ouvrés dépassé, sans ligne postérieure de l'apporteur ni reprise. Aucun e-mail, aucune file, aucune tâche planifiée, aucun message Telegram nouveau. Une panne de lecture lève (comme `a-relancer.ts`).
- Garde : aucune statistique ni comparaison par apporteur ; une liste de demandes, pas un classement.
- Tests : unitaires avec calendrier fixe (jour férié, week-end), cas « suite postérieure : absente de la liste », cas « reprise : absente », et la garde « aucune statistique par apporteur ».

## Ce que je n'ai pas trouvé ou pas vérifié

- Aucun code ni test ne lit ou n'écrit `team_member_suivis` sur main, #4186 ou #4189. Je ne dis pas que la table ne servira pas ailleurs.
- Je n'ai pas relu un par un les 60 fichiers de #3825 : j'ai comparé sa description et ses fichiers principaux (`affectation-demande-page.ts`, `suivi-demande-page.ts`, `entreprise-libre.ts`, règles pures). Ses tests n'ont pas été relus.
- Ligne 17 non vérifiée (voir tableau).
- #4186 et #4189 partagent des commits (messages de gestes, espace moteur). Je n'ai pas cherché quelle branche apporte quel comportement quand les deux le font.

## Tests lancés

Aucun : lecture seule, aucune dépendance installée. Les références de tests citées existent dans l'arbre lu ; je n'ai pas vérifié qu'elles passent.
