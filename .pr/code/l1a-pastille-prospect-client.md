# L1a — Pastille Prospect / Client, fin de « Convertir en client »

## Ce qui change pour Will

- Sur la fiche d'un message, le bouton **« Convertir en client » disparaît**. À sa place, une pastille dit où en est la personne : **Prospect**, **Devis envoyé**, **Client**, **Ancien client** ou **Perdu**. Sous la pastille : « Devient client automatiquement quand un devis est accepté (accepté dans la console, ou signé par les deux parties). »
- La fiche liée au message est lue d'abord ; à défaut, on cherche par l'adresse. Si **plusieurs fiches** portent la même adresse, la fiche affiche « à trancher » et ne propose **aucun devis**.
- Le lien **« Voir la personne »** est maintenant toujours visible (avant : seulement s'il y avait d'autres traces).
- Dans la Boîte de réception (`/contacts`), la colonne « Client » devient **« Fiche »** et montre la pastille au-dessus du numéro.
- Un prospect n'est jamais libellé « Client ».
- Commentaires périmés corrigés (`submission-to-client.ts`, `devis-signe-fait-client.ts`, deux pages admin). `partners-sync/producteurs/devis.ts` relu : rien de périmé, laissé tel quel.

## Ce qui ne change pas

Aucun schéma Prisma, aucune migration, aucun écrivain de `Client.statut` touché (lecture seule). Aucune route publique touchée : pas de mesure de First Load JS (pages de la console seulement). Ni worker, ni e-mails.

## Comment le vérifier

1. Ouvrir la fiche d'un message de type audit/devis/formation : pastille « Prospect » + phrase, pas de bouton « Convertir en client », « Voir la personne » présent.
2. Ouvrir la fiche d'un message dont l'adresse est partagée par deux fiches : « à trancher », pas de bouton devis.
3. Ouvrir la Boîte de réception : colonne « Fiche » avec pastille.
4. `pnpm vitest run src/features/dossier-client src/server/qualiopi/crm "src/app/[locale]/(admin)/[adminPrefix]/submissions"` : 215 fichiers / 1424 tests verts sur les dossiers touchés. `tsc --noEmit` et ESLint propres.

## Tests

- Neufs : `etat-commercial.spec.ts`, `plus-de-bouton-convertir-en-client.spec.ts` (cliquet : le libellé n'existe plus hors tests), cas `statut` / `findClientById` / `fichesDeLAdresse` dans `entrees.spec.ts`.
- Réécrit : `la-fiche-apporteur-ne-propose-rien-de-client.spec.tsx` (absence du libellé, apporteur intact, lien prioritaire sur l'adresse, plusieurs fiches = aucun devis).

## Risques

- Faible. Deux petites lectures de plus sur la fiche d'un message (par identifiant, puis par adresse si pas de lien), toutes deux tolérantes aux pannes (rendent « aucune fiche »).
- `ClientExistant` gagne un champ `statut` : les appelants existants (`clientsParEmail`, `findClientByEmail`) le reçoivent sans changement de comportement.
- Le dossier du lot L1b (« Créer la fiche prospect », qui écrira `ficheClientId`) n'est pas commencé : tant qu'il n'est pas livré, un message sans fiche affiche « Pas encore de fiche pour cette personne ».
- `pnpm install` non relancé ; `pnpm-lock.yaml` inchangé.
