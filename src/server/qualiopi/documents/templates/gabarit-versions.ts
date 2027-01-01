/**
 * Version du GABARIT de chaque pièce signable.
 *
 * ## Le défaut que ce module ferme
 *
 * `exemplaire-signe.ts` produit l'exemplaire signé d'une pièce en rejouant un
 * **instantané des données** (`metadata.renderData`) à travers le **composant
 * de rendu d'aujourd'hui**. Son en-tête pose pourtant la bonne règle :
 *
 * > « Reconstruire depuis les entités vivantes aurait produit un document dérivé
 * > du PRÉSENT [...] et l'exemplaire "signé" ne correspondrait plus à ce qui a
 * > été signé. »
 *
 * 🔴 Cette règle était tenue sur l'axe des DONNÉES et rompue sur l'axe du
 * GABARIT. Retoucher le texte d'une convention — ajouter une clause, renuméroter
 * une section — réécrit **rétroactivement** l'exemplaire signé de toutes les
 * conventions déjà signées : le signataire se voit opposer des clauses qu'il n'a
 * jamais lues, sous un document qui se présente comme sa copie signée, et dont
 * l'empreinte scellée dans `document_signatures.document_hash_sha256` ne
 * correspond plus.
 *
 * Le défaut n'est pas théorique : le texte de la convention bipartite a déjà été
 * enrichi le 02/08 (trois mentions L.6353-1 puis cinq sections de fond), et
 * celui de la tripartite le 16/08. Chacune de ces retouches a réécrit le passé
 * en silence.
 *
 * ## La règle
 *
 * > **Une pièce signée ne se reproduit qu'avec le gabarit qui l'a produite.**
 * > Si le gabarit a changé depuis la signature, on ne fabrique pas un document
 * > approchant : on le DIT.
 *
 * C'est exactement le parti déjà pris pour `instantane_absent` — « le dire vaut
 * mieux qu'un PDF reconstruit dont personne ne pourrait garantir la fidélité ».
 * On l'étend à la seconde moitié du problème.
 *
 * ## ⚠️ RÈGLE D'USAGE — à lire avant de toucher un gabarit signable
 *
 * **Toute modification du TEXTE RENDU d'une pièce de cette table impose
 * d'incrémenter sa version.** Ajouter une clause, reformuler une mention,
 * renuméroter une section : tout ce qu'un signataire verrait différemment.
 *
 * En revanche, **ne PAS incrémenter** pour : un changement de style, un
 * commentaire, un renommage de variable, une correction de mise en page qui ne
 * change aucun mot. Une version qui bouge sans raison refuse des exemplaires
 * parfaitement fidèles, et une garde qui refuse à tort finit désarmée.
 *
 * ## Pourquoi 1 comme valeur par défaut, et pas 0
 *
 * Les pièces générées avant l'introduction de ce mécanisme n'ont aucune version
 * dans leur instantané. On les lit comme **version 1** — la version en vigueur
 * jusqu'au 16/08 inclus. Ainsi une pièce signée avant une retouche est
 * correctement détectée comme non reproductible, au lieu de passer pour
 * fidèle. C'est le comportement prudent : en cas de doute, on refuse.
 */

/** Types de pièces dont l'exemplaire signé est rendu (miroir de `COMPOSANTS`). */
export type TypeGabaritSignable =
  | "devis"
  | "convention"
  | "convention_tripartite"
  | "contrat_formation"
  | "contrat_sous_traitance"
  | "contrat_travail"
  | "releve_connexion"
  | "lettre_mission"
  | "mandat_opco"
  | "autorisation_captation"
  | "facture";

/**
 * Version courante du texte rendu, par type de pièce.
 *
 * 🔴 Historique des incréments — à tenir, c'est lui qui rend les refus
 * explicables à un auditeur :
 *
 * | Pièce | v | Ce qui a changé |
 * |---|---|---|
 * | `convention` | 2 | 16/08 — clause de défaillance du financeur ajoutée en section 5 (refus, réduction, caducité ou non-paiement du financeur : les sommes demeurent dues par le client) |
 * | `convention_tripartite` | 2 | 16/08 — trois mentions L.6353-1 + cinq sections de fond (obligations, RGPD, propriété intellectuelle, responsabilité, droit applicable) ; annexes 5 → 10, signatures 6 → 11 |
 * | `contrat_sous_traitance` | 2 | 09/09 — clause 4 enrichie (délai de paiement 30 j, pénalités BCE + 10 pts, indemnité de 40 €, absence d'escompte ; fait générateur de la facturation) et article **4 bis** ajouté (mandat de facturation / autofacturation) |
 * | `convention` | 3 | 30/09 — citations corrigées : tête « articles L.6353-1 et D.6353-1 » (L.6353-2 est abrogé depuis le 01/01/2019) ; sanction par défaut « dernier alinéa de l'article L.6313-7 » (et non L.6353-1). **v2 archivée** |
 * | `convention_tripartite` | 3 | 30/09 — mêmes corrections que la bipartite. **v2 archivée** |
 * | `contrat_formation` | 2 | 30/09 — rétractation : « aucune somme… » relève de L.6353-6 (et non L.6353-5) ; sanction par défaut « dernier alinéa de l'article L.6313-7 ». **v1 archivée** |
 * | `releve_connexion` | 2 | 30/09 — pied « Document à conserver 5 ans. » sans la citation de L.6353-9 (qui porte sur les informations demandées aux candidats). **v1 archivée** |
 * | `convention` | 4 | 04/10 — § 5 réécrit (relecture juridique, tour 2) : « pour quelque cause que ce soit » retiré ; les sommes restent dues sous réserve du dédit et de l'abandon prévus aux CGV, et sauf manquement de l'organisme à ses propres obligations. **v3 archivée** |
 * | `convention_tripartite` | 4 | 04/10 — même réécriture du § 5 que la bipartite. **v3 archivée** |
 * | `convention` | 5 | 04/10 — INT-T65-A : clause « 5 bis. Condition suspensive de prise en charge par l'opérateur de compétences » (texte de la juriste A07 validé par Williams, axion-apporteurs#656 commentaire 5978462914), imprimée SEULEMENT si la case est cochée. Sans la case, le texte imprimé est celui de la v4 ; l'incrément est gardé par prudence (cf. ci-dessous). **v4 archivée** |
 * | `convention_tripartite` | 5 | 04/10 — même clause, mot pour mot. **v4 archivée** |
 * | `mandat_opco` | 1 | 04/10 — premier texte (INT-T66-A) : mandat spécial, limité, révocable, sans pouvoir de recevoir des fonds ; relu par la juriste avant fusion |
 * | `autorisation_captation` | 1 | 10/10 — S6a : entre dans la table pour être rendue en exemplaire signé ; texte inchangé depuis l'origine |
 * | `devis` | 2 | 16/10 — L15 (NC12, indicateur 26) : mention handicap (référent, contact handicap@axion-ia.com, possibilité d'adaptation) dans « Conditions du devis ». **v1 archivée** |
 * | `devis` | 3 | 06/11 — devis à formules (lot 3) : section « formules A et B côte à côte » (prestations, options, totaux, échéancier, abonnement, engagement, préavis, indemnité de sortie maximale en euros, maintenance, garantie, services tiers). Sans offre, le texte imprimé est celui de la v2 ; l'incrément est gardé par prudence (branche de fond ajoutée). **v2 archivée** |
 * | `devis` | 4 | 07/11 — bloc « Formule retenue par le client » (formule, automatisations retenues, totaux, récurrent, empreinte du choix scellé), imprimé SEULEMENT sur l'exemplaire signé d'un devis à formules dont le choix scellé (V4) est cohérent. Sans ce bloc, le texte imprimé est celui de la v3 ; l'incrément est gardé par prudence (branche de fond ajoutée). **v3 archivée** |
 * | `devis` | 5 | 17/11 — bloc « Conditions particulières » (devis classique) : titre, texte saisi, phrase de primauté sur les CGV, imprimé AVANT « Conditions du devis », et mention dans le « Bon pour accord ». Sans ce texte, le texte imprimé est celui de la v4 ; l'incrément est gardé par prudence (branche de fond ajoutée). **v4 archivée** |
 * | `devis` | 6 | 18/11 — refonte au style de la charte 2027 (`charte/v1`) : cartes, libellés simplifiés (sens inchangé), Total TTC mis en avant. Phrases juridiques, montants et mentions repris mot pour mot. **v5 archivée** |
 * | `facture` | 2 | 18/11 — refonte au style de la charte 2027 (`charte/v1`) : tuiles, cartes, totaux mis en avant, taux de TVA écrits à la française (« 5,5 % »). Intitulés, montants et mentions inchangés. Facture ET avoir (même gabarit). **v1 archivée** |
 * | `devis` | 7 | 29/12 — formule de tête du bandeau : le slogan d'Axion-IA.com (`SLOGAN_AXION_COURT`) au lieu de « Organisme de formation » (un devis n'est pas toujours une formation). Aucun autre texte changé ; numéro de déclaration d'activité et mentions du pied gardés. **v6 archivée** |
 * | `facture` | 3 | 29/12 — même formule de tête, facture ET avoir. **v2 archivée** |
 * | `devis` | 8 | 30/12 — nouveau dessin (charte v2) ; « l'organisme » remplacé par la raison sociale dans les zones de signature. Montants, TVA, conditions et mentions inchangés. **v7 archivée** |
 * | `facture` | 4 | 30/12 — même nouveau dessin, facture ET avoir ; libellés « SIRET d'AXION IA SAS » et catégorie de l'opération. **v3 archivée** |
 * | `devis` | 9 | 30/12 — dessin accepté (charte v3 : bandeau, cartouches, tableau, total sur safran, slogan au pied). Contenu, montants, TVA et mentions inchangés. **v8 archivée** |
 * | `facture` | 5 | 30/12 — même dessin (charte v3), facture ET avoir. **v4 archivée** |
 * | `convention` | 6 | 16/10 — L15 : même mention, section non numérotée « Accessibilité et situation de handicap » avant les signatures. **v5 archivée** |
 * | `convention_tripartite` | 6 | 16/10 — L15 : même mention, mot pour mot. **v5 archivée** |
 * | `convention` | 7 | 18/11 — refonte au style de la charte 2027 (`charte/v1`) : sections en cartes, lignes libellé / valeur, signatures en cadre. Aucun texte changé (mentions, clauses, intitulés, montants) ; taux écrits à la française. **v6 archivée** |
 * | `convention_tripartite` | 7 | 18/11 — même refonte, aucun texte changé. **v6 archivée** |
 * | `convention` | 8 | 19/11 — clause financeur, 5 bis et ligne Qualiopi imprimées seulement si certification obtenue (photo `data.certificationObtenue`) ; v7 archivée |
 * | `convention` | 9 | 25/11 — § 3 : paragraphe de la garantie de remboursement de la Journée IA (CGV art. 47.10), imprimé seulement si `data.journeeIa === true` (photo de `Devis.journeeIa`) ; v8 archivée |
 * | `convention_tripartite` | 8 | 26/11 — même règle de l'acompte que la convention v10 (report ajouté). **v7 archivée** |
 * | `convention` | 10 | 26/11 — acompte acquis en cas d'annulation sans condition de délai (suppression de « plus de 15 jours ouvrés : 0 % ») ; dédit formation facturé à part, non imputable sur les fonds de la formation (et, dans la tripartite ou la bipartite certifiée, non pris en charge par un OPCO). **v9 archivée** |
 * | `convention_tripartite` | 9 | 26/11 — la personne morale non professionnelle perd aussi l'acompte, avec clause réciproque (§ 4, CGV 53.3). **v8 archivée** |
 * | `convention` | 11 | 26/11 — même règle (§ 4) : l'acompte reste acquis aussi pour la personne morale non professionnelle ; si l'organisme annule hors force majeure, acompte rendu + indemnité égale. **v10 archivée** |
 * | `convention_tripartite` | 10 | 26/11 — report à l'initiative de l'organisme, sans frais (au moins 2 dates dans les 6 mois, 1re date réputée acceptée sans réponse, acompte reporté ou bon d'achat 12 mois) ; remboursement et indemnité égale (personne morale non professionnelle seule) en dernier recours seulement (§ 4, CGV 46.4). **v9 archivée** |
 * | `convention` | 12 | 26/11 — même règle (§ 4). **v11 archivée** |
 * | `convention` | 13 | 11/12 — § 3 : paragraphe « Journée IA » réécrit (`TEXTE_GARANTIE_JOURNEE_IA` : seuil FIXE de gains par an, `SEUIL_REMBOURSEMENT_EUR`, au lieu d'un multiple du prix ; titre « Remboursement de la Journée IA »). Les archives v9 à v12 impriment l'ancien paragraphe, figé dans `archives/garantie-journee-ia-figee.ts`. **v12 archivée** |
 * | `contrat_formation` | 3 | 18/11 — même refonte, aucun texte changé. **v2 archivée** |
 * | `convention` | 14 | 30/12 — REFONTE-486 : dessin accepté (charte v3). **v13 archivée** |
 * | `convention_tripartite` | 11 | 30/12 — même dessin. **v10 archivée** |
 * | `contrat_formation`, `contrat_travail`, `releve_connexion`, `mandat_opco`, `autorisation_captation` | 4, 3, 3, 2, 2 | 31/12 — REFONTE-513 : nouveau dessin (charte v3), textes inchangés ; en tête, le slogan remplace le bloc d'organisme. **Versions précédentes archivées** |
 * | les autres | 1 | texte inchangé depuis l'origine |
 *
 * 🔑 DEPUIS LE 30/09, UNE VERSION REMPLACÉE S'ARCHIVE (`./archives/`). Avant,
 * incrémenter rendait les pièces signées sous l'ancienne version impossibles à
 * reproduire (`gabarit_modifie`) ; c'est ce qui aurait frappé la convention
 * signée `AXI-DOC-2026-039` (v2). Copier le fichier courant dans `archives/`
 * AVANT de le retoucher, l'inscrire dans `archives/index.ts`, puis
 * incrémenter ici.
 *
 * 🔴 L'INCRÉMENT DU `contrat_sous_traitance` EST ARRIVÉ AVEC UN JOUR DE RETARD,
 * et le raconter vaut mieux que le masquer. Le 09/09, trois clauses de fond ont
 * été ajoutées au contrat de sous-traitance **sans toucher cette table**. La
 * règle d'usage était pourtant écrite vingt lignes plus bas, dans ce fichier,
 * depuis le 16/08.
 *
 * 🔑 Un commentaire ne protège pas un autre fichier. C'est le même motif que le
 * `server-only` qui tuait deux crons en silence : la consigne existait, à
 * l'endroit exact où elle se lit, et elle n'a rien empêché parce que rien ne
 * l'EXÉCUTAIT. D'où `gabarit-empreinte.spec.ts`, ajouté le 10/09 : le texte
 * d'un gabarit signable ne peut plus changer sans que quelqu'un tranche entre
 * « c'est de fond » et « c'est cosmétique ».
 *
 * ⚠️ Conséquence de cet oubli, et elle est nulle en pratique : aucun contrat de
 * sous-traitance n'avait été signé sous la v1 (vérifié auprès de Will le
 * 10/09). Si l'un l'avait été, sa copie signée aurait été re-rendue avec des
 * clauses que son signataire n'a jamais lues — exactement ce que ce module
 * existe pour empêcher.
 *
 * ⚠️ Le `devis` est resté en 1 jusqu'au 16/10 : la garde de certification du 16/08
 * change ce qui est CALCULÉ (les montants entrent ou non dans l'instantané), pas le
 * texte du gabarit. Il passe en 2 le 16/10 pour la mention handicap (L15), qui est
 * un texte rendu : la v1 est archivée.
 */
export const GABARIT_VERSIONS: Record<TypeGabaritSignable, number> = {
  /* v2 — 16/10/2026, L15 : mention handicap ajoutée (texte rendu changé, donc incrément). */
  /* v3 — 06/11/2026, devis à formules (lot 3) : branche « formules » ; v2 archivée. */
  /* v4 — 07/11/2026, bloc « Formule retenue par le client » sur l'exemplaire signé ; v3 archivée. */
  /* v5 — 17/11/2026, bloc « Conditions particulières » (devis classique) ; v4 archivée. */
  /* v6 — 18/11/2026, refonte au style de la charte 2027 (libellés simplifiés, même sens) ; v5 archivée. */
  /* v7 — 29/12/2026, formule de tête le slogan d'Axion-IA.com (`SLOGAN_AXION_COURT`) ; v6 archivée. */
  /* v8 — 30/12/2026, nouveau dessin (charte v2) ; v7 archivée. */
  /* v9 — 30/12/2026, REFONTE-481 : dessin accepté (charte v3) ; v8 archivée. */
  devis: 9,
  /*
    v5 — 04/10/2026, INT-T65-A : clause de condition suspensive OPCO.

    ⚖️ Une convention SANS case imprime exactement le texte de la v4. On
    incrémente QUAND MÊME, dans le sens prudent :
      · le gabarit a gagné une BRANCHE de fond : à données égales, une pièce
        signée sous la v4 ne peut pas avoir porté la clause, et son exemplaire
        signé doit être rejoué par le composant qui l'a produite — c'est
        exactement ce que l'archive v4 garantit ;
      · ne pas incrémenter ferait reposer la fidélité des exemplaires v4 sur un
        raisonnement (« sans la case, rien ne change ») que rien n'exécute ;
        archiver ne coûte rien, et la v4 reste rendable telle quelle ;
      · la règle du fichier tranche : une clause AJOUTÉE est un changement de
        fond, même conditionnel.
  */
  /* v6 — 16/10/2026, L15 : mention handicap (indicateur 26) ; v5 archivée. */
  /* v7 — 18/11/2026, refonte au style de la charte 2027 (texte inchangé) ; v6 archivée. */
  /*
    v8 — 19/11/2026 : le deuxième paragraphe du § 5 (financeur), la clause « 5 bis » et la ligne
    « Certification Qualiopi » ne s'impriment que si `data.certificationObtenue === true` (photo
    du réglage à la génération ; absent = faux). Le texte de ces clauses est GARDÉ, mot pour mot,
    pour le jour de la certification ; v7 archivée.
  */
  /*
    v10 — 26/11/2026, décision du dirigeant : l'acompte versé reste acquis en cas d'annulation par le
    client, SANS condition de délai (section 4) ; le dédit formation est facturé à part et n'est ni
    imputable sur les fonds de la formation professionnelle ni pris en charge par un OPCO ; v9 archivée.
    v9 — 25/11/2026 : § 3, paragraphe `TEXTE_GARANTIE_JOURNEE_IA` imprimé seulement si
    `data.journeeIa === true` (photo de `Devis.journeeIa` du devis de la session, prise à la
    génération ; absent = faux). Une clause AJOUTÉE est un changement de fond, même conditionnel :
    incrément gardé, v8 archivée. Les conventions signées gardent leur instantané.
  */
  /*
    v11 — 26/11/2026, décision du dirigeant : la personne morale non professionnelle perd aussi
    l'acompte, avec la clause réciproque exigée par R.212-2 2° (applicable aux non-professionnels par R.212-5) du code de la consommation (§ 4) ;
    v10 archivée.
  */
  /* v12 — 26/11/2026 : l'organisme REPORTE au lieu d'annuler (2 dates sous 6 mois, sans frais, acompte reporté ou bon d'achat, CGV 46.4) ; v11 archivée. */
  /*
    v13 — 11/12/2026, décision du dirigeant : § 3, le paragraphe `TEXTE_GARANTIE_JOURNEE_IA` (constante
    VIVANTE, partagée avec le devis) passe au seuil FIXE de gains par an (`SEUIL_REMBOURSEMENT_EUR`). Le source de
    `convention.tsx` ne bouge pas, mais son TEXTE RENDU change : incrément, v12 archivée. Les
    archives v9 à v12 lisent l'ancien paragraphe figé (`archives/garantie-journee-ia-figee.ts`),
    jamais la constante vivante.
  */
  /* v14 — 30/12/2026, REFONTE-486 : dessin accepté (charte v3) ; v13 archivée. */
  convention: 14,
  /* v7 — 18/11/2026, refonte au style de la charte 2027 (texte inchangé) ; v6 archivée. */
  /* v8 — 26/11/2026, même règle de l'acompte acquis que la bipartite (section 4) ; v7 archivée. */
  /* v9 — 26/11/2026, même règle de l'acompte (§ 4), mot pour mot ; v8 archivée. */
  /* v10 — 26/11/2026, même règle de report sans frais (§ 4) ; v9 archivée. */
  /* v11 — 30/12/2026, REFONTE-486 : même dessin ; v10 archivée. */
  convention_tripartite: 11,
  /* v3 — 18/11/2026, refonte au style de la charte 2027 (texte inchangé) ; v2 archivée. */
  /* v4 — 31/12/2026, REFONTE-513 : dessin accepté (charte v3) ; v3 archivée. */
  contrat_formation: 4,
  contrat_sous_traitance: 2,
  /*
    v1 — 12/09/2026, premier texte.
    v2 — 13/09/2026, LA PÉRIODE D'ESSAI PORTE SON UNITÉ.

    🔴 Changement DE FOND, et un signataire le voit : le gabarit imprimait
    « {valeur} mois » EN DUR. Or l'art. L.1242-10 plafonne l'essai d'un CDD d'au
    plus six mois à DEUX SEMAINES — il était donc littéralement impossible
    d'imprimer une période d'essai juste sur ce type de contrat. La pièce
    OPPOSABLE affirmait des mois là où la loi compte en semaines.

    ⚠️ L'incrément n'est pas une formalité : sans lui, les exemplaires déjà
    signés seraient re-rendus avec « 2 semaines » là où leur signataire avait lu
    « 2 mois ». C'est exactement ce que cette table existe pour empêcher.

    La clause de rémunération variable reste celle qui bougera le plus : elle
    décrit un mécanisme d'imputation, et un mécanisme se précise.
  */
  /* v3 — 31/12/2026, REFONTE-513 : dessin accepté (charte v3) ; v2 archivée. */
  contrat_travail: 3,
  /* v3 — 31/12/2026, REFONTE-513 : dessin accepté (charte v3) ; v2 archivée. */
  releve_connexion: 3,
  /*
    v1 — texte historique (six pages) : lettre de session interrupteur
    `formateurs.lettre_v2` coupé, organisme sous-traitant, lettre-cadre des
    coachings et audits. Ces émissions se font désormais en v4 (même texte).
    v2 — 10/10/2026, lot S5 : lettre d'une page, texte ARRÊTÉ par Will. Elle
    n'est PAS la version par défaut : elle vit dans `VERSIONS_ARRETEES`
    (`versions-arretees.ts`), à côté du contrat-cadre v3, et n'est émise que
    sur demande explicite du générateur v2. Le jour où la lettre d'une page
    devient la version par défaut, son numéro passe ici (le prochain : 5) et la
    lettre longue part dans `archives/`.
    v3 — 14/10/2026, étape 3 du C4 : section 4 (paiement à 30 jours une fois les
    feuilles contresignées et, pour le dernier mois, le bilan remis ; attestation URSSAF
    au seuil). Arrêtée elle aussi ; la v2 est figée dans `archives/lettre-mission-v2.v2.tsx`.
    Même chemin pour le contrat-cadre : v4 arrêtée le 14/10/2026 (art. 18.2), v3 figée
    dans `archives/contrat-cadre.v3.tsx`.
    v4 — 01/01/2027, REFONTE-525 : la lettre émise par défaut (ex-v1) passe au dessin accepté
    (charte v3), mêmes mots ; v1 archivée (`archives/lettre-mission.v1.tsx`). Le numéro saute à 4
    parce que 2 et 3 sont ceux de la lettre d'une page (versions arrêtées).
  */
  lettre_mission: 4,
  /* v2 — 31/12/2026, REFONTE-513 : dessin accepté (charte v3) ; v1 archivée. */
  mandat_opco: 2,
  /*
    v1 — 10/10/2026, S6a : le consentement devient rendable en exemplaire signé.
    Le texte n'a pas bougé ; c'est son ENTRÉE dans cette table qui date de ce
    jour. Les pièces émises avant ne portent pas de version : elles se lisent
    v1, ce qui est exact — c'est le seul texte qui ait existé.
  */
  /* v2 — 31/12/2026, REFONTE-513 : dessin accepté (charte v3) ; v1 archivée. */
  autorisation_captation: 2,
  /*
    v1 — état d'origine (toute facture ou tout avoir émis avant le 18/11/2026 se lit v1).
    v2 — 18/11/2026, refonte au style de la charte 2027 ; v1 archivée. Mise en page seule :
    montants, TVA, intitulés et mentions légales identiques (prouvé par test contre l'archive).
  */
  /* v3 — 29/12/2026, même formule de tête (facture et avoir) ; v2 archivée. */
  /* v4 — 30/12/2026, nouveau dessin (charte v2), facture et avoir ; v3 archivée. */
  /* v5 — 30/12/2026, REFONTE-481 : dessin accepté (charte v3), facture et avoir ; v4 archivée. */
  facture: 5,
};

/**
 * Version en vigueur pour un type de pièce, ou `null` si la pièce n'est pas
 * signable — auquel cas la question ne se pose pas.
 */
export function versionGabaritCourante(type: string): number | null {
  const gabarit = typeGabarit(type);
  return gabarit === null ? null : GABARIT_VERSIONS[gabarit];
}

/**
 * Type de PIÈCE (valeur de l'énumération `DocumentType`) → type de GABARIT.
 *
 * 🔴 2026-09-30 — le contrat de formation est `contrat` dans l'énumération et
 * `contrat_formation` dans cette table. `versionGabaritCourante("contrat")`
 * rendait donc `null` : `documents-service.ts` n'écrivait aucune version dans
 * l'instantané, et `exemplaire-signe.ts` ne vérifiait rien. Toute retouche du
 * contrat réécrivait en silence les exemplaires déjà signés. Les instantanés
 * existants, sans version, se lisent v1 — le texte qu'ils portent réellement.
 */
const ALIAS_TYPE_PIECE: Readonly<Record<string, TypeGabaritSignable>> = {
  contrat: "contrat_formation",
  // L'avoir est rendu par le gabarit de la facture (`estAvoir`).
  avoir: "facture",
};

/** Type de gabarit d'un type de pièce, ou `null` si la pièce n'est pas signable. */
export function typeGabarit(type: string): TypeGabaritSignable | null {
  if (Object.hasOwn(ALIAS_TYPE_PIECE, type)) return ALIAS_TYPE_PIECE[type] ?? null;
  return Object.hasOwn(GABARIT_VERSIONS, type) ? (type as TypeGabaritSignable) : null;
}

/**
 * Version portée par un instantané de rendu.
 *
 * Absente → **1**, la version en vigueur avant l'introduction du mécanisme.
 * Voir l'en-tête : en cas de doute, on refuse plutôt que de laisser passer.
 */
export function versionGabaritInstantane(snapshot: unknown): number {
  if (typeof snapshot !== "object" || snapshot === null) return 1;
  const v = (snapshot as { gabaritVersion?: unknown }).gabaritVersion;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 1;
}

/**
 * Pièces de formation NON SIGNABLES dont le gabarit est versionné (charte 2027).
 *
 * Elles n'entrent PAS dans `GABARIT_VERSIONS` : y entrer les ferait naître « en attente de
 * signature » (cf. la note de `convocation.tsx`). Leur version vit dans cette table à part ;
 * la v1 de chacune est archivée dans `archives/` (registre `GABARITS_ARCHIVES_FORMATION`).
 *
 * | Pièce | v | Ce qui a changé |
 * |---|---|---|
 * | `programme` | 2 | 18/11 — refonte au style de la charte 2027 (`charte/v1`). Aucun texte changé. **v1 archivée** |
 * | `convocation` | 2 | 18/11 — idem. Distinct de `versionTexte` (v1/v2 du TEXTE de la convocation) : cette version-ci suit le gabarit. **v1 archivée** |
 * | `convocation` | 3 | 28/12 — information du stagiaire (RGPD, art. 13 et 14) : ce que son employeur peut consulter dans l'espace client, dans « Vos informations ». **v2 archivée** |
 * | `programme` | 3 | 30/12 — dessin accepté (charte v3, REFONTE-493). Aucun texte changé ; « Organisme de formation » en tête remplacé par le slogan. **v2 archivée** |
 * | `convocation` | 4 | 30/12 — même dessin, pour le texte v2 (`versionTexte: 2`) ; le texte v1 garde sa mise en page. **v3 archivée** |
 * | `attestation` | 2 | 18/11 — idem. **v1 archivée** |
 * | `attestation_partielle` | 2 | 18/11 — idem. **v1 archivée** |
 * | `certificat` | 2 | 18/11 — idem. **v1 archivée** |
 * | `attestation`, `attestation_partielle`, `certificat` | 3 | 30/12 — nouveau dessin « attestation et certificat » (`charte/v3`, REFONTE-483). Aucun texte retiré ; ajout du slogan, du cachet de durée et du titre de la page de détail. **v2 archivées** |
 * | `programme` | 4 | 31/12 — REFONTE-511 : titre de module « Module N » sans tiret final, plus de liseré vert vide. **v3 archivée** |
 * | `emargement` | 2 | 31/12 — REFONTE-511 : dessin charte v3 de la feuille de présence. Aucun texte retiré. **v1 archivée** |
 * | `convocation` | 5 | 31/12 — REFONTE-511 : « ≥ 5 Mbit/s » devient « 5 Mbit/s ou plus » (les polices n'ont pas le signe). **v4 archivée** |
 */
export type TypeGabaritFormation =
  | "programme"
  | "convocation"
  | "attestation"
  | "attestation_partielle"
  | "certificat"
  | "emargement";

export const GABARIT_VERSIONS_FORMATION: Record<TypeGabaritFormation, number> = {
  programme: 4,
  convocation: 5,
  attestation: 3,
  attestation_partielle: 3,
  certificat: 3,
  emargement: 2,
};
