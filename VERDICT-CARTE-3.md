# VERDICT CARTE-3 : les textes disent la vérité sur la page générique

Branche de code : `claude/carte-textes` (commit `17e4b3b6`), partie de `origin/main` (`ad96c5af`).
PR en brouillon : **non ouverte** (création bloquée par le mode automatique ; à ouvrir à la main, voir « Reste à faire »).

## Ce qui a changé

1. `src/content/legal.ts` (section « Page des collaborateurs sur notre site », ancre `page-des-collaborateurs` inchangée, FR et EN) : réécrite. Elle dit ce qui est mis en ligne et quand, ce qui n'est jamais affiché (nom de famille, ville, photo, adresse, téléphone, e-mail), la base légale (intérêt légitime, RGPD 6.1.f), l'opposition et le retrait à tout moment sans motif ni conséquence sur le contrat, la durée (jusqu'à la page finale, au retrait ou à la fin du contrat, plus de limite de 90 jours) et la page finale avec photo (seulement avec l'accord, RGPD 6.1.a). Le fichier ne porte ni date ni version de politique : rien à mettre à jour de ce côté (le commentaire de la section porte la date du 21/12/2026).
2. `src/features/apporteurs-reseau/page-provisoire-textes.ts` : `ACCORD_PROVISOIRE` et les textes v1 ne sont pas touchés. Ajout de `VERSION_POLITIQUE_PAGE_COLLABORATEURS_V2`, `POLITIQUE_PAGE_COLLABORATEURS_FR_V2` et `POLITIQUE_PAGE_COLLABORATEURS_EN_V2`, identiques à `legal.ts`. Les constantes `POLITIQUE_PAGE_COLLABORATEURS_FR` et `_EN` (v1) restent telles quelles.
3. `src/app/[locale]/equipe/questionnaire/[jeton]/page.tsx` : la phrase « rien n'est publié sans votre accord » est corrigée (cette page est celle de la page finale : photo et réponses seulement avec l'accord).
4. Test ajouté : `src/features/apporteurs-reseau/__tests__/politique-page-generique.spec.ts` (plus de promesse d'accord préalable pour la page générique, retrait à tout moment, pas de « 90 jours », pas de « apporteur », égalité avec la v2, v1 inchangée).

Contrôles : vitest ciblé (264 fichiers, 16 112 tests) vert ; Prettier, ESLint et `tsc --noEmit` (13 Go) verts.

## Autres phrases trouvées dans `src`, NON modifiées (logique, message envoyé, contrat)

| Fichier:ligne                                                                                                                                            | Ce que dit la phrase                                        | Pourquoi laissée                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------- |
| `src/lib/email/templates/equipe-collaborateur.tsx:19` et `:21`                                                                                           | « avec votre accord… » (préparer la page finale)            | message envoyé ; reste exact pour la page finale   |
| `src/features/apporteurs-reseau/page-provisoire-regles.ts:13`, `:47` (`DUREE_MAX_PROVISOIRE_JOURS = 90`), `:117`, `:150`, `:158`                         | limite de 90 jours dans la règle                            | fichier de logique (CARTE-2)                       |
| `src/features/apporteurs-reseau/page-provisoire.ts:315`, `passage-quotidien.ts:586`, `page-provisoire-espace.ts:30`, `carte-resolution.ts:42`            | commentaires et masquage « 90 jours »                       | logique                                            |
| `src/lib/equipe/provisoire-lecture.ts:7`, `:137`, `carte-source.ts:69`, `:101`, `:223`, `collaborateurs.ts:166`, `:223`, `provisoires-departement.ts:41` | idem                                                        | logique                                            |
| `src/features/apporteurs-reseau/avenant/texte-avenant-2-11.ts:79`, `:122`, `:124` et `avenant/resume-changements.ts:20`                                  | « si vous cochez la case prévue » ; case 22 ter facultative | avenant envoyé ; preuve                            |
| `src/features/apporteurs-reseau/page-provisoire-textes.ts` (`ACCORD_PROVISOIRE`, case et « Le retrait »)                                                 | « J'accepte qu'Axion-IA.com mette en ligne… »               | texte déjà proposé à la signature : jamais modifié |

Les 90 jours des autres fichiers cherchés (plans d'action, liens du portail, justificatifs) n'ont aucun rapport avec la page.

## Contrats et avenants (lecture seule)

| Version                     | Ce qui est dit de la page et du prénom publiés                                                                                                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.3, 2.4, 2.5, 2.6          | rien dans l'arbre actuel : leur texte n'y est plus (`contrat-v2.ts:41-43` renvoie à l'historique git pour la 2.6) ; l'annexe 1 commune est listée à `regles.ts:488-498` ; le texte de ces versions n'a pas été relu dans l'historique |
| 2.8                         | rien sur la page publiée. `contrat-v2.ts:195` (prénom et nom communiqués à la personne déclarée) et `:336` (prénom et initiale du filleul vus par le parrain) ne sont pas des publications                                            |
| 2.9                         | article 22 ter, `contrat-v2-9.ts:5`, `:21`, `:25` → `page-equipe-regles.ts:70-76` : page à son prénom, photo, retrait à tout moment, page retirée à la fin du contrat, case à cocher                                                  |
| 2.10                        | article 22 ter v2, `page-equipe-regles.ts:82-92` : « Si l'Apporteur le souhaite » (l. 86), retrait à tout moment sans motif (l. 89), page facultative (l. 91), accord par la case « Ma page » (l. 92) ; `contrat-v2-9.ts:16`, `:52`   |
| 2.11                        | texte 2.9 par remplacements contrôlés (`contrat-v2-11.ts:5`, `:14`, `:178`) : mêmes mots que la 2.9 sur la page ; rien de propre à la 2.11                                                                                            |
| Avenant 2.11                | `avenant/texte-avenant-2-11.ts:79`, `:122`, `:124` : page à son prénom avec photo, « si vous cochez la case prévue », retrait à tout moment                                                                                           |
| Avenant 2.8                 | `avenant/texte-avenant-2-8.ts` : rien sur la page                                                                                                                                                                                     |
| Avenant « Demandes reçues » | `avenant-page/texte.ts:42` : la Société peut retirer la page ; rien sur le prénom publié                                                                                                                                              |

**Écart à noter** : aucun contrat (2.9 à 2.11) ni avenant ne couvre la page générique sans case à cocher ; ils parlent de la page finale (photo, réponses) avec accord. La page générique repose donc, dans les textes, sur la politique (intérêt légitime) seulement.

## Reste à faire

- Ouvrir la PR en brouillon : `claude/carte-textes` → `main`, titre « fix(textes): page générique dès la signature, dite telle quelle (CARTE-3) ».
- Décider si les textes `ACCORD_PROVISOIRE` (case à la signature) doivent avoir une v2 : ils parlent encore d'un accord pour la page générique. Ce n'est pas dans le périmètre de CARTE-3 (texte proposé à la signature).
