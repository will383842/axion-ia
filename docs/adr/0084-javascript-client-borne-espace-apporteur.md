# ADR 0084 — JavaScript client borné dans l'espace apporteur

> **Statut** : proposé (16/12/2026). Remplace EXEC-DESIGN § 0 bis.3 « zéro JavaScript client nouveau ». Décision de Will (16/12) : « selon les meilleures pratiques début 2027 ».

**Contexte.** L'espace V10 est utilisé d'abord sur téléphone. Les feuilles (déclarer, noter un appel), le partage natif, la lecture hors ligne et le toast « Annuler » (10 s) ne peuvent pas se faire sans aucun script. AGENTS.md fixe le First Load à 75 Ko gz par route au plus, l'INP à 100 ms, le CLS à 0. Aujourd'hui, aucune gate ne mesure le First Load par route.

**Décision.**

1. **HTML natif d'abord.** Les feuilles utilisent `<dialog>` avec `commandfor` / `command="show-modal"`, `popover`, ou `<details>` en repli. Les formulaires utilisent des Server Actions avec `<form action>`. Tout parcours marche **sans JavaScript** : il se soumet, recharge la page et affiche un message.
2. **Îles clientes permises, listées et bornées.** Chacune est un fichier `"use client"` sous `_v10/iles/`, avec un commentaire de justification. La liste fermée au départ : partage natif (`navigator.share`, repli copier-coller), toast « Annuler » de 10 s, enregistrement du service worker pour la lecture hors ligne, palette Ctrl K de la console. Toute île nouvelle exige une ligne de plus dans cet ADR.
3. **Budget par route** : **75 Ko gz de First Load au plus** pour chaque route de l'espace, sauf `/appel` (110 Ko, inchangé). Chaque île pèse **8 Ko gz au plus**. Aucune bibliothèque d'interface, de graphique ou de dates : les graphiques restent en SVG rendu côté serveur. La console admin suit son propre cliquet (470 Ko, ADR 0049) et vise 75 Ko par route sans être bloquée.
4. **Hors ligne** : seulement le cadre et les pages déjà visitées, en lecture seule. **Aucun montant ni aucune donnée de personne en cache** : les pages Commissions, Factures et Mon compte sont exclues du cache. Installation possible ; **pas de notification web**.
5. **Mesure** : `scripts/ci/first-load-par-route.mjs` (IMP-01) mesure le poids, d'abord sans bloquer. Après deux mesures sur `main`, le seuil est aligné sur la mesure, puis rendu bloquant (doctrine AGENTS.md : seuil aligné d'abord, blocage ensuite). En attendant, la mesure se fait à la main dans chaque PR qui ajoute une île : poids avant et après, en Ko gz, sur une passe (des octets, pas du temps).
6. **Pas de régression** : CLS 0 (place réservée pour le toast et les feuilles), INP 100 ms au plus, lus en médiane par le `lhci` après mise en ligne.

**Conséquences.** `pnpm bundle:apporteur` reste bloquant. Les tests « sans JavaScript » (Playwright avec `javaScriptEnabled: false`) font partie de la recette IMP-90. Toute île qui dépasse 8 Ko est refusée en relecture.
