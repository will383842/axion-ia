# Verdict relecture PR #4034 (lot 2) : A CORRIGER (réserves mineures, code de calcul exact)

Tête relue : ea546fa (branche claude/offre-priorite-lot2-avant9h). Lecture seule ; vitest non lancé (dépendances absentes de la routine), valeurs vérifiées à la main.

## Ce qui est bon
- (1) `heureLimiteGarde` : 08:59 ouvré → même jour 11 h ; 09:00 et 15:59 → 18 h ; 16:00 et 16:01 → jour ouvré suivant 11 h ; samedi, dimanche, vendredi soir, férié → jour ouvré suivant 11 h. Le test aux limites en ms (07:59:59.999Z / 08:00:00.000Z) existe.
- (2) Heure d'été/hiver : 11 h construit en heure murale de Paris (`fromParisLocalInput`). Valeurs 2027 vérifiées : 26/03 CET 10:00Z, 30/03 CEST 09:00Z (lundi de Pâques 29/03 férié), 25/10 CEST 09:00Z, 02/11 CET 10:00Z (01/11 férié). Aucune heure ambiguë possible (les dimanches de bascule ne sont pas ouvrés).
- (3) Périmètre : seuls garde-demande.ts, son test et reglages-lecture.ts sont modifiés ; la seule logique ajoutée est la branche « ouvré et avant 9 h ».
- (4) Les tests rougissent : retirer la branche, ou son `ouvert`, fait échouer 08:59, samedi 08:00 et férié 25/12 08:00.
- (5) Aucun texte public avec délai chiffré ajouté (seul le libellé console reglages-lecture.ts:31).

## À corriger / à décider
1. `src/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/avenant.ts:17-18` (hors PR) : l'avenant dit « tout autre moment : 11 h le jour ouvré suivant », ce qui couvre « avant 9 h » et contredit désormais le code (11 h le jour même). À aligner ou à décider par Will avant fusion.
2. `src/lib/equipe/__tests__/garde-demande.spec.ts:47` : le libellé « ven 02/01/2027 » est faux, le 02/01/2027 est un samedi (le 01/01 est un vendredi férié). Le résultat (lun 04/01 11 h CET) est juste, mais le cas ne teste pas « lendemain de férié ouvré ».
3. Test absent : veille de férié avant 9 h (ex. jeu 24/12/2026 08:00 → jeu 24/12 11:00). Le cas 24/12 16:30 existe déjà.
4. `src/lib/equipe/garde-demande.ts` (`promesseClient`, ~l.113) : avec une limite à 11 h, la promesse client = 12:00 même jour, même si ce jour est listé « demi-journée fermée » (le test `apresMidi` ne voit que les limites ≥ 12 h). Cas limite à trancher.
5. `src/server/equipe/demandes/console.ts:85` : commentaire « jour ouvré de la demande » à relire pour cohérence (info, non lié à la règle).
