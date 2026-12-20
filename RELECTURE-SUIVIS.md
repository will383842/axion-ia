# Relecture d'une petite PR de suivi (S3)

Lecture et tests seulement : ne pousse RIEN sur la branche relue. La PR et son angle sont donnés dans le message qui t'a lancé.
- #4252 (`claude/suivi-4213-tests-verrou`) : test Postgres d'acceptation d'avenant refusée sous verrou (retrait, résiliation) et heure unique preuve/texte/`accepteAt`. Vérifie que le test rougirait vraiment sans la garde, qu'aucune autre logique n'a changé, que les interrupteurs restent éteints.
- #4250 (`claude/suivi-4233-annonce-reprise`) : après une reprise ou une demande terminée, aucune annonce « coordonnées dans votre espace » ne part à l'apporteur. Vérifie tous les chemins d'envoi, l'absence de coordonnées dans les e-mails, qu'aucun e-mail aux entreprises n'est déclenché (`equipe.relances_entreprise` ÉTEINT), aucune suppression de données.
Diff : `git diff origin/main...origin/<branche>`. Tests ciblés. Jamais de marche à suivre de contournement. Verdict dans `verdict/relecture-<numéro>:VERDICT.md` : BON / BON AVEC RÉSERVES / À CORRIGER, constats avec fichier:ligne et correctif ; si la branche est refusée, ton compte rendu final suffit.
