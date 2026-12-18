A CORRIGER

Relecture Opus, lecture seule, PR #4039 (tête 265514fd, branche claude/harmonie-c-espace-apporteur). Aucune modification de la PR.
Chemins relatifs à `src/app/apporteur/dossier/[id]/[jeton]/` sauf mention contraire.

## Suivi des constats de la relecture précédente (tête 8a587141)

| Constat précédent | État |
| --- | --- |
| MAJEUR : régime garde sur l'ancienne vue (« J'ai parlé » = acceptation + réservation ; l'essai laissait l'offre expirer) | **Corrigé sur l'ancienne vue** (`demandes/VueDemandes.tsx:92`, `!d.regimeOffre`) et côté serveur pour l'essai (`demandes/actions.ts:143`, refus du régime garde). **Pas entièrement sur la vue V10** : voir constat 1. |
| MOYEN : phrase contradictoire sous le bouton | Corrigé : « Pas de réponse ? Ne cliquez pas sur « J'ai parlé au client ». » est dans le détail de « J'ai parlé ». Reste un détail de formulation (constat 4). |
| MOYEN : aucun retour visible après l'essai | Corrigé : la note « Noté : vous avez essayé le JJ/MM à HH h MM » remplace le bouton (`demandes/BoutonRappel.tsx:53`, lue par `demandes/lecture.ts:140`). Un refus reste muet (constat 3). |
| MOYEN : aucun garde-fou serveur | Corrigé : `rappelPersonneAt`, `rappelAxionAt`, `repriseAt` nuls exigés dans le `where` (`demandes/actions.ts:131-140`), interrupteur `fenetreRappel` lu, régime garde refusé. |
| BAS : double clic, clé de débit partagée | Corrigé : anti-doublon 15 min (`demandes/actions.ts:146`), clé `apporteur-demandes:essai:*` distincte. Course résiduelle, voir constat 5. |
| BAS : essai invisible pour Axion | Non traité, accepté pour un lot à part (l'événement est au journal de la fiche, mais rien ne le montre dans la console ni dans l'alerte de reprise). |
| BAS : deux tests verts par construction | Corrigé : `essai-puis-reprise.spec.ts` fait écrire la vraie action puis passer les vrais `passerRepriseDemandes` et `passerAlertesDemandes` sur un état partagé. |
| BAS : isolation sans « lien valide de A + demandeId de B » | Corrigé : `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts` (nouveau `describe`, avec témoin positif sur la demande de A), plus les deux actions ajoutées à la liste `ACTIONS`. |

## Vérifications sans constat

- **IDOR** : l'essai relit le dossier par son lien (jeton) et statut signé, puis filtre la demande par `apporteurId: dossier.id`. Le `memberId` de l'événement vient de la ligne en base, jamais du formulaire. La lecture des essais (`demandes/lecture.ts:140-161`) ne range un événement que sous un `demandeId` appartenant aux lignes de l'apporteur courant : pas de fuite entre apporteurs.
- **Écriture inattendue** : l'essai n'écrit qu'une ligne `teamMemberEvent` (`demande.essai_personne`). Aucune écriture de `rappelPersonneAt`, `rappelPersonneIssue`, `repriseAt`, ni d'attribution, présentation, déclaration ou commission.
- **Reprise, alertes, relances, commission** : aucun de ces passages ne lit `teamMemberEvent` ; ils ne lisent que les colonnes de `team_member_demandes`. Aucun consommateur de l'action `demande.essai_personne` hors de la carte. Le test d'état partagé le confirme pour la reprise et les alertes.
- **« J'ai parlé au client »** (`indiquerRappelPersonneAction`) : logique inchangée, seuls les libellés changent ; la clé de débit garde son ancien nom.
- Retrait du lien « demandes de contact » de Ma page et du cookie de message : rien ne reste qui l'importe.

## Constats

1. **MOYEN** (argent / contrat) — `_v10/VueDemandesV10.tsx:108` (rendu l.118-127). La correction du MAJEUR n'a été faite que sur l'ancienne vue. Dans la vue V10, une demande du régime garde dont `d.garde` est absent (lecture `lireGarde` en échec : `garde-lecture.ts` rend alors la demande sans `garde`) tombe dans la branche historique et affiche `BoutonRappel` avec `avecEssai={false}` : le bouton « J'ai parlé au client », sous la phrase « Ce n'est pas une déclaration ». Côté serveur, `indiquerRappelPersonneAction` (`demandes/actions.ts:73`) transforme ce clic en `enregistrerClicGarde(ISSUE_ACCEPTEE)`, c'est-à-dire l'acceptation de l'offre et la réservation. C'est exactement le scénario du MAJEUR précédent, sur un chemin plus étroit (lecture de garde en échec) mais dans la vue servie aux apporteurs passés en V10. Correction attendue : ajouter `&& !d.regimeOffre` à `aucunAppelNote` dans `VueDemandesV10.tsx` (comme dans `VueDemandes.tsx:92`), et un test V10 « `regimeOffre: true` sans `garde` → aucun formulaire ». Le prop `avecEssai` devient alors inutile.

2. **BAS** — `demandes/BoutonRappel.tsx:58` et `_v10/VueDemandesV10.tsx:108` / `demandes/VueDemandes.tsx:92`. Après la reprise (`repriseAt` posé, phases `axion_maintenant` ou `alerte`), « J'ai essayé, pas de réponse » reste affiché alors que le serveur le refuse (`repriseAt: null` exigé, `demandes/actions.ts:139`). Le clic ne fait rien et rien ne le dit. Masquer le bouton d'essai quand `d.ligne.repriseAt` est posé (ou accepter l'essai après reprise, il est sans effet métier ; le test « essai tardif refusé » serait alors à revoir).

3. **BAS** — `demandes/actions.ts` (`formulaireEssaiPersonne`, `formulaireRappelPersonne`). Le résultat de l'action est jeté et le cookie de message a été retiré : un refus (débit, interrupteur éteint, demande reprise) recharge la page sans rien dire. Pour l'essai, l'absence de la note « Noté » est le seul signal. Acceptable pour ce lot, à noter.

4. **BAS** (texte) — `demandes/BoutonRappel.tsx:71`, `demandes/textes-demandes.ts` (`sousBouton`). « Ce clic évite un double appel. » est affiché sous les DEUX boutons ; il ne vaut que pour « J'ai parlé au client » (l'essai n'empêche pas Axion-IA.com de rappeler, au contraire). Le placer dans le détail de « J'ai parlé » ou préciser « Le clic « J'ai parlé au client » ».

5. **BAS** — `demandes/actions.ts:146-162`. L'anti-doublon est un « lire puis écrire » non atomique : deux requêtes simultanées peuvent écrire deux événements. Sans effet métier (journal seulement, la carte affiche le dernier), donc acceptable ; à ne pas réutiliser tel quel pour une écriture qui compterait.

6. **BAS** — `demandes/lecture.ts:151`. `take: 200` sur les événements d'essai, tous membres et toutes demandes confondus, triés par date : un apporteur très actif pourrait perdre la note des essais les plus anciens encore affichés. Sans effet métier (la note est informative) ; filtrer aussi sur les `demandeId` lus serait plus juste.

7. **BAS** (description) — Le titre de la PR annonce encore « lien demandes de contact (Ma page) », retiré par le dernier commit. Mettre le titre et la description à jour avant fusion.

## Conclusion

Les corrections demandées sont faites et testées, sauf le MAJEUR, corrigé sur l'ancienne vue mais encore atteignable dans la vue V10 (constat 1). La correction tient en une ligne et un test. Les autres constats sont BAS et peuvent attendre.
