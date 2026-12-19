À CORRIGER

# Relecture PR 4111 — attribution forcée, confirmation même entreprise

**Tête relue :** `6e4d6e46d222d38f91a08f235617d0309bd2a9ca` (branche `claude/attribution-forcee-confirmations`).
**Base réelle :** `claude/coherence-demandes` (`7780868e7a`), pas `main` (PR empilée sur #4088). Delta propre : `affectation-forcee.ts`, `actions-affectation-forcee.ts`, `AffecterDeForce.tsx` et leurs trois fichiers de tests.

## Contrôles joués

- `tsc --noEmit` : vert (lancé pendant que les mutations modifiaient des fichiers ; les mutations sont toutes revenues à l'état de la tête avant la fin, le dépôt de relecture est propre). `vitest related` : 11 fichiers, 265 tests verts.
- Interrupteur `equipe.affectation_forcee` : toujours lu en premier, éteint = « Cette fonction n'est pas disponible. », rien d'écrit. Non allumé par la PR.

## Ce qui est correct

- Motif d'au moins 15 caractères contrôlé côté serveur sur le texte nettoyé (`affectation-forcee.ts`, début de `affecterDeForce`) ; le compteur « 12 / 15 » n'est que de confort.
- Droit : `peutEngager(role, "affecter_de_force")` refuse tout sauf le super administrateur, message clair.
- Refus « déjà suivie par un autre » (l. 347) placé AVANT la confirmation, jamais confirmable ; deux SIREN vides jamais égaux.
- Double envoi pour la même demande : « C'est déjà fait. » en succès (l. 301) ; bouton désactivé pendant l'envoi. Collaborateur relu sous les verrous triés (l. 281).

## Mutations (5)

Confirmation ignorée, motif sans minimum, double envoi, refus « autre occupant », contrôle du rôle : les 5 rougissent.

## Constats

1. **À CORRIGER — `affectation-forcee.ts:420-425` (+ `passage-quotidien.ts:1595-1619`) : rien n'empêche la commission automatique quand l'entreprise de l'apporteur commande.** La confirmation « même entreprise » fait créer une présentation `confirmee` protégée pour l'apporteur sur son propre SIREN (l. 430-445). Le passage quotidien crée ensuite la commission (`calc.statut === "calculee"`, l. 1619) sans aucun contrôle du SIREN de l'apporteur : aucune trace de `meme-siren` dans ce fichier. Le commentaire « point d'extension » (l. 477) renvoie à un autre lot, mais la PR ouvre dès maintenant le chemin qui rend la commission possible. Correctif : soit refuser la commission au calcul quand le SIREN de la commande est celui de la fiche de l'apporteur (`passage-quotidien.ts`, avant l. 1619, en s'appuyant sur `recouperApporteur`), soit marquer la présentation créée ici comme « sans commission » et le tester ; ajouter un test « l'entreprise de l'apporteur commande : aucune commission créée ». À livrer avec cette PR ou avant d'allumer l'interrupteur.
2. **Test manquant sur la sécurité du point 1** : aucun test ne couvre « confirmé puis commande ». Même fichier : `__tests__/affectation-forcee.spec.ts`.
3. `AffecterDeForce.tsx:54` : l'état `confirme` n'est jamais remis à faux. Si la case a été cochée puis qu'un autre refus la fait disparaître, elle réapparaît déjà cochée au refus suivant, et reste cochée si l'on change de collaborateur ou de SIRET. Correctif : remettre `confirme` à `false` à chaque changement du collaborateur ou du SIRET, et à chaque nouvel état d'erreur.
4. Textes (nits) : `affectation-forcee.ts` mélange « apporteur » et « collaborateur » dans les messages visibles ; `MESSAGE_PREMIER_RANG_EN_ATTENTE` (déjà présent avant cette PR) cite « art. 3.5 » : mot juridique pour une console, hors delta.
5. Sans double envoi lié à une demande (pas de `demandeId`), le second clic rend l'erreur « Ce collaborateur suit déjà cette entreprise. » : message clair, acceptable.
