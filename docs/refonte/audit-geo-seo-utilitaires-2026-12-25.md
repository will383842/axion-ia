# Relevé GEO et SEO : carrières, usages et utilitaires (25/12/2026)

Mesuré sur les métadonnées servies et le HTML rendu des corps v2027 (126 pages), sans navigateur ni base de données.
Règles verrouillées par `tests/unit/refonte/geo-seo-utilitaires/conformite.spec.tsx`.

Règles : titre servi de 45 à 62 caractères (marque comprise), description de 130 à 160, les deux uniques ; un seul h1 ;
pages indexées : « En bref » (`data-en-bref`) de 2 à 4 phrases ; WebPage avec `dateModified` et `speakable`, un
BreadcrumbList ; FAQPage seulement si chaque question et chaque réponse sont visibles.

État final, partout : un seul h1, aucune image sans texte de remplacement (les seuls `alt` vides sont des décors et des
vignettes), aucune FAQPage en double. Aucun `index` / `noindex` changé.

## Page par page

« avant → après » quand la longueur a changé. Liens : adresses internes distinctes dans le corps.

| Page                                            | Indexée | Titre   | Description | Phrases « En bref » | `speakable` | FAQPage | Liens | Ce qui a été fait                                                                                                                                      |
| ----------------------------------------------- | ------- | ------- | ----------- | ------------------- | ----------- | ------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/carrieres`                                    | oui     | 46      | 140         | 2                   | oui         | oui     | 10    | « En bref » ajouté (une seule phrase d’accroche au téléphone et à l’ordinateur, deux versions avant) ; description et renvoi au fil ajoutés au JSON-LD |
| `/carrieres/candidature-spontanee`              | non     | 36      | 76          | 2                   | oui         | non     | 2     | WebPage et lien vers les offres ajoutés. Titre et description : à corriger dans `page.tsx`                                                             |
| `/ce-que-l-ia-fait`                             | oui     | 53      | 153         | 3                   | oui         | oui     | 23    | conforme, rien changé                                                                                                                                  |
| `/ce-que-l-ia-fait/trier-les-e-mails`           | oui     | 42 → 57 | 150         | 2                   | oui         | oui     | 15    | titre allongé                                                                                                                                          |
| `/ce-que-l-ia-fait/veille-appels-d-offres`      | oui     | 51      | 154         | 3                   | oui         | oui     | 12    | conforme, rien changé                                                                                                                                  |
| `/ce-que-l-ia-fait/tableaux-de-bord-sans-excel` | oui     | 58      | 150         | 2                   | oui         | oui     | 15    | conforme, rien changé                                                                                                                                  |
| `/accessibilite`                                | oui     | 42      | 144         | 3                   | oui         | non     | 5     | « En bref », `speakable` et deux liens ajoutés. Titre : à corriger dans `page.tsx`                                                                     |
| `/corrections`                                  | oui     | 48      | 152         | 4                   | oui         | oui     | 6     | conforme, rien changé                                                                                                                                  |
| `/plan-du-site`                                 | oui     | 51      | 149         | 2                   | oui         | non     | 54    | conforme, rien changé                                                                                                                                  |
| `/recherche`                                    | non     | 56      | 112 → 154   | –                   | oui         | non     | 21    | description allongée, `speakable` ajouté                                                                                                               |
| `/retrouvez`                                    | oui     | 57      | 152         | 3                   | oui         | oui     | 4     | conforme, rien changé                                                                                                                                  |
| `/memo-isere`                                   | oui     | 60      | 152         | 3                   | oui         | oui     | 4     | conforme, rien changé                                                                                                                                  |
| `/indeed`                                       | non     | 59      | 138         | 4                   | non         | non     | 2     | landing d’annonce : pas de JSON-LD, liens limités au tunnel (voulu)                                                                                    |
| `/diagnostic`                                   | oui     | 53      | 153         | 2                   | oui         | oui     | 5     | conforme, rien changé                                                                                                                                  |
| `/demande-devis`                                | oui     | 45      | 135         | 2                   | oui         | oui     | 7     | conforme, rien changé                                                                                                                                  |
| `/audit/demande`                                | oui     | 51      | 148         | 3                   | oui         | oui     | 7     | conforme, rien changé                                                                                                                                  |
| `/sous-processeurs`                             | oui     | 54      | 147         | 2                   | oui         | oui     | 6     | « En bref » porté par le bloc du même nom, plus par l’accroche d’une phrase                                                                            |
| `/questionnaire-barometre-ia-2027`              | non     | 49      | 146         | 4                   | non         | non     | 0     | diffusé par lien, `nofollow` : ni JSON-LD ni lien sortant (verrouillé par un test)                                                                     |
| `/faq`                                          | oui     | 58      | 129 → 148   | 2                   | oui         | oui     | 105   | description allongée                                                                                                                                   |
| `/faq/par-thematique`                           | oui     | 59      | 150         | 2                   | oui         | non     | 13    | JSON-LD : graphe de l’image remis à plat (il était imbriqué, donc illisible)                                                                           |
| `/faq/ai-act`                                   | oui     | 54      | 153 → 154   | 3                   | oui         | oui     | 11    | description réécrite : elle était coupée par « … »                                                                                                     |
| `/faq/par-thematique/general`                   | oui     | 55      | 154         | 3                   | oui         | oui     | 38    | conforme, rien changé                                                                                                                                  |
| `/faq/par-thematique/interventions`             | oui     | 52      | 153         | 2                   | oui         | oui     | 22    | conforme, rien changé                                                                                                                                  |
| `/faq/par-thematique/implementation`            | oui     | 57      | 142         | 2                   | oui         | oui     | 30    | « En bref » passé d’une à deux phrases                                                                                                                 |
| `/faq/par-thematique/audit`                     | oui     | 49      | 131         | 3                   | oui         | oui     | 21    | conforme, rien changé                                                                                                                                  |
| `/faq/par-thematique/pricing`                   | oui     | 48      | 148         | 2                   | oui         | oui     | 17    | conforme, rien changé                                                                                                                                  |
| `/faq/par-thematique/process`                   | oui     | 54      | 152         | 2                   | oui         | oui     | 22    | conforme, rien changé                                                                                                                                  |
| `/faq/par-thematique/sites-web`                 | oui     | 56      | 147         | 2                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |
| `/faq/par-thematique/un-a-un`                   | oui     | 51      | 132         | 2                   | oui         | oui     | 17    | conforme, rien changé                                                                                                                                  |
| `/secteurs`                                     | oui     | 51      | 157 → 141   | 2                   | oui         | oui     | 16    | description réécrite : elle était coupée par « … »                                                                                                     |
| `/secteurs/comptabilite_finance`                | oui     | 48      | 150         | 3                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |
| `/secteurs/btp_immobilier`                      | oui     | 45      | 145         | 3                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |
| `/secteurs/restauration_hotellerie`             | oui     | 44 → 46 | 154         | 3                   | oui         | oui     | 16    | titre allongé                                                                                                                                          |
| `/secteurs/sante_medecine`                      | oui     | 55      | 150         | 3                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |
| `/secteurs/juridique`                           | oui     | 52      | 146         | 3                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |
| `/secteurs/commerce_retail`                     | oui     | 51      | 155         | 3                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |
| `/secteurs/industrie_logistique`                | oui     | 51      | 154         | 3                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |
| `/secteurs/artisanat_services`                  | oui     | 50      | 147         | 3                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |
| `/secteurs/rh_recrutement`                      | oui     | 47      | 151 → 153   | 3                   | oui         | oui     | 16    | description réécrite : elle était coupée par « … »                                                                                                     |
| `/secteurs/collectivites_public`                | oui     | 48      | 149         | 3                   | oui         | oui     | 16    | conforme, rien changé                                                                                                                                  |

### Pages non mesurées par le test

| Page                                                   | État                                                                                                                                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/carrieres/[slug]`                                    | Le résumé de l’offre porte `data-en-bref`. Titre, description, JobPosting et WebPage viennent de `page.tsx` et de la base : non changés, longueurs réelles non mesurées |
| `/espace-ressources` et `/espace-ressources/connexion` | Espace privé, `noindex, nofollow` : lu, un seul h1 par écran, rien changé, aucun JSON-LD (voulu)                                                                        |
| `/demande-devis/confirmation`                          | `noindex`, page après envoi : rien changé                                                                                                                               |
| `/secteurs/[secteur]/[activite]`                       | `noindex`, canonique vers la fiche secteur : rien changé                                                                                                                |

### Fiches de la FAQ (86)

- Titres : 60 étaient hors bornes, tous vont de 45 à 62 maintenant. Le h1 reste la question complète.
- Descriptions : 20 hors bornes et 58 coupées par « … ». Chaque fiche a maintenant la sienne, tirée de sa réponse
  (`faq/_v2027/metas-fiches-2027.ts`), de 132 à 158 caractères.
- « En bref » : 28 fiches n’avaient qu’une phrase. La règle prend maintenant deux phrases tant qu’elles tiennent en 62 mots :
  la bulle du premier écran s’allonge sur ces fiches, aucun mot de la réponse n’est ajouté ni retiré. Deux fiches gardent
  une phrase : `livrables-audit-ia` (une seule longue phrase) et `site-internet-intelligent-definition` (67 mots à deux).

## À faire dans des fichiers hors de ce lot

| Fichier                                    | Correctif                                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `carrieres/candidature-spontanee/page.tsx` | Titre de 36 caractères et description de 76, avec un tiret long. Page `noindex` : peu d’effet                                  |
| `accessibilite/page.tsx`                   | Titre de 42 caractères. Le JSON-LD est complété dans le corps : à remonter dans la page                                        |
| `carrieres/[slug]/textes-offre.ts`         | Titre borné à 60 et description à 150, sans minimum : une offre au texte court reste sous 45 et 130                            |
| `espace-ressources/layout.tsx`             | Titre de 32 caractères. Espace privé : sans effet sur la recherche                                                             |
| Dates par route (`src/lib/seo`)            | `dateModified` de `/carrieres` (11/11/2026) et de `/recherche` (19/08/2026) ne vient pas du corps v2027 et date d’avant ce lot |

## Points à relire

- Fiches de la FAQ passées à deux phrases : hauteur de la bulle au téléphone, non vue dans un navigateur.
- « En bref » de l’accessibilité : repris de la déclaration. Le jour où l’audit de conformité est fait, corriger aussi
  `CorpsAccessibilite.tsx`.
