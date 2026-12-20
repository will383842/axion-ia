À CORRIGER

Tête relue : b127e697a5c9370ca01b700b27fb147b199c1a89 (PR #4267, branche claude/corr-croise-textes).

## Bloquant

1. Test rouge : `src/app/apporteur/dossier/[id]/[jeton]/_v10/__tests__/acces-eteint-identique.spec.tsx:71`.
   Le test compare le rendu à l'instantané `acces-eteint-main.json`, qui contient encore `"titreLayout": "Dossier d'apporteur — Axion-IA"`. La PR passe ce titre à « Axion-IA.com » (`src/app/apporteur/layout.tsx`) mais ne met pas l'instantané à jour. Le test passe sur main et échoue sur la PR.
   Correctif : dans `acces-eteint-main.json`, remplacer la valeur de `titreLayout` par `Dossier d'apporteur — Axion-IA.com` (seule différence relevée par le test), puis relancer ce test.

## Points de la consigne
- Constat 1 (délai de rapport) : fait pour `TrameEchangeApporteur.tsx` (3 passages). Les autres fichiers cités n'ont plus de « jours ouvrés » / « sous N jours » de rapport ; seuls restent le délai de virement (paiement), hors sujet. `contrat-v2.ts` et la constante ne sont pas touchés. Test de garde ajouté.
- Constat 3 : fait (e-mails, espace, dossier). Ne restent que des commentaires de code. Test de garde étendu à `apporteur-*` et `src/app/apporteur`.
- Constat 4 : fait dans `vsl-apporteur.ts` et `commission-publique.ts`.
- Constat 5 : fait dans `contact-confirmed.tsx`. `demande-appel.tsx` non touché (modifié par #4235).
- Aucun fichier commun avec #4229, #4230, #4231, #4235.

## Contrôles
- Aucune « Grenoble » ajoutée, aucun « Aucun gain garanti », aucune suppression, aucune migration, aucun workflow, Dockerfile, v2027 ou refonte.

## Tests lancés (vitest, 219 fichiers : garde nouvelle, e-mails apporteur, contact-confirmed, contenu recrutement, espace apporteur, imprimés)
- 218 fichiers verts, 2973 tests verts.
- 1 échec : le point bloquant ci-dessus.
- Non lancés : tsc, eslint, `tests/unit/ci` en entier.

## Plus tard
- Aucune remarque.
