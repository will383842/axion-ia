# Verdict — relecture n°2 de la PR #4038 (tête 0fc105fe)

**A CORRIGER**

## Points de la 1re relecture : corrigés
- `contact-confirmed.tsx` : « Vous êtes rappelé le <jour>. » sans heure ; repli « Axion-IA.com vous rappelle. ».
- `apporteur-demande-via-page.tsx` : « Axion-IA.com rappelle l'entreprise. » sans condition (ligne 127 date limite et `contact-confirmed.tsx:112` seuil 7 jours intacts).
- Commentaires de `promesse-reponse.ts`, `faq-client.ts`, `ecrire-a.ts` mis à jour.
- Aucun renommage de fonction ; pas de changement de logique (seul `HEURES` / l'import `FENETRE_RAPPEL_MINUTES_OUVREES` disparaît, devenus inutiles).
- `affectation-demande-regles.ts`, `alerte-telegram.ts`, garde, reprise : non touchés (11 fichiers, tous des textes ou tests).
- Tests : aucun affaibli ; deux gardes « pas de dans tous les cas » ajoutés.
- « Grenoble » / « Aucun gain garanti » : aucune ligne ajoutée par la PR (occurrences existantes seulement dans des tests négatifs ou de l'admin, hors diff).

## À corriger
1. `src/lib/equipe/jour-rappel.ts:75,79,84` — `CRENEAU` (« entre 9 h et 19 h ») est encore ajouté par `phraseRappelEcran` (écran de réussite, `reussite-client.ts:28`) et `phraseRappelEmail`. L'écran dit donc encore « entre 9 h et 19 h » : `git grep "9 h et 19 h"` ne rend pas vide en comportement. Pire, le commentaire de `phraseRappelEmail` (l.82) dit que le gabarit `contact-confirmed` écrit « la même » phrase : c'est désormais faux (« Vous êtes rappelé le <jour>. »). Aligner (retirer le créneau, ou décider explicitement que l'écran le garde et corriger le commentaire).
2. `src/lib/equipe/__tests__/jour-rappel.spec.ts:70,72,75,80` — assertions et titre (« créneau 9 h – 19 h ») sur « entre 9 h et 19 h » : le `git grep` demandé les trouve encore dans tests/. À mettre à jour avec le point 1.
3. `src/lib/equipe/ecrire-a.ts:19` — commentaire cassé par le remplacement : `` `promesse` ( interrupteurs allumés `` (parenthèse + espace, nom de la fonction retiré). Restaurer « (`promesseQuatreHeures` : interrupteurs allumés, … »  ou une formulation complète.
4. `src/lib/equipe/promesse-reponse.ts:9` — « lu par le contrôle de promesse » est vague ; la fonction réelle est toujours `promesseQuatreHeures` (`src/server/equipe/demandes/promesse.ts`). Nommer la fonction.
5. (mineur, hors fichiers de la PR) `equipe/[slug]/page.tsx:100,161`, `equipe/[slug]/contact/page.tsx:49,53`, `HeroCollaborateur.tsx:52` parlent encore de « promesse des 4 heures » en commentaire. Non bloquant ; à harmoniser si l'on veut un vocabulaire cohérent.

Restent légitimes et hors périmètre : `demandes/textes-demandes.ts:10` (« 4 heures ouvrées », texte apporteur), `avenant.ts:17`, FAQ formations « 4 heures ».
