# Revue d'intégration — PR 3758 (`feat/accueil-carte-equipe`)

Relecture en lecture seule de `git diff origin/main...origin/feat/accueil-carte-equipe` (6 fichiers, +346/−1). CI verte.

## Verdict : **A CORRIGER**

### Bloquant : le retrait d'accord n'atteint pas l'accueil

La PR fait apparaître des collaborateurs sur `/fr`, mais aucun chemin de retrait ne revalide `/fr`.

1. **`src/lib/equipe/chemins-publics.ts:30-32`** : `cheminsPublicsFiche` ne contient pas `"/fr"`. C'est la liste unique utilisée par `revaliderFicheEquipe` (action serveur) et par `revaliderFicheDepuisLeWorker`.
   - Côté action serveur, `revalidateTag("carte-collaborateurs")` invalide le cache d'origine de l'accueil, mais l'edge Cloudflare n'est pas purgée pour `/fr`. Le prénom et la ville restent donc servis jusqu'à l'expiration du `s-maxage`.
   - Correctif : ajouter `"/fr"` juste après `"/fr/equipe"`, tôt dans la liste à cause du plafond de 30 URL par purge.
2. **`src/lib/equipe/revalider-distant.ts:24-25`** (chemin du **worker** : retrait d'une page d'équipe, `page-equipe-retrait.ts:113`, et rattrapage `retenterRevalidations`) : le POST vers `/api/internal/revalidate` n'envoie que `paths` et aucun `tags`. L'étiquette `carte-collaborateurs` n'est donc jamais expirée par le worker. Même si `/fr` est revalidé, la page se reconstruit à partir de l'entrée `unstable_cache` `["equipe-accueil","v1"]`, qui contient encore la personne retirée, pendant jusqu'à 1 h (`REVALIDATE_CARTE_S`), puis jusqu'à 1 h d'ISR de plus.
   - Correctif : ajouter `tags: [ETIQUETTE_CARTE_COLLABORATEURS]` au corps, ce que la route interne accepte déjà (`route.ts:110`). La correction du point 1 couvre les chemins.
   - À ajouter : un test qui vérifie que `/fr` figure dans `cheminsPublicsFiche` et que le corps du POST du worker porte l'étiquette.

(Ce défaut du worker existait déjà pour les cartes du hub. La PR l'étend à la page la plus vue du site.)

## Points vérifiés, conformes

- **Aucun nom de famille ni photo** : `FichePublique.nom` contient le prénom seul. `CarteFrance` n'affiche la photo que dans les mini-fiches (`miniFiches`), qui restent coupées : `EquipePartoutEnFrance.tsx:60` ne passe pas cette option.
- **Filtre public** : `membresIndexablesEquipe` (même filtre que le plan des pages et le hub) puis `fichesCarteDepuisPoints` (même construction que la carte du hub). Williams, Manon et les slugs techniques sont exclus, et la ville masquée est respectée.
- **Aucun JS client** : aucun `"use client"` ajouté. `CarteFrance` et `Link` sont rendus côté serveur.
- **CLS** : le cadre de la carte réserve sa place avec `aspect-ratio`, et la section se trouve sous la ligne de flottaison.
- **Mobile 360 px** : en-tête en `flex-wrap`, carte en `w-full`, liste sur une colonne sous 700 px.
- **Base absente au build** : le stub rend `[]`, la section ne s'affiche pas (`return null`). L'accueil a `revalidate = 3600`, et `revaliderPagesEquipeApresMiseEnLigne` expire l'étiquette après la mise en ligne : la page se régénère ensuite.
- **Vocabulaire** : textes « collaboratrices et collaborateurs », « Voir toute l'équipe », légende « Collaborateurs / Partenaires ». Aucun des mots interdits (apporteur, indépendant, réseau, commercial) n'est affiché. `categorie === "apporteur"` n'est qu'une clé interne.
