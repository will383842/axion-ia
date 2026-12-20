# Verdict — signature directe du contrat 2.11 (en cours)

## Plan (écrit avant de coder)

### Lecteurs de la version à signer (avant la signature)

| Lecteur                                            | Fichier                                                       | Aujourd'hui                                                                        | Après                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Écran de signature (texte affiché + empreinte lue) | `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueAccueil.tsx` | `texteDuContrat(valeurs)` = 2.9                                                    | texte de la version choisie par la fonction unique                                                    |
| Cases affichées                                    | `DossierEnLigne.tsx` (liste `ACCEPTATIONS`)                   | libellé 2.9 (« premier rendez-vous tenu »)                                         | libellé de la version affichée (`texteAcceptation(cle, version)`)                                     |
| Aperçu PDF avant signature                         | `.../contrat/route.ts`                                        | `texteDuContrat(valeurs)` sans version                                             | texte + version choisis par la même fonction                                                          |
| Signature serveur                                  | `src/features/apporteurs-reseau/signature.ts`                 | `texteDuContrat(valeurs)`, `version: CONTRAT_VERSION_EN_SERVICE`, PDF sans version | version relue côté serveur au clic ; empreinte comparée ; PDF, preuve et `version` de la même version |

### Lecteurs de la version signée (après la signature)

| Lecteur                 | Fichier                                                              | Constat                                                                                        |
| ----------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Contresignature console | `verification.ts` (`sig.texte` archivé, `sig.version`)               | lit le texte archivé et sa version : rien à changer                                            |
| PDF et certificat       | `contrat-pdf.tsx` (`Certificat`, `texteAcceptation`, `deuxCases`)    | à alimenter avec `version` 2.11 à la signature                                                 |
| Preuve                  | `signatureApporteur` (`version`, `texte`, `texteSha256`)             | porte la version choisie                                                                       |
| Clé R2                  | `cleContratApporteur(id, sha)`                                       | dépend de l'empreinte : une 2.11 n'écrase jamais une pièce 2.9                                 |
| E-mails                 | `apporteur-dossier-recu` (PDF joint), `apporteur-dossier-a-verifier` | sans version dans le corps : rien à changer                                                    |
| « Mes documents »       | `VueDocuments.tsx`, `documents-remis.ts`                             | lisent le PDF et les avenants : rien à changer                                                 |
| Grille                  | `regles.ts` `GRILLE_DE_LA_VERSION`                                   | « 2.11 » absente : escalade (aucune grille). À ajouter (annexe 1 inchangée par la 2.11)        |
| Règle de validation     | `regle-attribution.ts` `regleDe`                                     | signature ≥ 2.11 → « reservation » dans les mêmes conditions qu'un titulaire de l'avenant n° 2 |
| Avenants n° 1 et n° 2   | `avenant/console.ts`, `avenant/cible.ts`                             | 2.11 → aucun avenant proposé : à verrouiller par test                                          |
| Parrainage              | `passage-quotidien.ts` (`versionContratSignee`)                      | indépendant de la version ; la version 2.11 passe le contrôle de forme                         |

### Règle unique

Une fonction pure `choisirVersionASigner({ allume, signatureAnterieure })` et sa lecture serveur `lireVersionASigner(apporteurId)` :

- interrupteur éteint → la version en service (2.9), sans aucune lecture de plus : strictement identique ;
- allumé, aucune signature antérieure → 2.11 ;
- allumé, signature antérieure ≥ 2.11 → 2.11 ;
- allumé, signature antérieure < 2.11 (dossier 2.9 renvoyé « à compléter ») → la version en service, comme aujourd'hui.

La bascule pendant la lecture est refusée par l'empreinte du texte lu (les textes 2.9 et 2.11 diffèrent) : rien n'est rendu, déposé ni écrit.
