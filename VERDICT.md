# Verdict relecture PR #4230 — angle sécurité et données

Tête relue : `574cc73d058562a17d3d209caef50910da31a44f` (branche `claude/repli-axion-sans-apporteur`).

## Verdict : BON AVEC RÉSERVES

Pas de redirection ouverte, pas de donnée personnelle ajoutée aux journaux, demande bien enregistrée. Deux réserves sur la fuite d'état ; la première contredit la décision « le client ne doit pas pouvoir deviner l'état ».

## Constats

### 1. [Réserve] Le code 308 / 307 distingue encore deux familles d'états

`src/lib/equipe/repli-fiche.ts:55-61` (`allerAuRepli`) et `src/lib/equipe/repli-fiche-regles.ts:20-35` (`natureRepli`).

- Scénario : un visiteur (ou un robot) compare la même cible `/fr/contact?depuis=relais-equipe#formulaire` selon l'adresse. 308 = fin certaine (fin de contrat, démission, purge, effacement). 307 = le reste (blocage, retrait console, retrait par la personne, jamais publiée, faute de frappe). Il peut donc deviner « parti pour de bon » contre « autre chose ». Le 200 contre 30x distingue aussi « actif » du reste, ce qui est inévitable.
- Impact : fuite d'état à faible débit, mais exactement ce que la décision interdit. Un 308 est aussi gardé par les navigateurs.
- Correctif : un seul code pour tous les états non servis. 307 partout, ou 308 partout, y compris pour un slug inconnu. Le plan a choisi 308 par prudence SEO ; l'alternative est de n'émettre 308 que sur une adresse dont l'état n'est pas déductible (aucune).

### 2. [Réserve, faible] Le rattachement par `?depuis=equipe-<slug>` ne contrôle pas l'activité de l'apporteur

`src/server/equipe/demandes/copie-interne.ts:50-66` (`resoudreMembreDepuisSource`, non modifié par la PR) : retrouve le membre sans appeler `collaborateurSollicitable`. Une adresse fabriquée à la main pour un apporteur parti dont la page est encore `publie` (fenêtre de retrait en échec) donnerait une copie interne et un `pageDe` au lieu du repli neutre. Le visiteur ne voit rien de plus (même accusé), mais la demande est attribuée à une personne partie. Correctif : y refuser si `collaborateurSollicitable(apporteurReseauId)` est faux (hors lot si Will préfère).

### 3. [Information] Temps de réponse

Les chemins parti et actif diffèrent peu côté serveur (fiche : ISR ; redirection avant tout rendu). Pas de différence mesurable ni de message distinct. Aucune action.

## Points vérifiés, sans défaut

- Redirections : la cible est une constante (`CIBLE_REPLI`) ; `slugBienForme` borne le slug (`/^[a-z0-9]+(-[a-z0-9]+)*$/`, 120 car.) avant tout usage dans une URL (`cibleContactActif`, aperçu). Aucune valeur libre du visiteur dans le `Location`. Pas de redirection ouverte.
- Aucun texte « résilié / suspendu / bloqué / retiré » ni prénom dans les renvois ; message d'erreur de l'action neutre (« L'envoi a échoué »), identique pour slug mal formé.
- Action « Écrire à » (`src/features/unified-contact/actions-equipe.ts`) : `source` du navigateur écrasée (`relais-equipe`, sans prénom) ; `repliAxion` n'attribue ni ligne de demande, ni e-mail à la personne, ni commission ; le message tapé n'est pas perdu, il est enregistré (`details.source`) et visible dans la console comme demande de contact. Les tests de non-attribution passent.
- Journaux : aucune nouvelle ligne `console.*` avec donnée personnelle dans le diff ; les journaux existants (`traiter.ts:668`) n'impriment qu'un code court.
- `apporteurDeLaFiche` ne sort pas l'identifiant d'apporteur dans l'objet de rendu. Pas de `.delete(` ajouté.

## Tests lancés (résultats réels)

`pnpm vitest run` sur `repli-fiche-regles`, `repli-fiche`, `repli-textes-refuses`, `tests/unit/ci/equipe-jamais-404`, et `src/features/unified-contact` : 12 fichiers, 107 tests verts. E2E non joués (pas de base ni de serveur). Pas de test de la fuite 308/307 (voir constat 1).
