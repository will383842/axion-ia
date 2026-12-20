# Allumer la réception « appel » : ordre et règle de non-retour

> Note d'exploitation du lot « appel ». Elle n'allume rien : les interrupteurs restent éteints jusqu'à décision
> de Will. **Aucune valeur réelle ici.** Les interrupteurs sont posés par la commande `cli/interrupteur.ts`
> (clé `equipe.<nom>`), éteints par défaut, absents = éteints.

## Avant le premier interrupteur

- L'**app** et le **worker** tournent tous deux sur la version de ce lot (voir `AGENTS.md`, « DEUX conteneurs,
  DEUX vitesses »). Le gabarit `apporteur-avenant-appel-enregistre` et le gabarit `apporteur-examen-appel-non-retenu`
  n'ont aucun gabarit de repli : un worker plus ancien ne les envoie pas.
- Aucune migration dans ce lot.

## Ordre d'allumage

1. `equipe.avenant_appel` : proposition et acceptation de l'avenant « option d'appel ». Seuls « proposer » et
   « accepter » en dépendent ; la fin demandée par l'apporteur et le renvoi de son exemplaire restent possibles
   interrupteur éteint, pour qui a un avenant accepté.
2. `equipe.garde_demandes` : les e-mails de la réception partent.
3. `equipe.appel_reception` : les offres naissent. La réception n'est « en service » que si les deux
   interrupteurs `equipe.garde_demandes` et `equipe.appel_reception` sont allumés ; sans le premier, aucune offre ne
   naît. Une offre déjà posée garde ses e-mails si l'un des deux est éteint ensuite.
4. `equipe.console_appels` : l'écran « À appeler maintenant », l'examen et la note d'appel.

Pour éteindre, l'ordre inverse. Éteint, un interrupteur ne retire rien de ce qui est déjà posé.

## Règle : pas de retour arrière

Une fois `equipe.avenant_appel` allumé, **ne jamais ramener l'app ni le worker à une version antérieure à ce
lot**, par quelque moyen que ce soit (retour arrière ou ancienne image dans Coolify, retour de la fusion puis mise en
ligne). Une version plus ancienne ne filtre pas la version de l'avenant et lirait une option d'appel acceptée comme
l'avenant de la page. Un incident se corrige vers l'avant.
