# Relecture PR #4235, angle « données »

Tête relue : `419c312657efacb46b7935d19be30e8b41fecb4a`

## Verdict : BON AVEC RÉSERVES

Sur les données, la PR fait ce qu'elle annonce. Une réserve : un test de CI rougit.

## Constats

1. **À corriger avant « prête » (CI rouge).** `tests/unit/ci/rgpd-les-suppressions-ne-font-que-baisser.spec.ts` échoue : mesure 224, plafond 225. Le `deleteMany` retiré de `purge-rgpd.ts` fait baisser le total, et le plafond n'a pas été mis à jour. Correctif : régénérer le plafond dans le même commit (`RGPD_PLAFOND_ECRIRE=1 pnpm vitest run` sur ce test). Le total ne monte pas. Le fichier est sur la liste des fichiers interdits aux routines, donc la décision revient à Will.
2. **Mineur : commentaire périmé.** `src/features/apporteurs-reseau/purge-rgpd-etape.ts:1-3` dit encore que l'étape tourne si l'interrupteur vaut « essai » ou « appliquer ». Ce n'est plus vrai. Correctif : le dire.
3. **Mineur : texte de l'alerte.** `purge-rgpd.ts`, `rendreCompte` : le contrôle `mode !== "essai"` est retiré, donc « appliquer » enverrait aussi l'alerte « essai à blanc ». Inatteignable aujourd'hui, puisque la lecture rend toujours `null`. Correctif possible : remettre le contrôle ou renommer l'alerte.
4. **Mineur : dérive de la signature.** `purgerDonneesApporteurs(…, mode)` accepte encore « appliquer » sans l'appliquer. C'est sans danger, car le test d'architecture interdit toute écriture dans le fichier.

## Vérifié, sans réserve

- **Aucune suppression de personne, de contact ou de pièce comptable.** Dans le diff, aucun `.delete(`, `.deleteMany` ni `DELETE FROM` n'est ajouté. Dans `purge-rgpd.ts`, `purgerUnApporteur` et ses `deleteMany`/`updateMany` sont retirés. Plus aucun chemin ne supprime : l'étape quotidienne appelle seulement le comptage à blanc, et `modePurgeRgpd()` rend toujours `null`.
- **Interrupteur.** `modePurgeRgpd()` rend `null` quelle que soit la valeur de `APPORTEURS_PURGE_RGPD` (« essai », « appliquer », « true »). `env.ts` est inchangé, aucune valeur par défaut n'est posée, et aucun interrupteur n'est allumé.
- **Mode essai.** Il n'écrit rien. Seule l'alerte récapitulative reste, et elle ne contient que des nombres, sans nom ni identifiant. Le journal `apporteurPurgeRgpd` n'est plus écrit.
- **Refus du même SIREN** (`affectation-forcee.ts`). Le refus a lieu avant toute écriture, sans code et sans confirmation, et `confirmeMemeEntreprise: true` n'y change rien. Aucune présentation ni commission n'est créée, et les tests le vérifient. Deux SIREN vides ne sont jamais égaux. Le message est neutre. Le journal ne porte plus le code de confirmation.
- **Tests retirés.** Les 299 lignes retirées sont soit le code d'effacement, soit des tests devenus sans objet (case de confirmation, `affecter-de-force-confirmation.spec.tsx` supprimé, `autre-option` allégé). Aucun test n'est affaibli sans raison. Les gardes statiques « aucune personne supprimée » et « pièces comptables intactes » sont durcies : elles interdisent tout `delete` et toute écriture sur la fiche ou les pièces.
- **Reste hors périmètre.** `AffecterDeForce.tsx` et `actions-affectation-forcee.ts` gardent un champ `confirmeMemeEntreprise` envoyé par le formulaire. Il est ignoré par le moteur.
- **Garde retirée une fois.** J'ai remplacé la lecture de l'interrupteur par l'ancienne. Trois tests rougissent (essai n'écrit rien ×2, neutralisée ×1). J'ai ensuite remis le fichier d'origine.
- **E-mail A6.** Le diff est d'une ligne dans le gabarit et d'une ligne dans le test, hors `_layout.tsx`. Ce point relève plutôt de l'angle exactitude.

## Tests lancés (tête 419c3126)

- Fichiers touchés (purge-rgpd ×7, affectation-forcee, actions-affectation-forcee, demande-appel) : 10 fichiers, 195 tests, tous verts.
- `prettier --check` sur les fichiers touchés : vert.
- `tests/unit/ci` en entier : 248 fichiers verts, 1 rouge (constat 1) ; 2275 tests verts, 1 rouge.
- Non lancés : tsc, eslint, `a11y/structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget`.
