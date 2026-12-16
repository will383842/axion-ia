# Mode d'emploi : ajouter une image par la console d'administration

Public : la direction et toute personne ayant le rôle `admin` ou `super_admin`.
Règles de fond : `docs/charte/CHARTE-AXION-IA-COM.md`, § 10 et § 13.5. **On n'ajoute jamais une image par git** : tout passe par la banque d'images (section `image-bank` de la console).

## 1. Avant de déposer

- Format de travail **1200 × 675**, tout l'important dans la zone sûre **1200 × 630**.
- **JPEG ou PNG, moins de 300 Ko** (la console accepte aussi WebP, AVIF et HEIC, jusqu'à 5 Mo en traitement immédiat ; la charte, elle, publie en JPEG ou PNG).
- Aucun prix ni montant, aucun bleu, pas le mot « réseau » dans l'image.
- Photo de personne : accord écrit. Pas de photo de banque d'images ni d'Unsplash.
- Nom de fichier sans nom d'outil, en minuscules avec tirets.

## 2. Déposer (page « upload »)

1. Console → **image-bank** → **Upload** (`/<préfixe admin>/image-bank/upload`).
2. Glisser-déposer le fichier, ou cliquer pour le choisir.
3. Remplir :
   - **Titre** (3 à 255 signes ; l'adresse est déduite toute seule) ;
   - **Texte alternatif FR** (30 à 125 signes) : une phrase qui dit ce qu'on voit. Facultatif, car il est généré automatiquement sinon, mais **à écrire soi-même pour toute image d'article ou de page** ; relire celui qui est généré ;
   - **Légende**, **Description** (facultatifs) ;
   - **Dossier source** (le service est détecté tout seul) et **Ville** si utile ;
   - licence et titulaire du crédit : laisser vide pour « CC BY 4.0, crédité Axion IA SAS » ; sinon choisir « tous droits réservés » et renseigner le titulaire.
4. Cliquer **Ajouter l'image**. Message attendu : « Image ajoutée — la description automatique est en cours ».

À l'import, la console fabrique les variantes et écrit le crédit « Axion-IA.com » dans chaque fichier servi.

## 3. Vérifier, puis publier (page « library »)

1. **Library** → ouvrir la fiche de l'image.
2. Relire le texte alternatif (FR, puis EN si besoin) et le score SEO.
3. **Publier** la langue voulue. La publication est **refusée sous un score SEO de 80** : corriger le texte alternatif et les métadonnées, plutôt que de forcer.
4. Une image non publiée n'apparaît nulle part sur le site.

## 4. Photos du fondateur (Williams Jullin) : rotation

- Source unique : la banque officielle fournie par lui. Nom `williams-jullin-NN-description-courte.jpg` (numéro suivant de la banque), 1 200 px de large au moins, rognée (ni logo, ni bandes, ni titre), **sans mention « Mise en situation »**.
- Importer par la page upload au moment où la photo est placée sur une page.
- **Rotation à la main** (aucun automatisme dans le code) : **jamais deux fois la même photo sur une même page, un même e-mail ou un même document**, et on varie d'une page à l'autre. Avant de choisir, regarder dans la library quelles photos servent déjà sur la page visée.
- Seule exception : le portrait officiel (photo n° 15, veste beige) pour la signature d'auteur des articles et la fiche Google.

## 5. En cas de problème

- « Validation failed » : un champ est trop court ou trop long (titre, texte alternatif).
- Fichier refusé : vérifier le format et la taille.
- Rien ne s'affiche sur le site : l'image n'est pas publiée, ou la page est en cache (le déploiement purge ; sinon attendre l'ISR d'une heure).
