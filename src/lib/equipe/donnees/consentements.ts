/**
 * Les trois consentements, SÉPARÉS, des fiches collaborateurs : publication, photo, lien LinkedIn.
 *
 * Règle : un texte déjà proposé à quelqu'un n'est JAMAIS modifié. Un changement = une nouvelle version
 * (`v2`…) ajoutée ici ; l'ancienne reste, car la preuve d'un accord renvoie à la version exacte acceptée
 * (colonnes `*_consent_version` de `team_members` et registre `ConsentEvent`).
 *
 * ⚠️ Textes de première version : à relire et valider avant la première mise en service d'un questionnaire
 * ou d'une publication (aucun écran ne les affiche encore).
 */

export const TEAM_CONSENT_KINDS = ["publication", "photo", "linkedin"] as const;
export type TeamConsentKind = (typeof TEAM_CONSENT_KINDS)[number];

export interface TeamConsentVersion {
  readonly version: string;
  /** Référence de formulaire écrite dans `ConsentEvent.formRef`. */
  readonly formRef: string;
  readonly texte: string;
}

/**
 * Accord de publication v2 (05/12/2026) : les huit paragraphes, source unique du texte de la preuve
 * (`ACCORD_PAGE_V2_TEXTE`) et de l'écran (`ACCORD_PAGE_V2` de `page-equipe-regles.ts`).
 */
export const ACCORD_PAGE_V2_PARAGRAPHES = [
  {
    titre: "Ce que contient ma page.",
    texte:
      "Axion-IA.com crée ma page sur son site, axion-ia.com, dans la rubrique « Collaborateurs » de la page « Équipe ». Elle porte mon prénom seulement (jamais mon nom de famille), ma photo, ma ville si je l'ai choisie (sinon mon département), et mes réponses aux questions de l'écran « Ma page ».",
  },
  {
    titre: "Ma photo.",
    texte:
      "Ma photo est publiée avec un petit logo Axion-IA.com dans un coin. L'original que j'ai remis n'est pas modifié.",
  },
  {
    titre: "Les réseaux sociaux.",
    texte:
      "Axion-IA.com peut présenter ma page sur ses comptes LinkedIn, Instagram et Facebook, et sur le compte LinkedIn de Williams Jullin, avec mon prénom, ma photo, ma ville ou mon département, et un lien vers ma page.",
  },
  {
    titre: "La reformulation.",
    texte:
      "Axion-IA.com peut reformuler mes réponses pour les rendre plus claires et plus faciles à trouver sur internet, sans en changer le sens et sans rien inventer. Avant la mise en ligne, je vois ma page reformulée, je peux la corriger, puis je l'envoie à Axion-IA.com. Axion-IA.com peut ensuite y faire des corrections de forme ; si elle veut changer le sens d'un passage, elle me renvoie ma page, et rien n'est publié avant que je l'aie de nouveau envoyée.",
  },
  {
    titre: "Le retrait.",
    texte:
      "Je peux retirer ma page à tout moment, sans motif, depuis mon espace ou en écrivant à Axion-IA.com. Elle est alors retirée du site sans délai, ma photo publiée est effacée, et ses présentations sur les réseaux sociaux sont retirées. Ma page est aussi retirée à la fin de mon contrat, quelle qu'en soit la cause.",
  },
  {
    titre: "Les demandes reçues.",
    texte:
      "Si une entreprise écrit à Axion-IA.com depuis ma page, Axion-IA.com lui répond. Axion-IA.com peut me transmettre sa demande et ses coordonnées, pour information. Je ne les utilise qu'aux seules fins de mon contrat et je les efface à la fin de celui-ci. Cette transmission ne me demande rien.",
  },
  {
    titre: "Ma rémunération et ma liberté.",
    texte:
      "Ma page n'a aucun effet sur ma rémunération, sauf ce que prévoit l'avenant « Demandes reçues par votre page » si je l'ai signé. Cet accord et cet avenant sont séparés : je peux donner l'un sans l'autre. Ma page ne change rien à ma place de collaboratrice ou de collaborateur : elle ne crée aucun lien de subordination ni de représentation entre Axion-IA.com et moi, et ne me fixe ni résultat à atteindre, ni secteur, ni consigne.",
  },
  {
    titre: "Mon contrat.",
    texte:
      "Si mon contrat contient l'article 22 ter « Ma page dans l'équipe du site », j'accepte que le présent accord le complète pour ma page : la rubrique s'appelle « Collaborateurs », et la photo avec logo, la reformulation et les réseaux sociaux décrits ci-dessus s'appliquent. Le reste de mon contrat ne change pas.",
  },
] as const;

export const ACCORD_PAGE_V2_TEXTE = ACCORD_PAGE_V2_PARAGRAPHES.map(
  (p) => `${p.titre} ${p.texte}`,
).join("\n\n");

export const TEAM_CONSENT_VERSIONS = {
  publication: {
    /**
     * Apporteurs d'affaires (lot 39, PR 1) : l'accord CONFIRME une clause du contrat (page retirée à la fin du
     * contrat). Non proposé aux autres catégories : `TEAM_CONSENT_VERSION_COURANTE` reste sur `v1`.
     */
    apporteurV1: {
      version: "team-publication-apporteur-v1",
      formRef: "team-profile-publication-apporteur",
      texte:
        "Je confirme la clause « Ma page dans l'équipe » de mon contrat : j'accepte qu'Axion IA crée ma page dans l'équipe de son site, rubrique Apporteurs d'affaires, avec mon prénom seulement (jamais mon nom de famille) et la photo que j'ai transmise avec mes pièces. Je pourrai la relire avant sa mise en ligne. Ma page est retirée et ma photo effacée à la fin de mon contrat, et je peux demander son retrait à tout moment : elle est alors retirée sans délai.",
    },
    /**
     * Accord de publication v2 : autonome, valable quel que soit le contrat (2.8 ou 2.9) ; jamais lié à l'avenant
     * des commissions. Même `formRef` que la v1, version nouvelle. `apporteurV1` reste inchangé.
     */
    apporteurV2: {
      version: "team-publication-apporteur-v2",
      formRef: "team-profile-publication-apporteur",
      texte: ACCORD_PAGE_V2_TEXTE,
    },
    v1: {
      version: "team-publication-v1",
      formRef: "team-profile-publication",
      texte:
        "J'accepte qu'une page publique à mon nom (mon prénom seulement) soit publiée sur le site d'Axion IA, avec les réponses que j'ai données dans ce questionnaire. Je pourrai la relire avant sa mise en ligne. Je peux demander son retrait ou l'effacement de mes données à tout moment, et elle sera retirée sans délai.",
    },
  },
  photo: {
    v1: {
      version: "team-photo-v1",
      formRef: "team-profile-photo",
      texte:
        "J'accepte que ma photo soit affichée sur ma page publique. Sans cet accord, un avatar est affiché à la place. Je peux retirer cet accord à tout moment.",
    },
    /**
     * Écran « Ma photo » du nouvel espace : la phrase lue avant « Enregistrer » et près de « Revenir à ma
     * photo précédente », mot pour mot. Seul ce circuit l'écrit ; `TEAM_CONSENT_VERSION_COURANTE` reste `v1`
     * (questionnaire et console montrent le texte `v1`).
     */
    v2: {
      version: "team-photo-v2",
      formRef: "team-profile-photo",
      texte:
        "En enregistrant, vous acceptez que cette photo apparaisse sur votre page publique et dans vos images pour les réseaux. Vous pouvez la retirer à tout moment.",
    },
  },
  linkedin: {
    v1: {
      version: "team-linkedin-v1",
      formRef: "team-profile-linkedin",
      texte:
        "J'accepte que le lien vers mon profil LinkedIn soit affiché sur ma page publique ; ce lien peut faire apparaître mon nom complet. Je peux retirer cet accord à tout moment.",
    },
  },
} as const satisfies Record<TeamConsentKind, Record<string, TeamConsentVersion>>;

/** Version proposée aux nouvelles personnes, par consentement. */
export const TEAM_CONSENT_VERSION_COURANTE: Record<TeamConsentKind, TeamConsentVersion> = {
  publication: TEAM_CONSENT_VERSIONS.publication.v1,
  photo: TEAM_CONSENT_VERSIONS.photo.v1,
  linkedin: TEAM_CONSENT_VERSIONS.linkedin.v1,
};

/** Retrouve le texte exact d'une version enregistrée (preuve), ou `null` si elle est inconnue. */
export function texteConsentementParVersion(kind: TeamConsentKind, version: string): string | null {
  const versions = TEAM_CONSENT_VERSIONS[kind] as Record<string, TeamConsentVersion>;
  for (const v of Object.values(versions)) if (v.version === version) return v.texte;
  return null;
}

/**
 * Attestation de responsabilité, demandée en plus des trois consentements : la personne certifie
 * l'exactitude de ce qu'elle a écrit. Même règle de versions : un texte proposé n'est jamais modifié,
 * on ajoute `v2`. Tracée dans `ConsentEvent` (formRef « team-profile-attestation »).
 */
export const TEAM_ATTESTATION_FORM_REF = "team-profile-attestation";

export const TEAM_ATTESTATION_VERSIONS = {
  v1: {
    version: "team-attestation-v1",
    formRef: TEAM_ATTESTATION_FORM_REF,
    texte: "Je certifie l'exactitude des informations fournies et j'en assume la responsabilité.",
  },
} as const satisfies Record<string, TeamConsentVersion>;

export const TEAM_ATTESTATION_VERSION_COURANTE: TeamConsentVersion = TEAM_ATTESTATION_VERSIONS.v1;
