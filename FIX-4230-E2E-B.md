# FIX-4230-E2E-B : 2 vrais échecs e2e sur #4230 (branche claude/repli-axion-sans-apporteur)

CI Gate B, tranche 3, job 156368544262. Les 2 échecs se reproduisent à chaque reprise, ce ne sont pas des tests instables :

1. `tests/e2e/equipe-repli-contact.spec.ts:16`, « l'arrivée par `#formulaire` ne décale pas la page (CLS = 0) » : attendu 0, reçu 0.000926845815774636.
   Trouve QUEL élément bouge : mets en place un `PerformanceObserver` sur `layout-shift` qui journalise les `sources`. La cause probable est un bloc rendu après coup dans la page de contact de l'apporteur ou dans le formulaire court v2027 (#4282) : texte du repli, bandeau, image sans dimensions, police.
   Corrige la CAUSE dans le composant : place réservée, dimensions fixes, ou rendu côté serveur. Ne relâche JAMAIS le seuil du test : CLS = 0 est un budget de Will.
2. `tests/e2e/equipe-hubs-type.spec.ts:197`, « nouveau type en console → hub sans déploiement, seuil de 2, collision, ancienne adresse ». Ligne 238 : `robots` de `/fr/equipe/${HUB}` attendu « noindex », reçu « index, follow ».
   Cherche ce que cette PR a changé dans `src/app/[locale]/equipe/[slug]/page.tsx` (generateMetadata, hubs par type, repli). Sous le seuil de 2, le hub doit rester en noindex et hors du sitemap.
   Si c'est le test qui ne suit plus une décision voulue de la PR, relis les décisions : un apporteur parti ou un hub retiré renvoie en 307 vers Axion-IA.com, jamais de 404. Choisis le comportement juste, et justifie-le dans le rapport.

## Règles
- Branche : `claude/repli-axion-sans-apporteur`. Fusionne d'abord `origin/main`.
- Joue ces 2 specs e2e en local si c'est possible. Sinon, joue les tests unitaires de `src/app/[locale]/equipe` et de `src/lib/equipe`, et ajoute un test unitaire qui garde le noindex sous le seuil.
- tsc, ESLint et Prettier doivent être propres. Fais UNE seule poussée, jamais avec `--no-verify`.
- Écris le rapport dans `verdict/fix-4230-e2e-b`, fichier RAPPORT.md : la tête poussée, la cause de chaque échec et les résultats réels des tests.
