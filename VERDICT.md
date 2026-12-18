A CORRIGER

Relecture de la PR #4035 (tête 70c197ff), lecture seule, par `gh pr diff` et lecture des sources. Je n'ai pas lancé Vitest ni `tsc` : le constat 1 vient de la lecture du composant.

1. `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/interrupteurs/page.tsx:51` : `<AdminCard as="section" key={g.id} data-theme={g.id}>`. Le composant `AdminCard` (`src/components/admin/ui/AdminCard.tsx`) ne déclare pas `data-theme` dans ses propriétés (`children`, `variant`, `elevation`, `as`, `className`) et ne transmet pas le reste. Le typage doit refuser l'attribut, donc Gate A (types) devrait rougir. Même sans cela, l'attribut serait perdu à l'affichage. Correction : retirer `data-theme`, ou le mettre sur le `<section>` ou le `<h2>`. Aucun test ne le lit.
2. `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/interrupteurs/page.tsx:68-73` (nit) : l'état courant est dit trois fois (pastille, « Éteint : … », puis « Allumé : … »). Lisible, mais verbeux. Rien à bloquer.
3. `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/interrupteurs/__tests__/page-interrupteurs.spec.tsx:74` (nit) : le test compte 5 mentions « Non branché » mais ne nomme pas les cinq clés. Si un lecteur est branché plus tard, le test dira seulement « 4 ≠ 5 ». Préférer tester les clés de `NON_BRANCHES`.

Points vérifiés, sans défaut :
- Aucun interrupteur allumé par défaut : la page ne fait que lire. Le test existant garde l'état éteint, et la simulation de lecture rend `actif: false`.
- Accès : `gardePage("consultation")` puis `peutEngager(..., "piloter_interrupteurs_apporteurs")` pour la bascule. L'action serveur revérifie l'habilitation et exige `confirmer: true`. Le composant de bascule garde sa confirmation en deux temps. Ces fichiers ne sont pas modifiés.
- Les sous-réglages sont en lecture seule, sans bouton. La liste des comptes autorisés à forcer n'affiche que le nombre, jamais d'identifiants.
- Les 5 interrupteurs « non branchés » (`anti_doublon_actif`, `modification_page`, `suivi_demande_page`, `accord_v3`, `affectation_auto_page`) n'ont aucun lecteur dans `src` hors registre et libellés. Le code lit `anti_doublon`, pas `anti_doublon_actif`. Exact.
- `THEME_EQUIPE` est un `Record` complet : une clé oubliée ne compile pas. Le test vérifie la présence de chaque clé.
- Français : pas de « Grenoble » ni d'« Aucun gain garanti » ; le test le garde. « Axion-IA.com » est écrit en entier.
- Fichiers interdits : `garde-demande.ts`, `garde-clic.ts`, `relances.ts`, `alerte-telegram.ts`, workflows et migrations ne sont pas touchés (4 fichiers modifiés, tous dans `apporteurs/interrupteurs` ou `features/apporteurs-reseau/console`).
- Poids de page : écran d'administration existant, aucune nouvelle page apporteur, donc `plafonds-poids-apporteur.json` n'est pas concerné.

Note : le diff de la tête contre `main` actuel est pollué (main a avancé) ; seuls les 4 fichiers de la PR ont été relus.
