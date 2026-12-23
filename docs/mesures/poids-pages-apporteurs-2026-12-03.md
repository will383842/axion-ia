# Mesure du poids des pages apporteurs et des 15 pages stratégiques (F8)

Date : 2026-12-03 · commit mesuré : `95d9e816` · build `next build --webpack --experimental-build-mode compile` (stubs ADR 0026) · mesure seule, aucun code applicatif modifié.

## Pourquoi l'ancien chiffre (132,6 Ko) était identique partout

1. `scripts/ci/mesure-poids-routes.mjs` lit `entryJSFiles` dans chaque `page_client-reference-manifest.js` ; avec Next 16.3.1 ce champ n'existe plus (`undefined`), la boucle ne rajoute donc rien.
2. Il ne reste que les 4 `rootMainFiles` (webpack, framework, main-app…) : le shell, 132,6 Ko gz, **identique pour les 617 routes** (reproduit à l'identique ici).
3. Ce chiffre mesurait le shell commun, pas les pages : il ne disait rien de leur poids propre ; le `?? {}` a masqué l'échec en silence.

## Méthode utilisée

Script : `docs/mesures/mesure-first-load-par-route.mjs`. Deux colonnes, qui encadrent la valeur réelle :

- **Plancher** = shell (132.6 Ko gz) + chunks propres `page/layout-*.js` de la route et de ses layouts. Ignore les chunks partagés découpés par webpack : sous-estime.
- **Estimation haute** = plancher + tous les chunks cités par `clientModules` du manifest de la route (gzip niveau 9, dédupliqués). Inclut des chunks chargés à la demande (`next/dynamic`, modales) : surestime. La vraie valeur de First Load se situe entre les deux ; elle ne se mesure exactement que dans le navigateur (onglet Network, JS au chargement).

Budget : 75 Ko gz par route (AGENTS.md ; /appel : 110 Ko). Écart = estimation haute − 75. **Même le shell seul (132.6) dépasse 75 Ko** : le budget par route n'est donc pas tenable sur cette définition (le shell est déjà une dette connue : cible 100 Ko, cliquet 139 Ko).

## Routes apporteur

| route                                                                 | plancher Ko gz | estimation haute Ko gz | écart vs 75 (haute) | chunks |
| --------------------------------------------------------------------- | -------------- | ---------------------- | ------------------- | ------ |
| `/(admin)/[adminPrefix]/apporteurs`                                   | 151.9          | 311.3                  | 236.3               | 44     |
| `/(admin)/[adminPrefix]/apporteurs/[id]`                              | 161.3          | 320.7                  | 245.7               | 46     |
| `/(admin)/[adminPrefix]/apporteurs/challenges`                        | 152.7          | 312.2                  | 237.2               | 46     |
| `/(admin)/[adminPrefix]/apporteurs/challenges/[id]`                   | 155.0          | 314.5                  | 239.5               | 47     |
| `/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes`            | 155.8          | 315.3                  | 240.3               | 49     |
| `/(admin)/[adminPrefix]/apporteurs/challenges/nouveau`                | 155.0          | 314.5                  | 239.5               | 47     |
| `/(admin)/[adminPrefix]/apporteurs/changements-de-compte`             | 152.7          | 312.2                  | 237.2               | 46     |
| `/(admin)/[adminPrefix]/apporteurs/changements-de-compte/[demandeId]` | 153.6          | 313                    | 238.0               | 47     |
| `/(admin)/[adminPrefix]/apporteurs/changements-de-compte/nouvelle`    | 153.6          | 313                    | 238.0               | 47     |
| `/(admin)/[adminPrefix]/apporteurs/commissions`                       | 154.1          | 313.6                  | 238.6               | 46     |
| `/(admin)/[adminPrefix]/apporteurs/commissions/journal`               | 154.9          | 314.4                  | 239.4               | 48     |
| `/(admin)/[adminPrefix]/apporteurs/entreprises`                       | 158.5          | 318                    | 243.0               | 46     |
| `/(admin)/[adminPrefix]/apporteurs/entreprises/annulations`           | 159.9          | 319.3                  | 244.3               | 48     |
| `/(admin)/[adminPrefix]/apporteurs/entreprises/file-attente`          | 160.2          | 319.7                  | 244.7               | 48     |
| `/(admin)/[adminPrefix]/apporteurs/modeles-emails`                    | 153.7          | 313.1                  | 238.1               | 46     |
| `/(admin)/[adminPrefix]/apporteurs/registre`                          | 152.7          | 312.2                  | 237.2               | 46     |
| `/(admin)/[adminPrefix]/apporteurs/releves`                           | 152.7          | 312.2                  | 237.2               | 46     |
| `/(admin)/[adminPrefix]/apporteurs/releves/[periode]`                 | 154.8          | 314.2                  | 239.2               | 47     |
| `/(admin)/[adminPrefix]/apporteurs/reprise-empreintes-iban`           | 152.7          | 312.2                  | 237.2               | 46     |
| `/(admin)/[adminPrefix]/imprimes/trame-apporteur`                     | 151.8          | 306.6                  | 231.6               | 45     |
| `/(admin)/[adminPrefix]/tunnels/apporteurs`                           | 153.3          | 308.1                  | 233.1               | 46     |
| `/appel/reserver`                                                     | 148.7          | 257.4                  | 182.4               | 34     |
| `/apporteur-affaires`                                                 | 148.2          | 248.6                  | 173.6               | 30     |
| `/apporteur-affaires-independant-formation-ia-entreprise`             | 150.3          | 250.6                  | 175.6               | 30     |
| `/apporteur-affaires/commissions`                                     | 150.5          | 250.9                  | 175.9               | 32     |
| `/apporteur-affaires/video`                                           | 156.8          | 260.2                  | 185.2               | 33     |
| `/apporteur-affaires/video/merci`                                     | 160.5          | 267                    | 192.0               | 36     |
| `/apporteur/dossier/[id]/[jeton]`                                     | 151.6          | 177.2                  | 102.2               | 16     |
| `/apporteur/dossier/[id]/[jeton]/aide`                                | 153.8          | 179.4                  | 104.4               | 18     |
| `/apporteur/dossier/[id]/[jeton]/avenant`                             | 154.7          | 180.3                  | 105.3               | 18     |
| `/apporteur/dossier/[id]/[jeton]/challenge`                           | 153.0          | 178.6                  | 103.6               | 18     |
| `/apporteur/dossier/[id]/[jeton]/challenge/reglement/[challengeId]`   | 154.5          | 180.1                  | 105.1               | 19     |
| `/apporteur/dossier/[id]/[jeton]/challenge/reglements`                | 154.5          | 180.1                  | 105.1               | 19     |
| `/apporteur/dossier/[id]/[jeton]/commissions`                         | 153.0          | 178.6                  | 103.6               | 18     |
| `/apporteur/dossier/[id]/[jeton]/documents`                           | 153.0          | 178.6                  | 103.6               | 18     |
| `/apporteur/dossier/[id]/[jeton]/entreprises`                         | 157.6          | 183.1                  | 108.1               | 18     |
| `/apporteur/dossier/[id]/[jeton]/factures`                            | 153.0          | 178.6                  | 103.6               | 18     |
| `/apporteur/dossier/[id]/[jeton]/ma-page`                             | 156.1          | 181.7                  | 106.7               | 18     |
| `/apporteur/dossier/[id]/[jeton]/mes-commissions`                     | 153.0          | 178.6                  | 103.6               | 18     |
| `/apporteur/dossier/[id]/[jeton]/outils`                              | 159.0          | 184.6                  | 109.6               | 18     |
| `/apporteur/dossier/[id]/[jeton]/stats`                               | 153.0          | 178.6                  | 103.6               | 18     |
| `/apporteur/dossier/compte/[demande]/[signature]`                     | 135.9          | 141.1                  | 66.1                | 10     |
| `/apporteur/dossier/retrouver`                                        | 135.2          | 140.4                  | 65.4                | 9      |

## 15 pages stratégiques

| route                             | plancher Ko gz   | estimation haute Ko gz | écart vs 75 (haute) | chunks |
| --------------------------------- | ---------------- | ---------------------- | ------------------- | ------ |
| `/`                               | 145.9            | 246.3                  | 171.3               | 28     |
| `/interventions`                  | absente du build | –                      | –                   | –      |
| `/interventions/essentielle`      | absente du build | –                      | –                   | –      |
| `/audit`                          | 155.5            | 264.9                  | 189.9               | 32     |
| `/audit/flash`                    | absente du build | –                      | –                   | –      |
| `/implementation`                 | 146.4            | 252.3                  | 177.3               | 31     |
| `/cas-concrets`                   | 148.0            | 253.6                  | 178.6               | 31     |
| `/methodologie`                   | 146.7            | 247.1                  | 172.1               | 30     |
| `/comparaisons`                   | 146.5            | 251.3                  | 176.3               | 31     |
| `/stack-ia`                       | 146.5            | 251.3                  | 176.3               | 31     |
| `/implantations`                  | 146.3            | 252.3                  | 177.3               | 31     |
| `/implantations/[region]`         | 146.7            | 252.7                  | 177.7               | 32     |
| `/implantations/[region]/[ville]` | 147.3            | 257.7                  | 182.7               | 35     |
| `/reserver`                       | absente du build | –                      | –                   | –      |
| `/contact`                        | 146.3            | 285.7                  | 210.7               | 34     |

## Lecture

- Toutes les routes mesurées dépassent 75 Ko gz, même au plancher (le shell pèse 132.6 Ko).
- Espace apporteur connecté (`/apporteur/dossier/...`) : plus léger que les pages publiques (≈ 177–185 Ko haute) ; la plus lourde est `outils` (184,6) puis `entreprises` (183,1).
- Pages publiques apporteur (`/apporteur-affaires*`) : 249–267 Ko haute, comparables aux autres pages publiques ; `/contact` (285,7) est la plus lourde des pages stratégiques mesurées.
- Grosses causes : shell commun (132.6 Ko), puis ~100 Ko de chunks cités par le layout `[locale]` et communs à toutes les pages publiques (écart haute − plancher quasi constant ; composants exacts non identifiés dans cette mesure).
- Absences : pas de route `espace-apporteur*`, `devenir-apporteur*` ni `/appel/apporteur` ; `/reserver` est absente du build (page supprimée) ; `/interventions`, `/interventions/essentielle` et `/audit/flash` n'ont pas de route propre dans ce build.
