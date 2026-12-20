# Relecture finale de la PR #4213 (règle « appel réel », corrections avant allumage)

Lecture et tests seulement : ne pousse RIEN sur `claude/appel-avant-allumage`. Relis la tête `55745336` contre `origin/main` (`git diff origin/main...origin/claude/appel-avant-allumage`). Ce que la correction dit avoir fait : `git show origin/verdict/corr-4213-finale:VERDICT.md`. Décisions qui font foi : `git show origin/consignes/s3:DECISIONS-WILL-REGLE-APPEL-2026-12-18.md` si présent.

Ton ANGLE est donné dans le message qui t'a lancé (exactitude, sécurité, données, ou global pour Opus). Reste dans cet angle, à fond :
- exactitude : la règle fait-elle ce que disent les décisions ? cas limites (réception éteinte, reprise, offre déjà posée, deux interrupteurs), e-mails envoyés ou non, régressions ;
- sécurité : cloisonnement entre apporteurs, droits de la console, « Voir en tant que », interrupteur éteint = aucun effet ;
- données : transactions, verrous, deux acceptations simultanées, états écrasés, traces, aucune donnée personnelle dans les journaux ;
- global (Opus) : tout ce qui précède, plus ce qui manque (tests, runbook, retour arrière).

Lance les tests ciblés des fichiers touchés (vitest du dossier ; Postgres si disponible). Dans un verdict public, jamais de marche à suivre pour contourner une protection, jamais de montant. Verdict dans `verdict/relecture-4213-v2-<angle>:VERDICT.md` : BON / BON AVEC RÉSERVES / À CORRIGER, constats classés (bloquant, important, mineur) avec fichier:ligne, scénario, correctif ; tests réellement lancés.
