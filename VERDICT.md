BON

# Relecture de la PR #4260 (correctifs du croisement des données personnelles)

- Tête relue : `35cbbcf7e2a7f6630282db4a2eb1a77b113b8fd5` (branche `claude/corr-croise-donnees`, PR en brouillon).
- Base : `origin/main` au 20/12/2026.

## Points bloquants

Aucun.

## Les sept points de la consigne

1. **Export (régime d'appel)** : fait. `export-client.ts:108` filtre sur `REGIME_APPEL_V4` (valeur `appel_v4`, `option-appel.ts:18`). Aucune autre écriture de la valeur `"appel"` seule dans `src/`. Le nouveau test simule la base avec la valeur réellement écrite et vérifie la demande et son journal ; l'ancien test d'égalité du filtre est mis à jour.
2. **Copie interne d'une demande** : fait. `alerte-demande-client` ajouté à `gabarits-copie-sans-coordonnees.ts` ; l'objet est gardé, le contenu remplacé (`copie-envoi.ts:80-95`). Rien n'est effacé, aucune migration. Test ajouté.
3. **Adresse masquée** : fait, avec `redactEmail` (la même fonction que `suppression.ts`) dans `alerte-retenue-depart.ts` (journal et texte de l'alerte) et dans `queues.ts` aux deux endroits cités (texte, `metadata`, journal). Deux tests ajoutés.
4. **Sentry** : fait. `traiter.ts:662-668` n'envoie qu'un message neuf avec le nom et le code de l'erreur ; les étiquettes sont inchangées. Test ajouté (l'erreur brute n'est pas transmise, son texte non plus).
5. **Deux règles du nom de l'entreprise** : fait. Un commentaire dans `lecture.ts:445` et un dans `acces-collaborateur.ts:150`, qui renvoient l'un à l'autre. Aucun code changé.
6. **Phrase dans la console** : fait. `AffecterDeForce.tsx:129-131` affiche la phrase demandée quand le collaborateur choisi est celui de la demande. Test ajouté (la phrase disparaît si l'on choisit un autre collaborateur).
7. **Test d'architecture** : fait. `tests/unit/apporteurs/coordonnees-recopiees.spec.ts` parcourt `src/app/apporteur` et refuse la lecture des quatre champs recopiés par `garde-clic.ts` sans `coordonneesMasquees` ; un second cas vérifie que la garde reconnaît bien une lecture fautive.

## Contrôles demandés

- Régression, test faux, mauvaise constante : rien trouvé. La constante est la bonne ; les tests vérifient ce qu'ils annoncent.
- Coordonnées personnelles : aucune nouvelle sortie vers les e-mails, Sentry ou la file. Les tests n'utilisent que des adresses de domaine `.invalid`.
- Aucune suppression, purge ni migration dans le diff. Aucun interrupteur, aucun workflow, `_layout.tsx` non touché.

## Plus tard (ne bloque pas)

- `AffecterDeForce.tsx:129` : la phrase s'affiche aussi quand la demande n'a pas été reprise (le composant ne connaît pas la reprise). Elle reste vraie ; on peut un jour passer un indicateur de reprise depuis la page de la demande.
- `suppression.ts` (`signalerRetenue`) : le texte de son alerte écrit encore l'adresse en clair. Ce fichier n'était pas cité dans la consigne ; même correctif possible à part.
- Preuve « le test rougit sans le correctif » : décrite par l'auteur pour le point 1 ; je ne l'ai pas rejouée moi-même (voir plus bas). À la lecture, chaque test échoue bien sur le code d'origine (filtre `"appel"` qui ne trouve rien, adresse en clair, erreur brute, gabarit absent de l'ensemble, phrase absente).

## Tests lancés (résultats réels)

- Les 7 fichiers de test de la PR : 17 tests, tous verts.
- `src/server/email/__tests__`, `src/server/equipe/demandes/__tests__`, `src/components/admin/apporteurs`, `src/server/queue/__tests__`, `src/features/unified-contact` : 172 fichiers, 1862 tests verts (61 ignorés, 1 à faire).
- `tests/unit/ci` et `tests/unit/apporteurs` en entier : 257 fichiers verts (1 ignoré), 2320 tests verts.
- `tsc --noEmit` : aucune erreur. ESLint et Prettier sur les 15 fichiers touchés : propres.
- Non joué : remise du code d'origine pour voir les tests rougir. La commande a été refusée par l'outil de l'environnement ; je ne l'ai pas contournée.
