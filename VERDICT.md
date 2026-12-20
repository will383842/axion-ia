# Verdict — relecture de la PR #4230, angle global

Tête relue : `574cc73d058562a17d3d209caef50910da31a44f` (branche `claude/repli-axion-sans-apporteur`).
Aucun fichier de la PR n'est modifié ; cette branche ne contient en plus que ce `VERDICT.md`.

## Verdict : À CORRIGER

Le cœur est juste : plus aucune 404 sous `/fr/equipe/<slug>` en français, le renvoi part bien en en-tête HTTP
avec `#formulaire`, aucune demande tapée n'est perdue, aucun texte interdit. Deux points contredisent
cependant directement les décisions du 20/12 ou le budget de performance du dépôt.

## Constats

### 1. [À CORRIGER] Le code HTTP laisse deviner l'état de la personne

- `src/lib/equipe/repli-fiche.ts:59` (avec `src/lib/equipe/repli-fiche-regles.ts`, `RETRAITS_DEFINITIFS`).
- Scénario : une même adresse de fiche répond **308** si la fin est « certaine » (fin de contrat, démission,
  purge, effacement) et **307** sinon (blocage, dépublication console, retrait du réseau, retrait par la
  personne, adresse inconnue). Un visiteur qui lit le code de réponse (outil de développement, `curl`, outil SEO)
  distingue ainsi « contrat terminé ou départ » de « bloqué ou suspendu », et « a existé et est parti » de
  « n'a jamais existé ». La décision dit : le client ne doit pas pouvoir deviner l'état ; la relecture demandée
  cite le code de réponse comme canal de fuite.
- Second effet : un 308 est gardé sans limite par le navigateur ; si une personne revient plus tard sous la même
  adresse, les visiteurs déjà passés ne verront jamais sa page.
- Correctif : un seul code pour toute fiche non servie : **307 partout** (`allerAuRepli` appelle toujours
  `redirect`, `lireNatureRepli` et `RETRAITS_DEFINITIFS` deviennent inutiles, les tests « 308 » passent à 307).
  Le coût SEO est faible : la cible est une seule page déjà indexée, et un 307 durable finit traité comme un
  renvoi par les moteurs. Si Will tient au 308, le documenter comme une exception assumée à la règle
  « ne pas deviner l'état ».

### 2. [À CORRIGER] La ligne discrète décale le formulaire à l'arrivée (CLS ≠ 0)

- `src/app/[locale]/contact/page.tsx:292` et `src/app/[locale]/contact/_v2027/Corps.tsx:37`.
- Mesure réelle (serveur de développement, base factice, Chromium, 390 × 844) : arrivée sur
  `/fr/equipe/<adresse inconnue>` → renvoi vers `/fr/contact?depuis=relais-equipe#formulaire` → **un décalage
  de mise en page de 0,035** ; le formulaire descend de 380,6 px à 439,1 px, soit 58,5 px = hauteur de la ligne
  (46,5 px sur deux lignes à cette largeur) + `mb-3` (12 px). En 1440 × 900 : 0,004. Sans le fragment
  (`/fr/contact`) : aucun décalage. Cause : la pseudo-classe `:target` n'est posée qu'au moment du défilement
  vers le fragment, après une première peinture où la ligne est masquée.
- Le budget du dépôt exige CLS = 0, et le plan suivi prévoyait de retirer la ligne si un décalage apparaissait.
  Le test `tests/e2e/equipe-repli-contact.spec.ts:40` (`toBe(0)`) n'a jamais été joué ; il est probable qu'il
  rougisse.
- Mesure faite en mode développement : à confirmer sur un build de production, mais le décalage mesuré est
  exactement la hauteur de la ligne, ce n'est pas du bruit.
- Correctif au choix, sans JavaScript :
  a) **afficher la ligne toujours** (retirer `hidden group-target:block`) : le texte est neutre et vrai aussi pour
  le formulaire ordinaire de `/contact`, aucun décalage, aucun indice sur l'origine du visiteur ;
  b) ou la retirer, comme le plan le prévoyait.
  Ne pas réserver la place avec `invisible` : un blanc de 58 px sur la page ordinaire.

### 3. [Réserve] `?depuis=equipe-<slug>` rattache encore une demande à une personne partie

- `src/server/equipe/demandes/copie-interne.ts:50` (`resoudreMembreDepuisSource`), utilisé par
  `src/features/unified-contact/traiter.ts:391` et `:504`.
- Scénario : un lien `/fr/contact?depuis=equipe-<slug>` (renvoi de la sous-page quand l'interrupteur est éteint,
  ou adresse gardée en favori) est ouvert alors que la personne n'est plus active mais que sa page est encore
  `publie` (fenêtre avant le retrait). La demande reçoit l'origine « page de … · apporteur … » et la copie
  interne est envoyée, alors que la fiche et l'action « Écrire à » renvoient déjà vers Axion-IA.com seule.
  Défaut antérieur à la PR, mais la PR ajoute un émetteur de ce paramètre (`cibleContactActif`).
- Correctif : dans `resoudreMembreDepuisSource`, refuser si `collaborateurSollicitable(apporteurId)` est faux ou
  lève (échec fermé, comme l'action). Test : apporteur non sollicitable → `null`, demande gardée sans rattachement.

### 4. [Réserve, hors lot assumé] Listes, plans du site et JSON-LD pendant la fenêtre

- Tant que la ligne reste `publie` après la fin du contrat (retrait en échec ou en attente du passage quotidien),
  la fiche figure encore dans `/fr/equipe`, la carte, le plan du site et les listes JSON-LD, et mène à un 307.
  Pas de 404, pas de texte : conforme à la décision, mais un plan du site qui liste une adresse redirigée est un
  signal SEO faible. Le plan l'a classé hors lot ; à garder en suite.

### 5. [Mineur] Temps de réponse

- Adresse inconnue bien formée : deux lectures (ligne puis empreinte) ; fiche retirée : une lecture. L'écart est
  de l'ordre d'une requête et l'ISR (`revalidate = 3600`, `dynamicParams = true`) met la réponse en cache après
  le premier passage. Pas de correctif nécessaire si le constat 1 est corrigé (les deux chemins peuvent alors
  ne plus rien lire du tout et renvoyer directement en 307).

## Ce qui est vérifié et bon

- En-tête HTTP réel (serveur de développement, base factice) : `/fr/equipe/<inconnue>`, `/fr/equipe/<mal formée>`,
  `/fr/equipe/<inconnue>/contact` → **307**, `location: /fr/contact?depuis=relais-equipe#formulaire` (le
  fragment est bien conservé) ; aperçu à jeton invalide → 307 vers `/fr/equipe/<slug>`.
- Ligne absente sur `/fr/contact` sans fragment ; présente à l'arrivée par le renvoi ; pas de chevauchement avec
  l'en-tête fixe (ligne à 120 px, en-tête à 64 px en mobile) ; texte sans mot interdit, ni `role="alert"` ni
  `aria-live`, lu dans l'ordre par un lecteur d'écran.
- CSS : Tailwind 4.3.3 génère bien `.group-target\:block:is(:where(.group):target *)`.
- Pas de redirection ouverte : toutes les cibles sont des chemins fixes ou un slug passé par `slugBienForme`
  ou lu en base.
- Action « Écrire à » : repli vers Axion-IA.com seule (source `relais-equipe`, aucun rattachement, accusé neutre,
  pas de commission) pour fiche retirée, déplacée, inconnue, apporteur non sollicitable, lecture en échec et
  interrupteur éteint. Champs invalides et anti-spam gardent leurs erreurs.
- Préavis, pause, provisoire : page servie, inchangée. Locale `en` : seule 404 restante, jamais vue d'un client
  (le proxy renvoie avant).
- Aucun `.delete(`, aucune migration, aucun interrupteur allumé, aucune dépendance ajoutée.

## Tests lancés (résultats réels)

- `vitest run` sur `src/app/[locale]/equipe`, `src/app/[locale]/contact`, `src/features/unified-contact`,
  `src/lib/equipe`, `tests/unit/equipe/repli-textes-refuses.spec.ts`, `tests/unit/ci/equipe-jamais-404.spec.ts` :
  **117 fichiers, 1417 tests verts**.
- `tests/unit/ci` en entier + `tests/unit/a11y/structure-document.spec.ts` : **251 fichiers verts, 1 ignoré
  (2289 tests verts, 11 ignorés)**.
- Contrôle HTTP et navigateur (Chromium, 390 × 844 et 1440 × 900) sur `next dev` avec la base factice : voir
  constats 2 et « vérifié ». E2E Playwright de la PR non joués (pas de base de données ni de build de production
  dans cet environnement).
