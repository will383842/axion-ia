# L3b — Réponse écrite à la main : lettre personnelle, et accusé de réception

## Ce que ça change

- `submission-reply.tsx` (réponse de la console à un CLIENT) devient une lettre personnelle : plus de bandeau d'avis, plus de réseaux sociaux, un seul lien d'action (le bouton vers `/fr/appel`, sans paramètre de suivi), signature de la charte « Axion-IA.com, start-up française » à la place de « cabinet IA opérationnel ».
- Pour obtenir « un seul lien hors pied légal », le gabarit passe en famille « C » du châssis (logo non cliquable, ni réseaux, ni bandeau, ni partage). L'habillage apporteur (`apporteur: true`) reste en famille « B », rien ne bouge pour lui.
- `contact-confirmed.tsx` : une phrase de plus, « Si vous ne voyez pas notre réponse, vérifiez vos indésirables. » (et sa version anglaise). Le lien `?depuis=` de cet accusé est gardé : il sert à mesurer d'où vient la demande (test `chaque-porte-dit-d-ou-l-on-vient`).
- Aucune adresse ni message de personne dans le dépôt. Pas de migration, pas d'interrupteur.

## Contrat app/worker

Aucun nouveau gabarit : `submission-reply` et `contact-confirmed` sont déjà dans le registre `src/lib/email/templates/index.tsx`, que le worker connaît. Aucune charge nouvelle, aucun champ nouveau. Seuls les NOUVEAUX envois changent (le HTML des anciens est figé en base). Pendant la fenêtre où le worker atterrit avant l'app, un envoi rendu par l'ancien conteneur garde l'ancien aspect : sans conséquence.

## Tests

- Nouveau : `__tests__/submission-reply-lettre-personnelle.spec.tsx` (un seul `<a href>` hors pied légal, sans `utm_` ni `depuis=`, ni bandeau ni réseaux, signature de la charte, version texte lisible, apporteur inchangé).
- Mis à jour : instantané texte de `contact-confirmed-equipe` (la phrase ajoutée, écrite à la main), `famille-apporteur-habillage-commun` (signature client), `les-avis-reviennent-avec-le-bouton-et-3-avis` (la ligne d'avis du pied est maintenant vérifiée sur `qualiopi-suivi-j30`, qui garde le bandeau).
- Je n'ai PAS lancé les tests (pas d'installation sur ce PC) : la CI jugera.

## Risque

Faible : texte et habillage, aucune donnée. Les cliquets du châssis ne sont pas touchés (aucun mot de salutation, de signature en dur, de délai ni de « répondez » ajouté au corps).

## Retour arrière

Revert de la PR. Aucun état à défaire.

## Hors périmètre

Couleurs des e-mails (L3a), composeur de l'éditeur (L2), `candidature-reponse` (garde son habillage).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
