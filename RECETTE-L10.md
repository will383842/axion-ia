# RECETTE-L10 : script de recette Playwright des pages apporteurs (en production)

Crée une branche `test/recette-l10-apporteurs` à partir de origin/main. Ouvre une PR en BROUILLON, titre « test(e2e): recette des pages apporteurs en production ».
Écris `tests/e2e/recette-prod/apporteurs-l10.spec.ts`. Il lit `RECETTE_BASE_URL` (par défaut https://axion-ia.com) et ne fait QUE DES LECTURES : aucun formulaire envoyé, aucune connexion, aucun mot de passe.
Ajoute un `playwright.recette.config.ts` (ou un projet dans la configuration existante) qui ne tourne JAMAIS en CI par défaut. Exemple : `testIgnore` hors de ce projet, ou bien `test.skip` si `RECETTE_BASE_URL` est absente en CI. Ne touche pas `ci.yml`.

Vérifications, chacune à 390 px ET à 1440 px :
1. `/fr/equipe` répond 200. Chaque portrait de collaborateur pointe vers une adresse `-l2` (pas de 301). Chaque image a un alt non vide.
2. La page de chaque collaborateur listé sur le hub répond 200. Sur le portrait principal, le bas de l'image (où est le logo) est visible : compare la taille affichée et le cadre. Le rapport du cadre doit être 4/5 à 2 % près, ou bien `object-position` est ancré en bas.
3. JSON-LD Person : il contient `worksFor` avec l'@id `#organization`. L'image du JSON-LD est la même adresse que l'image og.
4. La page d'un apporteur générique ou inconnu (`/fr/equipe/n-existe-pas-recette`) : redirection 307 vers Axion-IA.com, jamais 404.
5. `sitemaps/images-equipe.xml` : chaque `<image:loc>` répond 200 sans redirection.
6. Les photos -l2 répondent 200 en image/webp ou avif.
7. Le formulaire de contact d'une page apporteur est présent et visible, SANS l'envoyer.
8. Aucune erreur de console sur ces pages.

Lance le script UNE fois contre la production. S'il manque un navigateur, fais `pnpm exec playwright install chromium`. Note les résultats réels.
- Si des points échouent parce que #4295, `fix/logo-photo-cadre-4-5` ou `fix/seo-pages-equipe` ne sont pas encore en ligne : ce n'est pas une faute du script. Marque-les « attendu après mise en ligne ».
- Lance tsc, Prettier et ESLint sur les fichiers ajoutés. Fais UNE poussée, jamais `--no-verify`. La PR reste en brouillon.
- Si un plugin ou un hook refuse un appel : ne contourne pas, arrête-toi et dis-le.
N'écris aucun nom de personne dans le code ni dans la PR. Pour le slug réel, lis le hub à l'exécution plutôt que de le coder en dur.
Rapport dans `verdict/recette-l10`, fichier RAPPORT.md : le numéro de la PR, la commande exacte pour relancer le script, et le résultat point par point avec les largeurs testées.
