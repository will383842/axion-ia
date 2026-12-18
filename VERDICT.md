# Verdict — PR #4036 (tête c9dbfb41), relecture Opus, angle sécurité / données / RGPD

**VERDICT : A CORRIGER**

Périmètre relu : `gh api …/pulls/4036` (diff complet, 12 fichiers) + lecture du code à c9dbfb41 des appelants et des envois liés aux demandes. Lecture seule, aucun test lancé (pas de `node_modules` dans l'environnement de relecture).

## Ce qui est bon

- `lecture.ts:166` : `entreprise` passe sous le même masque que nom, téléphone, e-mail et message (`coordonneesMasquees`, régime de l'offre et issue ≠ acceptée). Le SIRET n'est pas sélectionné (`lecture.ts:101-108`).
- `acces-collaborateur.ts:100-111` : écran « Ma page · demandes de contact » ET export JSON (`export/route.ts:34`, même fonction, `plafond = null`) appliquent le même masque ; `regime` est ajouté au `select` ; SIRET jamais sélectionné. L'export garde `Cache-Control: private, no-store`.
- Affichage : `VueDemandes.tsx:90` retombe sur « Une entreprise », `ma-page/demandes-contact/page.tsx:101` n'affiche rien si `null` : pas de casse de l'espace V10 côté rendu.
- Après acceptation, rien ne change (tests ajoutés, `lecture-masque-coordonnees.spec.ts` et `acces-demandes-contact-regime.spec.ts`). Aucun interrupteur allumé, aucune migration. Le commit de correction ne touche que les 4 fichiers annoncés.
- Côté console admin (`suivi-garde.ts`, `alertes-reprise.ts`) le nom d'entreprise reste visible : normal, c'est Axion-IA.com, pas l'apporteur.

## À corriger

1. **Les e-mails envoyés à l'apporteur AVANT la prise nomment toujours l'entreprise ; le masque de l'espace est donc contredit (et devient cosmétique).**
   - `src/server/equipe/demandes/informer.ts:157-163` : sous le régime de l'offre, la charge de l'e-mail #7 (`apporteur-demande-via-page`) reçoit `entreprise` (et `ville`) avant toute acceptation ; le commentaire `informer.ts:119-121` l'assume encore (« l'e-mail d'offre ne porte que l'entreprise, la ville… »).
   - `src/lib/email/templates/apporteur-demande-via-page.tsx:77` et `:218` : l'intro « sous offre » rend le nom de l'entreprise dans le corps.
   - `src/server/equipe/demandes/garde.ts:392-413` (`lireIdentite`) puis `:462-470` : l'e-mail `garde-collaborateur-rappel` (avant l'heure limite, donc avant acceptation) porte le nom de l'entreprise ; même chose pour `garde-collaborateur-arrivee` (`demande-garde.tsx:211-214` objet, `:232` corps).
   → Il faut trancher (décision de Will, avenant [X].18 (b)) : soit le nom d'entreprise est couvert par le masque et ces trois envois doivent l'omettre avant acceptation (charge ET gabarit, en respectant l'ordre worker-avant-émetteur décrit dans AGENTS.md) ; soit il ne l'est pas, et la PR doit revenir sur `lecture.ts:166` / `acces-collaborateur.ts:106`. Aujourd'hui l'espace cache ce que la boîte mail montre.

2. **Le SIRET part encore dans la charge du job e-mail avant la prise.** `informer.ts:161` : `siret: demande.siret` est ajouté à la charge aussi sous le régime de l'offre. Le gabarit ne le rend pas sous offre (`apporteur-demande-via-page.tsx:186` lu, `:224` seulement hors offre), mais la donnée transite et séjourne dans la file (job BullMQ, journal d'envoi selon la politique de conservation) sans finalité : minimisation (art. 5.1.c). À ne poser que si `!regimeApplique`. Le message du commit c9dbfb41 (« le SIRET n'est lu nulle part ») est donc inexact.

3. **Ergonomie V10 à confirmer (pas une fuite).** Avec le masque, toutes les cartes du régime de l'offre de l'espace « Demandes » s'intitulent « Une entreprise » (`VueDemandes.tsx:90-95`) : avec plusieurs offres en cours, l'apporteur ne peut plus les distinguer dans l'espace pour décider d'accepter, alors que l'e-mail les nomme (cf. point 1). La décision du point 1 doit être prise en tenant compte de ce besoin (la ville et l'heure de réception restent les seuls repères).

## Remarques mineures (non bloquantes)

4. `src/server/equipe/demandes/acces-collaborateur.ts:14` : un module serveur importe désormais `coordonneesMasquees` depuis un fichier de route (`src/app/apporteur/.../demandes/lecture.ts`). Fonctionne, mais l'inverse de la dépendance habituelle ; déplacer la fonction (et les deux constantes) dans `src/lib/equipe/` éviterait le couplage avec l'arborescence d'`app/`.
5. `acces-collaborateur.ts:2-11` : l'en-tête ne mentionne pas encore le masque du régime de l'offre (« Jamais exportés : … ») ; l'ajouter pour que la règle soit lisible à l'endroit où l'export est décrit.

---
Relecteur : Opus (routine AX-rel2-4036-opus), 2026-12-18.
