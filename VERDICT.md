# Relecture PR #4235, angle exactitude

Tête relue : `419c312657efacb46b7935d19be30e8b41fecb4a` (branche claude/corr-croisements-lot1, 1 commit).
Verdict : **À CORRIGER** (deux points rouges en CI ; le fond des trois correctifs est juste).

## Constats

1. **Test d'intégration périmé** : `tests/integration/apporteurs/attribution-appel-postgres.spec.ts:679-693`. Il attend encore le code `confirmation_meme_entreprise` au premier envoi, puis `ok: true` avec `confirmeMemeEntreprise: true` et une trace `confirmation`. Avec la PR, le refus est net et sans code : le test rougira dès qu'il tourne sur une base. Correctif : y attendre le refus neutre (message « Cette entreprise ne peut pas être attribuée à ce collaborateur. »), avec ou sans confirmation, aucune présentation créée, état de la demande inchangé. Le paramètre `confirmeMemeEntreprise: true` aux lignes 486 et 1072 est inoffensif (SIREN différents), à retirer pour la clarté.
2. **Cliquet RGPD non mis à jour** : `tests/unit/ci/rgpd-suppressions-plafond.json`. Le test `rgpd-les-suppressions-ne-font-que-baisser.spec.ts` échoue : mesure 224, plafond 225 (la purge perd un `deleteMany`). Correctif : `RGPD_PLAFOND_ECRIRE=1 pnpm vitest run tests/unit/ci/rgpd-les-suppressions-ne-font-que-baisser.spec.ts`, puis valider dans le même commit. Ce fichier est dans la liste des fichiers interdits aux routines de codage, la correction revient donc à un humain ou à une session autorisée.
3. Réserve mineure : `src/features/apporteurs-reseau/purge-rgpd.ts` (fin de fichier), `rendreCompte` n'est plus gardé par `mode === "essai"` ; le texte « essai à blanc » sortirait aussi pour « appliquer ». Sans effet aujourd'hui car `modePurgeRgpd()` rend toujours `null` et l'étape ne l'appelle jamais. À garder en tête si l'appel direct réapparaît.
4. Réserve mineure : `actions-affectation-forcee.ts:68` lit encore `confirmeMemeEntreprise` et le test d'action (lignes 156-158) le vérifie. Champ mort mais sans effet ; à retirer dans un lot ultérieur.
5. Commentaire périmé : `purge-rgpd-etape.ts:1-2` dit « essai ou appliquer » alors que l'étape ne fait plus rien.

## Vérification des 299 lignes retirées

- `affecter-de-force-confirmation.spec.tsx` (72 l.) : supprimé à juste titre, il ne testait que la case « Je confirme », qui n'existe plus.
- `affecter-de-force-autre-option.spec.tsx` (34 l.) : seul le test « case même entreprise gardée » est retiré, justifié ; les autres tests d'option restent.
- `AffecterDeForce.tsx` (≈40 l.) : case, champ caché et remise à zéro retirés, rien d'autre ; le refus s'affiche toujours via l'alerte.
- `affectation-forcee.ts` : refus avant toute écriture, avant le contrôle d'option ; deux SIREN vides ne sont toujours pas égaux (test conservé) ; le SIREN écrit comme SIRET est couvert.
- `purge-rgpd.ts` (≈100 l.) : tout le chemin d'écriture retiré (transaction, deleteMany des octets, mises à jour IBAN, journal). Aucune suppression ne reste atteignable ; `modePurgeRgpd()` rend toujours null ; l'interrupteur dans `env.ts` est inchangé (toujours optionnel, jamais posé).
- Tests purge : les assertions « écrit en mode appliquer » sont remplacées par « n'écrit jamais » (plus strictes, pas affaiblies). Le nouveau test d'architecture `purge-rgpd-neutralisee.spec.ts` est solide.
- E-mail A6 : texte conforme à la consigne, test mis à jour, `_layout.tsx` non touché.

## Tests lancés (résultats réels)

- Vitest ciblé : 43 fichiers, 398 tests, tous verts (affectation-forcee, actions-affectation-forcee, 5 specs purge-rgpd, composants `fiche/`, demande-appel, la-notice-dit-vrai-sur-les-apporteurs).
- ESLint et Prettier sur les fichiers modifiés : propres. `tsc --noEmit` : aucune erreur.
- `tests/unit/ci` en entier : 1 échec (constat 2), 2275 réussis.
- Non lancé : tests d'intégration Postgres (pas de base dans cette session) ; le constat 1 est établi par lecture.
- Garde retirée-puis-remise : non rejouée.
