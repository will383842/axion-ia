# Carte de France : le socle

UNE géographie, UN composant. Tout le site et la console passent par ici.

| Quoi                                                                                                            | Où                                                                                    |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Référentiel : 18 régions, 101 départements, collectivités d'outre-mer (codes INSEE, noms, slugs, rattachements) | `src/lib/carte-france/referentiel.ts`                                                 |
| Tracé : contour, régions, départements, encarts d'outre-mer (IGN Admin Express, Licence Ouverte Etalab)         | `src/lib/carte-france/trace-*.ts`, générés par `tools/carte-france/generer-trace.mjs` |
| Zoom sur un département (calculé depuis le tracé)                                                               | `src/lib/carte-france/zoom-departement.ts`                                            |
| Composant à calques                                                                                             | `CarteSocle.tsx`                                                                      |
| Usages prêts à l'emploi                                                                                         | `CarteFranceUnique.tsx` (`regions`, `collaborateurs`), `CarteRegions` (apporteurs)    |

## Ajouter un usage

1. Calculer vos données côté serveur (zones, présences) : jamais de liste de régions ou de départements écrite à la main, lire le référentiel (`REGIONS_REF`, `DEPARTEMENTS_REF`, `regionDuDepartement`).
2. Rendre `<CarteSocle>` avec les calques utiles :
   - `niveau="region" | "departement"` + `zones=[{ code, etat | couleur, titre, href }]` : une couleur ou un état par zone (la région se désigne par son slug, le département par son code) ;
   - `reperes=[{ slug, zone, present, libelle }]` : ronds posés sur une zone, ou à `x`, `y` ;
   - `pastilles` : la liste des zones en liens, équivalent texte de la carte (toujours la fournir) ;
   - `personnes`, `legende` (`true` ou `[{ motif, texte }]`), `outreMer=[{ code, href, present }]`.
3. Fournir un `ariaLabel` qui dit ce que la carte montre. Rien n'est affirmé sans donnée : un état « présent » ne vient que d'une fiche publiée.
4. Aucun JavaScript client, aucun nouveau tracé, aucune nouvelle liste de départements : le test `tests/unit/carte-france/socle-unique.spec.ts` échoue sinon.

## Régénérer le tracé

`pnpm exec tsx tools/carte-france/generer-trace.mjs` (télécharge les GeoJSON). Poids : régions ≤ 12 Ko, départements ≤ 36 Ko ; le niveau « région » n'envoie jamais le tracé des départements.
