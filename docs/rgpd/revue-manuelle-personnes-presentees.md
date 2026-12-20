# Revue manuelle annuelle : personnes présentées par un apporteur

Procédure **manuelle**, à faire **avant d'activer le contrat 2.11** (interrupteur `APPORTEURS_CONTRAT_2_11`, aujourd'hui éteint), puis **une fois par an**. Elle met en œuvre l'article 7.2 de la 2.11 : trois ans à compter de la réception des coordonnées ou du dernier contact venu de la personne, puis mise à l'écart.

⛔ **Aucune suppression, aucun automatisme.** Cette revue ne supprime rien, ne lance aucune purge et ne programme aucune tâche. La mise à l'écart retire les données des outils de prospection ; elle ne les efface pas. L'effacement reste la procédure existante, déclenchée par une demande de la personne (`eraseReseauApporteurForEmail`).

## Qui

La direction d'Axion-IA.com, ou la personne qu'elle désigne par écrit. Une seule personne tient la revue, pour qu'il n'y ait ni doublon ni oubli. La date et le nom de la personne sont notés dans le registre des traitements.

## Quand

- **Avant l'activation de la 2.11** : une première revue à blanc, pour savoir combien de fiches sont déjà au-delà de trois ans.
- Ensuite **une fois par an**, à date fixe (proposée : janvier).

## Quoi regarder

Dans la console, pour les présentations d'entreprises faites par les apporteurs :

1. les fiches dont la **réception** date de plus de trois ans ;
2. parmi elles, celles qui n'ont reçu **aucun contact venu de la personne** depuis moins de trois ans (une réponse, un rendez-vous, une demande : tout contact venu d'elle repart de zéro) ;
3. les demandes de mise à l'écart faites **plus tôt** par la personne elle-même (à traiter à part, sans attendre la revue) ;
4. les fiches liées à une commission non encore soldée ou contestée.

## Quoi mettre à l'écart des outils de prospection

Pour chaque fiche au-delà du délai (point 2) :

- la **retirer de toute liste d'envoi** et de tout outil de prospection (messages aux personnes déclarées, relances, campagnes) ;
- la **marquer « mise à l'écart »** avec la date de la revue, sans modifier ni supprimer son contenu ;
- vérifier qu'aucune file d'envoi n'a encore un message en attente pour elle.

## Quoi garder pour la preuve des commissions

Une fiche mise à l'écart reste conservée **le temps nécessaire à la preuve des commissions dues à l'apporteur** (article 12 de la 2.11), **dans la limite de cinq ans après la fin du contrat**. Garder, sans les utiliser pour prospecter : la date de déclaration, la date de réservation du rendez-vous, l'identité de l'apporteur et le lien avec la commission. Une fiche liée à une commission (point 4) reste accessible pour la preuve, quelle que soit son ancienneté, jusqu'à ce délai.

## Trace de la revue

Après chaque revue, noter : la date, le nombre de fiches examinées, le nombre mises à l'écart, le nombre gardées pour la preuve. Aucun nom ni coordonnée dans cette trace.

## À lire avec

- `docs/rgpd/apporteurs-durees-conservation.md` : durées des pièces d'apporteurs et des personnes présentées.
- Le texte 2.11 doit être **relu par la direction** avant toute signature ; la notice publique de la rubrique « personnes présentées par un apporteur » doit annoncer « trois ans à compter de » avant l'activation (garde dans le code, `contrat2_11Actif`).
