# QA mobile et bureau — 2026-12-16

**Réseau :** le site en ligne https://axion-ia.com est bloqué par le proxy du bac à sable (HTTP 403 sur le tunnel). Les tests ont donc été faits **en local** : `next dev` avec les stubs de build (`stub.invalid`), Chromium préinstallé (Playwright du dépôt, exécutable `/opt/pw-browsers/chromium`).
Limites : pas de base de données, donc aucune fiche collaborateur ni article (le sitemap local ne liste que `/fr/equipe/williams`) ; le mode dev n'a pas les optimisations de build. Rien n'a été soumis, aucun compte créé.

## Page × largeur (360 / 390 / 430 / 600 / 1280)

| Page                                          | Débordement horizontal | Images cassées | Erreurs console                   | Cibles < 44 px                                                                  |
| --------------------------------------------- | ---------------------- | -------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| /fr                                           | non (5 largeurs)       | non            | non                               | lien d'évitement (masqué), liens du menu desktop étroits                        |
| /fr/equipe                                    | non                    | non            | non                               | idem                                                                            |
| /fr/equipe/williams                           | non                    | non            | non                               | fil d'Ariane 16 px de haut → **corrigé**                                        |
| /fr/a-propos                                  | non                    | non            | clé React dupliquée → **corrigé** | fil d'Ariane → **corrigé**                                                      |
| /fr/devenir-commercial-ia                     | non                    | non            | non                               | fil d'Ariane → corrigé ; lien « La Journée IA en détail » 40 px (non corrigé)   |
| /fr/contact                                   | non                    | non            | non                               | fil d'Ariane → corrigé ; champ « website » = piège anti-spam hors écran (voulu) |
| /fr/appel                                     | non                    | non            | non                               | fil d'Ariane → corrigé                                                          |
| /fr/audit                                     | non                    | non            | non                               | fil d'Ariane → corrigé ; lien « Formations IA » 31 px (non corrigé)             |
| /fr/implantations/auvergne-rhone-alpes/annecy | non                    | non            | non                               | fil d'Ariane → corrigé                                                          |
| /fr/blog                                      | non                    | non            | non                               | fil d'Ariane → corrigé                                                          |

Les 5 largeurs donnent le même résultat. Captures prises dans le scratchpad, non versionnées.

## Contrôles

- **Liens internes** : ~100 liens relevés sur les pages ci-dessus, suivis un par un : aucun 404 (une première passe avec 404 en cascade venait d'un serveur de dev tué par manque de mémoire, pas du site).
- **Menu mobile, FAQ, formulaire** : le menu s'ouvre (32 liens visibles) ; le résumé de FAQ se déplie, mais mesure 32 × 32 px (non corrigé) ; le formulaire de contact se remplit, champs de 48 px, case à cocher 24 px. Rien envoyé.
- **Titres, meta, canonical, JSON-LD** : titre, description (141–157 car.), canonical et h1 unique présents sur les 10 pages ; tous les JSON-LD se parsent.
- **og:image** : toutes en 200. Poids : `/api/og` ~189 Ko OK ; `/api/og/equipe-williams` **525 Ko** ; `/og/pages/appel-45-min-gratuit.png` **684 Ko** → corrigé (94 Ko) ; `guide-ia-2026-gratuit.png` 471 Ko → corrigé (68 Ko).
- `/api/chatbot/widget-config` répond 404 en local (chatbot non configuré) : à confirmer sur la prod, non vérifiable ici.

## Défauts

| #   | Défaut                                                                                    | Statut                                                                               |
| --- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1   | Fil d'Ariane (`Breadcrumbs`, rendu v1) : liens de 16 px de haut sur ~94 pages             | **Corrigé** : zone tactile 44 × 44, marges négatives pour garder la hauteur de ligne |
| 2   | `/fr/a-propos` : deux statistiques « 100 % » utilisées comme clé React                    | **Corrigé** : clé = libellé                                                          |
| 3   | og:image de `appel` (684 Ko) et `guide-ia` (471 Ko) au-dessus de 300 Ko                   | **Corrigé** : PNG en palette, 1200 × 628 conservé                                    |
| 4   | og:image `/api/og/equipe-williams` 525 Ko (portrait PNG généré par `ImageResponse`)       | Non corrigé : demande un autre format ou un portrait plus petit ; décision de Will   |
| 5   | Résumé de FAQ 32 × 32 px                                                                  | Non corrigé : composant à regarder à part                                            |
| 6   | Liens en bloc « La Journée IA en détail » (40 px) et « Formations IA » (31 px) sur /audit | Non corrigé                                                                          |
| 7   | Fiches collaborateurs, article, barre fixe sur contenu : non testables sans base          | Non testé                                                                            |

First Load JS : aucun JS ajouté (CSS et balisage seulement). Aucune photo de collaborateur ajoutée, `legal.ts` et `.github` intacts.
