# Relecture de la PR #4233 (coordonnées de l'entreprise dans l'espace de l'apporteur seulement)

Lecture et tests seulement : ne pousse RIEN sur `claude/coordonnees-espace-seulement`. Diff : `git diff origin/main...origin/claude/coordonnees-espace-seulement`. Décisions de Will (20/12) : téléphone, e-mail et nom du contact de l'entreprise n'apparaissent QUE dans l'espace de l'apporteur, jamais dans un e-mail ; ils disparaissent quand Axion-IA.com reprend la main ; le nom de l'entreprise reste dans les e-mails ; les relances aux entreprises (`equipe.relances_entreprise`) restent ÉTEINTES.

Ton ANGLE est donné dans le message qui t'a lancé (exactitude, données-sécurité, ou global pour Opus) :
- exactitude : tous les e-mails passés en revue (aucune coordonnée), affichage dans l'espace, retrait au moment de la reprise, aucun e-mail aux entreprises déclenché ;
- données-sécurité : un apporteur ne voit QUE les coordonnées de ses propres demandes, et plus du tout après reprise ou résiliation ; « Voir en tant que » ; rien de personnel dans les journaux ; aucune suppression de données ;
- global (Opus) : tout cela, plus ce qui manque.
Tests ciblés des fichiers touchés. Jamais de marche à suivre de contournement dans le verdict. Verdict dans `verdict/relecture-4233-<angle>:VERDICT.md` : BON / BON AVEC RÉSERVES / À CORRIGER, constats classés avec fichier:ligne et correctif.
