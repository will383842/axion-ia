# L2 — Le composeur de réponse n'a plus de markdown

## Ce qui change pour Will

- Quand vous répondez à une personne depuis la fiche d'un message, vous écrivez comme dans un
  traitement de texte : boutons **Gras**, **Italique**, **Lien**, **Liste à puces** et **Annuler**.
  Plus aucune syntaxe à connaître, plus aucun mot « markdown » à l'écran.
- L'aperçu à droite est **l'e-mail réel** tel que la personne le recevra : il est fabriqué par le
  serveur avec la même fonction que l'envoi. Les liens personnels sont masqués dans l'aperçu.
- **Brouillon** : ce que vous écrivez est gardé dans votre navigateur pendant 7 jours. Si vous
  fermez la fenêtre par erreur, le bandeau « Brouillon du … repris » le remet en place. Il est
  effacé quand l'envoi est accepté, quand vous fermez en confirmant, et à la déconnexion.
- **Trois modèles** : « Message vide », « Suivi audit », « Suivi intervention ». Si du texte est
  déjà écrit, on vous demande avant de le remplacer.
- **États honnêtes** : après l'envoi, le composeur écrit « Partie : acceptée par notre service
  d'envoi » (jamais « Reçue »). Sur un envoi incertain, le bouton « Réessayer » disparaît et un
  message demande de vérifier d'abord dans ZeptoMail, pour ne pas envoyer deux fois.

## Ce qui ne change pas

- Le worker d'e-mails n'est pas touché : le HTML est figé en base à l'envoi, comme avant.
- Les réponses aux candidatures (`candidature-reponse`) gardent l'ancien composeur.
- Pas de migration, pas de changement de schéma, aucun nouveau gabarit, aucune nouvelle forme de
  tâche de file. Aucune route publique touchée.
- L'ancien champ `bodyMarkdown` reste accepté par l'action serveur (réponses déjà enregistrées,
  appelants existants).

## Comment le vérifier

1. Console → Contacts → ouvrir un message → « Répondre ».
2. Cliquer **Gras**, taper, poser un **Lien** (https://…), faire une **Liste à puces** : l'aperçu
   suit. Taper `**texte**` : cela reste du texte, rien ne passe en gras.
3. Fermer la fenêtre en confirmant, rouvrir : vide. Écrire, recharger la page, rouvrir :
   « Brouillon du … repris ».
4. Envoyer : message « Partie : … acceptée par notre service d'envoi ».

## Sécurité et robustesse (relecture Opus demandée)

- `src/lib/email/corps-reponse.ts` : schéma Zod **strict** du document (paragraphes, gras,
  italique, lien, liste à puces à un seul niveau). Nœud ou marque inconnus, clé en trop, lien
  `javascript:` ou relatif, imbrication de listes, document trop gros : **refusés**, pas nettoyés.
  Les liens passent par `hrefEstSur`. Le texte est échappé par React à l'envoi.
- L'éditeur coupe les raccourcis de saisie : taper `**` reste littéral.
- `apercuReponseAction` exige la même session que l'envoi ; son HTML passe par
  `masquerSecretsEmail` puis `rendreLiensOuvrables` (le lien d'opposition d'un candidat apporteur
  n'atteint jamais le navigateur).
- Le brouillon reste dans le navigateur : rien n'est envoyé au serveur avant « Envoyer ».

## Poids (cliquet admin 470 KB)

Tiptap était déjà une dépendance (éditeur d'articles). L'éditeur est chargé à l'ouverture de la
fenêtre par `next/dynamic` : il n'entre pas dans le premier chargement. Aucune route publique
n'est touchée, donc pas de mesure du First Load JS public. `pnpm bundle:check` demande un
`next build` complet : **non joué dans ce lot** (voir « Non vérifié »).

## Tests

- Neufs : `corps-reponse.spec.ts` (nœud inconnu, `javascript:`, trop gros, `**` littéral),
  `apercu-egale-envoi.spec.ts`, `EditeurReponse.spec.tsx`.
- Réécrits (ils figeaient le markdown) : `ReplyComposer.test.tsx` (aucun « markdown » dans le DOM,
  boutons nommés, brouillon repris, effacé seulement après `ok: true`, « Partie », pas de
  « Réessayer » sur envoi incertain) et `ReplyComposer.fenetre-et-brouillon.spec.tsx` (la garde
  « fermer confirmé vide le brouillon » est conservée).
- `pnpm typecheck` et `eslint` sur les fichiers touchés : verts.

## Risques

- Les modèles ne sont plus du texte avec `...` : « Suivi intervention » place trois puces vides
  à remplir ; envoyer des puces vides les ferait partir vides (à relire avant d'envoyer).
- Le brouillon dépend du stockage du navigateur : en navigation privée, il est simplement absent.
- Les liens dans l'e-mail gardent la couleur du châssis actuel (`C.blue`) : c'est le lot L3a.

## Non vérifié

- `pnpm bundle:check` (build complet) : à lancer par `pnpm pre-pr` avant « prête ».
- Rendu de l'éditeur dans un vrai navigateur (jsdom seulement).
- `pnpm-lock.yaml` : inchangé, aucune installation lancée.
