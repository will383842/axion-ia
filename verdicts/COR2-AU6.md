FAIT

COR2-AU6, PR #4531, commit `482888a7` sur `claude/au6-commission-partners` (toujours en brouillon).

- Bloquant 1 : `remiseCompenseeParUneAutreLigne` corrigé comme proposé. Tests ajoutés : ligne à prix ferme sans durée vendue exactement au prix public, puis en dessous ; les 2 sont rouges sans le correctif. En-tête de `commission.ts` ajusté.
- Paliers de formation différents : écrit dans l'en-tête (pas de montant de référence unique).
- Ligne à montant négatif, à relire : TOUT le devis part « à qualifier », toutes activités, et pas seulement la ligne. La bloquer seule laisserait aux autres un montant supérieur au moteur. Testé (formation, audit, intégration), 3 cas rouges sans le correctif.
- Signalé, non traité : le contrat v3 fixe un minimum de 0 au HT d'une ligne de devis ; l'événement d'une ligne négative reste donc hors contrat, même sans montant de commission.
- `GRILLE_VERSION`, moteur, migrations, TVA et drapeau du canal non touchés.
- Verts : partners (179 tests), partners-sync (231), `tsc` complet, `partners:inertie`, `partners:cliquet-ecrivains`, ESLint, Prettier. apporteurs-reseau : 568 fichiers verts sur 569.
- Rouge hors de cette PR : `lever-suspension-prime-a-reprendre.spec.ts` (délai de 5 s dépassé), identique sur `a57f2ef8` sans le correctif ; cause non établie. Non joués : intégration Postgres, E2E, CI complète, tirages au hasard.
