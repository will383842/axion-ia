# Maquette de l'espace apporteur — changements (v4.1)

Base : `docs/maquettes-v10/validees/espace.html` et `journee-ia.html` (validés). Sortie : `espace/espace.html`. `journee-ia.html` ne fait plus que renvoyer vers l'onglet `espace.html#esp-journee`. Rien n'a été touché dans `src/`, `.github/`, `package.json`.

## 1. Ma page web (E-17, refait)

- Menu : « Ma page web » partout (plus de « Ma page », « Ma page sur le site », « Ma page publique »). La « Page Facebook pro » remplace « Ma page Facebook pro ».
- Arrivée : titre, bouton « Commencer » (visible sans défilement : 155 px sur 844 à 390 px), 4 états, aperçu.
- Étapes : photo, prénom + quelques lignes, aperçu Ordinateur / Mobile (bascule), envoyer.
- États : à faire, en préparation, en relecture, en ligne (copier le lien, voir, corriger, retirer).

## 2. Mes supports (E-08, ex-« Pour mes clients »)

- Miniatures dès l'arrivée, sans repli : carte de visite recto/verso EN TÊTE, 9 fiches, puis LinkedIn, Facebook, Instagram, TikTok (photos de profil, bannières, couvertures, publications).
- Bouton Télécharger sur chaque visuel, « Tout télécharger » par réseau.
- Un seul endroit pour les visuels : les blocs « Vos images prêtes » de Mes réseaux et de Bien démarrer sont remplacés par un bouton « Mes visuels » vers Mes supports.
- Les écrans Fiches (aperçu A4/A5) et Carte (impression) restent, ouverts depuis Mes supports.

## 3. Kit réseaux

- Quatre réseaux seulement. Google Business retiré (tuile, écran, étape de Bien démarrer). L'étape 7 de Bien démarrer devient « Ma signature d'e-mail » : le parcours reste à 9 étapes.
- Visuels réseaux : photo et nom, ni téléphone, ni e-mail, ni QR. Carte : sans photo.

## 4. La Journée IA (E-23, nouveau)

- 2e entrée du menu (barre du bas sur téléphone : 4 entrées + Plus).
- Public : entreprises, associations, collectivités, organisations. Offre : « Au moins 10 000 € HT de gains identifiés par an, sinon la journée est remboursée ». Le Bras droit IA offert 1 an. Premier contact : « un échange », sans durée. Message à copier avec le lien personnel. Bouton « Déclarer une entreprise ».
- L'ancienne garantie « 3 fois le prix » et le « Diagnostic IA de 45 minutes » sont retirés.

## 5. Vocabulaire

« Collaborateur / Collaboratrice Axion-IA.com » conservé sur carte, signature, message. Aucun « indépendant », « Grenoble », « depuis 2023 », « bravo », point d'exclamation.

## 6. Moins de texte

Accueil : détails des primes et « ce qui compte » repliés (rien de perdu), phrases d'intro raccourcies. Commissions : primes du mois repliées. Supports et Journée IA : libellés courts, visuels.

## 7. Ajouts issus de l'inventaire

- Accueil : parcours de démarrage en 3 étapes (photo, Ma page web, première entreprise), états premier jour et en cours.
- Rendez-vous (E-24) : nouvel onglet de Mes entreprises, à venir / tenus, et ligne dans « À faire maintenant ».
- Déjà présents et conservés : avenant (Mon compte), relevés (Factures et relevés), demandes reçues.

## 8. Commissions

Bandeau Journée payée, Autofacture, Virement ; texte des factures : « Axion-IA.com établit l'autofacture à votre place. Vous recevez un virement. » Aucune tirelire.

## Limites

- « Présenter un contact » (prime de parrainage) est inchangé : c'est un autre mécanisme que « Déclarer une entreprise ».
- Textes à 18 px au moins, sans exception (rail, barre du haut, barre du bas, messages d'erreur, graphiques SVG compris, au téléphone aussi).
- La recherche de supports est gardée (état « aucun résultat »).
- Vérifié par captures (Chrome) à 390 et 1280 px : pas de débordement, pas d'erreur JS. Pas de test complet.

## 9. Source unique de la Journée IA (E-23) — à faire avant l'intégration

La maquette dit « Au moins 10 000 € HT de gains identifiés par an, sinon la journée est remboursée » et « un échange ». Le code dit encore « 3 fois le prix » (`src/content/journee-ia-commun.ts`, `GARANTIE_PHRASE`) et « Diagnostic IA gratuit, 45 minutes » (`guide-conviction.ts`, point 9 ; `offre.ts`, `dureeMinutes: 45`). L'intégration commence par changer ces constantes, dans une PR à part et sur décision de Will ; sinon l'écran affichera l'ancienne offre. La condition affichée sous la promesse (« le décideur et les personnes prévues sont présents pendant l'audit », « sur demande écrite ») est celle en vigueur : à faire valider par Will pour la nouvelle garantie. La ligne sur le Bras droit IA attend le texte de Will.

## 10. Google Business (kit réseaux)

Retiré du kit sur décision de Will (consigne de la v4.0). À prévoir côté console : extinction de `equipe.kit_google_fiche_officielle` et de l'étape correspondante.

## 11. `/outils` (« Mes outils en ligne »)

Disparu de la maquette. Proposition : la route redirige vers Mes supports ; les « textes à publier » vont dans Mes supports, avec les visuels. À confirmer par Will.

## 12. `/demande-contrat/[fiche]/[signature]`

Hors périmètre de cette maquette : c'est une page d'accès par lien signé, sans l'espace autour, qui garde son écran actuel. Elle sera dessinée avec la refonte des pages d'accès (E-07) si Will le demande.

## 13. Nouveautés v4.1

Ma page web : 3 états de retour de l'équipe. Mon compte : formulaire de changement de compte bancaire, page de confirmation par lien (3 cas), lecture de l'avenant, régime de TVA. Prime du mois : tête de 3 lignes, replis. Rendez-vous : « Voir l'entreprise », état « Annulé ». Tout texte à 18 px au moins, sans exception.

## 14. Corrections du jury 2 (v4.1)

- **Barre du bas** : « Accueil · Journée · Entreprises · Argent · Plus » (les noms complets restent dans le rail et dans `aria-label`). Mesurée à 360 px : aucun chevauchement.
- **Dates** : une seule date par carte (« Réservée jusqu'au … » ou « Protégée jusqu'au … » selon l'état), retour à la ligne autorisé.
- **Genre** : l'accord se lit dans `presenteeComme` (« collaboratrice », « collaborateur », sinon neutre), jamais dans le prénom. Trois cas, un exemple de chacun : elle (Camille, « Collaboratrice Axion-IA.com »), lui (Hugo, « Collaborateur Axion-IA.com »), neutre (« Équipe Axion-IA.com », formule d'exemple **à valider par Will** ; couleurs neutres prévues par le code). Le sélecteur « Présentée comme » de la barre de maquette et les trois boutons de E-10 écrivent la même valeur. Les phrases adressées à la personne sont neutres (« Quand vous voulez », « Que l'on vous trouve », « Tous vos liens seront coupés », « le versement arrive au plus tard le … »).
- **Adresse technique** : la page de confirmation du compte bancaire est ouverte depuis le lien de l'e-mail, `/apporteur/dossier/compte/[demande]/[signature]` (note de maquette, plus affichée à l'écran).
- **Avenant** : « Avenant 2.8 » (texte d'exemple, le vrai texte vient de `ContratLisible`). Nouvel écran E-25 « Demandes reçues par votre page » (`/avenant-page`, lecture, 3 points, accepter / décliner).
- **Règlements précédents** (`/challenge/reglements`) : écran de liste dans E-21. **Retrait de la page web** : confirmation puis « Votre page est retirée » dans E-17.
- **Bras droit IA** : la ligne « Texte de Will à fournir » est retirée de l'écran ; le texte reste à fournir par Will.
- **Garantie 10 000 € HT** : la condition affichée est l'ancienne ; elle attend la décision de Will, puis la charte (§ 17), puis `journee-ia-commun.ts`. Non modifiée ici.
- **Jeu de données unique (Camille)** : voir `DONNEES-EXEMPLE.md`.

## 15. Notes de travail déplacées hors écran (jury 3, v4.2)

- **Mention neutre** : « Équipe Axion-IA.com » est une formule d'exemple, **à valider par Will** puis à inscrire dans la charte (§ 17) avant le code. Retirée de l'écran E-10.
- **Garantie** : texte d'écran « Au moins 10 000 € HT de gains identifiés par an. Sinon, la journée est remboursée. » La condition d'audit affichée avant (« le décideur… présents… remboursement sur demande écrite ») est retirée de l'écran ; si Will en veut une, elle s'écrit d'abord dans la charte (§ 17) puis dans `journee-ia-commun.ts`.
- **Bras droit IA** : « votre assistant intelligent, offert pendant 1 an, qui vous fait gagner des heures, tous les jours » (texte donné par la consigne ; à reprendre dans la charte).
- **Vistaprint** : le bouton « Commander chez Vistaprint » ouvre `https://www.vistaprint.fr/` (lien d'exemple, nouvel onglet). Le lien exact, un éventuel partenariat et la mention dans la charte sont à décider par Will. Fichier à envoyer : « carte-visite-recto-verso.pdf », 85 × 55 mm, marge de coupe incluse.
- **Parcours « Bien démarrer »** (Accueil du premier jour et E-19, même liste) : 1 Ma page web (la photo en est la première sous-étape) · 2 Ma carte de visite · 3 Ma page Facebook pro, puis Instagram, LinkedIn, TikTok · 4 Mes supports (affiches, bannières, photos de profil, fiches, signature) · 5 Ma première entreprise. Dans E-19, le détail reste en dessous, dans le même ordre.
- **Affiches** (E-08) : affiche Journée IA personnalisée (nom, photo, QR de la page de l'apporteur, « Votre contact Axion-IA.com »), A4 et A3, derrière `equipe.apporteur_affiche_journee_ia` ; état « Affiches éteintes ».
- **Jour du versement** (E-05, Accueil) : « le 5 du mois suivant » est une valeur d'exemple, la règle exacte reste à lire dans le code.
