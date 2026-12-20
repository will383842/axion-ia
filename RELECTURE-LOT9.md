# Relecture experte de la PR #4203 (avenant « option d'appel »)

Lecture et tests seulement : ne pousse RIEN sur `claude/appel-avenant` (une autre tâche y travaille), n'écris que le verdict. Relis la tête `904000acb1` contre `claude/appel-assemblage`. Texte de référence : `git show origin/consignes/s3:OPTION-APPEL-TEXTE-FINAL.md`.

Trois angles, dans l'ordre :
1. **Contrat et preuve.** Le texte signé est-il exactement le texte figé rempli ? Empreintes, deux cases non cochées, date d'effet (jamais avant la notification réussie, art. 15.1), fin (art. 15.4 et 15.5), version du contrat admise, jamais de droit perdu par une demande reçue pendant que l'avenant valait.
2. **Données et concurrence.** Deux acceptations, acceptation contre retrait, deux versions d'avenants dans la même table (index unique compris : proposer l'un empêche-t-il l'autre à tort ?), lecture dans une transaction, panne de lecture.
3. **Cloisonnement.** Un apporteur ne lit ni ne signe l'avenant d'un autre ; « Voir en tant que » ne signe jamais ; droits de la console ; rien de personnel dans les traces ; interrupteur éteint = aucun effet et aucune page accessible.

Dans un verdict public, ne décris jamais la marche à suivre pour contourner une protection : écris « défaut de cloisonnement, fichier:ligne, correctif ». Verdict dans `verdict/relecture-4203:VERDICT.md` : BON / BON AVEC RÉSERVES / À CORRIGER, constats classés (bloquant, important, mineur) avec fichier:ligne, scénario et correctif proposé, tests réellement lancés.
