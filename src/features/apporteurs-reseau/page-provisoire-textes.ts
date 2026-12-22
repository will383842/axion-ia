/**
 * Page provisoire : TOUS les textes publics ou juridiques, au même endroit.
 *
 * ⚠️ TEXTES À VALIDER par Will (puis relecture DPO / juriste) AVANT tout allumage. Source :
 * `docs/conception/page-provisoire-textes.md` (branche `verdict/textes-a-valider`). Les interrupteurs
 * `equipe.accord_provisoire_signature`, `equipe.page_provisoire` et `equipe.provisoire_sur_carte` sont ÉTEINTS :
 * aucun de ces textes n'est affiché tant qu'ils le sont.
 *
 * Règle de version : un texte déjà proposé à quelqu'un n'est JAMAIS modifié ; un changement = une `v2` ajoutée.
 * Tant que Will n'a pas validé, `team-publication-provisoire-v1` n'a été proposé à personne : le texte peut
 * encore bouger, et ce fichier est le seul à toucher (la preuve en SHA-256 se calcule à partir d'ici).
 *
 * Module PUR (aucun import serveur) : lisible par l'écran de signature (navigateur) comme par le serveur.
 * Aucun mot « provisoire » n'est affiché au PUBLIC (D6) ; il apparaît seulement ici, à la personne qui signe,
 * qui doit savoir ce qu'elle accepte, et dans les identifiants techniques.
 */

export const VERSION_ACCORD_PROVISOIRE_TEXTE = "team-publication-provisoire-v1";
export const FORM_REF_ACCORD_PROVISOIRE = "team-profile-publication-provisoire";

export interface ParagrapheTexte {
  readonly titre: string;
  readonly texte: string;
}

/** Texte 1.2 : la case facultative de l'écran de signature. */
export const ACCORD_PROVISOIRE = {
  version: VERSION_ACCORD_PROVISOIRE_TEXTE,
  formRef: FORM_REF_ACCORD_PROVISOIRE,
  titre: "Votre page sur le site, dès la signature (facultatif)",
  caseLibelle:
    "J'accepte qu'Axion-IA.com mette en ligne une page à mon prénom dès que mon contrat est signé par les deux parties.",
  paragraphes: [
    {
      titre: "Ce qui est affiché :",
      texte:
        "mon prénom, un avatar (un rond de couleur avec mes initiales, pas de photo), et le lieu où je travaille : mon département, ou ma ville si je la choisis ci-dessous.",
    },
    {
      titre: "Ce qui n'est jamais affiché :",
      texte: "mon nom de famille, ma photo, mon adresse, mon téléphone, mon e-mail.",
    },
    {
      titre: "Où :",
      texte:
        "sur une page à mon prénom du site axion-ia.com, sur la carte de France de l'équipe et sur la page de mon département. Elle n'est pas proposée aux moteurs de recherche.",
    },
    {
      titre: "Les messages :",
      texte:
        "tant que je n'ai pas rempli « Ma page » et qu'elle n'est pas validée, les entreprises qui écrivent depuis cette page écrivent à Axion-IA.com. Axion-IA.com leur répond. Je ne reçois pas leurs coordonnées.",
    },
    {
      titre: "Ensuite :",
      texte: "quand « Ma page » est validée, elle remplace cette page.",
    },
    {
      titre: "Le retrait :",
      texte:
        "je peux retirer cette page à tout moment, depuis mon espace ou en écrivant à Axion-IA.com. Elle est retirée sans délai, sans motif à donner et sans aucune conséquence pour mon contrat ni pour mes commissions. Elle est aussi retirée à la fin de mon contrat.",
    },
  ] as const satisfies readonly ParagrapheTexte[],
  /** Dernière phrase : l'accord est séparé du contrat. */
  separe:
    "Cet accord est séparé de mon contrat : je peux le donner ou non, cela ne change rien à ma signature.",
  choixLieuTitre: "Lieu affiché :",
  choixDepartement: "Mon département (conseillé)",
  choixVille: "La ville où je travaille",
  aideVille:
    "Indiquez la ville où vous travaillez, pas forcément celle où vous habitez. Une petite ville avec un prénom peut permettre de vous reconnaître : dans le doute, choisissez le département.",
} as const;

/** Texte figé de la preuve (empreinte SHA-256) : titre, case, paragraphes, phrase de séparation, choix de lieu. */
export const ACCORD_PROVISOIRE_TEXTE: string = [
  ACCORD_PROVISOIRE.titre,
  ACCORD_PROVISOIRE.caseLibelle,
  ...ACCORD_PROVISOIRE.paragraphes.map((p) => `${p.titre} ${p.texte}`),
  ACCORD_PROVISOIRE.separe,
  `${ACCORD_PROVISOIRE.choixLieuTitre} ${ACCORD_PROVISOIRE.choixDepartement} / ${ACCORD_PROVISOIRE.choixVille}`,
  ACCORD_PROVISOIRE.aideVille,
].join("\n\n");

/** Texte 4 : le formulaire « Écrire à Prénom » tant que la page est provisoire (D7 : le bouton garde son nom). */
export const TEXTES_ECRIRE_A_PROVISOIRE = {
  sousTitre: "Votre message est reçu par l'équipe Axion-IA.com, qui vous répond.",
  /** `{prenom}` est remplacé par le prénom de la personne (`mentionTransmission`). */
  mention:
    "Pour l'instant, votre message et vos coordonnées restent chez Axion-IA.com : {prenom} peut seulement être informé(e) du nom de votre entreprise. Aucune revente, aucun profilage.",
  etapes: [
    "Votre message arrive chez Axion-IA.com.",
    "Axion-IA.com vous répond.",
    "Si vous avez demandé un rappel, Axion-IA.com vous appelle.",
  ],
} as const;

/** Texte 3.1 (FR) : paragraphe de la politique de confidentialité. NON publié : à poser dans `legal.ts` après validation. */
export const POLITIQUE_PAGE_COLLABORATEURS_FR = {
  titre: "Page des collaborateurs sur notre site",
  texte:
    "Si vous êtes collaborateur d'Axion-IA.com, nous pouvons publier une page à votre prénom sur notre site, seulement si vous l'acceptez. Page provisoire : si vous cochez la case prévue à la signature de votre contrat, une page est mise en ligne dès que le contrat est signé par les deux parties. Elle affiche votre prénom, un avatar (vos initiales, sans photo) et votre département, ou la ville où vous travaillez si vous l'avez choisie. Elle apparaît aussi sur la carte de l'équipe et sur la page de votre département. Elle n'est pas proposée aux moteurs de recherche. Page validée : quand vous avez rempli l'écran « Ma page » et donné votre accord, elle remplace la page provisoire, avec votre photo et vos réponses. Votre nom de famille, votre adresse, votre téléphone et votre e-mail ne sont jamais affichés. Base légale : votre consentement (RGPD art. 6.1.a), que vous pouvez retirer à tout moment, sans motif et sans conséquence sur votre contrat, depuis votre espace ou en écrivant à contact@axion-ia.com. La page est alors retirée sans délai. Conservation : la page est retirée au plus tard à la fin de votre contrat ; la preuve de votre accord (date, texte accepté, empreinte de connexion) est conservée cinq ans après la fin du contrat, pour pouvoir justifier de cet accord. Elle n'est pas supprimée automatiquement à ce jour : elle est effacée à l'issue de cette durée, lors d'une revue. Vous disposez des droits d'accès, de rectification, d'effacement, d'opposition et de limitation, en écrivant à contact@axion-ia.com, et du droit d'introduire une réclamation auprès de la CNIL.",
} as const;

/** Texte 3.1 (EN). NON publié. */
export const POLITIQUE_PAGE_COLLABORATEURS_EN = {
  titre: "Network members' pages on our site",
  texte:
    "If you are a member of the Axion-IA.com network, we may publish a page under your first name on our site, only if you agree. Provisional page: if you tick the box offered when you sign your contract, a page goes online as soon as the contract has been signed by both parties. It shows your first name, an avatar (your initials, no photo) and your département, or the town where you work if you chose it. It also appears on the team map and on the page of your département. It is not offered to search engines. Approved page: once you have filled in the “My page” screen and given your consent, it replaces the provisional page, with your photo and your answers. Your last name, address, phone number and e-mail address are never shown. Legal basis: your consent (GDPR art. 6.1.a), which you may withdraw at any time, without giving a reason and with no effect on your contract, from your space or by writing to contact@axion-ia.com. The page is then removed without delay. Retention: the page is removed at the latest when your contract ends; the proof of your consent (date, accepted text, connection fingerprint) is kept for five years after the contract ends, so that the consent can be evidenced. It is not deleted automatically at present: it is erased at the end of that period, during a review. You have the rights of access, rectification, erasure, objection and restriction, by writing to contact@axion-ia.com, and the right to lodge a complaint with the CNIL.",
} as const;

/**
 * Texte 3.1, version 2 (21/12/2026) : la page générique est mise en ligne dès la signature, sur intérêt légitime
 * (RGPD art. 6.1.f), avec droit d'opposition et de retrait à tout moment ; plus de limite de 90 jours ; la page
 * finale (photo, réponses) reste soumise à l'accord. Identique à la section de `legal.ts` (verrouillé par test).
 * La v1 ci-dessus n'est pas modifiée.
 */
export const VERSION_POLITIQUE_PAGE_COLLABORATEURS_V2 = "politique-page-collaborateurs-v2";

export const POLITIQUE_PAGE_COLLABORATEURS_FR_V2 = {
  titre: "Page des collaborateurs sur notre site",
  texte:
    "Si vous êtes collaborateur d'Axion-IA.com, nous mettons en ligne sur notre site une page à votre prénom dès que votre contrat est signé par les deux parties. Page générique : elle affiche votre prénom, un avatar (l'initiale de votre prénom, sans photo), votre département et la mention « Collaborateur d'Axion-IA.com ». Elle apparaît aussi sur la page de l'équipe, sur la carte et sur la page de votre département. Elle peut être proposée aux moteurs de recherche. Ne sont jamais affichés : votre nom de famille, votre ville, votre photo, votre adresse, votre téléphone et votre e-mail. Base légale : notre intérêt légitime à présenter notre réseau (RGPD art. 6.1.f). Opposition et retrait : vous pouvez vous opposer à cette page et la faire retirer à tout moment, sans motif et sans conséquence sur votre contrat, depuis votre espace ou en écrivant à contact@axion-ia.com. Elle est alors retirée sans délai. Durée : la page générique reste en ligne jusqu'à ce que votre page finale la remplace, jusqu'au retrait que vous demandez ou jusqu'à la fin de votre contrat. Page finale : quand vous avez rempli l'écran « Ma page », elle remplace la page générique, avec votre photo et vos réponses, seulement avec votre accord (RGPD art. 6.1.a), que vous pouvez retirer à tout moment. La preuve de cet accord (date, texte accepté, empreinte de connexion) est conservée cinq ans après la fin du contrat, pour pouvoir le justifier. Elle n'est pas supprimée automatiquement à ce jour : elle est effacée à l'issue de cette durée, lors d'une revue. Vous disposez des droits d'accès, de rectification, d'effacement, d'opposition et de limitation, en écrivant à contact@axion-ia.com, et du droit d'introduire une réclamation auprès de la CNIL.",
} as const;

export const POLITIQUE_PAGE_COLLABORATEURS_EN_V2 = {
  titre: "Network members' pages on our site",
  texte:
    "If you are a member of the Axion-IA.com network, we put a page under your first name online on our site as soon as your contract has been signed by both parties. Generic page: it shows your first name, an avatar (the initial of your first name, no photo), your département and the words “Axion-IA.com collaborator”. It also appears on the team page, on the map and on the page of your département. It may be offered to search engines. Never shown: your last name, your town, your photo, your address, your phone number and your e-mail address. Legal basis: our legitimate interest in presenting our network (GDPR art. 6.1.f). Objection and removal: you may object to this page and have it removed at any time, without giving a reason and with no effect on your contract, from your space or by writing to contact@axion-ia.com. It is then removed without delay. Duration: the generic page stays online until your final page replaces it, until the removal you ask for, or until your contract ends. Final page: once you have filled in the “My page” screen, it replaces the generic page, with your photo and your answers, only with your consent (GDPR art. 6.1.a), which you may withdraw at any time. The proof of that consent (date, accepted text, connection fingerprint) is kept for five years after the contract ends, so that it can be evidenced. It is not deleted automatically at present: it is erased at the end of that period, during a review. You have the rights of access, rectification, erasure, objection and restriction, by writing to contact@axion-ia.com, and the right to lodge a complaint with the CNIL.",
} as const;
