# ADR 0086 — Espace client entreprise : décisions, interrupteur, ordre des lots

- **Statut** : **ACCEPTÉ**
- **Date** : 2026-12-27
- **Décideur** : le dirigeant, sur la recommandation du plan de l'espace client (document interne)
- **Référence** : ADR 0044 (périmètre, responsable de traitement), ADR 0053 (dossier client, fusions), ADR 0056 (conservation, droits)

## Contexte

Une entreprise cliente ne peut consulter ni ses devis, ni ses factures, ni les attestations de ses salariés sans nous écrire. Les données existent déjà ; il manque un accès cloisonné. Deux dangers dominent : l'inter-entreprises (montrer les salariés d'une autre société) et la fusion de fiches (déplacer une personne ou une pièce d'une entreprise à l'autre).

L'espace **lit et assemble** les tables existantes. Aucun modèle « commande » n'est créé.

## Décisions Q1 à Q15

| #   | Sujet                               | Décision                                                                                                                                                                                                                      |
| --- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Responsable de traitement           | Option A de l'ADR 0044, sans avenant. Relecture juridique à faire ; d'ici là, attestations nominatives seulement à l'entreprise financeur ou commanditaire de l'inscription. Stagiaires informés avant la première ouverture. |
| Q2  | Satisfaction                        | Seuil de 5 répondants, sur les seuls salariés de l'entreprise, publiée une fois, figée, avec la phrase de masquage. Même seuil pour la présence.                                                                              |
| Q3  | Émargements et présence par salarié | Non en V1. Présence agrégée à partir de 5.                                                                                                                                                                                    |
| Q4  | Titre interne du projet             | Non : type et numéro. Un libellé client distinct (M3) seulement si le besoin apparaît.                                                                                                                                        |
| Q5  | Facture adressée à l'OPCO           | Pas le PDF. Une ligne « facturé à l'OPCO, N°, statut », sans élargir la règle des factures.                                                                                                                                   |
| Q6  | Particuliers                        | Non en V1 : le portail stagiaire suffit.                                                                                                                                                                                      |
| Q7  | Rencontres avec l'organisme         | La date seule, et seulement si le membre y participe. Jamais l'objet.                                                                                                                                                         |
| Q8  | Vue groupe (filiales)               | Non en V1 : un espace par fiche.                                                                                                                                                                                              |
| Q9  | Durées                              | Lien d'invitation 7 jours, lien redemandé 24 h, à usage unique. Session 30 jours, 7 jours d'inactivité. Membre dormant 12 mois. Journal 12 mois. Empreinte d'IP : supprimée.                                                  |
| Q10 | Ouverture d'un espace               | Par le dirigeant, qui désigne le premier Responsable. Jamais automatique à la signature d'un devis.                                                                                                                           |
| Q11 | Rôles                               | Quatre, liste fermée en code : Responsable, Facturation, Formation-RH, Lecteur.                                                                                                                                               |
| Q12 | Pilote                              | 1 à 3 clients pendant 2 semaines avant l'ouverture générale.                                                                                                                                                                  |
| Q13 | Coaching                            | Contrat, devis et factures. Pas d'avancement par séance en V1 (possible plus tard après information préalable du bénéficiaire) ; jamais de bilan à l'employeur.                                                               |
| Q14 | Origine d'un contact invité         | Valeur existante `saisie`, plus `invite_par` sur le membre et une ligne au journal. Aucune migration d'énumération.                                                                                                           |
| Q15 | E-mails d'invitation et de lien     | Classés « part seul » : exception écrite à la validation avant envoi, car ils ne portent aucun texte libre.                                                                                                                   |

## Conciliation entre le parcours et la sécurité (§ 0 bis du plan)

Le plan de sécurité fait foi ; le parcours s'aligne.

| Sujet                     | Décision (V1)                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Rôles                     | Quatre rôles (Q11). Le rôle « Collègue » disparaît.                                                                                           |
| Premier Responsable       | Désigné par le dirigeant en console. Aucune invitation automatique.                                                                           |
| Signature                 | Circuit existant : un jeton par pièce, émis au signataire désigné. L'espace montre « À signer » et peut redemander l'envoi ; il ne signe pas. |
| Écritures                 | Hors V1 : lecture seule. Exceptions : déconnexion, déconnexion partout, invitation et retrait d'un membre par le Responsable (L10).           |
| Lien                      | Usage unique, consommé au POST.                                                                                                               |
| Plusieurs entreprises     | « Changer d'espace » ouvre une nouvelle session, après vérification du membre ; sinon un nouveau lien.                                        |
| Journal                   | Le Responsable voit qui a accès et la date de dernière connexion, pas les pièces ouvertes.                                                    |
| Coaching                  | Pas d'avancement par séance en V1, jamais de bilan à l'employeur (Q13).                                                                       |
| Jeton dans l'adresse      | Aucune page HTML ne porte le jeton : gestionnaire de route, cookie de pré-entrée, redirection vers une adresse sans jeton.                    |
| Retour à la page demandée | Chemin relatif sous `/fr/espace-client/` seulement.                                                                                           |

## Interrupteur

`espace_client.actif` : `eteint` / `essai` / `ouvert`. **Éteint par défaut**, clé absente ou valeur inconnue = éteint. `essai` ne vaut que pour les fiches de test interne, puis pour les pilotes. Il est posé avec le premier lot qui expose quelque chose (L4) ; L1 n'a ni route ni écran.

## Ordre imposé des lots

Un lot = une PR. Une migration au plus par mise en ligne.

| Lot  | Contenu                                                                                                          | Dépend de                               |
| ---- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| L1   | Périmètre pur, clauses `where`, vue prestation, liste blanche des pièces, gardes. Aucune route, aucune migration | cet ADR                                 |
| L2   | **M1** ; la fusion de fiches et son annulation retirent les membres                                              | L1                                      |
| L3   | Gabarits d'e-mail, sans émetteur                                                                                 | L2                                      |
| L4   | Liens, sessions, entrée, garde Edge, interrupteur                                                                | L3 en ligne, worker vérifié par contenu |
| L5   | Console : inviter, rôles, retirer, couper, rapports                                                              | L4                                      |
| L6   | **M2** et écriture du journal                                                                                    | L5                                      |
| L7   | Espace en lecture                                                                                                | L6                                      |
| L8   | Satisfaction agrégée et figée                                                                                    | L7                                      |
| L9   | Dates à venir, documents de projet ; **M3** si besoin                                                            | L8                                      |
| L10  | Côté Responsable : inviter, retirer, revue annuelle                                                              | L9                                      |
| L11a | Purges, tolérantes à une table absente                                                                           | M1 et M2 en ligne                       |
| L11  | RGPD, information des stagiaires, pilote, ouverture                                                              | L10, L11a                               |

Trois ordres ne se négocient pas : le journal (L6) avant toute lecture de pièce (L7) ; les gabarits (L3) avant leur émetteur (L4) ; les purges (L11a) après M1 et M2.

## Migrations à venir, une par une

| #   | Contenu                                                                                 | Lot |
| --- | --------------------------------------------------------------------------------------- | --- |
| M1  | `espace_client_membres`, `espace_client_liens`, `espace_client_sessions`                | L2  |
| M2  | `espace_client_journal`, en ajout seul, avec une sortie réservée à la purge             | L6  |
| M3  | `espace_client_libelles_projet`, seulement si un libellé client devient nécessaire (Q4) | L9  |

Toutes additives, sans énumération Postgres ni colonne sur `clients` ou `projets`.

## Précisions apportées par L1

Le code vit dans `src/server/qualiopi/espace-client/`. Sept points précisent le plan, toujours vers le plus fermé :

1. **SIREN d'avant la fusion.** La fusion recopie par défaut le SIREN de l'absorbante sur la fiche absorbée. Comparer les SIREN actuels ferait passer une fusion sans SIREN pour une fusion à SIREN égal. Le périmètre compare donc aussi `ClientFusion.sirenAbsorbeAvant`.
2. **Projets déplacés.** La fusion déplace les projets (et leurs documents) sur l'absorbante. Ceux d'une fiche refusée sont exclus par identifiant. Ceux d'une fiche admise mais passée de particulier à entreprise le sont aussi, tous : une fois sous l'absorbante, ils échapperaient à la borne de date. Les fusions doivent être fournies au module pour toute la chaîne.
3. **Facture d'une place.** Si la facture porte un client, ce client décide ; l'inscription ne décide que s'il est absent.
4. **Pièces nominatives en inter.** « Financeur » exclut les places CPF, France Travail ou facturées au stagiaire, même si l'employeur est renseigné. Un financement non renseigné (ni sur l'inscription, ni sur la session) rend aussi l'attestation inter invisible : on ne sait pas qui finance. L'inscription reste visible, pas la pièce. En intra, l'entreprise est commanditaire : seul le CPF est écarté.
5. **Seuil de 5** sur les valeurs réellement mesurées, pas sur le nombre d'inscrits.
6. **Fiche elle-même absorbée.** `construirePerimetre` exige un paramètre `fusionOuJeSuisAbsorbee` : la fusion vivante qui absorbe la fiche, ou `null` si la base n'en a aucune. Non `null` = aucun périmètre. La liste des fusions que la fiche a absorbées ne suffit pas à le savoir.
7. **Date de passage en entreprise.** `FicheLue.passageEnEntrepriseLe` n'a **pas de colonne en base**. Sa source sera le journal du changement de type de client (voir `src/server/qualiopi/crm/changer-type-client.ts`), branchée au lot L2 ou L7. Tant qu'elle ne l'est pas, la borne est **inconnue**, et `null` ne doit pas servir à le dire : `null` signifie « a toujours été une entreprise ». Le lot de lecture traite une fiche qui a changé de type comme bornée à la date du changement si elle est connue, sinon comme **fermée** (aucun périmètre).

La liste blanche contient le programme, avec les conventions dont il est l'annexe. Elle ne contient pas la convocation : la base ne distingue pas une convocation collective d'une convocation nominative.

## Précisions apportées par L2

1. **Colonne `cree_le`** sur les liens et les sessions, en plus du plan : le plafond « 3 liens par membre et par heure » se lit dans `espace_client_liens`.
2. **Verrou.** La fusion et « Défaire » verrouillent d'abord les deux fiches. Sans ce verrou, une invitation validée pendant la fusion passerait vivante dans l'autre entreprise. Prouvé sur Postgres.
3. **« Défaire »** retire les personnes rendues, même réinvitées depuis sur la fiche restée. Les membres propres à la fiche restée le demeurent, mais leurs sessions se ferment. Aucun accès n'est jamais rendu.
4. **`invite_par` sans clé étrangère** : ce sera un compte de la console (L5) ou un membre Responsable (L10).
5. **Gardes statiques.** Elles suivent les alias (import, constante, déstructuration, clé calculée, alias de type) et limitent `pieces-visibles.ts` à deux mentions de la lecture nominative. Les imports extérieurs au dossier sont une liste fermée. Angle mort : une valeur passée en paramètre à une fonction.

## Précisions apportées par L4

Les services vivent dans `src/server/espace-client/acces/` (hors du dossier de L1, qui n'a le droit ni à Prisma ni aux e-mails). Le module Edge est `src/server/espace-client/routes.ts`.

1. **Espace fermé = 404 partout.** Le proxy ne lit pas la base. Sans cookie de session, il **réécrit** vers « demander un lien » au lieu de rediriger : la page rendue répond 404 tant que l'espace est éteint, et rien ne trahit qu'il existe.
2. **Verrou.** Entrée, invitation, redemande et retrait verrouillent d'abord la fiche, comme la fusion (L2). Une entrée pendant un retrait attend sa fin, puis échoue.
3. **Entrer éteint les autres liens en attente** du même membre.
4. **Adresse commune à deux membres d'une même fiche** (ajoutée après coup) : aucun lien, on ne sait pas qui demande.
5. **Plafonds** : 3 liens par membre et par heure, 15 liens redemandés par heure en tout, comptés en base. Par IP : 10 par minute sur le lien et l'entrée, 5 par quart d'heure sur la demande. Par adresse : 5 par heure. Un compteur en panne refuse.
6. **Trop de demandes pour une adresse** : même réponse que les autres. Le dire apprendrait à un tiers que quelqu'un vient de la saisir.
7. **Effacement** : la personne effacée perd son accès (`retire_motif = 'effacement'`), rejeu compris ; l'export rend ses accès. La purge du pilote supprime les accès d'essai. Le retrait d'une personne et la suppression manuelle d'une fiche **refusent** proprement si un accès existe, même retiré : c'est la preuve de qui avait accès (12 mois, purge au lot L11a).
8. **Départ noté** : l'accès est aussi retiré par écrit. « Annuler le départ » ne le rend pas.
9. **Journal** : un seul point d'appel, `acces/journal.ts`, sans effet jusqu'à M2.

## À faire aux lots suivants

Ces points ne peuvent pas être tenus par un module pur. Chacun conditionne le lot qui le rencontre.

- **Catalogue des e-mails (jour de l'ouverture).** Les deux gabarits y restent « en sommeil » (`source: null`) tant que l'interrupteur est éteint ; poser leur émetteur en l'ouvrant.
- **Rôle relu à chaque requête (L4, L7).** `roleEffectif` doit recevoir un membre relu en base à chaque requête : `retireLe` du membre, `statut`, `partiLe` et `clientId` du contact. Jamais une copie gardée en session. Test d'intégration exigé.
- **Pièces nominatives (L7).** `documentsNominatifsVisiblesPar` ne doit recevoir que des inscriptions lues avec `inscriptionsVisiblesPar`. Le module les revérifie, et un test prouve que la clause est la même avec ou sans ce filtre. Une garde statique interdit de l'appeler hors de `clausesPiecesPour`.
- **Périmètre (tous les lots).** `PerimetreClient` ne se construit que par `construirePerimetre`. Une garde statique interdit toute conversion de type vers `PerimetreClient` dans `src`, hors du module. Elle ne voit pas une valeur `any` affectée sans conversion : la relecture reste nécessaire.
- **Vraie base (avant tout allumage).** Les clauses sont éprouvées sur une base simulée en mémoire. Un test d'intégration Postgres doit les rejouer avant de passer l'interrupteur à `essai` ou `ouvert`.
- **Présence (L7, L8).** Si une inscription mesurée peut sortir du périmètre après publication (stagiaire effacé, employeur ou financement corrigé), le taux recalculé se lirait par différence. La présence doit alors être figée à la première publication, comme la satisfaction.

## Conséquences

- Rien ne change en production avec L0 et L1.
- Une donnée incomplète (inscription inter sans employeur, facture de coaching sans client) est invisible, jamais montrée par défaut. Un rapport en console la signalera (L5).
- L'ouverture reste suspendue à la relecture juridique, à l'information des stagiaires et au pilote.
