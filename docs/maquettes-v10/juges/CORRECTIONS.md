# Corrections demandées par le jury

Objectif : 9/10 ou plus sur chaque écran, pour chacun des six juges. Priorités : **P0** bloque la validation
(contrôle obligatoire en échec, erreur de fait, fonction d'argent ou de contrat sans écran) ; **P1** empêche
d'atteindre 9 ; **P2** finition. Format : écran · élément · texte actuel → changement demandé.

## A. Espace apporteur (`docs/maquettes-v10/espace/espace.html`)

### P0

1. **Tous les écrans · feuille de style.** Actuel : ~140 déclarations sous 18 px (99 à 16 px, 31 à 14 px, 7 à 17 px,
   2 à 15 px) et 23 styles en ligne ; ex. `.erreur`, `.pastille`, `.etiq`, `.petit`, `.fiche p`, `.dates-m`, `.compteur`,
   `.leg`, `.sous-r`, `.suivi`, `.btn-mini`, `.ent .corps dl`. → Tout texte de contenu à 18 px au moins. Seule
   exception admise, à écrire dans la SPEC avec la décision de Will : libellés du menu et de la barre du bas, et à
   16 px au moins (pas 14). Ajouter à la maquette le contrôle par script (0 déclaration sous 18 px hors exception).
2. **E-17 Ma page web · états.** Actuel : 4 états (À faire, En préparation, En relecture, En ligne). → Ajouter
   3 états, chacun avec un bouton : « Une modification est demandée » + la phrase de l'équipe + « Corriger ma page » ;
   « Une nouvelle photo est demandée » + motif + « Changer ma photo » ; « Votre page n'a pas été retenue » + motif +
   « Nous écrire ». Ils répondent à `apporteur-page-precisions`, `apporteur-photo-a-refaire`, `apporteur-page-refusee`
   et à « Demander une modification » de la console.
3. **E-15 Mon compte · compte bancaire.** Actuel : bouton « Demander un changement » sans suite. → Dessiner le
   formulaire (nouvel IBAN, titulaire, justificatif), l'écran « Regardez vos e-mails pour confirmer », et la page de
   confirmation `/apporteur/dossier/compte/[demande]/[signature]` (confirmée, lien expiré, demande bloquée).
4. **E-15 Mon compte · avenant.** Actuel : « Un avenant attend votre lecture » + « Accepter l'avenant » / « Décliner
   l'avenant » sans le texte. → Bouton « Lire l'avenant » qui ouvre un écran de lecture (texte, PDF, ce qui change en
   3 points), puis « Accepter » en bas de ce texte seulement.
5. **E-02 Accueil · tuiles de prime.** Actuel : « 6 Journées 600 € de prime du mois », alors que le relevé du même
   écran (décembre) dit « 6 : 700 € ». → Afficher les montants du mois en cours (décembre : 700 €) ; la grille de
   janvier passe dans « Le détail des primes ».

### P1

6. **E-02 Accueil · premier jour.** Actuel : « Pour démarrer, 3 étapes » puis « 0 sur 9 Bien démarrer », « Ma photo »
   dans les deux. → Un seul parcours au premier jour (les 3 étapes) ; Bien démarrer n'apparaît qu'une fois ces
   3 étapes faites. Le bloc « Ce que rapporte une Journée IA » se replie au premier jour.
7. **E-02 Accueil, E-05 Mes commissions, E-01 · formule codée.** Actuel : « Décembre 2026 : 2 = 150 €, 6 = 700 €,
   10 = 2 000 €. À partir de janvier 2027 : 2 = 150 €, 6 = 600 €, 10 = 2 000 €. » → « En décembre : 150 € dès
   2 Journées, 700 € dès 6, 2 000 € dès 10. » La ligne de janvier va dans le repli.
8. **E-02 Accueil · « Ce qui compte ».** Actuel : « si son prix net est d'au moins 1 341 € HT » et « Rien n'est versé
   sans chiffre d'affaires encaissé. » → « si le client a payé au moins 1 341 € HT (le prix moins une remise
   éventuelle) » ; « Nous vous versons une prime quand le client a payé. »
9. **E-16 Prime du mois · longueur.** Actuel : ~3 000 mots uniques sur l'écran (tous états). → En tête : 3 lignes
   (mon avancement, le palier suivant, la date de versement) ; tout le reste dans des replis titrés (« Les règles »,
   « Cas particuliers », « Exemples ») ; viser 150 mots visibles à l'arrivée.
10. **E-23 La Journée IA · garantie.** Actuel : la promesse sans condition. → Ajouter sous la promesse, en petit
    (18 px) : la condition en vigueur (aujourd'hui : « Condition : le décideur et les personnes prévues sont présents
    pendant l'audit. ») et « sur demande écrite ». Faire valider la condition de la nouvelle garantie par Will.
11. **E-23 La Journée IA · Bras droit IA.** Actuel : « Le Bras droit IA · Offert 1 an », sans explication. → Une ligne :
    ce que c'est, dit en mots de dirigeant (texte à fournir par Will ; ne rien inventer).
12. **E-23 · source unique.** Actuel : la maquette dit « 10 000 € HT » et « un échange » ; le code dit « 3 fois le prix »
    (`src/content/journee-ia-commun.ts`, `GARANTIE_PHRASE`) et « Diagnostic IA gratuit, 45 minutes »
    (`guide-conviction.ts`, point 9 ; `offre.ts`, `dureeMinutes: 45`). → Inscrire dans la SPEC que l'intégration
    commence par changer ces constantes (PR à part, décision de Will), sinon l'écran affichera l'ancienne offre.
13. **E-24 Rendez-vous · actions.** Actuel : liste sans bouton. → Chaque ligne ouvre l'entreprise (« Voir
    l'entreprise ») ; ajouter les états « Annulé » et « À replanifier » s'ils existent dans le code (sinon le dire).
14. **E-15 Mon compte · régime de TVA.** Actuel : absent. → Ligne « Ma TVA : non assujetti / assujetti » avec
    « Demander un changement », en lien avec `apporteur-regime-tva` ; dire sur E-05b si l'autofacture porte la TVA.
15. **E-15 Mon compte · Ma page web.** Actuel : « Votre page publique : prénom, ville si vous le souhaitez,
    secteurs. » → « Votre page web : photo, prénom et quelques lignes. » ; « page publique » → « Ma page web »
    partout (aussi sous Ma photo : « espace, page publique, visuels » → « espace, Ma page web, visuels »).
16. **E-01, E-02, E-18, E-19 · compteurs.** Actuel : « Pour moi 4/9 », « Parcours terminé 9 sur 9 », « 0 étape sur 9 ».
    → Pas de compteur « N sur M » : « Bien démarrer : en cours » / « Bien démarrer : terminé » et la prochaine
    étape nommée.
17. **E-02, E-04 · délais.** Actuel : « encore 54 jours » (47 occurrences). → « Réservée jusqu'au 1ᵉʳ février 2027 »
    (la date, pas le compte à rebours).
18. **E-22 Présenter un contact · message.** Actuel : « Axion-IA.com, qui aide les petites entreprises à se servir de
    l'intelligence artificielle ». → « Axion-IA.com, start-up française qui aide les entreprises et les organisations
    à gagner du temps avec l'IA ».
19. **Tous les écrans · accessibilité.** Actuel : aucun lien d'évitement ; `min-height` de 24, 28, 32 et 40 px. →
    Lien « Aller au contenu » en premier élément ; toute cible à 44 × 44 px au moins.
20. **E-21 Règlement · liste.** Actuel : un seul règlement. → Lien « Règlements précédents » vers la liste
    (`/challenge/reglements`) ; « Empreinte 7be2a1 (le texte exact, figé) » → « Version 1 du 18 décembre 2026, texte
    figé ».

### P2

21. **E-01 Cadre · note.** Actuel : « Téléphone : barre du bas Accueil · Entreprises · Clients · Commissions · Moi ».
    → « Accueil · Journée IA · Entreprises · Commissions · Plus ».
22. **E-08 Mes supports · dimensions.** Actuel : « 1080 × 1080 » sous chaque visuel. → Retirer (ou les mettre dans
    l'infobulle) ; « fond perdu de 3 mm inclus » → « marge de coupe incluse ».
23. **E-10 Carte · impression.** Actuel : « Ouvrez le site d'impression indiqué dans le guide » et « bords perdus de
    3 mm » ; guide en 5 étapes ouvert. → Nommer le guide par un lien (« Guide d'impression ») ; « marge de coupe
    incluse » ; étapes et conseils repliés (recommandation de l'audit, § 5).
24. **E-23 · message à copier.** Actuel : « [Votre prénom], collaboratrice Axion-IA.com ». → « Collaboratrice
    Axion-IA.com » avec majuscule, comme la carte.
25. **E-05b Factures · autofacture.** Actuel : « Axion-IA.com établit l'autofacture à votre place. » → ajouter : « Une
    autofacture est la facture que nous rédigeons pour vous, en votre nom. »
26. **E-04 Mes entreprises · SIREN.** Actuel : « SIREN 000 000 016 » sur chaque carte. → dans le détail replié seulement.
27. **E-18 Pour moi · Me former.** Actuel : « Charte de marque ». → « Nos couleurs et notre logo ».
28. **Kit réseaux · Google Business.** Actuel : retiré sans trace de décision. → Citer la décision de Will dans la SPEC,
    et prévoir l'extinction de `equipe.kit_google_fiche_officielle` et de l'étape côté console (voir B-3).
29. **`/outils` (« Mes outils en ligne »).** Actuel : disparu sans mention. → Écrire dans la SPEC ce que devient la
    route (redirection vers Mes supports) et où vont les « textes à publier ».
30. **Page `/demande-contrat/[fiche]/[signature]`.** Actuel : absente. → La dessiner (ou la déclarer hors périmètre
    dans la SPEC, avec la raison).

## B. Console des apporteurs (`docs/maquettes-v10/console/console.html`)

### P0

1. **C-06 Commissions, Comptes bancaires · mot interdit « reprise ».** Actuel : « Autres : attente vigilance,
   annulées, reprises, retenues », état « Reprise », bouton « Enregistrer une reprise », « Reprise des empreintes ».
   → « Autres : attente de vigilance, annulées, récupérées, retenues » ; état « Récupérée » ; bouton « Récupérer une
   commission » ; « Reprise des empreintes » → « Mettre à jour les empreintes ».
2. **Fiche apporteur, onglet Activité, Bien démarrer · « Ma page ».** Actuel : « Ma page sur le site ». → « Ma page web ».
3. **Fiche apporteur, Bien démarrer · liste des étapes.** Actuel : « Fiche Google Business Profile », pas de signature.
   → Remplacer par « Ma signature d'e-mail » (étape 7, comme l'espace) ; mêmes 9 étapes, même ordre que E-19.
4. **Tous les écrans · tailles.** Actuel : `.r-lbl`, `.g-tete`, `.g-liste a .n` à 10 px ; `.cmdk`, `.tb-user .av`,
   `.r-marque .t span` à 12 px ; `.admin-topbar .brand .a`, `.tb-user`, `.r-recherche input` à 13 px ;
   `.stat .vl small` à 14 px. → 15 px au moins (ou exception écrite par Will pour le rail, à 13 px au moins).
5. **C-07 Modèles d'e-mails · filtre.** Actuel : « Aux entreprises présentées 5 » pour `apporteur-presentation-recue`,
   `-presentation-refusee`, `-presentation-non-retenue`, `-proposition-ecartee`, `-attribution-confirmee`. → Ces
   modèles partent à l'apporteur (`EMAILS.md`). Filtres : « Dossier et contrat », « Entreprises présentées (à
   l'apporteur) », « Argent », « Page web », « Challenges ».
6. **Fiche apporteur, Supports · parité.** Actuel : « Cinq fiches », Facebook couverture 820 × 312, Instagram
   1080 × 1350. → Les 9 fiches de E-08 ; Facebook 1640 × 624 et 1640 × 924 ; Instagram 1080 × 1440 ; même ordre (carte
   en tête). Le bandeau « Mêmes visuels que dans son espace » doit être vrai.
7. **Fiche apporteur, Page web · bouton de l'aperçu.** Actuel : « Prendre rendez-vous ». → « Prendre un échange »
   (comme E-17 et l'offre).
8. **C-06 Commissions · commandes à attribuer.** Actuel : absent. → Onglet ou bloc « Commandes à attribuer » (commande
   payée sans apporteur : choisir l'apporteur ou « aucun », aperçu de `apporteur-commande-non-attribuee`).
9. **C-06 Relevés de novembre 2026 · envoi.** Actuel : seulement « Virement fait » et « Relevé PDF ». → Boutons
   « Préparer les relevés » et « Envoyer à tous » (aperçu de `apporteur-releve-mensuel`), bandeau d'anomalies
   (montant négatif, compte non validé…), état « Envoyés le … ».
10. **Tiroir « Virement fait » · montant.** Actuel : « Montant en euros HT », « Il doit être égal au montant dû :
    500,00 € ». → « Montant viré (TTC si l'apporteur facture la TVA) », comparé au montant dû selon son régime ; afficher
    le régime à côté.

### P1

11. **Fiche apporteur · régime de TVA.** Absent. → Ligne « TVA : non assujetti » + « Changer le régime » (aperçu de
    `apporteur-regime-tva`), dans l'onglet Contrat.
12. **Fiche apporteur · actions manquantes.** Absentes : « Affecter de force », « Rectificatif » (autofacture),
    historique des e-mails envoyés, messages reçus, rendez-vous Calendly, « Relier sa fiche équipe ». → Les dessiner
    dans les onglets Échanges, Argent et Page web (ou les lister comme repris tels quels avec leur emplacement).
13. **Fiche apporteur · données de Camille.** Actuel : ventes, factures et pièces différentes de l'espace (voir
    JUGEMENT-CONSOLE, partie 5). → Reprendre le jeu de données de l'espace : mêmes entreprises, mêmes dates, mêmes
    numéros d'autofacture (`AF-2026-000N`, un seul préfixe), même état de l'attestation de vigilance partout.
14. **Fiche apporteur · longueur.** Actuel : 11 onglets, ~2 700 mots uniques. → En tête, un bloc « À faire pour
    Camille » (pièce à vérifier, page à valider, prime à valider) avec les boutons ; regrouper Connexions dans Contrat
    et Réseau dans Activité (9 onglets au plus).
15. **C-09 Pages web à valider · bouton de liste.** Actuel : « Valider et publier » directement dans le tableau. →
    « Ouvrir » partout ; « Valider et publier » seulement après l'aperçu (comme la fiche).
16. **C-09 · actions.** Actuel : « Demander une modification » seulement. → Ajouter « Demander une nouvelle photo » et
    « Refuser la page » (motif + aperçu de l'e-mail).
17. **C-05 Entreprises présentées · fonctions.** Absentes : « Rattraper une déclaration », « Rendez-vous proposés »
    (valider ou refuser), « Étendre à l'entreprise ». → Les dessiner.
18. **C-07 Modèles d'e-mails · couverture.** Actuel : 11 modèles ; 61 gabarits `apporteur-*` existent. → Montrer la
    liste complète groupée (ou dire lesquels sont modifiables dans `modeles-emails.ts` et pourquoi les autres non) ;
    retirer les codes techniques de la colonne visible (les garder en infobulle).
19. **Écrans « Existant » (9) et « Lot 3 ».** Actuel : titre et adresse seulement. → Une capture ou un dessin fidèle de
    chaque écran dans le nouveau cadre, avec ses états ; pour le Registre, ajouter « Contrôle du registre » ; pour
    Comptes bancaires, l'écran de demande et la mise à jour des empreintes.
20. **C-01 Cadre · rédaction.** Actuel : « la marque « Axion-IA » », « test d'accès à l'objet d'un autre (IDOR) et
    relecture Opus ». → « Axion-IA.com » ; les mentions techniques vont dans la SPEC, pas dans l'écran.
21. **Fiche apporteur, Argent · « regles.ts ».** Actuel : « Calculé par le moteur de commissions du site (regles.ts,
    la référence unique). » → « Calculé automatiquement selon le contrat. Cet écran montre ce qui a été retenu à
    l'époque. »
22. **Tous les écrans · accessibilité.** Pas de lien d'évitement ; cibles de 28, 30, 36 px. → « Aller au contenu » ;
    44 px au moins.

### P2

23. **C-04 / C-09 · villes.** Julien Garnier « Bordeaux » puis « Nantes », Sophie Lambert « Nantes » puis « Rennes ». →
    Une seule ville par personne dans toute la maquette.
24. **C-06 Commissions · libellés.** « Née le » → « Créée le » ; « Dues (facturées) » → « À verser ».
25. **Fiche apporteur, Activité · « visios tenues ».** Actuel : « Rendez-vous tenus 12 · visios tenues ». → « rendez-vous
    tenus » (un rendez-vous peut être dans les locaux ou par téléphone).
26. **C-02 Pilotage, C-07 Challenges · densité.** ~1 500 et ~2 300 mots uniques. → Une ligne « À faire maintenant » en
    tête ; tuiles secondaires repliées.

## C. Commun aux deux maquettes

1. **P0 · contrôles par script.** Chaque maquette porte en pied son contrôle automatique (mots interdits, « Ma page »
   sans « web », tailles minimales, « ! ») et il doit rendre 0 avant toute nouvelle demande de jugement.
2. **P1 · jeu de données unique.** Un seul fichier d'exemple (personnes, villes, entreprises, ventes, factures, pièces)
   lu par les deux maquettes, pour que la console « lecture seule » montre vraiment ce que voit l'apporteur.
