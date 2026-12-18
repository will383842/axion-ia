# Relecture rel2 : #4035 (tête 1f4a2405) et #4041 (tête f7ce2aa4)

Lecture seule, via `gh pr diff` et lecture des fichiers à la tête de chaque PR. Tests Vitest NON JOUÉS (pas de dépendances installées dans cette routine) : la lecture des tests est faite à l'œil. Les deux PR sont en brouillon : les contextes exigés « Gate A · couverture » et « Gate B · per-PR » sont rouges par construction. « Gate A · per-commit » (types, lint) est vert sur les deux têtes.

## #4035 : écran des interrupteurs — BON

Points de la 1re relecture :
- `data-theme` retiré d'`AdminCard` : corrigé (il reste seulement sur le `<h2>`, `page.tsx` ~l. 52, sans effet).
- Test qui nomme les clés `NON_BRANCHES` : corrigé (`page-interrupteurs.spec.tsx`, boucle sur `NON_BRANCHES`, la ligne `data-cle` doit contenir « Non branché » ; si la clé manque à l'écran, la ligne est vide et le test échoue).

Contrôles :
- Types : `THEME_EQUIPE` est un `Record<CleEquipe, …>` complet (une clé oubliée ne compile pas). Gate A per-commit vert.
- Les 5 clés `NON_BRANCHES` n'ont bien aucun lecteur hors définitions et registre (recherche faite sur la tête).
- Aucun interrupteur allumé : la PR ne change aucune valeur par défaut ni migration ; l'écran ne fait que lire et grouper.
- Textes en français simple ; « Axion-IA.com » écrit en entier (garde existante du test conservée).
- Pas de régression vue : la bascule (`BasculeInterrupteurEquipe`) garde ses propriétés.

Remarque sans blocage : `data-theme={g.id}` sur le `<h2>` ne sert à rien aujourd'hui ; à retirer si personne ne le lit.

## #4041 : petits correctifs phase 0 — A CORRIGER (mineur)

Points de la 1re relecture :
- Bouton non masqué pour un dossier d'essai emprunté : corrigé, et même plus sûr. Le bouton n'est plus masqué du tout ; le refus est côté serveur (`garde-actions.ts` ~l. 89-95, via `refusActeEnEmprunt`, qui ne refuse que pour un apporteur réel ; un dossier d'essai passe). C'est un choix différent de « masquer pour l'apporteur réel » : le corps de la PR le dit, le test « Agir comme lui » le fige.
- `JETON_EMPRUNT` : utilisé dans le test (`carte-garde.spec.tsx` l. 13, 88) ; le code de production n'a pas besoin de la chaîne en dur (la garde la porte déjà).
- `?refus=` testé : `lecture-refus.spec.ts` (code connu, `<script>`, `toString`, UUID faux, valeur répétée). `traiter.ts` testé : `traiter-identique.spec.ts` (code `P2002` seul, aucune donnée de la demande, un seul argument par `console.error`).
- Titre et description corrigés (le corps annonce bien les 4 changements).

À corriger :
1. `src/app/apporteur/dossier/[id]/[jeton]/demandes/textes-garde.ts:38-45` et `src/server/equipe/demandes/garde-clic.ts:50-58` : « L'offre est terminée… », « Cette demande ne peut pas être prise ici… » et « Cette réponse n'a pas pu être enregistrée. » existent maintenant en double (moteur + écran). Le corps de la PR dit « écrit une seule fois » : c'est vrai dans `textes-garde.ts` seulement. Importer les constantes `MESSAGE_*` du moteur, ou corriger la phrase du corps.
2. `garde-actions.spec.ts` (nouveau test « chaque raison de refus ») : il liste les raisons à la main (`apres_heure`, `refus`, `indisponible`, `non_reservable`). Une raison ajoutée au type `Raison` (`garde-clic.ts:55`) ne le fera pas échouer ; ce serait un retour silencieux au message générique. Exporter la liste depuis le moteur et boucler dessus.
3. `carte-garde.spec.tsx` (test « refus emprunt ») : vérifie seulement l'absence de « lui-même » ; il ne prouve rien sur la phrase. Remplacer par un contrôle de la phrase attendue.
4. Aucun test ne relie `page.tsx` (`searchParams` → `lireRefusDemande` → `VueDemandesV10` → `CarteGarde`). Un test de rendu de `VueDemandesV10` avec `refus` suffirait : la phrase s'affiche dans la carte de CETTE demande seulement.
5. CI : « Gate D · Prisma migrate deploy » est rouge sur cette tête (vert sur #4035) alors que la PR ne touche ni `prisma/` ni migration. À relancer ou à expliquer avant de passer « prête » ; non analysé ici.

Sécurité vue en lecture : le retour ne reprend que `refus` (liste fermée via `Object.hasOwn`) et `demande` (UUID) ; `id` et `jeton` sont filtrés par `SEGMENT` avant la redirection ; aucun texte libre n'est rendu. Rien à signaler.
