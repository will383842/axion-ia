# Bilan CI — tour 2 (2026-12-14)

Aucun correctif de code poussé : aucun échec n'est un défaut du code des PR.
Rien n'est fusionné. Aucun fichier `.github`, `legal.ts` ni plafond de bundle touché.

| PR   | Branche                             | Échec                                                                                                                                                         | Verdict                                                                                                                                                       |
| ---- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3712 | fix/fiche-mobile-1-portrait-barre   | Gate B · build, étape « Poids du bundle » : somme console admin 651,04 kB pour un plafond de 651 kB (+42 o)                                                   | **Réel, hors périmètre** : plafond de bundle (PR 3728). Les contrôles téléphone (images, FAQ, légende, boutons de repli, phrase e-mail) ne sont pas en cause. |
| 3717 | fix/fiche-mobile-2-page-allegee     | Idem : 651,02 kB / 651 kB (+17 o)                                                                                                                             | **Réel, hors périmètre** (PR 3728).                                                                                                                           |
| 3724 | fix/pied-global-masque-par-attribut | Idem (run 49359395315 ; le run jumeau a été annulé)                                                                                                           | **Réel, hors périmètre** (PR 3728).                                                                                                                           |
| 3723 | fix/seo-sameas-organisation         | « Poids du bundle » rouge au build ; « Gate A · couverture » rouge = refus en brouillon (« verdict non rendu »), voulu                                        | **Réel, hors périmètre** (PR 3728).                                                                                                                           |
| 3716 | feat/equipe-seo-besoin-ville        | Le run rouge était **annulé** (poussée suivante)                                                                                                              | **Annulé** : le run suivant (49362465224, même SHA 4e43fcbd6) est vert. Rien à faire.                                                                         |
| 3726 | feat/og-fondateur-charte            | Couverture morceau 4/4 : `src/app/_llms/reference.spec.ts` « llms.txt répond en text/plain… » — `Test timed out in 30000ms` ; 1370 fichiers passent, 1 échoue | **Aléatoire** : timeout de 30 s sous charge, fichier que la PR ne touche pas. Relancer le job échoué ; si ça revient, alléger ce test (hors PR).              |

## Constat commun (3712, 3717, 3724, 3723)

Le plafond « console admin » (651 kB) est dépassé de quelques dizaines d'octets ; main
mesure déjà ~650,97 kB sur le build de 3724. La cause est la dérive de main, pas les PR.
Après la PR 3728, relancer le run de `ready_for_review` de chacune.

## Lockfile

Aucune branche de PR extraite, donc aucun écart de `pnpm-lock.yaml` à signaler.
