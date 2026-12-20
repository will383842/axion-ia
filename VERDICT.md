# Verdict : relecture de la PR #4233, angle exactitude

Tête relue : `39ec1b880c43baaf23c05a16421544e6ecc79d4f` (branche `claude/coordonnees-espace-seulement`, comparée à `origin/main`).

## Verdict : BON AVEC RÉSERVES

Ce qui est demandé est tenu : aucune coordonnée dans les e-mails, retrait à la reprise, relances aux entreprises toujours éteintes. Deux réserves portent sur des points que le texte de la PR laisse croire acquis.

## Ce qui est exact

- **E-mails aux apporteurs** : `apporteur-demande-via-page` ne rend plus ni nom du contact, ni téléphone, ni e-mail, ni message, ni ville, ni SIRET. `informer.ts` n'envoie plus que le nom de l'entreprise dans la charge. Une ancienne charge encore en file qui porterait ces champs ne les affiche pas (le gabarit ne les lit plus). Les autres gabarits destinés aux apporteurs (garde, rendez-vous, déclaration reçue, réservation) ne portent aucune coordonnée du client. Les deux e-mails qui en portent (`alerte-demande-client`, `recap-demandes-clients`) sont internes à Axion-IA.com.
- **Espace, retrait à la reprise** : `coordonneesMasquees` masque dès que `repriseAt` est posé, tous régimes. Les trois lecteurs passent `repriseAt` : l'espace (`lecture.ts:415`), la vue d'appel (`construire-appel.ts:189`) et l'accès collaborateur (`acces-collaborateur.ts:120`). Les deux vues de l'espace (`VueDemandes` et `VueDemandesV10`) sont donc servies sans coordonnées après reprise. Aucune donnée n'est effacée en base.
- **Relances** : `relances.ts:141` garde toujours l'interrupteur `equipe.relances_entreprise`. Les nouveaux arrêts (`attribuee`, `autre_apporteur`) et le contrôle de jour ouvré ne font qu'arrêter ou différer.
- **Tests lancés** (9 fichiers, tous ceux que la PR touche ou ajoute, plus `motifs-alignes`) : **333 réussis sur 333**. Les types, le lint et `tests/unit/ci` n'ont pas été rejoués dans cette relecture.

## Constats

### 1. Réserve : le masque « demande terminée » n'est appliqué par aucun appelant

- `src/lib/equipe/masque-coordonnees.ts:24` et `:34` ajoutent `terminee` et le commentaire d'en-tête annonce un masque « tous régimes » à la fin de la demande, pour l'espace comme pour l'export. Aucun appelant ne passe `terminee` (`lecture.ts:415`, `construire-appel.ts:189`, `acces-collaborateur.ts:120`). Seule la reprise masque réellement.
- Seule `VueDemandes.tsx` (ancienne vue) cache les coordonnées d'une demande terminée, au rendu. `VueDemandesV10.tsx:158-182`, la vue active quand `espaceV10Pour` est vrai, n'a pas été touchée : pour une demande terminée sans reprise (issue close, relances finies, visio, retenu), les coordonnées restent affichées. L'export et l'accès collaborateur les livrent aussi.
- Scénario : demande close en console sans `repriseAt` ; l'apporteur en vue V10 voit encore téléphone et e-mail.
- Correctif : passer `terminee: etatRappel(...).phase === "termine"` aux trois appelants (ou le calculer dans la lecture), ou retirer `terminee` et le commentaire si la décision ne vise que la reprise. Ajouter un test de lecture sur la V10.

### 2. Réserve : l'annonce partie après une reprise promet des coordonnées qui ne sont plus dans l'espace

- `relecture-au-depart.ts` (`lecteurReprise({ annonce: true })`) laisse volontairement partir l'annonce sans régime après une reprise. Elle dit « Ses coordonnées sont dans votre espace » (`apporteur-demande-via-page.tsx`, `c.avec.espace`) et propose « Déclarer cette entreprise », alors que l'espace affiche « Axion-IA.com s'occupe de cette demande » sans coordonnées.
- Scénario : demande reprise pendant que l'e-mail est garé ou réessayé ; l'apporteur lit une phrase fausse.
- Correctif : retenir aussi l'annonce sans régime après reprise, ou ne rendre la phrase `espace` que si la charge indique que la demande n'est pas reprise.

### 3. Nit : commentaire périmé

- `src/lib/email/gabarits-copie-sans-coordonnees.ts:1-8` dit que le gabarit transmet les coordonnées d'une autre personne. Ce n'est plus vrai ; l'ensemble reste utile comme garde, mais le commentaire est à mettre à jour.

### 4. Nit : variante d'aperçu

- `payloads-exemple.ts` garde le nom de variante `avec-coordonnees` alors que la charge n'en porte plus.
