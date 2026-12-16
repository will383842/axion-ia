# Relecture lot 1 pages (cg/lot1-pages), 2026-12-16

**Verdict : BON** (après une correction poussée sur cg/lot1-pages).

## Vérifié

- Calculs de /fr/roi#calcul-complet recalculés à la main : coûts 600 + 45×38 + 800 = 3 110 € ; valeurs 3 420 / 6 840 / 10 260 € ; nets 310 / 3 730 / 7 150 € ; retours 19 ans / 19 mois / 10 mois, arrondis vers le bas. Calculés par le code, verrouillés par calcul-complet.spec.ts.
- Description du « total des gains identifiés » conforme à l'article 47.10 (b) des CGV (45 semaines, abonnements retirés, mise en place non retirée).
- Aucun terme écarté (patron, Grenoble, heures ou temps perdus en ouverture, trio devis-relances-comptes rendus, « mesurer, tester, trancher », « rien n'engage la suite »). « Axion-IA.com » écrit correctement. Aucun prix Axion-IA.com en prose ; les montants sont étiquetés exemple fictif.
- FAQ_CALCUL émise sans JSON-LD (emitJsonLd=false) : pas d'écart avec le texte visible. Les FAQ comment-commencer et roi-mesurer se lisent de la même source que leur JSON-LD.
- Vitest src/content : 140 fichiers, 14 635 tests verts. tsc, eslint, prettier : verts.

## Corrigé

- Contradiction : l'exemple jugeait le scénario bas « à ne pas investir » (retour 19 ans) alors que la FAQ et la note sous le bouton disaient d'investir dès que le bas couvre les coûts annuels. Les trois phrases parlent maintenant du retour de la mise en place dans le délai accepté.

## Point d'attention (non bloquant)

- La mise en place fictive à 6 000 € HT est nettement étiquetée, mais reste un montant visible : Williams peut préférer un montant non chiffré.
