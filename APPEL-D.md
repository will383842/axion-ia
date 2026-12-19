# Tâche D : fenêtre d'une demande et déclaration d'un autre apporteur

Co-Authored-By de tes commits : `Claude Opus 5.5 <noreply@anthropic.com>`.
Branche de travail NEUVE `claude/appel-declaration-autre`, créée depuis `origin/claude/appel-assemblage`, dans laquelle tu fusionnes aussitôt `origin/claude/appel-attribution-intervalle` (fusion propre vérifiée). Une autre routine finit cette seconde branche : avant de conclure, refais `git fetch` et fusionne-la de nouveau. Ne pousse JAMAIS sur ces deux branches. PR en brouillon vers `claude/appel-assemblage`. Aucune migration. Interrupteurs éteints. Régime concerné : `appel_v4` seulement ; tout le reste garde son comportement.
E = `src/server/equipe/demandes/`, A = `src/features/apporteurs-reseau/`. Les numéros de ligne sont indicatifs.

## 1. Un autre apporteur peut déclarer pendant une proposition ou une option
Où : `A/presentations.ts` (`creerPresentation`), `A/option-appel.ts` (`offreOuOptionOuverte`), `A/reponse-presentation.ts`.
Aujourd'hui la proposition ou l'option ouverte fait refuser la déclaration de tous. Voulu :
1. Titulaire lui-même par le formulaire : refus, avec un message qui le renvoie à la demande.
2. Autre apporteur : la déclaration suit son cours normal. Si elle RÉSERVE ou ATTRIBUE l'entreprise, alors, dans la même transaction et sous le verrou SIREN déjà posé, la demande du titulaire est close : `appelEtat` passe à un état terminal (16 caractères au plus), `repriseAt` = heure de réception de la déclaration, `repriseMotif` = `autre_declaration`. Aucune prise en charge par Axion-IA.com n'est créée, ni là ni au passage d'échéance suivant.
3. Déclaration refusée ou mise en file d'attente : rien n'est clos.
4. Même jugement de périmètre qu'aujourd'hui (`memePerimetre`) ; une déclaration « toute l'entreprise » ferme les options de ses établissements ; deux SIRET différents ne se gênent pas.
5. Option échue mais pas encore balayée par `E/echeance-appel.ts` : déclaration acceptée, aucune prise en charge créée ensuite. Prise en charge DÉJÀ enregistrée : file d'attente, comme aujourd'hui.
6. Après la transaction : message au titulaire et dans son espace « Cette demande n'est plus disponible. », sans nom ni cause. Réutilise le mécanisme de message existant ; s'il n'y en a pas d'adapté, affiche-le dans l'espace et dis-le dans le compte rendu.
7. Après la clôture, l'ancien titulaire peut utiliser le formulaire habituel.
8. « Bien reçu » (`reponse-presentation.ts`) n'est plus bloqué par une option close.
Vérifie tous les lecteurs de `appelEtat` et de `repriseMotif` (listes fermées, libellés, index unique partiel, tests de recensement).

## 2. Une seule fonction de début de fenêtre
La branche fusionnée a créé `A/reception-appel.ts`. Pour une présentation née d'un contact `appel_v4` déclaré à temps, la fenêtre commence à la RÉCEPTION DE LA DEMANDE, y compris après une réouverture. Étends-la à la COMMANDE SIGNÉE entre la demande et la déclaration : `A/regles.ts` (`commandeCouverte`), tous ses appels dans `A/passage-quotidien.ts`, `presentationPourEtablissement`, `etapeCommissions`, étape « commande signée », `dateEmissionOpposable`, et `src/server/qualiopi/financements/avoir-commission-apporteur.ts`. Une telle commande valide la réservation et ouvre la commission ; l'attribution va de la signature à la signature plus six mois. Le RANG entre deux apporteurs reste fondé sur la date de déclaration. Ne touche pas à la règle « propre entreprise de l'apporteur ».
Tests : signature avant la demande → rien ; entre demande et déclaration → validation, une commission, six mois ; déclaration tardive → rien ; devis antérieur à la demande → règle ordinaire ; autre apporteur réservataire → rien ; second passage → aucune seconde commission ; avoir → reprise correcte ; un cas par mode de validation (rendez-vous tenu, rendez-vous réservé).

## 3. Attribution en console
`A/attribution-appel.ts` : le refus vaut aussi pendant la PROPOSITION faite à un autre et pendant les priorités de 30 et 15 jours d'un autre. Il ne bloque pas le point 1.
Classe `A/attribution-appel.ts` dans `E/__tests__/echeance-appel-ecrivains.spec.ts` si ce n'est pas déjà fait, avec un motif qui prouve réellement la sûreté de CHACUNE de ses écritures, pas un motif de complaisance.

## Tests et verdict
Tests Postgres réels pour le point 1 (dont deux déclarations simultanées → une seule réservation ; contact du titulaire et déclaration d'un autre au même moment → le premier enregistré gagne) et pour le point 2. Pousse à chaque point terminé. À la fin, branche `verdict/appel-declaration-autre` avec `VERDICT.md` : tête, ce qui est fait, tests réellement lancés, réserves.
