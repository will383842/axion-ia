BON

Relecture finale de la PR #4583, tête c1f600bf, contre origin/main. Deux commits ajoutés depuis REL-AU14 : e5a7c1d0 et c1f600bf.

## Bloquants : aucun

Les deux bloquants de REL-AU14 sont réglés, prouvé par une sonde locale non commitée :

1. `MonCompteBancaire.tsx:119` : après une coupure puis un refus, l'IBAN et le RIB restent. Le troisième envoi, réussi, porte le même IBAN, vide le formulaire et efface l'erreur.
2. `InvitationsQuestionnaire.tsx:79` : la saisie reste après une coupure ou un refus, et n'est vidée qu'après une réussite.

## Non bloquants

Même phrase affichée deux fois dans deux enchaînements rares (sondé). Rien n'est perdu ni faux :

- `NouvellePresentationForm.tsx:35` : enregistrement coupé, puis « Vérifier » coupé. Le sens inverse, lui, est corrigé.
- `EtendreALEntreprise.tsx:32` : extension coupée, « Annuler », puis nouvel aperçu coupé.

## Vérifié, bon

- **Consentement v4** : la case affiche `FORMULAIRE.consent`, et la version v4 est écrite aux deux endroits (fiche et registre de preuve). Aucun code ne compare ni ne filtre sur la v3 : les anciens accords gardent leur version, et la référence du formulaire ne change pas.
- **`EtendreALEntreprise.tsx`** : une coupure est dite, la liste des exclusions reste, et un second essai réussi n'affiche plus d'erreur.
- **Effacement des erreurs** : bon dans `NouvellePresentationForm`, `ChangerRegimeTva` et `CollaborateurForm` (« proposer »).
- **Vraies réussites** : aucune action enveloppée ne redirige, donc aucune réussite reçue n'est dite en échec. Si la réponse se perd après l'écriture, le message d'erreur du serveur dit « peut-être pas abouti » et demande de recharger pour vérifier ; le message hors ligne dit que rien n'a été confirmé.
- **Les tests gardent vraiment** : six composants remis à l'état de ffb737e4, 9 tests rouges.
- **Contrôles** : Vitest ciblé, 1 256 fichiers verts, aucun raté (deux moitiés lancées ensemble, `maxForks=2` chacune). `tsc`, ESLint et Prettier verts. Fusion avec main sans conflit, aucun fichier en commun.

## Non joué

- Build, poids des pages, E2E, intégration, essai dans un vrai navigateur.
- Tests et types sur le résultat de la fusion avec main : joués sur la branche seule.
- CI : la PR est en brouillon et les contrôles de c1f600bf sont annulés ou sautés. Elle reste à passer en entier avant la fusion.
