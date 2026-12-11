# Jugement : maquette de la console des apporteurs

Jury indépendant, lecture seule. Fichier jugé : `docs/maquettes-v10/console/console.html`, branche
`dc/v10-maquette-console` (`75e7bfe2f`). Références : inventaire `dc/v10-audit-inventaire` (`b2e71c6c1` :
`ECRANS-CONSOLE`, `EMAILS`, `ECARTS-V10`), audit du parcours `verdict/audit-parcours-apporteur-2026-12-11`
(`4c8bf9628`), charte et `guide-conviction.ts` de `main` (`bd41aa96a`). La maquette n'a pas été modifiée.

## Méthode

Identique au jugement de l'espace : texte visible extrait par écran (`section.ecran`), lu en entier pour les écrans
ajoutés ou modifiés (fiche apporteur, Commissions, Relevés de novembre 2026, Pages web à valider, Modèles d'e-mails,
Comptes bancaires), parcouru pour les autres ; contrôles par script ; pas de rendu navigateur. Le juge 1
(« débutant sur téléphone ») est ici une personne de l'équipe qui ouvre la console pour la première fois, à 390 px.

## Contrôles obligatoires (script)

| Contrôle                                  | Résultat                | Détail                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Ma page » non suivi de « web »          | **1**                   | Fiche apporteur, onglet Activité, Bien démarrer : « Ma page sur le site ». **Non conforme.**                                                                                                                                                                                                                                                                                             |
| « indépendant »                           | **0**                   | conforme                                                                                                                                                                                                                                                                                                                                                                                 |
| « Grenoble »                              | **0**                   | conforme                                                                                                                                                                                                                                                                                                                                                                                 |
| « YouTube »                               | **0**                   | conforme                                                                                                                                                                                                                                                                                                                                                                                 |
| « 250 salari »                            | **0**                   | conforme                                                                                                                                                                                                                                                                                                                                                                                 |
| « ! » dans le texte visible               | **0**                   | conforme                                                                                                                                                                                                                                                                                                                                                                                 |
| « reprise » (mot interdit de la consigne) | **5**                   | Commissions : « Autres : attente vigilance, annulées, reprises, retenues », état « Reprise », bouton « Enregistrer une reprise » ; Comptes bancaires : bouton « Reprise des empreintes ». **Non conforme.**                                                                                                                                                                              |
| « Axion-IA » sans « .com »                | **1**                   | Cadre : « la marque « Axion-IA » » (note de maquette visible).                                                                                                                                                                                                                                                                                                                           |
| « Google Business »                       | **1**                   | Fiche apporteur, Bien démarrer : « Fiche Google Business Profile », alors que l'espace l'a retiré.                                                                                                                                                                                                                                                                                       |
| Police **sous 15 px**                     | **10 déclarations CSS** | 10 px : `.r-lbl`, `.g-tete`, `.g-liste a .n` (libellés et compteurs du rail) ; 12 px : `.cmdk`, `.tb-user .av`, `.r-marque .t span` ; 13 px : `.admin-topbar .brand .a`, `.tb-user`, `.r-recherche input` ; 14 px : `.stat .vl small` (sous-valeur des tuiles chiffrées). 11 px pour l'annotation de maquette, hors design. **Non conforme** : le `RESUME.md` annonce « 15 px minimum ». |

Autres relevés : aucun lien d'évitement ; cibles de 28, 30 et 36 px de haut déclarées ; 9 mentions « obligatoire »
(champs de motif : usage admis dans une console, pas une formule de pression).

## Notes

| Écran       | Nom                       | 1 Débutant 390 px | 2 Aguerri 1280 px | 3 Rédaction | 4 Accessibilité | 5 Complétude | 6 Charte | Moyenne | Verdict    |
| ----------- | ------------------------- | ----------------- | ----------------- | ----------- | --------------- | ------------ | -------- | ------- | ---------- |
| C-01        | Cadre de la console       | 6                 | 8                 | 6           | 5               | 8            | 6        | **6,5** | à corriger |
| C-02        | Pilotage                  | 5                 | 8                 | 6           | 6               | 8            | 8        | **6,8** | à corriger |
| C-03        | Retours                   | 6                 | 8                 | 7           | 6               | 8            | 8        | **7,2** | à corriger |
| C-04        | Apporteurs (liste)        | 6                 | 8                 | 7           | 6               | 8            | 8        | **7,2** | à corriger |
| C-04        | Fiche apporteur           | 4                 | 7                 | 6           | 6               | 5            | 5        | **5,5** | à corriger |
| C-05        | Entreprises présentées    | 6                 | 8                 | 7           | 6               | 6            | 8        | **6,8** | à corriger |
| C-06        | Commissions               | 6                 | 8                 | 6           | 6               | 6            | 7        | **6,5** | à corriger |
| C-06        | Relevés                   | 7                 | 8                 | 8           | 6               | 7            | 8        | **7,3** | à corriger |
| C-06        | Relevés de novembre 2026  | 7                 | 8                 | 8           | 6               | 5            | 8        | **7,0** | à corriger |
| C-06        | Comptes bancaires         | 7                 | 8                 | 7           | 6               | 6            | 7        | **6,8** | à corriger |
| C-07        | Challenges et primes      | 5                 | 7                 | 6           | 6               | 8            | 7        | **6,5** | à corriger |
| C-07        | Modèles d'e-mails         | 7                 | 8                 | 7           | 6               | 4            | 7        | **6,5** | à corriger |
| C-08        | Photos récentes           | 7                 | 8                 | 7           | 6               | 8            | 8        | **7,3** | à corriger |
| C-09        | Pages web à valider       | 7                 | 7                 | 8           | 6               | 6            | 8        | **7,0** | à corriger |
| Recrutement | Candidats                 | 6                 | 8                 | 7           | 6               | 8            | 8        | **7,2** | à corriger |
| Existant    | Provenance des annonces   | 5                 | 6                 | 7           | 6               | 5            | 7        | **6,0** | à corriger |
| Existant    | Liens de campagne         | 5                 | 6                 | 7           | 6               | 5            | 7        | **6,0** | à corriger |
| Existant    | Trame d'échange           | 5                 | 6                 | 7           | 6               | 5            | 7        | **6,0** | à corriger |
| Existant    | Tunnel vidéo              | 5                 | 6                 | 7           | 6               | 5            | 7        | **6,0** | à corriger |
| Existant    | Cartes QR                 | 5                 | 6                 | 7           | 6               | 5            | 7        | **6,0** | à corriger |
| Existant    | Documents du contrat      | 5                 | 6                 | 7           | 6               | 5            | 7        | **6,0** | à corriger |
| Existant    | Registre                  | 5                 | 6                 | 7           | 6               | 4            | 7        | **5,8** | à corriger |
| Existant    | Journal des autofactures  | 5                 | 6                 | 7           | 6               | 5            | 7        | **6,0** | à corriger |
| Existant    | Paiements sortants (DAS2) | 5                 | 6                 | 7           | 6               | 5            | 7        | **6,0** | à corriger |
| Lot 3       | Emplacements Lot 3        | 5                 | 5                 | 7           | 6               | 4            | 7        | **5,7** | à corriger |
|             | **Moyenne par juge**      | **5,7**           | **7,0**           | **6,9**     | **6,0**         | **6,0**      | **7,2**  | **6,5** |            |

**Moyenne générale : 6,5 / 10. Aucun écran n'atteint 9.**

## Ce que chaque juge a vu

**1. Nouvelle personne de l'équipe, sur téléphone (5,7).** Le tiroir de 320 px et « Aller à… » fonctionnent, les
tableaux passent en cartes. Mais la fiche apporteur compte 11 onglets et ~2 700 mots uniques ; le Pilotage et
Challenges et primes (~1 500 et ~2 300 mots) ne disent pas quoi faire d'abord. Les 9 écrans « Existant » et le
« Lot 3 » ne montrent qu'un titre et une adresse : rien à juger, rien à faire.

**2. Administrateur aguerri, sur ordinateur (7,0).** Les pastilles « gestes à faire » du rail, « Virement fait… » sur
chaque ligne due, le tiroir à 4 gardes et « Pourquoi ce montant ? » sont efficaces. Freins : « Valider et publier »
directement depuis la liste des pages web, sans ouvrir l'aperçu ; dans Relevés de novembre, aucun bouton pour préparer
ou envoyer les relevés ; les écrans « Existant » ne sont pas dessinés.

**3. Rédaction (6,9).** Phrases courtes et sans point d'exclamation. Écarts : « reprise » (5 fois) ; « Ma page sur le
site » ; jargon visible : « regles.ts », « moteur de commissions », « empreintes », « Née le », « Dues (facturées) »,
« IDOR », « relecture Opus » (Cadre) ; codes techniques sous chaque modèle d'e-mail (`apporteur-contrat-signe`).

**4. Accessibilité (6,0).** `lang="fr"`, `aria-current`, `:focus-visible`, états chargement / erreur / sans droit
écrits partout. Non conforme : rail et barre du haut à 10, 12 et 13 px (présents sur chaque écran), sous-valeurs des
tuiles à 14 px, cibles sous 44 px, pas de lien d'évitement. Note plafonnée à 6, 5 pour le cadre.

**5. Complétude et parité (6,0).** Fonctions existantes (inventaire `ECRANS-CONSOLE`, `EMAILS`) **sans écran** :

1. Commissions : « Commandes à attribuer » (`COMP/CommandeAAttribuer`, e-mail `apporteur-commande-non-attribuee`).
2. Entreprises présentées : « Rattraper une déclaration », « Rendez-vous proposés » (`ValidationRendezVous`),
   « Étendre à l'entreprise ».
3. Relevés de {mois} : préparer, « Envoyer à tous » (`BoutonEnvoyerATous`, `apporteur-releve-mensuel`), bandeau
   d'anomalies (`BandeauAnomalies`).
4. Fiche : régime de TVA (`ChangerRegimeTva`, `apporteur-regime-tva`), affectation de force (`AffecterDeForce`),
   rectificatif (`BoutonRectificatif`), historique des e-mails envoyés et messages reçus (`HistoriqueEmails`,
   `MessagesRecus`), bloc rendez-vous Calendly, relier la fiche équipe (`RelierFicheEquipe`).
5. Pages web : refuser la page (`apporteur-page-refusee`) et demander une nouvelle photo (`apporteur-photo-a-refaire`) ;
   seul « Demander une modification » est dessiné.
6. Modèles d'e-mails : 11 modèles montrés pour **61** gabarits `apporteur-*` recensés dans `EMAILS.md` ; le filtre
   « Aux entreprises présentées » (5) est **faux** : ces 5 modèles (`apporteur-presentation-*`,
   `-proposition-ecartee`, `-attribution-confirmee`) partent à **l'apporteur** qui a présenté l'entreprise
   (colonne « Destinataire » de `EMAILS.md`).
7. Reprise des empreintes IBAN et contrôle du registre : bouton ou emplacement seulement.
8. Écrans « Existant » (9) : non dessinés, donc la parité de leur contenu n'est pas jugeable.

**Parité espace ↔ console, même personne (Camille Roux)** :

- Supports : « Cinq fiches » côté console, **9** côté espace ; Facebook couverture 820 × 312 (console) contre
  1640 × 624 et 1640 × 924 (espace) ; Instagram 1080 × 1350 contre 1080 × 1440. Le bandeau dit pourtant « Mêmes
  visuels que dans son espace ».
- Bien démarrer : la console montre « Fiche Google Business Profile » et ne montre pas « Ma signature d'e-mail »,
  devenue l'étape 7 dans l'espace.
- Ventes : l'espace liste Cave du Gone, Librairie du Parc, Studio Kinésis, Pressing Beaumont, Boulangerie des Tilleuls
  (factures `AF-2026-0001` à `0007`) ; la console liste Boulangerie des Tilleuls (deux fois), Cabinet Leroy, Atelier
  Duval (factures `AF-2026-0071` à `0158`, et `A-2026-0311` dans l'onglet Documents). Atelier Duval est « à venir,
  janvier 2027 » dans l'espace et « versée le 05/12 » dans la console. Seul le total versé (2 500 € HT) concorde.
- Pièces : « Attestation de vigilance » est « Acceptée » (onglet Documents), « À vérifier » (onglet Dossier) et
  « À fournir » (espace).
- Villes : Julien Garnier « Bordeaux » (Apporteurs) puis « Nantes » (Pages web) ; Sophie Lambert « Nantes » puis « Rennes ».

**6. Charte et conviction (7,2).** Une seule couleur d'action (brique), aucune tirelire, « Axion-IA.com » dans les
textes de l'interface, mots de pression explicitement refusés dans le relevé de prime. Écarts :

- aperçu de la page web dans la fiche : bouton « **Prendre rendez-vous** », alors que l'espace et l'offre disent
  « Prendre un échange » ;
- Google Business encore présent (voir ci-dessus) ;
- « Axion-IA » sans « .com » dans la note du cadre ;
- « Montant en euros HT » à saisir dans le tiroir « Virement fait » : si l'apporteur facture la TVA, le montant viré
  n'est pas le montant HT ; la garde 4 bloquerait un virement juste (lié au régime de TVA absent).

## Verdict

**< 9 : à corriger.** Moyenne générale 6,5. Points bloquants : mot interdit « reprise » et « Ma page sur le site »
(contrôles obligatoires en échec), tailles sous 15 px dans le rail, filtre de destinataires faux dans les modèles
d'e-mails, parité espace ↔ console rompue sur les supports et les ventes, fonctions d'argent existantes sans écran
(commandes à attribuer, envoi des relevés, régime de TVA). Liste précise : `CORRECTIONS.md`, partie B.
