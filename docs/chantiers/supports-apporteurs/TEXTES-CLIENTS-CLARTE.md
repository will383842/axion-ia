# Fiches CLIENT : clarté et textes corrigés (09/12/2026, concepteur Opus)

Périmètre : S02, S03 (et variantes femme/homme), S04, S05, S06, S07, S08, S09, S10. S11 et S17 hors périmètre.
Retour de Will traité : « pas assez clair (Journée IA, formations, Audit IA) ; le client doit comprendre tout de suite et être convaincu, l'apporteur aussi ; côté client on ne dit pas apporteur d'affaires mais collaborateur ».

Sources lues (origin/main du dépôt axion-ia, 09/12) : `docs/charte/CHARTE-AXION-IA-COM.md` (§ 0, § 1.1, § 2, B20, § 13.10) ; `src/content/journee-ia-commun.ts` ; `src/content/pricing.ts` ; `src/app/[locale]/audit/page.tsx` l. 130 ; `src/app/[locale]/un-a-un/page.tsx` ; `src/app/[locale]/interventions/dirigeants/page.tsx` ; `src/content/sites-web.ts` ; `src/content/formations/catalog-v2-facts.ts` l. 276 ; `src/app/[locale]/formations/entreprise/page.tsx` ; `src/features/apporteurs-reseau/contrat-v2.ts` (art. 8.2, 8.3, 22, 22 bis.3) ; `src/features/apporteurs-reseau/outils-communication.ts` ; `src/app/c/[[...code]]/route.ts` ; `VERIFICATION-LOI-IA.md`.
Aucun fait inventé : chaque fiche liste ses sources sous ses textes.

---

## 1. Notes de clarté (un dirigeant pressé, 10 secondes)

Grille : QUOI / POUR QUI / COMBIEN DE TEMPS / CE QU'IL OBTIENT / CE QU'IL FAIT ENSUITE (2 points chacun).

| Fiche | Note | Ce qui manque | Phrases floues ou jargon (citées) |
|---|---|---|---|
| S02 Services | 4/10 | Quoi (aucun service expliqué), pour qui, durée | « audite, forme et met l'IA en place » (trois verbes, aucun exemple) ; « Où l'IA vous fait gagner du temps. » (ne dit pas ce qu'est un audit) ; « Vos équipes à l'aise avec l'IA. » ; « Des outils qui travaillent pour vous. » ; « Accompagnement et conférences. » ; pastille « Sans engagement » (ambiguë : seul le Diagnostic l'est) ; « Apporteur d'affaires indépendant » |
| S03 Journée IA | 7/10 | Pour qui ; contenu du rapport ; ensuite | pastilles « Rapport complet » et « 1 j » (muettes) ; « Audit de vos tâches, avec vos équipes. » ; « Un prix, une journée / Le seul tarif public d'Axion-IA.com. Tout le reste se fait sur devis. » (parle de nous, pas du client) ; aucun appel à l'action ; « Apporteur d'affaires indépendant » |
| S04 Loi IA | 6/10 | Ce qu'il obtient ; ensuite | « Usages sensibles » ; « Produits réglementés » ; « Reformulée en 2026 : il faut agir, sans garantir un niveau précis pour chacun. » ; « Pratiques interdites : jusqu'à 35 M€ ou 7 % » (effrayant, hors sujet pour une PME qui utilise ChatGPT) ; « Agir pour que chacun sache utiliser l'IA » |
| S05 Formation | 5/10 | Pour qui (groupe de 2 à 15) ; ce qu'il obtient ; ensuite | « Trois niveaux » (ce sont trois TYPES) ; pastille « 4 h → 2 jours » (4 h n'existe qu'en formation générale) ; « Chacun repart avec son dossier de travail. » ; « Nous choisissons l'outil et le niveau avec vous. » |
| S06 Audit | 3/10 | Ce qu'est un audit ; pour qui ; durée réelle ; ensuite | « Un audit, quatre formules » ; « Solo / Standard / Avancé » ; « multi-acteurs » ; « une ou deux unités et un ou deux sites, avec un cadre de pilotage » ; « Nous calibrons la formule » ; pastille « 1 jour sur place » (faux pour l'audit approfondi : 2 à 6 semaines, `audit/page.tsx` l. 130) ; « Aucun montant affiché » ; « Le même, du premier échange à la restitution » (laisse croire que la personne de la fiche suit tout, contraire au contrat art. 8.3) |
| S07 Mise en place | 3/10 | Quoi (aucun exemple), pour qui, durée, ensuite | titre « Mettre l'IA au travail » ; « Assistants et agents » ; « CRM et ERP » ; « Intégrations » ; « Sans code » ; « cas d'usage » ; « Déploiement transverse » ; « Grand programme / Programme annuel » ; « Pilote d'abord » sans dire ce qu'est un pilote |
| S08 Dirigeants | 5/10 | La journée concrètement ; ensuite | « Votre cap IA » ; « Vision IA stratégique » ; « 5 à 10 leviers » ; « note de cadrage » ; « cahier de prompts » ; « Coaching d'un collaborateur clé » (ici « collaborateur » = salarié du client : collision avec « Collaborateur Axion-IA.com ») ; « Préparation sur votre poste » |
| S09 Sites web | 6/10 | Durée ; pour qui ; exemple | « Recherche qui comprend » ; « Suggestions intelligentes » ; « Parcours personnalisé » (abstraits) |
| S10 Prochaine étape | 7/10 | Comment réserver | « Scannez » (ne dit pas ce que fait le code) ; « Apporteuse d'affaires indépendante » |

Constats communs :
1. Aucune fiche ne définit les mots qui reviennent partout : audit IA, Journée IA, formation, mise en place. → Définition en une phrase avec un exemple métier, identique partout (§ 2.0).
2. Le nom de l'offre passe avant le bénéfice. → Titre = bénéfice, sous-titre = nom de l'offre.
3. Pas d'appel à l'action écrit (sauf S10). → Même appel partout : Diagnostic IA gratuit de 45 minutes.
4. Mention « Apporteur(se) d'affaires indépendant(e) » : interdite côté client (charte § 2). → Remplacée (§ 3).

---

## 2. Textes corrigés

### 2.0 Blocs communs (identiques sur toutes les fiches)

**Définitions (une phrase + un exemple métier)**
- **Audit IA** : nous regardons comment vos équipes travaillent et nous repérons les tâches que l'IA peut faire à leur place, avec le temps gagné chiffré en heures et en euros. Exemple : au service comptable, la saisie des factures fournisseurs.
- **Formation** : vos équipes apprennent à se servir de l'IA sur leurs propres dossiers, pas sur des démonstrations. Exemple : un commercial apprend à préparer ses relances clients à partir de ses vrais e-mails.
- **Journée IA** : une journée dans vos locaux. Le matin, nous repérons où l'IA vous fait gagner du temps. L'après-midi, nous formons vos équipes à s'en servir.
- **Mise en place** : nous installons l'outil d'IA dans votre entreprise, relié à vos logiciels, et nous l'essayons sur un premier cas avant d'aller plus loin. Exemple : un assistant qui lit les bons de commande reçus par e-mail et les saisit dans votre logiciel.

**Appel à l'action (toutes les fiches ; S10 le développe)**
> Première étape : le Diagnostic IA, gratuit. 45 minutes, en visio ou par téléphone, sans engagement.
> Scannez le code : vous arrivez sur ma page, d'où vous réservez.

Sources : `src/content/__tests__/offre-source-unique.spec.ts` l. 54 (« Diagnostic IA · 45 minutes · gratuit et facultatif · en visio ou par téléphone · sans engagement ») ; QR : `src/app/c/[[...code]]/route.ts` (page publique de la personne si en ligne, sinon l'accueil). Deux libellés à prévoir : page en ligne → phrase ci-dessus ; page éteinte → « Scannez le code pour réserver sur axion-ia.com ».

**Bloc contact**
> Votre contact · Camille DURAND · Collaboratrice Axion-IA.com (ou Collaborateur Axion-IA.com) · 06 12 34 56 78 · camille.durand@exemple.fr

**Pied 8 pt, une fois par fiche (charte B20), OBLIGATOIRE**
> Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel. Axion-IA.com établit le devis et réalise la mission.
> Axion-IA.com · AXION IA SAS

**« Un seul interlocuteur »** : écrire « Un seul interlocuteur chez Axion-IA.com, du premier échange à la mise en place » (charte § 2), jamais collé au bloc contact : la personne de la fiche ne participe à aucun entretien de vente (contrat art. 8.3).

---

### S02 — Tous nos services en une page

| Élément | Texte |
|---|---|
| Titre | L'IA qui fait gagner du temps à vos équipes |
| Accroche | Axion-IA.com repère où l'IA vous rapporte, forme vos équipes et installe les outils. Partout en France, quelle que soit la taille de votre entreprise. |
| Pastilles | Un seul interlocuteur · Toute la France · Sur vos vrais dossiers |
| Vedette | **La Journée IA, pour commencer.** Le matin, nous repérons où l'IA vous fait gagner du temps. L'après-midi, nous formons vos équipes. 1 490 € HT par journée. |
| Tuile Audit | **Savoir où l'IA vous rapporte.** Nous repérons les tâches que l'IA peut faire à votre place, avec le gain en heures et en euros. Sur devis. |
| Tuile Formation | **Des équipes qui s'en servent vraiment.** Sur vos propres dossiers, de 4 h à 2 jours, par groupe de 2 à 15 personnes. Sur devis. |
| Tuile Mise en place | **Les tâches répétitives, faites par l'IA.** Nous installons l'outil, relié à vos logiciels, et l'essayons d'abord sur un cas. Sur devis. |
| Tuile Dirigeants | **Une journée rien que pour vous.** En tête-à-tête avec un expert, puis une note écrite sous 7 jours. Conférences pour vos équipes. Sur devis. |
| Garantie (Journée IA, mot pour mot) | « Si les gains identifiés dans votre rapport n’atteignent pas 3 fois le prix HT de la journée, vous êtes remboursé sur demande écrite. » Condition : le décideur et les personnes prévues sont présents pendant l’audit. |
| Appel à l'action | bloc commun |

Retirés : pastille « Sans engagement », « Accompagnement et conférences ».
Sources : `journee-ia-commun.ts` (`DEROULE_JOURNEE_IA`, `GARANTIE_PHRASE`, `CONDITION_GARANTIE`) ; prix = `formatTierPrice(JOURNEE_IA_TIER, "fr")` ; formation : `pricing.ts` `FORMATION_PRICE_MATRIX` l. 393-395 et `groupSizeFr` l. 433 ; dirigeant 7 jours : `un-a-un/page.tsx` l. 267-269.

---

### S03 — La Journée IA (variantes femme/homme : mêmes textes)

| Élément | Texte |
|---|---|
| Titre | En une journée, vous savez où l'IA vous fait gagner du temps |
| Sous-titre | La Journée IA, dans vos locaux, partout en France |
| Accroche | Le matin, nous repérons vos plus gros gains. L'après-midi, nous formons vos équipes à s'en servir. Pour les entreprises de 2 à 250 salariés. |
| Chiffres clés | 1 490 € HT par journée · 4 h de formation · rapport sous 10 jours ouvrés |
| Bloc 1 Le matin | **Audit, 2 à 4 h.** Nous passons vos services en revue avec vous et vos équipes. Nous retenons les 3 à 5 tâches qui rapportent le plus. |
| Bloc 2 L'après-midi | **Formation, 4 h.** Vos équipes travaillent sur leurs propres dossiers. Chaque participant reçoit une attestation. |
| Bloc 3 Ensuite | **Votre rapport sous 10 jours ouvrés** : vos gains chiffrés, les tâches à automatiser classées par rentabilité, et votre plan d’action sur 90 jours. |
| Exemple (facultatif) | Exemple type : 6 h de relances par semaine, à 35 € de l’heure, sur 45 semaines travaillées, c’est 9 450 € de temps payé chaque année. |
| Garantie (mot pour mot) | « Si les gains identifiés dans votre rapport n’atteignent pas 3 fois le prix HT de la journée, vous êtes remboursé sur demande écrite. » Condition : le décideur et les personnes prévues sont présents pendant l’audit. |
| Bonus (8 pt, phrase intégrale du code) | `DEDUCTION_JOURNEE_IA` : « Si vous signez, dans les 60 jours suivant la journée, un devis de mise en place d'une automatisation ou d'une intégration d'au moins 5 000 € avant déduction, les 1 490 € HT de la Journée IA sont déduits de ce devis, une seule fois. Cette déduction ne se cumule pas avec un remboursement au titre de la garantie. » |
| Ligne de prix | 1 490 € HT par journée. Tarif à jour : axion-ia.com/fr/journee-ia · Fiche du JJ/MM/AAAA |
| Appel à l'action | bloc commun |

Retirés : « Un prix, une journée / Le seul tarif public… », pastilles « Rapport complet » et « 1 j ».
Sources : `EN_BREF_JOURNEE_IA_PARAGRAPHES` (2 à 250 salariés, 4 h, attestation) ; `DESCRIPTION_SERVICE_JOURNEE_IA` (2 à 4 h, 3 à 5 tâches) ; `RAPPORT_COMPLET` ; `GARANTIE_PHRASE` ; `CONDITION_GARANTIE` ; `DEDUCTION_JOURNEE_IA` ; exemple : `src/app/[locale]/_accueil/contenu.ts` l. 95 + `gainExempleEur()` (6 × 45 × 35). En production, prix, exemple et déduction passent par `remplacerJetons()`, jamais écrits à la main. La déduction ne va JAMAIS sur S05 (`journee-ia-commun.ts` l. 116).

---

### S04 — La loi européenne sur l'IA (faits inchangés, vérifiés le 09/12 ; seul le vocabulaire change)

| Élément | Texte |
|---|---|
| Titre | Vos équipes utilisent ChatGPT ? La loi européenne vous concerne déjà |
| Accroche | Depuis le 2 février 2025, toute entreprise dont les salariés utilisent l'IA au travail doit agir pour qu'ils sachent s'en servir. Quelle que soit sa taille. |
| Pastilles | Déjà en vigueur · Toutes les tailles · Aucun certificat imposé |
| Test | Êtes-vous concerné ? Une seule case suffit. ☐ Vos salariés utilisent ChatGPT ou Copilot ☐ Un assistant automatique répond à vos clients ☐ Un logiciel trie vos CV |
| Frise | **2 février 2025, en vigueur** — Former vos équipes : chacun doit savoir se servir de l'IA et en connaître les risques. · **2 août 2026, en vigueur** — Dire quand c'est une IA : signaler une image, une vidéo ou un son truqués par IA. Pour un assistant qui répond à vos clients, le plus sûr est de l'afficher. · **2 décembre 2027** — Décisions sur des personnes (tri de CV, évaluation des salariés, crédit aux particuliers) : un humain contrôle, les personnes sont informées. · **2 août 2028** — IA intégrée à des machines ou à des dispositifs médicaux : surtout pour les fabricants. |
| Vrai / faux | « Il faut un certificat. » Faux : ni certificat, ni organisme agréé, ni durée imposée. Garder une trace interne est conseillé. · « C'est pour les grandes entreprises. » Faux : la règle vaut pour toutes. Les PME ont des allègements, pas une dispense. · « La règle a été supprimée. » Faux : elle a été réécrite en 2026. Vous devez agir, sans avoir à garantir le niveau de chaque salarié. |
| Sanctions | Les plus lourdes visent les usages interdits. Pour une PME, c'est toujours le plus faible des deux plafonds. En 8 pt : usages interdits, jusqu'à 35 M€ ou 7 % du chiffre d'affaires mondial ; transparence et décisions sur des personnes, jusqu'à 15 M€ ou 3 %. |
| Ce qu'il obtient | Par où commencer : lister vos outils, fixer les règles, former, garder une trace. La Journée IA lance ces quatre gestes dans vos locaux : vos équipes sont formées l'après-midi, chaque participant reçoit une attestation. Ce n'est ni une obligation ni une certification. |
| Appel à l'action | bloc commun |
| Mention 8 pt (inchangée) | Information générale, à jour au 09/12/2026, ne remplace pas un conseil juridique. Sources : règlement (UE) 2024/1689 modifié par le règlement (UE) 2026/1744 ; Commission européenne, 26/11/2026. |

Sources : `VERIFICATION-LOI-IA.md` l. 28-65 ; attestation : `EN_BREF_JOURNEE_IA_PARAGRAPHES[1]`. Auditeur juridique Opus avant allumage (reformulation des sanctions et de l'accroche : sens inchangé, à confirmer).

---

### S05 — Former vos équipes à l'IA

| Élément | Texte |
|---|---|
| Titre | Vos équipes apprennent l'IA sur leurs propres dossiers |
| Sous-titre | La formation IA d'Axion-IA.com, partout en France |
| Accroche | Pas de démonstration : chacun travaille sur ses vrais dossiers. Exemple : un commercial apprend à préparer ses relances clients à partir de ses vrais e-mails. |
| Chiffres clés | 2 à 15 personnes par groupe · 4 h, 1 jour ou 2 jours · dans vos locaux ou à distance |
| Bloc 1 Pour tous | **Formation générale.** Une première prise en main pour toute l'équipe, même sans aucune expérience. 4 h, 1 jour ou 2 jours. |
| Bloc 2 Par métier | **Formation par métier.** Chaque service s'exerce sur ses propres tâches : commerciaux, RH, marketing, finance, achats, juridique, relation client, informatique, production. 1 ou 2 jours. |
| Bloc 3 Par secteur | **Formation par secteur.** Des cas tirés de votre activité, avec ses règles et son vocabulaire : BTP, commerce, industrie, santé, immobilier, hôtellerie-restauration, banque-assurance, transport-logistique. 1 ou 2 jours. |
| Ce qu'il obtient | Chaque participant repart avec des méthodes déjà appliquées à ses dossiers, et une attestation individuelle. |
| Comment ça se passe | 1. Nous choisissons avec vous le type de formation et sa durée. 2. Nous formons vos équipes sur leurs vrais dossiers. 3. Chacun repart avec ce qu'il a produit et son attestation. |
| Prix | Sur devis, par groupe, jamais par personne. |
| Appel à l'action | bloc commun |

Retirés : « Trois niveaux », pastille « 4 h → 2 jours ». Interdit sur cette fiche : déduction Journée IA, CPF, OPCO, financement, Qualiopi, « certification ».
Sources : `pricing.ts` l. 393-395 (générale 4 h/1 j/2 j ; métier et secteur 1 j/2 j), l. 433-435 (2 à 15, sur site ou à distance) ; `formations/entreprise/page.tsx` l. 196 (« prix par groupe… jamais par personne ») ; `catalog-v2-facts.ts` l. 276 (attestation individuelle). Listes métiers/secteurs : celles de la maquette actuelle ; l'exécutant ne garde que celles qui ont une formation dans `src/content/formations`.

---

### S06 — L'audit IA

| Élément | Texte |
|---|---|
| Titre | Savoir où l'IA vous rapporte, avant d'acheter quoi que ce soit |
| Sous-titre | L'audit IA d'Axion-IA.com |
| Accroche | Nous regardons comment vos équipes travaillent et nous repérons les tâches que l'IA peut faire à leur place, avec le gain en heures et en euros. Exemple : au service comptable, la saisie des factures fournisseurs. |
| Bloc 1 Petite entreprise | **Audit sur place, 1 journée.** Toute l'entreprise passée en revue, dans vos locaux. |
| Bloc 2 Un service | **Audit d'un service.** Un service ou un sujet précis : à distance, sur place et en visio, ou en profondeur quand plusieurs équipes sont concernées. |
| Bloc 3 Toute l'entreprise | **Audit complet.** PME de 20 à 250 salariés : 2 à 4 services majeurs. ETI et grands groupes : une ou deux branches, un ou deux sites, et les règles d'usage de l'IA. De 2 à 6 semaines selon le périmètre. |
| Ce qu'il obtient | Un rapport : la carte de vos tâches, les gains chiffrés de chaque usage prioritaire, et le plan pour les mettre en œuvre. Nous vous le présentons de vive voix. |
| Comment ça se passe | 1. Diagnostic IA gratuit de 45 minutes : vous décrivez votre situation. 2. Nous vous proposons l'audit adapté à votre taille, sur devis. 3. Nous menons l'audit et vous présentons le rapport. |
| Raccourci | Pour commencer en une journée : la Journée IA, audit le matin et formation l'après-midi, 1 490 € HT. |
| Prix | Sur devis. |
| Appel à l'action | bloc commun |

Retirés : « Un audit, quatre formules », « Solo / Standard / Avancé », « multi-acteurs », « calibrons », « cadre de pilotage », « 1 jour sur place », « Aucun montant affiché », « Le même, du premier échange à la restitution ».
Sources : `pricing.ts` l. 158-160 (sur place, 1 journée, toute l'entreprise), l. 182-213 (à distance ; site + visio ; service complexe multi-acteurs), l. 230-247 (PME 20-50 : 2 services ; 50-250 : 3-4), l. 265-268 et 348 (ETI : 1-2 BU, 1-2 sites, gouvernance IA, grandes entreprises) ; `audit/page.tsx` l. 130 (2 à 6 semaines ; restitution : cartographie, gains chiffrés par cas d'usage prioritaire, feuille de route).

---

### S07 — Mise en place

| Élément | Texte |
|---|---|
| Titre | Les tâches répétitives, faites par l'IA |
| Sous-titre | Axion-IA.com installe l'IA dans vos outils, et l'essaie d'abord sur un cas |
| Accroche | Nous installons l'outil d'IA dans votre entreprise, relié à vos logiciels. Exemple : un assistant qui lit les bons de commande reçus par e-mail et les saisit dans votre logiciel. |
| Ce que nous installons (6 tuiles) | **Assistants** : ils font à votre place une tâche qui revient chaque jour. · **Assistant pour vos clients** : il répond à leurs questions sur votre site. · **Vos logiciels de gestion et de suivi clients** : l'IA branchée sur ceux que vous avez déjà. · **Documents** : lire, trier et rédiger vos documents courants. · **Logiciels reliés** : une information saisie une fois passe partout. · **Automatisations simples** : sans gros développement. |
| Bloc 1 | **D'abord un essai.** Nous choisissons avec vous la tâche qui rapporte le plus et nous l'installons. Vos équipes l'essaient en conditions réelles. |
| Bloc 2 | **Puis on étend ce qui marche.** Plusieurs tâches et formation de vos équipes (PME), déploiement dans toute l'entreprise (ETI), programme annuel (grands groupes). |
| Bloc 3 | **Et on l'entretient.** Contrat de maintenance possible, sur devis. |
| Ce qu'il obtient | Des outils qui tournent dans vos logiciels, essayés sur un vrai cas avant d'être étendus. |
| Raccourci | Vous ne savez pas par où commencer : la Journée IA repère vos 3 à 5 meilleures tâches. Son prix est déduit d'un devis de mise en place signé ensuite, sous conditions (voir la fiche Journée IA). |
| Prix | Sur devis. |
| Appel à l'action | bloc commun |

Retirés : « agents », « CRM et ERP », « Intégrations », « Sans code », « cas d'usage », « Déploiement transverse », « Grand programme ».
Sources : `pricing.ts` `IMPLEMENTATION_TIERS` (Pilote : cas d'usage prioritaire ; Mission PME : multi-cas + formation des équipes ; Mission ETI : déploiement transverse ; Grand programme : programmes annuels) ; `MAINTENANCE_TIERS` (optionnel, sur devis) ; `DESCRIPTION_SERVICE_JOURNEE_IA` (3 à 5 tâches) ; `DEDUCTION_JOURNEE_IA`. Aucune durée écrite : le catalogue n'en donne pas pour le pilote.

---

### S08 — Dirigeants

| Élément | Texte |
|---|---|
| Titre | Une journée en tête-à-tête pour savoir quoi faire de l'IA |
| Sous-titre | L'accompagnement des dirigeants, Axion-IA.com |
| Accroche | Un expert d'Axion-IA.com passe la journée avec vous, sur vos vrais sujets. Vous repartez avec vos priorités, puis une note écrite sous 7 jours. |
| Chiffres clés | 1 journée de 7 à 8 h · note écrite sous 7 jours · sur site, à distance ou les deux |
| Bloc 1 Pour vous | **Une journée rien que pour vous, parfois deux.** Le point sur l'IA dans votre secteur et 5 à 10 actions classées par impact et par urgence, écrites dans votre note. |
| Bloc 2 Pour un membre clé de votre équipe | **Secrétariat, comptabilité, vente.** Une journée sur ses vrais dossiers. Sous 7 jours, il reçoit ses consignes à l'IA prêtes à l'emploi et un plan d'action. |
| Bloc 3 Pour vos équipes | **Une conférence.** Une journée devant vos dirigeants ou vos équipes (séminaire, lancement d'année), pour poser les repères sur l'IA. |
| Ce qu'il obtient | Des priorités claires et écrites, que vous pouvez relire et transmettre. |
| Déroulé | 1. Diagnostic IA gratuit de 45 minutes. 2. Nous préparons la journée sur votre secteur et votre poste. 3. La journée, 7 à 8 h. 4. Votre note écrite sous 7 jours. |
| Repères | Confidentialité totale · Un seul interlocuteur chez Axion-IA.com |
| Prix | Sur devis. |
| Appel à l'action | bloc commun |

Retirés : « Votre cap IA », « Vision IA stratégique », « leviers », « note de cadrage », « cahier de prompts », « collaborateur clé ».
Sources : `un-a-un/page.tsx` l. 140/175 (7 à 8 h), l. 267-269 et 803 (sous 7 jours ; note de cadrage ; cahier de prompts et plan d'action ; 5 à 10 leviers), l. 1012 (site, distance, hybride), l. 166 (« Confidentialité totale ») ; `interventions/dirigeants/page.tsx` l. 125 (impact, urgence) ; `pricing.ts` (conférence : séminaires, kick-off annuels ; dirigeant 2 jours).

---

### S09 — Sites web

| Élément | Texte |
|---|---|
| Titre | Votre site répond à vos clients, jour et nuit |
| Accroche | Nous ajoutons à votre site actuel un assistant qui connaît vos pages et vos documents. Sans refaire le site. Exemple : un client demande le soir si un produit existe dans sa taille, l'assistant lui répond. |
| Pour qui | Sites vitrines et boutiques en ligne : Shopify, WooCommerce, PrestaShop, WordPress, Magento, ou autre. |
| Bloc 1 | **Il répond aux questions qui reviennent toujours**, à partir de vos pages et de vos documents. |
| Bloc 2 | **Vos visiteurs trouvent ce qu'ils cherchent** en écrivant comme ils parlent. |
| Bloc 3 | **Chaque visiteur voit ce qui lui correspond** : produits proposés et messages adaptés à ce qu'il cherche. |
| Preuve | Hébergement en Union européenne, conforme RGPD. Vos contenus ne servent pas à entraîner de modèle tiers. Le code et la base de connaissance vous appartiennent. |
| Comment ça se passe | 1. Nous étudions votre site. 2. Devis détaillé. 3. Nous installons l'assistant sur votre site. |
| Prix | Sur devis. |
| Appel à l'action | bloc commun |

Sources : `src/content/sites-web.ts` l. 133, 170, 196, 216, 222.

---

### S10 — Prochaine étape (A5)

| Élément | Texte |
|---|---|
| Titre | Merci pour notre échange |
| Accroche | La suite, si vous le souhaitez : le Diagnostic IA, gratuit. |
| Chiffre clé | 45 minutes, en visio ou par téléphone, sans engagement |
| Bloc 1 | **Ce dont nous avons parlé** : 3 lignes à remplir à la main. |
| Bloc 2 | **Pendant le Diagnostic**, un expert d'Axion-IA.com regarde votre situation avec vous. |
| Bloc 3 | **Ensuite, vous décidez.** Pour aller plus loin, Axion-IA.com vous envoie un devis. |
| Appel à l'action | Scannez le code : vous arrivez sur ma page, d'où vous réservez votre Diagnostic IA. |
| Contact + pied | blocs communs |

---

## 3. Vocabulaire côté client : « Collaborateur / Collaboratrice Axion-IA.com »

1. **Règle confirmée par trois sources concordantes** : charte § 2 (« Qui nous sommes », « Mots interdits ») ; mémoires `jamais-independant-cote-clients-2026-12-05.md` et `vocabulaire-clients-collaborateurs-recrutement-apporteur-2026-12-08.md`. Le site l'applique déjà (`src/components/equipe/PiedFiche.tsx` l. 12, `src/content/equipe/hub.ts` l. 54, `src/app/api/og/equipe/[slug]/route.tsx` l. 55-57).
2. **Elle remplace la décision du 09/12 au matin** (mémoire `supports-apporteurs-decisions-2026-12-09.md` : mention « Apporteur d'affaires indépendant Axion-IA.com » 8 pt gardée). À corriger dans cette mémoire et dans `PLAN-CENTRE-SUPPORTS.md` § 6 point 1.
3. **Forme retenue** : sous le nom, « Collaboratrice Axion-IA.com » ou « Collaborateur Axion-IA.com » ; en pied 8 pt, une fois, la phrase de statut de la charte (B20) + « Axion-IA.com établit le devis et réalise la mission ». Plus aucun « apporteur », « indépendant », « mise en relation », « freelance » sur une fiche client.
4. **Cohérence avec la règle d'accès et le contrat : cohérente, avec deux réserves.**
   - Accès : seules les personnes au contrat signé, non restreintes et non retirées du réseau obtiennent les fiches (`page-equipe-regles.ts` l. 149 ; garde de la carte, plan § 2). « Collaborateur Axion-IA.com » n'est donc imprimé que pour une personne sous contrat. Le QR est stable et renvoie à l'accueil si la page est éteinte ou le contrat fini. Une fiche déjà imprimée garde le nom après la fin du contrat : la date « Fiche du JJ/MM/AAAA » suffit.
   - Réserve 1, contrat art. 8.2 : la personne « ne se présente pas comme salarié, mandataire, agent ou représentant » et n'utilise aucun support « laissant croire à un lien de cette nature ». « Collaborateur » peut se lire « salarié ». La phrase de statut en pied et « Axion-IA.com établit le devis et réalise la mission » couvrent ce risque : elles sont OBLIGATOIRES sur chaque fiche.
   - Réserve 2, contrat art. 22 bis.3 (contrats 2.8/2.9 en service) : « Dans ses communications, l'Apporteur se présente comme apporteur d'affaires indépendant ». La clause vise SES communications (profil, signature, publications), pas les documents de la Société remis « en l'état » (art. 22) : les fiches suivent la charte sans avenant. Mais `outils-communication.ts` (l. 33-36 et 168-185 : « Apporteur d'affaires indépendant — réseau Axion-IA.com », « je vous mets en relation ») et la carte de visite S01 (décision du 08/12 : « indépendant gardé ») disent l'inverse. Un prospect qui reçoit carte + fiche lit deux mots différents → décision de Will (§ 5).
5. **Collision de mots** : sur S08, « collaborateur clé » désignait le salarié du client → « membre clé de votre équipe ». Côté client, « collaborateur » ne désigne plus que les collaborateurs Axion-IA.com.

---

## 4. Ce qui manque pour convaincre l'apporteur de distribuer la fiche

À mettre dans l'écran « Mes supports » et dans l'aide-mémoire S11, JAMAIS sur la fiche client :
1. **Quand la donner, une ligne par fiche** : « “on n'a pas le temps” → S03 » ; « “mes équipes utilisent ChatGPT” → S04 » ; « “on veut former” → S05 » ; « “on ne sait pas par où commencer” → S03 ou S06 » ; « “on veut automatiser” → S07 » ; « “je veux y voir clair moi-même” → S08 » ; « boutique en ligne → S09 » ; après tout échange → S10.
2. **Ce qu'il y gagne, à côté de chaque fiche** : lien vers « Mes commissions » (barème de l'annexe 1 ; la Journée IA y est commissionnée par journée, `ajustement.ts` l. 133). Aucun montant recopié dans l'écran : lire le barème existant.
3. **Le geste qui le protège** : « Déclarez l'entreprise (SIREN) avant de remettre la fiche » (l'attribution suit la déclaration, contrat art. 3). Rien ne le rappelle aujourd'hui au moment du téléchargement.
4. **Ce qu'il n'a PAS à faire** : « Vous ne vendez rien et ne parlez pas de prix : la fiche le dit, Axion-IA.com répond et établit le devis » (contrat art. 8.3). C'est l'argument qui rassure le plus un débutant.
5. **Ce qui rend la fiche crédible** : la garantie écrite (S03) et la déduction sur devis (S03, S07). Aucune preuve client tant que les avis sont éteints (mémoire `avis-avant-allumage-4-points-2026-12-06.md`) : prévoir l'emplacement d'un avis sur S02 et S03, vide pour l'instant.
6. **Facilité** : PDF déjà rempli à son nom, prêt pour l'A4 maison ; bouton « Envoyer par e-mail » ; rappel que la fiche se donne telle quelle, sans modification (contrat art. 22).

---

## 5. Décisions de Will

1. **Carte de visite S01 et textes de `outils-communication.ts`** : aligner sur « Collaborateur / Collaboratrice Axion-IA.com » ? Reco : OUI pour la carte (remise au client, produite par Axion-IA.com, même logique que les fiches) ; NON pour les textes que la personne publie elle-même tant que l'art. 22 bis.3 exige « apporteur d'affaires indépendant » ; les changer demanderait un avenant (contrat 2.10) relu par un auditeur Opus.
2. **« Un seul interlocuteur »** : la personne de la fiche ou l'équipe Axion-IA.com ? Reco : « Un seul interlocuteur chez Axion-IA.com », jamais rattaché à la personne de la fiche (contrat art. 8.3).
3. **Journée IA « 2 à 250 salariés »** (fait du code) alors qu'on s'adresse à tous : reco garder le fait sur S03 et renvoyer les plus grandes structures vers l'audit (S06).

---

## 6. Plan d'exécution (exécutant Sonnet)

1. Modifier dans `maquettes/` : S02, S03, S03-femme, S03-homme, S04, S05, S06, S07, S08, S09, S10. Remplacer les textes par ceux du § 2, garder la mise en page. S11/S17 : étape à part (points du § 4).
2. Contrôles sur le texte visible de chaque fiche : aucune occurrence de `apporteu`, `indépendant`, `mise en relation`, `freelance`, `prix ferme`, `!` ; aucun `Axion-IA` sans `.com` (sauf `AXION IA SAS` et l'URL `axion-ia.com`) ; garantie identique caractère pour caractère à `GARANTIE_PHRASE` et `CONDITION_GARANTIE` (apostrophes ’ comprises) ; aucun montant hors 1 490 € HT, 5 000 € (déduction, S03 seulement) et 9 450 € (exemple, S03 seulement) ; aucun paragraphe de plus de 40 mots (charte V1).
3. Capture A4 et en niveaux de gris de chaque fiche : rien ne déborde, corps ≥ 10,5 pt, mention ≥ 8 pt, aucun bleu.
4. Relecture : auditeur Opus juridique pour S03, S04, S07 et le § 3 ; relecteur Sonnet pour les autres.
5. Montrer les fiches à Will avant tout code de production, puis corriger la mémoire `supports-apporteurs-decisions-2026-12-09.md` et `PLAN-CENTRE-SUPPORTS.md` § 6 point 1.
6. En production : garantie, rapport, déduction, exemple et prix IMPORTÉS de `journee-ia-commun.ts` / `pricing.ts`, jamais recopiés (sinon `no-hardcoded-prices.spec.ts` casse).
