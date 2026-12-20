# Relecture de la PR #4235 (corrections des croisements, lot 1)

Lecture et tests seulement : ne pousse RIEN sur `claude/corr-croisements-lot1`. Diff : `git diff origin/main...origin/claude/corr-croisements-lot1`. Consigne d'origine du codeur : `git show origin/consignes/s3:CORR-CROISEMENTS-LOT1.md` (si absente, déduis-la du titre des commits). Sujets : même SIREN que l'entreprise présentée (pas de commission, refus neutre), purge RGPD (règle de Will : ne JAMAIS supprimer de personne ni de contact ; pièces comptables intactes ; l'interrupteur de purge reste ÉTEINT), mention « 7 jours » dans l'e-mail de demande d'appel, affectation forcée.

Ton ANGLE est donné dans le message qui t'a lancé :
- exactitude : chaque correctif fait ce qu'il dit, aucun test affaibli ou supprimé sans raison (la PR retire 299 lignes : vérifie chaque retrait), cas limites ;
- données : aucune suppression de personne, de contact ni de pièce comptable possible par aucun chemin ; mode essai qui n'écrit rien ; interrupteurs inchangés ; rien de personnel dans les journaux ;
- global (Opus) : tout cela, plus ce qui manque.
Tests ciblés des fichiers touchés. Jamais de marche à suivre de contournement dans le verdict. Verdict dans `verdict/relecture-4235-<angle>:VERDICT.md` : BON / BON AVEC RÉSERVES / À CORRIGER, constats classés avec fichier:ligne et correctif.
