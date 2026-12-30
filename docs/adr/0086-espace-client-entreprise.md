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
| Plusieurs entreprises     | Un lien par entreprise. Pas de changement d'espace en V1 : reporté en L10 ou après (amendé par L7, voir plus bas).                            |
| Journal                   | Le Responsable voit qui a accès et la date de dernière connexion, pas les pièces ouvertes.                                                    |
| Coaching                  | Pas d'avancement par séance en V1, jamais de bilan à l'employeur (Q13).                                                                       |
| Jeton dans l'adresse      | Aucune page HTML ne porte le jeton : gestionnaire de route, cookie de pré-entrée, redirection vers une adresse sans jeton.                    |
| Retour à la page demandée | Chemin relatif sous `/fr/espace-client/` seulement.                                                                                           |

## Interrupteur

`espace_client.actif` : `eteint` / `essai` / `ouvert`. **Éteint par défaut**, clé absente ou valeur inconnue = éteint. Réglage illisible (base en panne) = fermé aussi, partout. Sur les quatre pages à session (accueil, documents, prestation, compte) et à l'ouverture d'une pièce, qui présente un cookie de session bien formé voit l'écran de panne, sans aucune donnée, au lieu du 404 (`acces/page.ts`) ; un visiteur sans ce cookie garde le 404, comme les pages d'accès. `essai` ne vaut que pour les fiches de test interne, jamais pour un vrai client. Le pilote se fait en `ouvert`, en n'invitant qu'une à trois entreprises : rien d'autre ne le limite. Ne jamais inscrire un vrai client parmi les fiches de test, la purge du pilote viserait ses données. Il est posé avec le premier lot qui expose quelque chose (L4) ; L1 n'a ni route ni écran.

**La bascule** se fait dans la console, écran « Interrupteurs Qualiopi », carte « Espace client » (administrateurs seulement). Un seul écrivain, `src/server/espace-client/bascule.ts` : le réglage et sa ligne au journal d'activité (`espace_client.interrupteur_bascule`) dans la même transaction ; sans trace, pas de bascule. Passer à « ouvert » demande une confirmation, contrôlée par le serveur. L'éditeur général des réglages refuse cette clé. Ouvrir n'invite personne. Le bouton ne lève aucune des conditions d'ouverture de cet ADR : elles restent à vérifier avant de s'en servir.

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
| L8   | **M4** ; présence et satisfaction agrégées, figées                                                               | L7                                      |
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
| M4  | `espace_client_restitutions`, en ajout seul, sans aucune personne                       | L8  |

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

   La trace `qualiopi.client.type_change` est écrite **dans la transaction** du changement de type, et exigée : si elle échoue, le type ne change pas. L'absence de trace ne prouve « a toujours été une entreprise » (`null`) que pour une fiche **créée après la mise en ligne de ce changement**. Avant, la trace était écrite après coup et son échec toléré : une fiche plus ancienne sans trace est donc **bornée à une date sûre**, jamais montrée sans borne.

La liste blanche contient le programme, avec les conventions dont il est l'annexe. Elle ne contient pas la convocation : la base ne distingue pas une convocation collective d'une convocation nominative.

## Précisions apportées par L2

1. **Colonne `cree_le`** sur les liens et les sessions, en plus du plan : le plafond « 3 liens par membre et par heure » se lit dans `espace_client_liens`.
2. **Verrous, toujours dans le même ordre : les fiches, puis les membres**, chacun par identifiant. Sans le verrou des fiches, une invitation validée pendant la fusion passerait vivante dans l'autre entreprise. Sans celui des membres, une session créée pendant la fusion survivrait à la révocation. Prouvé sur Postgres, verrou par verrou. Un interblocage rejoue toute la transaction (`reessayerSiInterblocage`) ; les écritures sont toutes dans la transaction, file Partners comprise.
3. **« Défaire »** retire les personnes rendues, même réinvitées depuis. Il ne rend que ce que cette fusion liste, qui n'en est pas sorti depuis, et qui est encore sur la fiche restée ou sur une fiche qui l'a absorbée. Un élément est sorti d'une fusion quand une fusion plus ancienne, qui le liste et dont il n'est pas lui-même sorti, a été défaite après elle. Cela se lit dans le seul journal des fusions, jamais dans la position actuelle des fiches, qui se trompe dès que des fusions et des « Défaire » se croisent. Une personne déjà rendue n'est donc pas touchée, et garde l'accès reçu depuis. Un rendez-vous déplacé ou rangé à la main après la fusion reste où quelqu'un l'a mis. L'écran dit combien d'éléments n'ont pas bougé. Il relit sous verrou que la fusion n'est pas déjà défaite (double clic). Les membres propres aux autres fiches le demeurent, mais leurs sessions se ferment. Fusions en chaîne (A dans B, puis B dans C) : les fiches verrouillées et les sessions fermées comprennent aussi C, dont le périmètre comprenait A. Aucun accès n'est jamais rendu.
4. **`invite_par` sans clé étrangère** : ce sera un compte de la console (L5) ou un membre Responsable (L10).
5. **Gardes statiques.** Elles suivent les alias (import, constante, déstructuration, clé calculée, alias de type) et limitent `pieces-visibles.ts` à deux mentions de la lecture nominative. Les imports extérieurs au dossier sont une liste fermée. Angle mort : une valeur passée en paramètre à une fonction.
6. **Adresse invitée.** Le membre porte `email_hash`, obligatoire : l'empreinte à clé de l'adresse invitée (`hashEmailForLookup`, celle de `client_contact_adresses`), jamais l'adresse. Un lien ne part que vers cette adresse. Un seul membre vivant par fiche et par empreinte.
7. **Doublons de personnes.** Après une fusion, une fiche peut avoir deux personnes à la même adresse. L'unicité ne fait échouer ni la fusion ni « Défaire » : son index ne voit que les membres vivants, et tout membre d'une personne déplacée est retiré avant le déplacement. Elle ne mord qu'à l'invitation : la seconde personne est refusée tant que la première a accès. L4 doit le dire en clair, au lieu de rendre une erreur technique.
8. **Forme des jetons.** Le CHECK sur `token_hash` ne contrôle que la forme (64 caractères hexadécimaux). Il n'arrête pas un jeton en clair qui aurait lui-même cette forme. **L4 génère donc ses jetons en base64url** (32 octets aléatoires, 43 caractères) : un jeton écrit par erreur sans être haché est alors refusé par la base.

## Précisions apportées par L4

Les services vivent dans `src/server/espace-client/acces/` (hors du dossier de L1, qui n'a le droit ni à Prisma ni aux e-mails). Le module Edge est `src/server/espace-client/routes.ts`.

1. **Espace fermé = 404 partout.** Le proxy ne lit pas la base. Sans cookie de session, il **réécrit** vers « demander un lien » au lieu de rediriger : la page rendue répond 404 tant que l'espace est éteint. Son existence peut pourtant se deviner : les en-têtes protecteurs (`no-store`, `no-referrer`, `noindex`) restent posés même éteint, un GET sur une adresse réservée au POST répond 405, et le dépôt est public. Aucune donnée n'est exposée : ni page, ni nom, ni compte.
2. **Verrous** dans l'ordre de L2 : la fiche, puis le membre, relu après. Une entrée pendant un retrait attend sa fin, puis échoue.
3. **Entrer éteint les autres liens en attente** du même membre, et révoque la session que le navigateur avait déjà, même d'une autre entreprise. Les autres navigateurs gardent la leur.
4. **Adresse déjà invitée** sur la fiche par une autre personne : refus en clair (`adresse_deja_invitee`), avant l'index unique.
5. **Plafonds** : 3 liens par membre et par heure, et un plafond de liens redemandés par heure en tout, comptés en base : un pour dix membres actifs, entre 15 et 30 (le worker n'envoie que 40 e-mails par heure, toutes familles confondues). Plafond atteint : alerte à l'équipe dans la console (`espace_client_plafond_liens`), au plus une par heure, sans adresse ni entreprise. Par IP : 10 par minute sur le lien et l'entrée, 5 par quart d'heure sur la demande. Par adresse : 5 par heure. Un compteur en panne refuse.
6. **Trop de demandes pour une adresse** : même réponse que les autres. Le dire apprendrait à un tiers que quelqu'un vient de la saisir.
7. **Effacement** : la personne effacée perd son accès (`retire_motif = 'effacement'`), rejeu compris ; l'export rend ses accès. Les fiches se verrouillent avant tout le reste, et l'accès se referme dans la transaction qui neutralise les adresses : une invitation simultanée ne survit pas. La **demande** d'effacement (`ecarterPourDemandeEffacement`, adresse prouvée) retire aussi les accès sans rien supprimer ; l'étape `espace-client` figure dans les étapes en échec si elle échoue, et une adresse marquée ne reçoit plus ni invitation ni lien. La purge du pilote ne supprime aucun accès : une personne d'essai qui en a eu un est gardée, le perd (`acces_coupes`), et sa trace reste. Le retrait d'une personne et la suppression manuelle d'une fiche **refusent** proprement si un accès existe, même retiré : c'est la preuve de qui avait accès (12 mois, purge au lot L11a).
8. **Départ noté** : l'accès est retiré dans la même transaction. « Annuler le départ » ne le rend pas.
9. **Fiche archivée** : tous les membres sont retirés dans la transaction d'archivage (`fiche_archivee`), et la lecture refuse une fiche archivée. Désarchiver ne rend aucun accès.
10. **Adresse invitée** : l'accès exige que la personne la porte encore, non effacée. La lecture de session fait 8 requêtes par clé au lieu de 6 (adresses de la personne, profil de la fiche), une seule fois par page.
11. **Tâche d'e-mail tuée deux fois** : BullMQ la fait échouer sans rappeler le worker ; l'événement `failed` clôt sa ligne au journal.
12. **Journal** : un seul point d'appel, `acces/journal.ts`, sans effet jusqu'à M2 (voir « Précisions apportées par L6 »).
13. **Ce qui est fermé ne revit pas.** Effacer l'adresse d'une personne depuis la fiche retire, dans la même transaction, les membres dont la personne ne porte plus l'adresse invitée (`retrait`). Changer le type d'une fiche retire tous ses membres, dans les deux sens (`entreprise_changee`, depuis L6). Remplacer ou vider le SIREN d'une fiche (le SIRET compte quand le SIREN est vide) les retire aussi. Écrire le SIRET d'une **autre** entreprise que le SIREN en base les retire de même : ce SIREN reste (lot A9), l'avertissement affiché dit que les accès sont fermés, et le journal garde aussi l'ancien et le nouveau SIRET. Un premier SIREN posé, le même SIREN réécrit, ou le SIRET déjà en base réenregistré ne retirent personne ; un SIREN en base mal formé compte comme vide, et sa valeur brute reste dans la trace. Cette trace (`qualiopi.client.siren_change` : ancien, nouveau, nombre d'accès fermés) est écrite **dans** la transaction : si elle échoue, rien n'est modifié. Ressaisir l'adresse ou revenir en entreprise ne rend rien : on invite de nouveau. Le refus à la lecture reste, en seconde barrière. Une nouvelle adresse saisie **sans** effacer l'ancienne s'ajoute : la personne porte encore l'ancienne, son accès reste.
14. **Changer d'adresse d'accès** : inviter une personne déjà membre à une **autre** de ses adresses remplace son accès (l'ancien est retiré dans la même transaction), même pour le dernier Responsable. Même adresse : `deja_membre`. Remplacer l'unique Responsable par un autre rôle reste refusé, sans rien fermer.

## Précisions apportées par L5

L'onglet « Espace client » de la fiche : `components/admin/dossier-client/fiche/OngletEspaceClient.tsx`. Ses gestes : `acces/console.ts` et `acces/modifier.ts`, à côté de ceux de L4.

1. **Droit.** Un acte de la matrice, `gerer_espace_client` (`super_admin`, `admin`), jugé avant toute lecture de l'onglet et rejugé dans chaque action.
2. **Renvoyer un lien** se sert de l'e-mail d'invitation (7 jours), même après une première entrée : l'autre e-mail dit « vous avez demandé un lien », ce qui serait faux. Un lien par minute au plus, trois par heure et par **personne**, invitations comprises (retirer, réinviter ou changer d'adresse ne remet pas le compte à zéro). Un lien dont l'e-mail n'est pas parti est éteint, à l'invitation comme au renvoi, pour pouvoir recommencer aussitôt. Adresse retenue (rebond, opposition) : l'écran dit qu'elle ne reçoit pas nos e-mails, au lieu de « Réessayez ». La demande d'effacement se cherche sur **toutes** les adresses de la personne.
3. **Changer l'adresse retire l'ancien membre et en crée un autre**, avec le même rôle, sous le verrou de la fiche (`retirerPuisRecreer`, `acces/inviter.ts`, seule écriture d'un membre, partagée avec la réinvitation du point 14 de L4). Écraser l'empreinte perdrait la preuve de l'ancien accès, et la nouvelle adresse passerait pour « déjà connectée ». Motif `retrait`, sans migration ; l'écran dit « Remplacé par un nouvel accès ». L'unique Responsable peut donc changer d'adresse. L'ancienne adresse reste sur la personne ; l'adresse de facturation ne change pas. Refusé si l'adresse est celle d'une autre personne de la fiche, ou si elle a été effacée. L'accès suit l'adresse **invitée** du membre, jamais la seule personne : retirer ensuite l'ancienne adresse ne coupe rien. La marque « effacement demandé » est relue une fois l'adresse nouvelle visible, avant tout envoi : une demande arrivée au même instant referme l'accès (`effacement`). Inviter depuis une page périmée une personne qui a déjà un accès ailleurs le remplace, et l'écran dit quel rôle est fermé et quel rôle le remplace.
4. **Adresse saisie** : deux saisies, comparées au serveur, si elle est nouvelle pour la personne. Si elle est déjà dans une autre fiche, ou si aucune adresse de la fiche n'a la même fin (une messagerie grand public ne rassure jamais), rien n'est fait : l'écran dit pourquoi, sans nommer l'autre fiche, et demande de cocher « j'ai vérifié ». La case ne vaut qu'avec un sceau rendu par le serveur pour cette adresse, cette personne, ce geste (changer ou rouvrir), ces raisons et cet administrateur, pendant un quart d'heure (`acces/confirmation-adresse.ts`).
5. **Accès fermé, plus d'adresse libre sur la fiche** : la personne reste visible et se rouvre avec une autre adresse, même rôle, invitation envoyée. Une seule règle, `accesARouvrir` (`acces/rouvrir.ts`), lue par la liste et rejugée sous verrou : dernier accès de la personne, aucun accès vivant, aucune adresse libre, motif rouvrable, aucune fusion depuis. Jamais après un effacement, ni pour une personne partie. Jamais non plus après une fusion ou son « Défaire » **postérieurs à la fermeture** : l'accès fermé avant garde son motif et suit la personne dans l'autre entreprise, donc on lit `ClientFusionElement`, qui liste toutes les personnes qu'une fusion déplace et parmi lesquelles « Défaire » choisit celles qu'elle rend. Jamais non plus si la fiche a changé d'entreprise ou de type **depuis la fermeture** (L6) : le changement ne ferme que les accès vivants, donc on lit ses deux traces obligatoires au journal d'activité, `qualiopi.client.siren_change` (hors premier SIREN posé) et `qualiopi.client.type_change`. Le geste porte `rouvrir`, posé par cette seule liste : sans lui, « Changer l'adresse » sur un accès retiré est refusé (page périmée).
6. **Dernier Responsable** : une seule règle, `responsablesUtilisables`, bâtie sur la règle d'entrée. Ne compte que celui qui peut entrer : vivant, présent, adresse invitée encore à lui, aucune demande d'effacement sur elle. Elle garde le retrait, le changement de rôle et la première invitation. Un Responsable qui ne peut plus entrer se retire librement.
7. **Adresse à surveiller** : boîte partagée (refusée pour un Responsable) et messagerie grand public donnent un avertissement, jamais un refus pour les autres rôles.
8. **Rapports** (`qualiopi/crm/rapports-espace-client.ts`), en lecture seule. Leurs critères sont écrits en tête du module. Une ressemblance n'est pas une preuve : rien n'est rattaché, et un lien vers une autre entreprise l'emporte toujours (en inter, ni le client de la session ni son devis n'en sont un). Lus par pages jusqu'au bout, avec un plafond de 10 000 lignes par recherche que l'écran affiche s'il est atteint ; 20 lignes montrées.
9. **Journal** : deux actions de plus au point d'appel, `role_change` et `adresse_changee`. La seconde n'était pas au plan : M2 (L6) doit l'admettre. L'événement ne porte pas encore l'auteur du geste : à trancher au même lot.

10. **Verrou des gestes qui retirent** : la fiche en `FOR UPDATE` dès le début (`verrouillerFichePourRetirer`). Un verrou renforcé en route s'interbloquait avec une facture ajoutée au même instant, et la coupure échouait.
11. **Journaux** : `messageAffichable` n'écrit que le **nom** d'une erreur technique. Le message d'une erreur Prisma recopie les valeurs écrites, donc des adresses.

### Reste à faire : neutraliser une adresse ajoutée par erreur

Pas de geste en L5 : le modèle ne le permet pas sans migration ni suppression.

- `client_contact_adresses.efface_le` ne peut pas servir. Il veut dire « personne effacée » : les e-mails écrits à la main masquent alors tout l'historique de cette personne, et tiennent l'adresse pour effacée **partout**, donc aussi pour son vrai titulaire dans une autre fiche.
- Rien ne dit qu'une adresse vient de ce geste.

Il faut une migration additive (par exemple `retiree_le` et l'origine de l'adresse), et relire tous les lecteurs de `efface_le`. D'ici là, l'adresse fausse n'ouvre plus rien dès que l'on remet la bonne : son accès est retiré, ses liens et ses connexions fermés. Elle reste écrite sur la personne.

## Précisions apportées par L6

1. **Table `espace_client_journal` (M2)**, en ajout seul. UPDATE et TRUNCATE sont toujours refusés par un déclencheur ; DELETE n'est permis que sous le drapeau `axion.effacement_rgpd`. **Aucun code ne supprime de ligne** : la durée de garde reste à décider avant L11a.
2. **Des identifiants seulement** : fiche, membre, action, motif, rôle donné, auteur. Jamais d'IP, de nom, d'adresse, de jeton ni de titre. Les noms se lisent à l'affichage ; un auteur introuvable s'affiche « compte supprimé ». Aucune clé étrangère : après une fusion, les lignes restent à la fiche du geste.
3. **Un seul écrivain**, `tracerAcces`, dans la transaction de l'acte : sans trace, pas d'acte. Une entrée dont la trace échoue laisse le lien utilisable. Une demande de lien dont la trace échoue répond comme d'habitude et ne crée aucun lien. Une adresse inconnue ne laisse jamais de trace.
4. **Chaque membre réellement retiré a sa ligne `membre_retire`**, écrite par `couper-acces-espace-client.ts`, quelle que soit la cause ; aucune au second passage. « Couper tous les accès » ajoute une ligne `acces_coupes` pour le geste. L'auteur est le compte de la console s'il est connu, sinon `systeme` (effacement, purge du pilote).
5. **Table absente** : un retrait aboutit sans trace, avec un avertissement. Un effacement, une fusion, un départ ou « Couper tous les accès » n'est jamais bloqué. Inviter, entrer et changer un rôle échouent, eux ; changer le SIREN ou le type d'une fiche aux accès vivants aussi, car l'ancien CHECK refuse `entreprise_changee`. L'espace ne s'ouvre qu'après un contrôle de `prisma migrate status`.
6. **Motif `entreprise_changee`** : SIREN remplacé ou vidé, SIRET d'une autre entreprise, changement de type. C'est une fermeture définitive, comme `fusion` et `effacement` : on invite de nouveau. `acces_coupes` reste le motif du bouton et de la purge du pilote, et se rouvre.
7. **Adresse changée** : une action, pas un motif. L'ancien accès a sa ligne `membre_retire` (`retrait`), le nouveau sa ligne `adresse_changee`. Rouvrir un accès écrit en plus `membre_invite`, avec le rôle : quelqu'un qui n'entrait plus entre de nouveau.
8. **`lien_envoye`** veut dire « créé et confié à l'envoi ». L'échec d'un e-mail se lit au journal des e-mails.
9. **Lecture** : 50 dernières lignes dans l'onglet de la fiche, droit `gerer_espace_client`. L'entreprise ne voit jamais ce journal. L'export d'une personne rend les lignes de ses propres accès, sans l'identifiant de l'auteur.
10. **Émetteurs** : `piece_ouverte` (avec le type et l'identifiant de la pièce) vient du téléchargement (L7). `changement_espace` n'en a aucun (reporté, voir L7).

## Précisions apportées par L7 : sessions

1. **Pas de changement d'espace en V1.** Ni route, ni bouton, ni mention d'un autre accès : l'espace ne dit jamais qu'une adresse ouvre aussi une autre entreprise. Une demande de lien envoie déjà un lien par entreprise, et entrer dans l'une ferme, sur ce navigateur, la session de l'autre. Un second créateur de session aurait permis de la prolonger sans fin, trente jours à chaque bascule. À tous, la même phrase : « Vous suivez une autre entreprise ? Demandez un lien. »
2. **Si un changement d'espace est fait plus tard** : dans `acces/entrer.ts`, `ouvrirSession` toujours non exportée ; la nouvelle session **hérite de l'expiration** de l'ancienne, révoquée dans la même transaction ; même empreinte d'adresse, non nulle ; accès et effacement relus sous verrou ; trace exigée ; refus identique quelle que soit la cible.
3. **Quitter cet appareil** (`/quitter`) ferme la session du cookie. **Quitter partout** (`/quitter/partout`) ferme toutes les sessions du **seul membre** connecté, donc pour cette entreprise seulement : le bouton le dit (« pour cette entreprise »). Ni les collègues, ni l'accès de la même personne dans une autre entreprise. L'accès n'est pas retiré, et un lien reçu mais pas encore utilisé reste valable.
4. **Toujours la même réponse** : sans cookie, avec un cookie inconnu ou au second clic, la page est la même. Une autre origine est refusée, sans rien fermer. Redirections et 404 portent `no-store`. Pas de limite de débit : un compteur en panne refuse, et empêcherait de se déconnecter.
5. **Verrous** : la fiche, puis le membre, comme une entrée. Une entrée en cours est attendue, puis fermée. Un clic en retard, venu d'une session déjà révoquée, ne coupe pas une entrée faite depuis.
6. **Journal** : une sortie n'y écrit pas de ligne. Le CHECK de la table n'a pas d'action pour elle, et ce lot n'a pas de migration ; écrire `acces_coupes` ou `membre_retire` à la place serait faux, dans une table qui ne se corrige pas. La trace est la date de révocation, sur chaque session. Un journal en panne n'empêche donc jamais de se déconnecter. Pour une ligne propre : migration additive du CHECK, une action `deconnexion_partout`, puis son émetteur, et décider si son échec annule la sortie.
7. **Gardes** (`gardes-de-source.spec.ts`) : une seule création de session dans tout le code ; aucune mise à jour n'écrit autre chose que `revokedAt` ou `lastUsedAt` ; un `data` illisible est une faute ; tout POST de l'espace est déclaré, contrôle l'origine avant d'agir et ne répond que par `http.ts`. Angle mort : une session passée en paramètre sous un autre nom.

## Précisions apportées par L7 (lecture et téléchargement)

La lecture vit dans `src/server/espace-client/lecture/`, le téléchargement dans `src/server/espace-client/pieces/servir.ts`. Ces points l'emportent sur ceux de L1 là où ils diffèrent.

1. **Aucune attestation en V1**, ni complète ni partielle : elle imprime la réussite, le score et les réserves du salarié. Le **certificat de réalisation** n'est servi qu'en session **intra** de l'entreprise ; en inter, il porte l'entreprise de la session. Remplace le point 4 de L1.
2. **Une seule porte** : la liste et le téléchargement passent par la même clause (`lecture/pieces.ts`). Une pièce **annulée, remplacée ou spécimen** n'est jamais servie. Le fichier d'un devis ou d'une facture suit la même règle : la ligne reste, sans bouton.
3. **Facture d'une place sans client** : servie au seul SIREN de `destinataireSiret`, jamais à l'employeur actuel de l'inscription, qui a pu changer. Sans SIRET, elle n'est servie à personne. Remplace le point 3 de L1. L'avoir suit toujours sa facture.
4. **Session intra qui a été inter** (trace `qualiopi.session.inter_entreprises`, ou report d'une session inter, qui crée une session intra et y déplace les inscriptions) : ce qui n'y porte pas d'employeur est invisible. Dans une session toujours restée intra, une inscription sans employeur reste visible.
5. **Date de passage** (`lecture/passage.ts`), pour la fiche et chaque fiche absorbée : la date du dernier passage tracé vers « entreprise » ; sans trace, `null` pour une fiche créée après la trace transactionnelle, sinon une date sûre. Un SIREN remplacé compte comme un passage. Le journal dit « particulier » : aucun périmètre, et une alerte dans la console. Journal illisible : erreur, jamais « rien à montrer ».
6. **Ouvrir une pièce** : forme, débit par membre, périmètre, présence du fichier, puis, dans une même transaction, session d'accès, accès du membre et pièce relus, et trace ; enfin adresse signée de 120 secondes. Session fermée ou pièce annulée entre-temps : 404. Fichier changé entre-temps, ou base en panne : l'écran d'échec de l'espace, sans détail technique. **Sans trace, pas de pièce.** Le journal ne dit pas si l'ouverture vient d'une personne ou d'un aperçu automatique : il n'a pas de colonne pour cela.
7. **Même 404** pour une pièce hors périmètre, hors rôle, annulée, mal formée ou absente. Aucune réponse n'est mise en cache, redirection et 404 compris. La clé de stockage n'est ni affichée ni journalisée. Elle se devine : le bucket doit être privé, à vérifier avant l'ouverture. L'absence d'accès public des compartiments de fichiers a été constatée le 28/12/2026.
8. **Présence** : « Formation réalisée », sans taux ; le taux individuel n'est même pas lu. Le taux agrégé vient avec L8, figé (voir plus bas).
9. **Pas montrés comme prestations** : un projet perdu ou abandonné (jugement interne) ; un devis seul refusé ou expiré ; un ensemble dont **toutes** les sessions et missions sont annulées ou reportées, sans contrat de coaching ni devis vivant (ni refusé, ni expiré). La liste et le détail répondent de même : le détail est « absent ». Les pièces, factures et avoirs compris, restent dans les documents, sans prestation. La session qui en remplace une reportée rejoint le devis ou le projet de celle-ci, s'il est à l'entreprise ; sinon elle est une prestation à part.
10. **Une convention nomme tous les inscrits.** Convention et convention tripartite, signées ou non, ne sont servies (liste et téléchargement) que si la session est **intra**, à l'entreprise, et n'a **jamais** été inter, selon la preuve du point 4, et si aucun inscrit n'y porte un autre employeur. Porter l'entreprise ne suffit pas. Une convention sans session n'est servie à personne. Le programme ne nomme personne : il suit la règle de L1. Convocation, émargement et autres pièces de session restent hors de la liste blanche. Tout type ajouté demain est tenu pour nominatif. À l'écriture dans la console, une seule règle, `refusChangementEmployeur` (`sessions/reaffectation.ts`) : une session intra n'accepte pour ses inscrits que son entreprise, ou aucun employeur ; une facture, une attestation, un certificat ou une convention émis figent l'employeur. La convention ne fige que ceux qu'elle **nomme** (`metadata.renderData.data.stagiairesNommes`) ; sans cette liste, ceux qui étaient inscrits à sa création. Limite : un nom corrigé après l'émission n'est plus reconnu. Le détour par l'inter est fermé : `refusRetourIntra` refuse le retour en intra tant qu'un inscrit a un autre employeur. Verrous : la session d'abord, la place ensuite.
11. **Le fichier d'une facture émise au niveau d'une session** écrit lui aussi le nom de tous les inscrits. Hors du cas du point 10, la ligne reste (elle est due à l'entreprise), sans bouton ; son avoir de même. La facture d'une place ne nomme que son participant : elle n'est pas concernée.
12. **Une pièce s'ouvre par une balise `<a>`**, jamais par `next/link`, dont le préchargement ouvrirait la pièce, et l'écrirait au journal, sans clic. Garde de source : `gardes-de-source.spec.ts`.

## Précisions apportées par L8 (présence et satisfaction figées)

Le calcul et la publication vivent dans `src/server/qualiopi/restitution-client/`, la lecture dans `src/server/espace-client/lecture/restitutions.ts`. **M4** (`espace_client_restitutions`) vient avant M3, qui reste réservée.

1. **Une ligne par session et par entreprise**, sans aucune personne. Publiée une seule fois, par une tâche quotidienne ; toutes les entreprises d'une session le même jour, dans la même transaction. Ajout seul : ni UPDATE, ni DELETE, ni TRUNCATE, même sous le drapeau d'effacement. Aucune page et aucun geste de la console n'écrit.
2. **Quand** : espace ouvert, session `realisee`, dossier `clos` (ADR 0060), 30 jours après le plus tardif de la fin de session et du passage à « réalisée », et pour chaque inscription retenue un questionnaire à chaud répondu, ou envoyé depuis 14 jours. Au bout de 90 jours, on publie même si un questionnaire n'est jamais parti.
3. **Information des stagiaires d'abord (Q1)** : `RESTITUTION_DEPUIS` vaut `null` jusqu'à L11, donc rien ne se publie. Une session commencée avant cette date n'aura jamais de chiffres. Une garde refuse une constante antérieure à cette ligne : **Stagiaires informés le : 2027-01-04**.
4. **Qui est compté** : les inscriptions visibles de l'entreprise (clause unique de L1), hors abandon, exclusion, stagiaire effacé et banc d'essai. Présence : le taux mesuré. Satisfaction : la note du questionnaire à chaud, répondue par le stagiaire lui-même. Le verrou du dossier exige une attestation vivante, pas un taux : seules les valeurs non nulles comptent ici.
5. **Seuil de 5 valeurs mesurées**, pour chaque chiffre à part. En dessous : masqué, définitivement, et l'effectif n'est pas écrit.
6. **Bornes** : présence de 5 à 95 %, note de 1,2 à 4,8, appliquées avant l'enregistrement et tenues par la base. Un résultat parfait dirait la réponse de chacun. L'écran écrit « 95 % ou plus », « 4,8 ou plus » : seule une moyenne qui atteint vraiment la borne y est posée (94,6 donne 94).
7. **Périmètre refusé** : une fiche qui n'est pas une entreprise est ignorée. Une fiche entreprise dont le périmètre ne se lit pas, ou pas en entier (fiche absorbée au journal incohérent), fait attendre **toute** la session, et la tâche le compte dans sa trace, sans créer d'alerte.
8. **Séances d'essai** : jamais publiées, car l'espace ne les montre à personne. En état « essai », seules les sessions dont toutes les entreprises sont des fiches de test sont publiées.
9. **Lecture** : seulement si la session est encore visible du lecteur, et si la publication date d'après le passage en entreprise de sa fiche. Deux lignes pour une session (fusion de fiches) : aucun chiffre, jamais d'addition. Table absente : aucun chiffre ; toute autre panne remonte. Le rôle Facturation ne l'interroge même pas.

**Risques assumés**

- Quatre collègues qui s'entendent peuvent encadrer la note du cinquième. Une moyenne de 4,8 sur 5 réponses implique que chacun a mis au moins 4. C'est la limite d'un seuil de 5 (ADR 0044) ; l'arrondi et les bornes la réduisent.
- En intra, Responsable et Formation-RH voient déjà les heures de chacun sur les certificats : la présence moyenne ne leur apprend rien. Pour le Lecteur, elle reste une moyenne.
- Une valeur fausse publiée ne se corrige pas. Une réponse tardive, un dossier rouvert, un effacement ou un employeur corrigé ensuite ne changent rien : la différence dirait la valeur d'une personne. Une fusion défaite ensuite non plus : la ligne garde les personnes des deux fiches, de même SIREN. Seul recours : masquer, par une PR.
- **Condition de L11** : la fiche publique d'une formation et la synthèse annuelle publient aussi une moyenne. Si l'entreprise a tenu la seule session de la formation, 5 réponses publiques et 6 réponses restituées donneraient, par différence, la note de la sixième. La règle est écrite et testée : voir « Moyenne publique ». Elle s'allume avec `RESTITUTION_DEPUIS`.
- La relecture juridique doit couvrir ces agrégats, gardés après l'effacement d'un stagiaire.

## Pièces au nom des stagiaires (Q1) : fermées par défaut

L'employeur ne voit une pièce au nom d'un stagiaire que si ce stagiaire a été informé avant.

1. **Une constante**, `INFORMATION_STAGIAIRES_DEPUIS` (`src/server/qualiopi/espace-client/information-stagiaires.ts`), au 4 janvier 2027, après la mise en ligne des textes d'information complétés. `null` ferme tout. Elle se pose au jour de mise en ligne des textes d'information, jamais avant. La garde de `RESTITUTION_DEPUIS` vaut pour elle : même ligne « Stagiaires informés le », ci-dessus.
2. **Une règle**, `sessionsAuxNomsOuverts` (`perimetre-espace-client.ts`), portée par les clauses communes à la liste et au téléchargement. `null` : aucune session. Une date : les sessions qui commencent ce jour-là ou après, au jour de Paris. Une session plus ancienne ne montre jamais ces pièces.
3. **Inventaire.** Tout type absent de ce tableau est tenu pour nominatif, et reste hors de la liste blanche.

| Pièce                                                    | Nominative | Sans information des stagiaires         |
| -------------------------------------------------------- | ---------- | --------------------------------------- |
| Convention, convention tripartite                        | oui        | absente, 404                            |
| Certificat de réalisation                                | oui        | absent, 404                             |
| Fichier d'une facture de session ou de place, et avoir   | oui        | la ligne reste, sans fichier            |
| Facture et avoir sans session ni place                   | non        | servis                                  |
| Devis                                                    | non        | servi                                   |
| Programme                                                | non        | servi                                   |
| Compte rendu de projet (déclaré envoyé au client)        | non        | servi                                   |
| Attestations, émargement, convocation, évaluations, etc. | oui        | jamais servis, même stagiaires informés |

4. **À l'écran.** Une session fermée ne donne ni effectif, ni chiffre. « Aucun document à signer » ne s'écrit pas : une convention peut attendre hors de l'espace. Une phrase dit que ces documents sont remis par l'interlocuteur habituel.
5. **Limite.** Devis, lignes de facture libre et compte rendu contiennent du texte écrit par l'équipe : le code ne peut pas y voir un nom. Ne pas y nommer de stagiaire.

## Moyenne publique

Complète l'ADR 0087. Règle : `src/server/qualiopi/indicateurs/moyenne-publique.ts`, pure, seule définition, lue par la fiche d'une formation et par la synthèse annuelle. Lecture en base : `moyenne-publique-service.ts`. Tant que `RESTITUTION_DEPUIS` vaut `null`, aucune requête de plus et aucun chiffre changé.

**Règle.** Une session restituable n'entre dans une moyenne publique qu'**en entier**, et seulement si cette moyenne porte, pour chaque entreprise à qui la session est restituée, sur au moins 5 (`SEUIL_AGREGAT`) réponses **publiées** venues d'autres entreprises.

1. **Session restituable** : commencée depuis `RESTITUTION_DEPUIS`, réalisée, hors essai, avec au moins une entreprise rattachée (client de la session intra, ou employeur d'un inscrit). Les autres sessions gardent les groupes de 5 de l'ADR 0087. Une session récente n'est « autre » que si **tous** ses employeurs sont connus et qu'aucun n'est une entreprise : tant qu'il en manque un (inscrit sans fiche client, sauf en intra dont le client est connu et qui n'a jamais été inter), elle attend. Sinon elle compterait d'abord, sortirait à la saisie de l'employeur, puis reviendrait : 10 réponses, 5, puis 11, et l'écart dirait une note. Conséquence assumée : une session inter de particuliers sans fiche client reste hors moyenne.
2. **En entier** : toutes les réponses notées reçues jusqu'à la publication de la restitution (`publie_le`), ou aucune. Avant la publication, la session attend ; une réponse plus tardive n'est jamais comptée. Sinon, chaque réponse tardive se lirait en comparant deux états de la moyenne. Une session entière n'est pas coupée en groupes de 5 : le nombre affiché n'est donc plus toujours un multiple de 5.
3. **Autres entreprises** : par fiche principale, fusions vivantes comprises, même de SIREN différents. L'employeur est celui de l'inscription ; à défaut, l'entreprise de la session intra, sauf si elle a été inter. Un employeur inconnu ou un particulier ne compte pas.
4. **Deux états successifs** : les sessions entrent par **lots** formés dans l'ordre des publications, formation par formation. Un lot se ferme quand il a au moins 5 réponses et que, pour chacune de ses entreprises, il est exactement ce qui lui est déjà restitué, ou contient 5 réponses d'autres entreprises. L'arrivée d'un lot n'apprend donc la note de personne.
5. **Synthèse annuelle** : les mêmes lots, dont toutes les sessions sont dans l'année ; les 5 autres réponses se comptent dans l'année.

**Cas limites.** 4 autres réponses : exclue ; 5 : incluse ; 5 dont 3 d'une fiche fusionnée avec l'entreprise : exclue. Plus rien à publier : aucune note, jamais 0. Une réponse non restituée (abandon, saisie par l'organisme) reste dans la session entière : le lot attend alors 5 réponses d'autres entreprises. Une session jamais publiée (dossier non clos, périmètre refusé) n'entre jamais. Une chaîne de fusions illisible retient sa session et les suivantes de la formation. Une fiche lectrice supprimée, ou passée en « particulier », ne bloque rien : elle a pu lire, elle reste donc une lectrice, avec les mêmes exigences que les autres (lot déjà connu d'elle, ou 5 réponses d'autres entreprises). Ses propres réponses ne comptent alors plus comme « autres » pour personne. Une fiche passée par une fusion, même défaite, ne se supprime pas (clé `Restrict`) : la lectrice d'après fusion ne se perd pas. Table absente : les sessions restituables attendent. Toute autre panne : aucune note sur la fiche, erreur sur la synthèse, jamais une moyenne sans la règle.

**Ce qui n'est pas couvert.**

- L'assiduité, la complétion et la réussite publiques, que l'ADR 0087 laisse aussi de côté, ainsi que les avis publiés avec l'accord de leur auteur. La présence est pourtant restituée elle aussi : à trancher avant L11.
- Ce qui change **après** la publication : note supprimée, employeur corrigé, fusion faite ou défaite, type de fiche changé. Les lots se recalculent, et l'écart peut porter sur moins de 5 réponses : voir « Condition avant ouverture ».
- L'allumage. Une date déjà passée retirerait d'un coup des réponses publiées : poser `RESTITUTION_DEPUIS` **dans le futur**.
- Deux fiches d'une même entreprise jamais fusionnées comptent pour deux entreprises, même à SIREN égal.
- L'entente entre entreprises : deux clientes qui comparent leurs restitutions isolent le reste.
- Le texte public de la méthode dit « groupes complets de 5 réponses » : à compléter en L11.

## Condition avant ouverture

`RESTITUTION_DEPUIS` ne doit **pas** être renseigné tant que ces deux points ne sont pas réglés.

1. **Figer les rattachements et la composition des lots à la publication.** Ils sont aujourd'hui recalculés à chaque lecture. Un employeur corrigé, une fusion ou une défusion de fiches, ou un changement de type après la publication peut refermer un lot autrement et isoler une note. Exemple : la session 1, inter, a 5 réponses d'une entreprise E, 4 d'une entreprise F et 1 sans employeur ; elle attend, car E n'y trouve que 4 réponses d'autres entreprises. La session 2, intra, a 1 réponse d'une autre entreprise : elle ferme le lot, et la moyenne porte sur 11 réponses. L'employeur manquant est ensuite saisi (F, par exemple) : la session 1 ferme son lot seule, la session 2 en sort, et la moyenne passe de 11 à 10 réponses. L'écart est la note de la session 2. Ce gel n'est pas écrit.
2. **Trancher la présence et l'assiduité publiques.** Ce mécanisme ne couvre que la satisfaction. L'assiduité publiée se recoupe avec la présence restituée à une entreprise.

## À faire aux lots suivants

Ces points ne peuvent pas être tenus par un module pur. Chacun conditionne le lot qui le rencontre.

- **Catalogue des e-mails.** Fait avec le bouton de la console : l'espace s'ouvre désormais sans nouvelle PR, donc les deux gabarits y portent déjà leur émetteur (`acces/liens.ts`). Leur fiche dit que rien ne part tant que l'espace est éteint.
- **Rôle relu à chaque requête (L4, L7).** `roleEffectif` doit recevoir un membre relu en base à chaque requête : `retireLe` du membre, `statut`, `partiLe` et `clientId` du contact. Jamais une copie gardée en session. Test d'intégration exigé.
- **Pièces nominatives (L7).** `documentsNominatifsVisiblesPar` ne doit recevoir que des inscriptions lues avec `inscriptionsVisiblesPar`. Le module les revérifie, et un test prouve que la clause est la même avec ou sans ce filtre. Une garde statique interdit de l'appeler hors de `clausesPiecesPour`.
- **Périmètre (tous les lots).** `PerimetreClient` ne se construit que par `construirePerimetre`. Une garde statique interdit toute conversion de type vers `PerimetreClient` dans `src`, hors du module. Elle ne voit pas une valeur `any` affectée sans conversion : la relecture reste nécessaire.
- **Vraie base (avant tout allumage).** Les clauses sont éprouvées sur une base simulée en mémoire. Un test d'intégration Postgres doit les rejouer avant de passer l'interrupteur à `essai` ou `ouvert`.
- **Présence (L7, L8).** Tenu par L8 : la présence est figée à la publication, comme la satisfaction.

## Conséquences

- Rien ne change en production avec L0 et L1.
- Une donnée incomplète (inscription inter sans employeur, facture de coaching sans client) est invisible, jamais montrée par défaut. Un rapport en console la signalera (L5).
- L'ouverture reste suspendue à la relecture juridique, à l'information des stagiaires et au pilote.

## Règles d'affichage resserrées (REFONTE-462, 30/12/2026)

Cette section précise les précédentes. Aucune migration.

1. **Pièce de convocation.** Une convocation ou un livret « texte v2 » produit sans la phrase sur l'espace client (avant le 29/12, minuit à Paris) et jamais parti est rectifié avant l'envoi. Une pièce déjà partie n'est ni refaite ni annulée.
2. **Chaque inscrit informé.** Un certificat ne s'affiche que si ce stagiaire a reçu sa convocation de la session, produite avec la phrase et jointe à un e-mail (`envoye_at`). Une convention ou une facture de session, seulement si TOUS les inscrits l'ont reçue, quel que soit leur statut. Une facture de place, si son stagiaire l'a reçue. Conséquence : sans la convocation v2 allumée, aucune de ces pièces ne s'affiche.
3. **Personnes non nommées.** Une convention ou une facture de session ne s'affiche pas si un inscrit est effacé, financé par son CPF (inscription, puis session) ou facturé à lui-même. Une facture de place ne s'affiche pas si son stagiaire est effacé. La pièce reste au dossier.
4. **Rôle Lecteur.** Il ne voit plus les documents de projet. Déclarer un compte rendu « envoyé au client » demande de cocher « Aucun salarié n'est nommé ni jugé dans ce document ».
5. **Invitation par un Responsable.** Une adresse qui ne finit pas comme celles de la fiche est signalée après l'envoi, sans refus.

## Corrections des règles d'affichage (REFONTE-472, 30/12/2026)

Aucune migration.

1. **Session reportée ou sans inscrit.** Ses conventions et factures de session ne sont pas servies.
2. **Envoi arrivé.** Un stagiaire est informé si sa convocation est partie ET si le journal des e-mails porte un envoi « envoyé » sans rebond, postérieur à la pièce. Une convocation approuvée en corbeille est tracée comme l'envoi automatique.
3. **Pièces remises autrement.** La phrase s'affiche aussi quand une facture, un avoir ou un certificat de l'entreprise n'est pas servi (dont les sessions inter), et ne nomme que les pièces du rôle.
4. **Rectification.** Elle vise l'original, jamais une copie. Les copies de la même pièce tirées avant la nouvelle reçoivent le même numéro de remplacement (REFONTE-479) : ni l'original ni ses copies ne sont plus servis. Une copie tirée après la rectification reste servie. Sans filtre d'identité (factures, avoirs, devis), seul l'original est marqué.
5. **Autre domaine.** Seules comptent les adresses de source sûre et celles des membres actifs déjà entrés ; le renvoi d'une invitation redit l'avertissement.
