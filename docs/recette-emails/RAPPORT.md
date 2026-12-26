# Recette des e-mails au châssis 2027

Contrôle du 26/12/2026, lecture seule, sur `main` au commit `d49cd0d8`. Aucun e-mail envoyé, aucun interrupteur touché, aucun fichier existant modifié.

## En bref

- Les **233 e-mails** de la liste (elle en compte 233, pas 216) sont rendus au châssis 2027, **sans aucune erreur**.
- Les **14 fichiers de tests** de `src/lib/email/v2027/__tests__` passent.
- **Trois défauts à corriger avant d'allumer :**
  1. la version texte colle les libellés et les valeurs (« Heure11:00Durée45 minutes ») dans 27 e-mails ;
  2. `apporteur-avenant-appel-enregistre` déborde de l'écran et montre des signes de mise en forme bruts (`**`, `##`) ;
  3. le tiret long est dans les 233 e-mails, à cause de deux phrases fixes du châssis.
- **Un trou dans le contrôle :** 36 e-mails aux formateurs n'ont pas de données d'exemple complètes. Leur texte final n'a pas été vu.

## Synthèse par famille

« Défaut propre » : défaut du texte ou du rendu de cet e-mail. Les défauts communs à tous (section 3) ne sont pas comptés ici. Un e-mail peut avoir plusieurs défauts.

| Famille        |    Noms |  Rendus | En erreur | Avec défaut propre | dont tiret long | dont texte brut soudé | dont autre |
| -------------- | ------: | ------: | --------: | -----------------: | --------------: | --------------------: | ---------: |
| transactionnel |      21 |      21 |         0 |                  4 |               4 |                     0 |          0 |
| rendez-vous    |      15 |      15 |         0 |                  8 |               3 |                     8 |          0 |
| formation      |      19 |      19 |         0 |                 15 |              15 |                     5 |          0 |
| facturation    |      16 |      16 |         0 |                 14 |              11 |                    10 |          0 |
| apporteurs     |      87 |      87 |         0 |                  7 |               6 |                     0 |          1 |
| equipe         |      64 |      64 |         0 |                  8 |               8 |                     1 |          0 |
| alertes        |       7 |       7 |         0 |                  5 |               2 |                     3 |          2 |
| informatif     |       4 |       4 |         0 |                  2 |               1 |                     1 |          0 |
| **Total**      | **233** | **233** |     **0** |             **63** |          **50** |                **28** |      **3** |

« Autre » : emoji, débordement, mise en forme brute.

## Défauts réels, par e-mail

### 1. Version texte : libellés et valeurs collés (27 e-mails)

Le bloc récapitulatif est un tableau. Dans la version texte, les cases se suivent sans espace. La version HTML est correcte. Sur les quatre e-mails comparés à l'ancien châssis (`appel-confirme`, `facture-envoi`, `qualiopi-convocation`, `roi-report`), l'ancien n'a pas ce défaut : il vient du récapitulatif ajouté en 2027. Pour `questionnaire-avant-audit`, c'est seulement la coche qui est collée au texte.

| E-mail                              | Ce que lit le destinataire en texte brut                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `roi-report`                        | Valeur annuelle du temps récupérable18 000 € · Fourchette réalistede 12 000 € à 24 000 €                                             |
| `appel-confirme`                    | Heure11:00 · Durée45 minutes                                                                                                         |
| `appel-rappel-j1`                   | Heure11:00 · Durée45 minutes                                                                                                         |
| `appel-rappel`                      | Heure11:00 · Durée45 minutes                                                                                                         |
| `rdv-salon-confirme`                | Heure11:00 · Durée45 minutes                                                                                                         |
| `rdv-salon-rappel-j2`               | Heure11:00 · Durée45 minutes                                                                                                         |
| `rdv-salon-rappel-j1`               | Heure11:00 · Durée45 minutes                                                                                                         |
| `qualiopi-convocation`              | FormationPiloter son activité avec l'IA · Dateslundi 15 septembre 2026 au mardi 16 septembre 2026                                    |
| `qualiopi-rappel-j7`                | FormationPiloter son activité avec l'IA · Dateslundi 15 septembre 2026 au mardi 16 septembre 2026                                    |
| `qualiopi-rappel-j1`                | FormationPiloter son activité avec l'IA · Dateslundi 15 septembre 2026 au mardi 16 septembre 2026                                    |
| `qualiopi-relance-impayee`          | NuméroF-2026-0142 · Reste dû1 450,00 €                                                                                               |
| `qualiopi-emargement-lien`          | FormationPiloter son activité avec l'IA · Débutlundi 15 septembre 2026                                                               |
| `formateur-mission-proposee`        | NaturePiloter son activité avec l'IA · Rôleformateur principal                                                                       |
| `devis-envoi`                       | NuméroF-2026-0142 · Montant1 450,00 €                                                                                                |
| `devis-commande-confirmation`       | NuméroF-2026-0142 · Montant HT1 450,00 €                                                                                             |
| `relance-devis-client`              | NuméroF-2026-0142                                                                                                                    |
| `convention-envoi`                  | NuméroF-2026-0142 · FormationPiloter son activité avec l'IA                                                                          |
| `piece-exemplaire-signe`            | NuméroF-2026-0142 · Documentla convention de formation                                                                               |
| `facture-envoi`                     | NuméroF-2026-0142 · Montant1 450,00 €                                                                                                |
| `facture-pieces-remboursement-opco` | NuméroF-2026-0142 · Montant1 450,00 €                                                                                                |
| `autofacture-transmission`          | NuméroF-2026-0142 · Périodeaoût 2026                                                                                                 |
| `candidature-commercial-recap`      | CandidatCamille Dupont · VilleGrenoble                                                                                               |
| `rencontre-invitation`              | OùEn visioconférence                                                                                                                 |
| `alerte-demande-client`             | NomDupont                                                                                                                            |
| `questionnaire-avant-audit`         | ✓Des heures à gagner chaque semaine, dans tous les métiers. · ✓Une base mise à disposition de tous nos clients, qui s'enrichit de no |
| `apporteur-declaration-recue`       | EntrepriseSociété Exemple                                                                                                            |
| `opco-suivi-entreprise`             | FormationPiloter son activité avec l'IA · SessionSESS-2026-018                                                                       |

Même genre de défaut, déjà connu du dépôt : `documents-nouvelle-version` colle deux liens (« …lien-de-demonstrationTélécharger le PDF »). Le premier lien risque d'être inutilisable en texte brut.

### 2. `apporteur-avenant-appel-enregistre` : débordement et signes bruts

- **Débordement horizontal** : la page fait 635 px de large sur un écran de 375 px, et 691 px sur 600 px. Cause : l'empreinte de 64 caractères, sans point de coupure (« empreinte du texte signé : aaaaaaaa… »). Sans les empreintes, la page ne déborde plus (essayé). Une vraie empreinte a la même longueur. C'est le seul des 233 e-mails qui déborde.
- **Signes de mise en forme visibles** : « ## AVENANT AU CONTRAT D'APPORTEUR D'AFFAIRES », « \*\*Entre :\*\* ». C'est la copie exacte du texte accepté : la forme est peut-être voulue pour la preuve, mais elle se lit mal. À décider.
- C'est aussi l'e-mail le plus lourd (62,2 Ko), sous l'alerte de 102 Ko.

### 3. Défauts communs aux 233 e-mails (châssis et pied de page)

| Constat                    | Extrait                                                                | Remarque                                                                                               |
| -------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Tiret long                 | « © 2026 Axion-IA.com — Tous droits réservés. »                        | Dans le pied de tous les e-mails                                                                       |
| Tiret long                 | « Répondez simplement à cet e-mail — il arrive directement chez nous » | Dans la phrase de réponse, quand elle est affichée                                                     |
| « boîte 53 »               | « ELITE BUREAUX - boîte 53, 38100 Grenoble »                           | Adresse légale du siège, écrite exprès dans le code. À trancher : la retirer change une mention légale |
| « Axion-IA » sans « .com » | « AXION IA SAS · SAS française »                                       | Raison sociale officielle, donc normal                                                                 |

### 4. Tiret long dans le texte propre de l'e-mail (50 e-mails, dont 26 dans l'objet)

| E-mail                             | Où              | Extrait                                                              |
| ---------------------------------- | --------------- | -------------------------------------------------------------------- |
| `newsletter-confirm-optin`         | message         | Un clic et c'est terminé — sans confirmation, votre adresse…         |
| `gdpr-export-link`                 | message         | …mat JSON. Export de vos données — lien d'accès Vous avez demandé u… |
| `rgpd-demande-recue`               | message         | …tion. Référence : SESS-2026-018 — déposée le 28 août 2026. Axion-I… |
| `appel-confirme`                   | message         | …ous repartez avec un avis clair — même si la réponse est « ce n'es… |
| `appel-rappel-j1`                  | message         | …ous repartez avec un avis clair — même si la réponse est « ce n'es… |
| `appel-rappel`                     | message         | …ous repartez avec un avis clair — même si la réponse est « ce n'es… |
| `candidature-recue`                | message         | Une personne la lira — et vous aurez une réponse, posit…             |
| `avis-recu`                        | message         | Il est relu avant publication — quelques jours. Rien à faire de …    |
| `payment-link`                     | objet + message | Lien de paiement acompte — F-2026-0142…                              |
| `payment-receipt`                  | objet + message | Paiement reçu — F-2026-0142…                                         |
| `payment-failed`                   | objet           | Paiement non abouti — F-2026-0142…                                   |
| `force-majeure-notice`             | objet + message | Force majeure — intervention annulée…                                |
| `candidature-entretien-rappel`     | message         | en visioconférence — +33 7 00 00 00 00 Piloter son ac…               |
| `qualiopi-convocation`             | objet + message | Convocation — Piloter son activité avec l'IA…                        |
| `qualiopi-rappel-j7`               | message         | … votre espace. Formation Rappel — votre formation arrive ! Informa… |
| `qualiopi-rappel-j1`               | objet + message | C'est demain — Piloter son activité avec l'IA…                       |
| `qualiopi-satisfaction-j1`         | objet           | Votre avis compte — Piloter son activité……                           |
| `qualiopi-suivi-j30`               | objet           | Questionnaire à froid — Piloter son……                                |
| `qualiopi-positionnement`          | message         | …utes, et il se remplit en ligne — rien à imprimer, rien à renvoyer… |
| `qualiopi-questionnaire-relance`   | objet + message | Rappel — votre avis sur Piloter son……                                |
| `qualiopi-enquete-entreprise`      | message         | …là du ressenti des participants — que nous recueillons par ailleur… |
| `qualiopi-relance-impayee`         | objet + message | Facture F-2026-0142 — échéance dépassée…                             |
| `qualiopi-portail-acces`           | message         | Personnel, valable 90 jours — vos attestations et vos question…      |
| `qualiopi-emargement-lien`         | objet           | Votre lien de signature — Piloter son……                              |
| `qualiopi-presence-confirmation`   | objet           | Confirmez votre présence — Piloter son……                             |
| `qualiopi-presence-entreprise`     | objet           | Présence à confirmer — Piloter son activité……                        |
| `qualiopi-alerte-interne`          | objet + message | [CRITIQUE] Alerte formation — Facture arrivé……                       |
| `documents-nouvelle-version`       | objet + message | Mise à jour — Créneau du 3 septembre à……                             |
| `formateur-magic-link`             | message         | …n à l'espace formateur est prêt — il est juste en dessous, et aucu… |
| `formateur-mission-proposee`       | objet + message | Mission proposée — Piloter son activité……                            |
| `formateur-convocation-j7`         | objet + message | Dans 7 jours — Piloter son activité avec l'IA…                       |
| `formateur-rappel-j1`              | objet + message | Dans 7 jours — Piloter son activité avec l'IA…                       |
| `formateur-contresignature`        | objet + message | À contresigner — Piloter son activité avec……                         |
| `ressources-magic-link`            | message         | …able 15 minutes, à usage unique — supports, programmes et livrable… |
| `devis-envoi`                      | message         | 1 450,00 € — valable jusqu'au 30 septembre 20…                       |
| `devis-commande-confirmation`      | objet + message | Commande confirmée — F-2026-0142…                                    |
| `convention-envoi`                 | objet           | Convention à signer — Piloter son activité……                         |
| `piece-exemplaire-signe`           | objet + message | Votre exemplaire signé — F-2026-0142…                                |
| `facture-envoi`                    | message         | PDF joint — règlement attendu au plus tard l…                        |
| `autofacture-transmission`         | message         | PDF joint — vous pouvez contester son conten…                        |
| `candidature-commercial-confirmee` | message         | …et elle sera lue avec attention — c'est promis, pas par un robot. … |
| `candidature-commercial-recap`     | objet + message | …TURE COMMERCIAL] Camille Dupont — Grenoble…                         |
| `lead-apporteur-recu`              | message         | …→ Nos formations et prestations — formations, audit IA, implémenta… |
| `lead-apporteur-relance`           | message         | Trois minutes, sans CV — et nous préparons notre échange …           |
| `apporteur-invitation-appel`       | message         | …→ Nos formations et prestations — formations, audit IA, implémenta… |
| `apporteur-invitation-relance`     | message         | …→ Nos formations et prestations — formations, audit IA, implémenta… |
| `apporteur-page-en-ligne`          | message         | …anger ? Signaler une correction — depuis votre espace. Vous pouvez… |
| `vivier-information`               | objet + message | …e candidature chez Axion-IA.com — conservation dans notre vivier…   |
| `session-changement-stagiaire`     | objet           | Formation modifiée — Piloter son activité……                          |
| `session-changement-entreprise`    | objet           | Formation modifiée — Piloter son activité……                          |

Dans un objet, l'extrait peut s'arrêter tôt : le code coupe les objets trop longs.

### 5. Emoji (2 e-mails internes)

| E-mail                   | Objet                               |
| ------------------------ | ----------------------------------- |
| `alerte-demande-client`  | 🔴 IMPORTANT DEMANDE CLIENT MESSAGE |
| `recap-demandes-clients` | 🔴 Récap clients : aucune demande   |

Ces deux e-mails ne vont qu'à l'équipe. L'emoji de `alerte-demande-client` est exigé par un test du dépôt : il est voulu.

## À regarder, sans être des défauts sûrs

- **« garanti » (3 e-mails), toujours pour dire non** : `apporteur-page-en-ligne` (« nous ne pouvons pas garantir quand elle y apparaîtra »), `formateur-issue-retenu` et `formateur-espace-ouvert` (« aucun volume n'est garanti »).
- **Mauvais mot en attente chez les formateurs** : avec les données d'exemple, 28 e-mails `formateur-*` affichent le bouton « Ouvrir mon espace d'**apporteur** ». Aujourd'hui l'envoi aux formateurs retire ce lien, donc le bouton ne devrait pas partir. Le jour où le lien de l'espace formateur sera branché, le mot sera faux. L'ancien châssis a le même texte.
- **Pas de bouton principal : 116 e-mails.** Beaucoup sont de simples accusés de réception ou portent un lien dans le texte. Je n'ai pas jugé au cas par cas s'il en faudrait un ; liste dans `mesures.json` (`boutonPrincipal: null`).
- **Pas de lien de désabonnement : 19 e-mails** hors sécurité et facturation. C'est la règle écrite dans le code (alertes internes et messages de service). Liste : `newsletter-confirm-optin`, `rgpd-demande-recue`, `rgpd-effacement-confirme`, `reclamation-accuse`, `reclamation-reponse`, `qualiopi-presence-confirmation`, `qualiopi-alerte-interne`, `candidature-commercial-recap`, `apporteur-dossier-a-verifier`, `avis-refuse`, `avis-publie`, `vivier-information`, `devis-signe-a-contresigner`, `alerte-demande-client`, `recap-demandes-clients`, `questionnaire-reponses-recues`, `apporteur-declaration-recue`, `formateur-lien-espace`, `formateur-code-signature`.
- **Petit détail à 375 px** : dans « Copiez cette adresse : », les deux-points passent seuls à la ligne.
- **Phrase en double** : les trois e-mails `rdv-salon-*` disent deux fois « Répondez simplement à cet e-mail ».
- **« Axion-IA » sans « .com »** dans `reclamation-reponse`, `submission-reply`, `candidature-reponse` et `email-manuel` : cela vient des données d'exemple. En réel, cela dépend de la signature saisie.

## Contrôles sans aucun défaut (233 e-mails, données d'exemple, en français)

- Titre, préambule et version texte présents.
- Aucun lien vide, `#` ou contenant « undefined » ; aucun « undefined », « null », « [object Object] », `{{ }}` ou `${ }`.
- Aucune image sans texte de remplacement ; aucune largeur fixe au-dessus de 600 px.
- Poids : de 8,5 à 62,2 Ko, médiane 12,1 Ko.
- Aucun de ces mots visibles : « Diagnostic IA », « offert », « Qualiopi », « certifié », « interlocuteur unique », « un seul interlocuteur », « Aucun gain garanti », « ETI », « grands groupes », « Tour France IA », « Chiffrer, Essayer, Trancher ».
- Pas de débordement à 375 ni à 600 px, sauf l'avenant ci-dessus.

Un test témoin injecte des fautes fabriquées et confirme que ces détecteurs les voient, sauf pour le poids, « garanti », « un seul interlocuteur », « Aucun gain garanti », « boîte 53 », « Tour France IA » et « Chiffrer, Essayer, Trancher ».

## Tests existants : 14 réussis sur 14

- `alertes.spec.tsx` : réussi (11/11)
- `apporteurs.spec.tsx` : réussi (17/17)
- `chassis-2027.spec.tsx` : réussi (24/24)
- `delivrabilite-2027.spec.tsx` : réussi (111/111)
- `equipe.spec.tsx` : réussi (25/25)
- `eteint-rien-ne-change.spec.tsx` : réussi (4/4)
- `facturation.spec.tsx` : réussi (15/15)
- `familles-2027-partition.spec.ts` : réussi (7/7)
- `formation.spec.tsx` : réussi (16/16)
- `importable-worker.spec.ts` : réussi (3/3)
- `informatif.spec.tsx` : réussi (16/16)
- `planche-2027-garde.spec.ts` : réussi (4/4)
- `rendez-vous.spec.tsx` : réussi (23/23)
- `transactionnel.spec.tsx` : réussi (12/12)

## Ce qui n'a PAS été vérifié

- **36 e-mails aux formateurs avec leurs vraies valeurs.** Les données d'exemple ne remplissent pas leurs champs : on lit « La modification de [nature…] est enregistrée à compter du [date] ». À l'envoi, le code refuse de partir avec un crochet vide (lu dans le code, pas essayé). Liste : `formateur-echange-confirme`, `formateur-echange-rappel`, `formateur-dossier-a-verifier`, `formateur-dossier-a-completer`, `formateur-dossier-refuse`, `formateur-code-signature`, `formateur-presentation-methode`, `formateur-contrat-nouvelle-version`, `formateur-proposition-close`, `formateur-accord-enregistre`, `formateur-lettre-a-signer`, `formateur-lettre-relance`, `formateur-lettre-copie-signature`, `formateur-lettre-rectifiee`, `formateur-mission-retiree`, `formateur-formation-annulee`, `formateur-mission-en-attente`, `formateur-feuilles-manquantes`, `formateur-desistement-recu`, `formateur-releve-connexion`, `formateur-bilan-fin-formation`, `formateur-virement-fait`, `formateur-virement-en-attente`, `formateur-facture-rectifiee`, `formateur-trop-percu`, `formateur-facture-deposee`, `formateur-desaccord-recu`, `formateur-desaccord-non-retenu`, `formateur-piece-a-renouveler`, `formateur-piece-deposee`, `formateur-iban-changement`, `formateur-iban-valide`, `formateur-fin-autofacturation`, `formateur-fin-collaboration`, `formateur-avertissement`, `formateur-email-modifie`.
- **`devis-code-signature`** : le code de signature est absent des données d'exemple, sa place est vide. Son affichage n'a pas été vu.
- **Les variantes** : un seul jeu de données, une seule étape par e-mail. Certaines valeurs d'exemple sont incohérentes (un téléphone à la place du lieu) : c'est l'exemple, pas l'e-mail.
- **La version anglaise** : non mesurée ici.
- **Les vraies messageries** (Gmail, Outlook, Apple Mail), le mode sombre et l'arrivée en indésirables : tout a été vu dans Chromium seulement, en mode clair.
- **Les liens** : leur forme est contrôlée, aucun n'a été ouvert.
- **Le bandeau d'avis clients** : pas de base de données ici, donc il n'apparaît pas.
- **Les captures** : 24 e-mails sur 233, à deux largeurs. Je n'ai regardé à l'œil que celles à 375 px, en vignettes. L'image de `apporteur-avenant-appel-enregistre` est coupée à 4 000 px de haut. Pour les autres e-mails, seule la largeur a été mesurée.

## Refaire le contrôle

```bash
RECETTE_SORTIE=/tmp/rendus node_modules/.bin/vitest run --root . --config docs/recette-emails/vitest.config.ts
RECETTE_SORTIE=/tmp/rendus node docs/recette-emails/captures.mjs   # CHROMIUM=<binaire> si besoin
```

Toutes les mesures par e-mail sont dans `mesures.json`, les images dans `captures/` (pour chaque famille : l'e-mail le plus léger, le médian et le plus lourd).
