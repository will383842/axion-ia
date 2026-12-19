3cbbdc55a8a559d5eea582422ebf2865ee275734 BON AVEC RÉSERVES
# relecture #4103, delta e3641cca..3cbbdc55

Un seul commit : 3cbbdc55a8. Contrôle par lecture du diff ; tests non joués (pas de dépendances installées dans cette routine).

## Points « À CORRIGER » du verdict précédent

1. A3 coordonnées : LEVÉ. relecture-au-depart.ts:807-815 relit maintenant l'apporteur (`d.apporteurId !== job.entityId`), la prise (`appelPrisAt === null`) et la reprise (`repriseAt !== null`) avant le délai. Test : autre apporteur, non prise, reprise, puis cas normal qui part.
2. A7 réservée : LEVÉ. relecture-au-depart.ts:836-841 contrôle l'apporteur en premier. Test « réservation gardée par un autre apporteur → retenu ».
3. C2 client : LEVÉ. relecture-au-depart.ts:875-882 lit l'interrupteur `equipe.garde_demandes` ; éteint ou absent → retenu ; lecture en panne → lève (testé).

## Textes en français simple

- « pénalité » → « reproche » ; « déclaration » → « l'appel que vous avez noté » ; « Décision / Motif / contester » → « Notre réponse / Pourquoi / Vous n'êtes pas d'accord ? ». Net progrès, tests et exemple d'aperçu à jour.
- Reste : demande-appel.tsx:112 « quand vous déclarez lui avoir parlé » ; demande-appel.tsx:160 « par retour de courrier électronique » est lourd (« en répondant à cet e-mail » suffirait, comme ailleurs).
- Le mot « reproche » dit mal l'idée : « ce n'est pas une sanction » serait plus clair (choix de Will).

## Non traités (faibles, déjà notés)

- Écart 4 : « d'ici jeudi 17 décembre 12 h » se lit mal ; rien changé (gabarit C1, promesse venant de l'émetteur).
- Écart 6 : `besoin` libre du client : seulement un commentaire d'avertissement (demande-appel.tsx:225-227), aucun filtre ; à tenir dans la PR de l'émetteur.

## Réserve nouvelle

A3 : `appelPrisAt` sert d'état « pris » ; l'état `appelEtat` n'est pas relu. Une demande prise puis passée à un autre état gardé par la même personne part quand même : sans conséquence tant que le texte reste vrai.
