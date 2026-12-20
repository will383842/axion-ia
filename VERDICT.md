# Verdict — relecture de la PR #4233 (angle global)

- Tête relue : `39ec1b880c43baaf23c05a16421544e6ecc79d4f` (branche `claude/coordonnees-espace-seulement`)
- **Verdict : BON AVEC RÉSERVES**

Le cœur de la décision est tenu : plus aucune coordonnée (téléphone, e-mail, nom du contact, message, ville, SIRET)
dans l'e-mail « demande reçue par votre page » ; le nom de l'entreprise y reste ; le masque unique
(`coordonneesMasquees`) cache tout dès que `repriseAt` est posé, quel que soit le régime, dans l'espace ET dans
l'export ; l'annonce sous offre et le rappel de garde sont relus au départ et retenus après reprise ; les relances aux
entreprises restent derrière `equipe.relances_entreprise` (éteint : sortie avant toute lecture de la base). Rien
n'est effacé en base. Trois réserves, dont deux visibles par l'apporteur.

## Constats

### 1. Moyen — après la reprise, l'espace n'affiche plus le nom de l'entreprise (« Une entreprise »)

- `src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts:415-427` : `masque` vaut désormais `true` dès que
  `repriseAt` est posé, et `entreprise: masque || !s ? null : …` efface aussi le nom. `VueDemandes.tsx` (carte) puis
  `VueDemandesV10.tsx` (carte garde et carte simple) retombent sur `entrepriseSansNom` = « Une entreprise ».
- Scénario : demande ancienne (sans régime) reçue avec coordonnées, Axion-IA.com la reprend ; l'apporteur rouvre son
  espace et voit « Une entreprise — Axion-IA.com s'occupe de cette demande. » sans savoir laquelle. Le commentaire de la
  PR (« seulement le nom de l'entreprise ») et le test `demandes-rappel.spec.tsx:305` (« seul le nom reste ») disent
  l'inverse : le test injecte `entreprise` directement dans la vue, il ne passe pas par `lecture.ts`.
- Correctif : calculer le nom avec le masque « hors reprise » (même appel à `coordonneesMasquees` mais `repriseAt: null`,
  `terminee` absent), garder le masque complet pour contact, téléphone, e-mail, ville et message ; ajouter un test qui
  passe par la lecture (ou par `construire-appel`) avec `repriseAt` posé et vérifie que le nom reste.

### 2. Moyen — la vue V10 n'a pas reçu les changements de la vue classique

- `src/app/apporteur/dossier/[id]/[jeton]/_v10/VueDemandesV10.tsx:132-139` : `aucunAppelNote` ne regarde pas
  `repriseAt` ; `:60` rend toujours « Axion-IA.com rappelle ce client. Vous pouvez toujours le joindre… » ; `:158-178`
  rend le bloc de coordonnées sans condition de reprise ni de fin.
- Scénario (dossier pilote V10, ou interrupteur V10 allumé) : demande ancienne reprise → les coordonnées sont bien vides
  (masque en lecture), mais le bouton « J'ai parlé au client » reste et le texte invite encore à joindre le client.
  Demande « terminée » sans reprise → coordonnées toujours affichées en V10, cachées en vue classique.
- Correctif : reprendre dans V10 la même règle que `VueDemandes.tsx:114` (`reprise = repriseAt !== null || phase
termine`) pour le bouton, la phrase (`axionOccupe`) et le bloc de coordonnées ; un test de rendu V10 jumeau de
  `demandes-rappel.spec.tsx:305`.

### 3. Faible — l'option `terminee` du masque n'est passée par aucun appelant

- `src/lib/equipe/masque-coordonnees.ts:25,34` : `terminee` est documentée comme règle du masque unique, mais ni
  `lecture.ts:415`, ni `acces-collaborateur.ts:120`, ni `construire-appel.ts:189` ne la passent. Le masquage d'une
  demande terminée n'existe donc qu'à l'affichage de `VueDemandes.tsx` ; l'export (art. 15) et V10 la montrent encore.
- Correctif : soit passer `terminee` depuis les trois appelants (même définition que `etatRappel` → `termine`), soit
  retirer l'option et corriger le commentaire d'en-tête pour qu'il ne promette pas une règle qui n'est pas appliquée.

### Points vérifiés sans réserve

- E-mails aux apporteurs passés en revue : `apporteur-demande-via-page` (plus aucune coordonnée, charge réduite au nom
  dans `informer.ts`, exemple d'aperçu nettoyé), `demande-appel-*` (`emetteurs-appel.ts` : nom et heure limite
  seulement), `demande-garde` (nom, métier, ville de l'entreprise, aucune donnée du contact), `garde-collaborateur-rappel`
  (nom et limite). Aucune coordonnée du contact dans un e-mail.
- Relecture au départ (`relecture-au-depart.ts`) : clé `demandeId` bien présente dans les deux charges
  (`emails-garde.ts:68`, `informer.ts`), identifiant UUID conforme au schéma ; l'annonce hors offre n'est pas retenue,
  comme voulu.
- Relances : nouveaux motifs `attribuee` / `autre_apporteur` tiennent dans `relances_motif VARCHAR(30)` ; jour non ouvré
  = aucun envoi mais arrêts écrits ; journaux sans donnée personnelle (code d'erreur seul) ; interrupteur éteint = aucun
  effet. Aucun e-mail aux entreprises déclenché par la PR.
- « Voir en tant que » et export : même lecture, donc même masque à la reprise. Espace d'un dossier non signé
  (résilié) : page introuvable (`page.tsx:72`).
- Aucune suppression ajoutée, aucune migration, aucun interrupteur allumé.

## Tests lancés (sur la tête relue)

- Specs modifiées par la PR (9 fichiers) : 333 tests verts.
- Lot ciblé des specs qui importent le masque, la lecture de l'espace, l'export, V10, la relecture au départ,
  `informer`, `relances`, `construire-appel` et le gabarit : 49 fichiers, 1 157 tests verts.
- `tests/unit/ci` en entier + `tests/unit/a11y/structure-document.spec.ts` : 250 fichiers verts (1 ignoré),
  2 282 tests verts, 11 ignorés.
- `vitest related` sur les sources touchées : arrêté à 20 min sans résultat (périmètre trop large), remplacé par le lot
  ciblé ci-dessus.
