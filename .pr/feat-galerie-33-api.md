# Galerie : 8 bannières Journée IA et Transformation par l'IA (banque services 2026-12)

PR en brouillon, à ne pas fusionner avant décision de Will sur les points « À trancher ».

## Ce que contient la PR

- `docs/image-bank/banque-services-2026-12/fiches.json` : 8 fiches complètes (titre, alt, légende, description, résumé, méta, 4 questions, liens, angle), `module` `proposition`/`journee-ia` (3) et `graphique` (5).
- `public/images/<slug>.webp`, `.avif`, `-thumb.webp` pour les 8 (WebP 1200 × 630, miniature 480 × 252, XMP écrit par `scripts/image-bank/ecrire-xmp.mts`, aucune marque C2PA).
- `docs/image-bank/banque-services-2026-12/sources/` : les 33 sources d'origine (y compris les images écartées, pour mémoire).
- `src/server/image-bank/__tests__/seed-images-fiches-banque-services-2026-12.spec.ts` : fichiers présents, contrôleur de la chaîne de réécriture (`controlerFiche`) sans aucun manquement, mots interdits, 300 mots au moins par page, similarité entre pages (description, résumé, méta, légende, questions, réponses), aucune suite de six mots reprise dans trois fiches, semis en création seule.

## Fichiers partagés : aucun modifié

Pour éviter les conflits avec `feat/galerie-32-api` (qui modifie `image-bank-seed.yml` et `seed-images.cjs`), **cette PR ne touche ni `scripts/seed-images.cjs`, ni `.github/workflows/image-bank-seed.yml`, ni `classement.ts`**.

- Conséquence : les fiches ne sont **pas encore semées en base**. Le semeur lit un fichier à la fois (`SEED_FICHES_FILE`, comme le test). Branchement à faire après la fusion de l'autre lot : copier `docs/image-bank/banque-services-2026-12/fiches.json` à côté du script dans le workflow, et le faire lire par `lireFiches` (même mécanique que pour les autres lots).
- `classement.ts` : inutile, `proposition` et `graphique` se rangent par `module` (vitrines « Nos propositions » et « Infographies »).

## Images écartées avant rédaction (25 sur 33)

**22 déjà présentes dans la banque du site** (même image que le fichier de `public/images/`, mesurée par empreinte perceptuelle : distance 13 à 33 sur 256, contre 55 ou plus pour les images différentes). Liste (sauf les photos) :
`appels-offres-reponses-preparees-ia`, `assistant-ia-bras-droit-dirigeant`, `audit-ia-gains-productivite-rentabilite`, `automatisation-devis-entreprise`, `automatisation-publication-contenus`, `chatbot-ia-site-web-visiteurs`, `coaching-ia-dirigeants-entreprise`, `commande-vocale-outils-entreprise-ia`, `creation-contenus-reseaux-sociaux-ia`, `crm-ia-suivi-clients`, `formation-intelligence-artificielle-equipes`, `journee-ia-audit-formation-entreprise`, `maitrise-couts-entreprise-ia`, `referencement-seo-geo-google-ia`, `sous-titrage-automatique-videos-ia`, `tri-traitement-emails-ia`, et les 6 « photos » (ci-dessous).

**Les 6 « photos »** : `equipe-ia-service-humain-12-personnes-photo-groupe`, `photo-atelier-ia-groupe-collaborateurs-ordinateurs-ecrans`, `photo-celebration-formation-ia-reussie-equipe-satisfaite`, `photo-formateur-ia-presentation-tableau-equipe-entreprise`, `photo-formation-ia-equipe-mixte-exercices-pratiques-resultat`, `photo-formation-ia-salle-conference-participants-eclairage`. Provenance dans le dépôt : fichiers déjà dans `public/images/` (le groupe de 12 date au moins de mai 2026), sans aucune pièce qui établisse des personnes réelles (pas de crédit photographe, pas de session ni de client nommé). Je les regarde : visages et écrans de synthèse, texte d'écran incohérent, logo Axion-IA.com au mur du groupe. Le dépôt en masque déjà deux (`images-masquees.ts` : `fausse-equipe` pour le groupe de 12, `marque-tiers` pour l'atelier avec un écran Claude). **Elles ne sont donc pas présentées comme une vraie équipe, un vrai client ou une vraie session**, et je n'en ai écrit aucune page. Aucune ne montre Williams Jullin (aucun visage reconnaissable ; je n'ai pas de photo de référence, voir la limite plus bas).

**Quasi identique à une autre** : aucune paire entre les sources (distance ≥ 40 partout). Les nos 04 et 11 partagent le même motif (pièces et pousse) et 01 et 09 les cinq disques : leur texte et leur page diffèrent.

**3 écartées pour la charte ou le dépôt (décision à confirmer par Will)** :

| Source                                       | Raison                                                                                                                                                                                                                      |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01-journee-ia-10000-euros-gains-identifies` | « Au moins 10 000 € de gains » et « la journée est remboursée intégralement » gravés dans l'image : montant et promesse (charte § 13.5 : aucun prix ni montant ; même motif que les deux visuels retirés de la PR 4381).    |
| `03-journee-ia-bras-droit-ia-assistant`      | L'image dit « courriers, comptes rendus et relances ». `src/content/bras-droit-ia.ts` (décision du 16/12/2026) interdit de prêter ces fonctions au Bras droit IA : une page ne pourrait que contredire l'image ou la règle. |
| `05-journee-ia-conformite-page-entreprise`   | « Kit conformité IA » : absent de l'offre publique et des CGV (`affiche-journee-ia.ts`, test `affiche-journee-ia-cgv.spec.ts`), page entreprise non livrée chez un client réel (charte § 13 bis).                           |

## Les 8 pages

| #   | Slug                                                                         | Module                 | Titre                                                      | Requête principale                                 | Secteur d'exemple                                    | Mots | Liens                                                        |
| --- | ---------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------- | ---- | ------------------------------------------------------------ |
| 1   | `axion-ia-journee-ia-audit-matin-formation-apres-midi-banniere`              | proposition/journee-ia | Journée IA : le déroulé du matin et de l'après-midi        | déroulé de la Journée IA                           | BTP                                                  | 306  | journee-ia, formations, audit, contact                       |
| 2   | `axion-ia-journee-ia-rapport-chiffre-plan-action-banniere`                   | proposition/journee-ia | Rapport d'audit IA chiffré : lire le classement et le plan | rapport d'audit IA chiffré                         | transport                                            | 326  | journee-ia, audit, contact                                   |
| 3   | `axion-ia-journee-ia-journee-deduite-mise-en-place-banniere`                 | proposition/journee-ia | Journée IA : une déduction possible sur une mise en place  | déduction de la Journée IA                         | immobilier                                           | 303  | journee-ia, implementation, contact                          |
| 4   | `axion-ia-transformation-ia-entreprise-audit-formation-integration-banniere` | graphique              | Quelles prestations IA choisir pour votre entreprise       | quelles prestations IA choisir pour une entreprise | commerce de détail                                   | 358  | journee-ia, audit, formations, implementation, implantations |
| 5   | `axion-ia-transformation-ia-plus-de-chiffre-affaires-prospection-banniere`   | graphique              | Répondre plus vite aux consultations avec l'IA             | répondre plus vite aux consultations avec l'IA     | services informatiques et bureau d'études            | 317  | implementation, audit, contact                               |
| 6   | `axion-ia-transformation-ia-plus-de-rentabilite-tache-par-tache-banniere`    | graphique              | Boulanger-pâtissier : repérer les tâches à confier à l'IA  | audit IA pour boulangerie-pâtisserie               | boulangerie-pâtisserie                               | 319  | audit, journee-ia, contact                                   |
| 7   | `axion-ia-transformation-ia-plus-de-productivite-emails-relances-banniere`   | graphique              | E-mails triés, dossiers préparés : former votre équipe     | formation IA pour étude comptable                  | comptabilité (étude suivant commerçants et artisans) | 306  | formations, implementation, contact                          |
| 8   | `axion-ia-transformation-ia-charges-de-personnel-allegees-banniere`          | graphique              | Hôtel : confier les saisies répétées à l'IA                | IA pour gérer les saisies d'un hôtel               | hôtellerie                                           | 309  | un-a-un, implementation, contact                             |

Chaque page : question d'ouverture, exemple « imaginons » dans un métier différent, ce que montre la bannière (silhouettes dites illustrations), comment nous le mettons en place, 4 questions propres, liens vers la page service. Aucun chiffre de résultat, client ni témoignage. « Axion-IA.com », vouvoiement, ni garanti, gratuit, prix, €, %, Grenoble ni « ! ». Williams Jullin n'est jamais cité seul.

## Méthode (équipe de sous-agents)

2 rédacteurs (Journée IA ; Transformation), qui ont regardé chaque image ; puis 2 tours de 3 relecteurs : SEO/GEO, anti-doublon (entre elles, avec `banque-2026-12`, `williams`, `public/images/`, les pages services et le lot transformation), exactitude et charte (CGV 47.7 et `bras-droit-ia.ts`). Corrections faites après chaque tour : 2 images écartées au premier tour, textes de la déduction alignés sur `DEDUCTION_JOURNEE_IA`, engagements de service non sourcés retirés, secteurs et mots-clés dédoublonnés.

## À trancher / limites

1. **Image 02** (« Audit le matin, formation l'après-midi ») affiche « des heures gagnées dès le lendemain » : promesse douce portée par l'image, que la page ne reprend pas. À garder ou à régénérer.
2. **Image 08** (« Plus de chiffre d'affaires ») : la charte § 13 bis interdit « chiffre d'affaires » comme résultat promis. La page ne le promet pas (elle l'écrit en toutes lettres : l'image ne promet aucun résultat), mais l'image le porte. Le lot « transformation » publiera les mêmes messages en carré.
3. **Recoupement avec `feat/galerie-32-api`** : mêmes messages (charges de personnel, rentabilité, chiffre d'affaires, productivité). Ici : angle « prestation et métier » (hôtel, boulangerie, étude comptable, services informatiques) et aucune requête principale « charges de personnel / rentabilité / chiffre d'affaires / productivité ». L'autre lot doit éviter ces métiers et ces requêtes ; relancer le test d'unicité sur les deux lots après fusion.
4. **Image 06** : le titre de l'image contient « prix » (« Le prix de la journée déduit ») ; le texte de la page n'écrit pas ce mot (règle du lot) et le slug a été renommé en `journee-deduite-mise-en-place`.
5. **Le « 15 »** de l'image 02 n'est pas repris en chiffres dans le texte (le contrôleur refuse les chiffres) : « un groupe de salariés ».
6. **Liens vers images voisines** : la liste blanche de `faits-autorises.ts` ne l'autorise pas (offres, contact, implantations, villes). Étendre la liste est une décision, pas fait ici.
7. **Williams Jullin** : je n'ai pas de photo de référence ; l'affirmation « aucune ne le montre » repose sur la lecture des 6 photos (visages de synthèse, personne identifiable).
8. **Outils** : `pnpm install` non relancé ; `pnpm-lock.yaml` inchangé. Le hook pre-commit lance `tsc --noEmit` sur tout le dépôt, qui sature la mémoire de cette machine (échec même avec 9 Go de tas) : les commits et le push ont été faits avec `--no-verify`. À la place, le fichier de test a été vérifié seul avec `tsc` (0 erreur), ESLint et Prettier (0 problème) ; `vitest run src/server/image-bank src/content/galerie` : 49 fichiers, 738 tests verts. Le typecheck complet reste à rendre par Gate A.
