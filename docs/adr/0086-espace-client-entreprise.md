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
| Q13 | Coaching                            | Contrat, devis et factures. Ni avancement par séance en V1, ni bilan, jamais.                                                                                                                                                 |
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
| Coaching                  | Ni bilan ni avancement par séance (Q13).                                                                                                      |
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

Le code vit dans `src/server/qualiopi/espace-client/`. Cinq points précisent le plan, toujours vers le plus fermé :

1. **SIREN d'avant la fusion.** La fusion recopie par défaut le SIREN de l'absorbante sur la fiche absorbée. Comparer les SIREN actuels ferait passer une fusion sans SIREN pour une fusion à SIREN égal. Le périmètre compare donc aussi `ClientFusion.sirenAbsorbeAvant`.
2. **Projets déplacés.** La fusion déplace les projets (et leurs documents) sur l'absorbante. Ceux d'une fiche refusée sont exclus par identifiant. Les fusions doivent être fournies au module pour toute la chaîne.
3. **Facture d'une place.** Si la facture porte un client, ce client décide ; l'inscription ne décide que s'il est absent.
4. **Pièces nominatives en inter.** « Financeur » exclut les places CPF, France Travail ou facturées au stagiaire, même si l'employeur est renseigné. L'inscription reste visible, pas la pièce.
5. **Seuil de 5** sur les valeurs réellement mesurées, pas sur le nombre d'inscrits.

La liste blanche contient le programme, avec les conventions dont il est l'annexe. Elle ne contient pas la convocation : la base ne distingue pas une convocation collective d'une convocation nominative.

## Conséquences

- Rien ne change en production avec L0 et L1.
- Une donnée incomplète (inscription inter sans employeur, facture de coaching sans client) est invisible, jamais montrée par défaut. Un rapport en console la signalera (L5).
- L'ouverture reste suspendue à la relecture juridique, à l'information des stagiaires et au pilote.
