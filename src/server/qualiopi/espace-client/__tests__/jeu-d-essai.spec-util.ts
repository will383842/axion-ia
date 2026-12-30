/** Le jeu fixe du plan (§ 10.1). Toutes les données sont fictives. */

import type {
  FicheLue,
  FusionLue,
  InformationsSessions,
  InscriptionLue,
  ProjetADocuments,
} from "../perimetre-espace-client";

export const LE = (jour: string): Date => new Date(`${jour}T00:00:00Z`);
export const AVANT = LE("2026-01-10");
export const PASSAGE = LE("2026-06-01");
export const APRES = LE("2026-09-10");

export const SIREN_A = "111111111";
export const SIREN_B = "222222222";
const SIREN_E = "555555555";
const siret = (siren: string) => `${siren}00011`;

const fiche = (id: string, siren: string | null, plus: Partial<FicheLue> = {}): FicheLue => ({
  id,
  type: "entreprise",
  siren,
  passageEnEntrepriseLe: null,
  ...plus,
});

export const A = fiche("A", SIREN_A);
export const B = fiche("B", SIREN_B);
/** Absorbée par A, même SIREN. */
export const C = fiche("C", SIREN_A);
/** Absorbée par A sans SIREN ; la fusion y a REPORTÉ celui de A. */
export const D = fiche("D", SIREN_A);
/** Absorbée par A, même SIREN, mais ancienne fiche de particulier. */
export const F = fiche("F", SIREN_A, { passageEnEntrepriseLe: PASSAGE });
/** Ancienne fiche de particulier. */
export const E = fiche("E", SIREN_E, { passageEnEntrepriseLe: PASSAGE });

export const fusion = (absorbe: FicheLue, plus: Partial<FusionLue> = {}): FusionLue => ({
  absorbantId: "A",
  absorbe,
  sirenAbsorbeAvant: absorbe.siren,
  defaiteLe: null,
  projetsDeplaces: [],
  ...plus,
});

export const FUSION_C = fusion(C, { projetsDeplaces: ["projet-venu-de-c"] });
export const FUSION_D = fusion(D, {
  sirenAbsorbeAvant: null,
  projetsDeplaces: ["projet-venu-de-d"],
});
export const FUSION_F = fusion(F, { projetsDeplaces: ["projet-venu-de-f"] });

export interface SessionJeu {
  id: string;
  interEntreprises: boolean;
  clientId: string | null;
  financementType: InscriptionLue["financementType"];
  createdAt: Date;
  dateDebut: Date;
  estTestInterne: boolean;
}

const session = (
  id: string,
  interEntreprises: boolean,
  clientId: string | null,
  createdAt = AVANT,
): SessionJeu => ({
  id,
  interEntreprises,
  clientId,
  financementType: null,
  createdAt,
  dateDebut: createdAt,
  estTestInterne: false,
});

/** Session inter portée par A, avec des salariés de A et de B. */
export const INTER = session("inter", true, "A");
export const INTRA_A = session("intra-a", false, "A");
export const INTRA_B = session("intra-b", false, "B");
/** Intra de A avec ceux qu'une convention ne doit pas nommer : CPF, facturé à lui-même, effacé. */
export const INTRA_A_PARTICULIERS = session("intra-a-particuliers", false, "A");
/** Repassée d'inter à intra : elle garde ses anciennes inscriptions. */
export const REPASSEE = session("repassee", false, "A");
const SEANCE_D_ESSAI = { ...INTRA_A, id: "seance-d-essai", estTestInterne: true };
const INTER_D_ESSAI = { ...INTER, id: "inter-d-essai", estTestInterne: true };
export const INTRA_C = session("intra-c", false, "C");
export const INTRA_D = session("intra-d", false, "D");
export const INTRA_E_AVANT = session("intra-e-avant", false, "E", AVANT);
export const INTRA_E_APRES = session("intra-e-apres", false, "E", APRES);

export type InscriptionJeu = InscriptionLue & { tauxPresencePct: number | null };

export const inscription = (
  id: string,
  s: SessionJeu,
  clientId: string | null = null,
  plus: Partial<InscriptionJeu> = {},
): InscriptionJeu => ({
  id,
  sessionId: s.id,
  traineeId: `stagiaire-${id}`,
  clientId,
  financementType: null,
  createdAt: s.createdAt,
  session: s,
  trainee: { deletedAt: null },
  facturesFormation: [],
  tauxPresencePct: 100,
  ...plus,
});

export const INSCRIPTIONS = [
  inscription("inter-a", INTER, "A", { financementType: "opco" }),
  inscription("inter-a-financement-inconnu", INTER, "A"),
  inscription("inter-a-cpf", INTER, "A", { financementType: "cpf" }),
  inscription("inter-b", INTER, "B", { financementType: "opco" }),
  inscription("inter-sans-client", INTER, null, { financementType: "cpf" }),
  inscription("intra-a", INTRA_A),
  inscription("intra-a-cpf", INTRA_A_PARTICULIERS, null, { financementType: "cpf" }),
  inscription("intra-a-facturee-au-stagiaire", INTRA_A_PARTICULIERS, null, {
    facturesFormation: [{ destinataire: "stagiaire" }],
  }),
  inscription("intra-a-efface", INTRA_A_PARTICULIERS, null, { trainee: { deletedAt: APRES } }),
  inscription("intra-b", INTRA_B),
  inscription("repassee-a", REPASSEE, "A"),
  inscription("repassee-b", REPASSEE, "B"),
  inscription("repassee-cpf", REPASSEE, null, { financementType: "cpf" }),
  // Personne n'a dit chez qui elle travaille : peut-être chez B, du temps où la session était inter.
  inscription("repassee-sans-employeur", REPASSEE),
  inscription("intra-c", INTRA_C),
  inscription("intra-d", INTRA_D),
  inscription("intra-e-avant", INTRA_E_AVANT),
  inscription("intra-e-apres", INTRA_E_APRES),
];

export const SESSIONS = [
  INTER,
  INTRA_A,
  INTRA_A_PARTICULIERS,
  INTRA_B,
  REPASSEE,
  INTRA_C,
  INTRA_D,
  INTRA_E_AVANT,
  INTRA_E_APRES,
  SEANCE_D_ESSAI,
].map((s) => ({ ...s, enrollments: INSCRIPTIONS.filter((i) => i.sessionId === s.id) }));

/** Chacun a reçu l'information : les sessions qui ne l'ont pas donnée ont leurs propres essais. */
export const INFORMES: InformationsSessions = new Map(
  SESSIONS.map((s) => [
    s.id,
    { informes: new Set(s.enrollments.map((e) => e.traineeId)), tousInformes: true },
  ]),
);

const inscrit = (id: string): InscriptionJeu => INSCRIPTIONS.find((i) => i.id === id)!;

export interface FactureJeu {
  id: string;
  clientId: string | null;
  sessionId: string | null;
  session: SessionJeu | null;
  enrollmentId: string | null;
  enrollment: InscriptionJeu | null;
  destinataire: string;
  destinataireSiret: string | null;
  statut: string;
  emiseAt: Date | null;
  avoirDeId: string | null;
  avoirDe: FactureJeu | null;
}

const facture = (id: string, plus: Partial<Omit<FactureJeu, "sessionId">>): FactureJeu => ({
  id,
  clientId: null,
  session: null,
  enrollmentId: null,
  enrollment: null,
  destinataire: "entreprise",
  destinataireSiret: null,
  statut: "emise",
  emiseAt: AVANT,
  avoirDeId: null,
  avoirDe: null,
  ...plus,
  sessionId: plus.session?.id ?? null,
});

const facturePlace = (
  id: string,
  inscriptionId: string,
  plus: Partial<Omit<FactureJeu, "sessionId">> = {},
) =>
  facture(id, {
    session: inscrit(inscriptionId).session as SessionJeu,
    enrollmentId: inscriptionId,
    enrollment: inscrit(inscriptionId),
    ...plus,
  });

const ORIGINES = [
  facture("libre-a", { clientId: "A" }),
  facture("libre-b", { clientId: "B" }),
  facture("libre-c", { clientId: "C" }),
  facture("libre-d", { clientId: "D" }),
  facture("e-avant", { clientId: "E", emiseAt: AVANT }),
  facture("e-apres", { clientId: "E", emiseAt: APRES }),
  facture("e-sans-date", { clientId: "E", emiseAt: null }),
  facture("brouillon-a", { clientId: "A", statut: "brouillon" }),
  facture("historique-intra-a", { session: INTRA_A }),
  facture("historique-intra-b", { session: INTRA_B }),
  facture("session-inter-sans-client", { session: INTER }),
  // Orpheline d'une inscription supprimée : elle a la forme d'une facture historique de A.
  facture("orpheline-adressee-a-b", { session: INTRA_A, destinataireSiret: siret(SIREN_B) }),
  facture("historique-repassee", { session: REPASSEE }),
  facturePlace("place-inter-a", "inter-a", { destinataireSiret: siret(SIREN_A) }),
  facturePlace("place-inter-b", "inter-b", { destinataireSiret: siret(SIREN_B) }),
  // Facturée à A ; l'inscription est passée chez B depuis.
  facturePlace("place-de-a-passee-a-b", "inter-b", { destinataireSiret: siret(SIREN_A) }),
  facturePlace("place-sans-siret", "inter-a"),
  facturePlace("place-e-avant", "intra-e-avant", { destinataireSiret: siret(SIREN_E) }),
  facturePlace("place-e-apres", "intra-e-apres", {
    destinataireSiret: siret(SIREN_E),
    emiseAt: APRES,
  }),
  facturePlace("place-inter-sans-client", "inter-sans-client"),
  facturePlace("place-a-adressee-a-b", "inter-a", { clientId: "B" }),
  // Le banc d'essai facture sur la vraie fiche : ni la facture, ni son avoir, ne sortent.
  facture("essai-a", { clientId: "A", session: SEANCE_D_ESSAI }),
  facture("essai-historique-a", { session: SEANCE_D_ESSAI }),
  facture("essai-place-a", {
    session: INTER_D_ESSAI,
    enrollmentId: "inscription-d-essai",
    destinataireSiret: siret(SIREN_A),
  }),
  facture("opco-a", { clientId: "A", destinataire: "opco" }),
  facture("stagiaire-a", { clientId: "A", destinataire: "stagiaire" }),
];

export const FACTURES = [
  ...ORIGINES,
  ...ORIGINES.map((o) => facture(`avoir-${o.id}`, { clientId: "A", avoirDeId: o.id, avoirDe: o })),
];

export interface DocumentJeu {
  id: string;
  type: string;
  clientId: string | null;
  sessionId: string | null;
  session: (SessionJeu & { enrollments: InscriptionJeu[] }) | null;
  traineeId: string | null;
  coachingSessionId: string | null;
  createdAt: Date;
}

const document = (
  id: string,
  type: string,
  s: SessionJeu | null,
  plus: Partial<DocumentJeu> = {},
): DocumentJeu => ({
  id,
  type,
  clientId: null,
  sessionId: s?.id ?? null,
  session: s && { ...s, enrollments: INSCRIPTIONS.filter((i) => i.sessionId === s.id) },
  traineeId: null,
  coachingSessionId: null,
  createdAt: s?.createdAt ?? AVANT,
  ...plus,
});

export const DOCUMENTS = [
  document("convention-intra-a", "convention", INTRA_A),
  document("convention-intra-b", "convention", INTRA_B),
  document("convention-inter-a", "convention", INTER, { clientId: "A" }),
  document("convention-inter-b", "convention", INTER, { clientId: "B" }),
  document("convention-inter-sans-client", "convention", INTER),
  document("convention-c", "convention_tripartite", INTRA_C, { clientId: "C" }),
  document("convention-d", "convention", INTRA_D, { clientId: "D" }),
  document("convention-e-avant", "convention", INTRA_E_AVANT, { clientId: "E" }),
  document("convention-e-apres", "convention", INTRA_E_APRES, { clientId: "E" }),
  document("programme-intra-a", "programme", INTRA_A),
  // Un programme ne nomme personne : porter l'entreprise suffit.
  document("programme-inter-a", "programme", INTER, { clientId: "A" }),
  document("convention-repassee-a", "convention", REPASSEE, { clientId: "A" }),
  document("convention-sans-session-a", "convention", null, { clientId: "A" }),
  document("convention-a-session-de-b", "convention", INTRA_B, { clientId: "A" }),
  // Du temps où la session était inter : peut-être la convention d'une autre entreprise.
  document("convention-repassee-sans-client", "convention", REPASSEE),
  ...[
    "emargement",
    "positionnement",
    "satisfaction",
    "grille_evaluation",
    "convocation",
    "contrat",
  ].map((type) => document(`${type}-a`, type, INTRA_A, { clientId: "A" })),
  ...INSCRIPTIONS.map((i) =>
    document(`attestation-${i.id}`, "attestation", i.session as SessionJeu, {
      traineeId: i.traineeId,
    }),
  ),
  ...INSCRIPTIONS.map((i) =>
    document(`certificat-${i.id}`, "certificat_realisation", i.session as SessionJeu, {
      traineeId: i.traineeId,
    }),
  ),
  document("attestation-coaching", "attestation", INTRA_A, {
    traineeId: "stagiaire-intra-a",
    coachingSessionId: "seance",
  }),
];

/** Une ligne par fiche, pour les modèles où seul `clientId` (et la date) compte. */
const parFiche = <P extends object>(plus: P) =>
  [
    ["a", "A", AVANT],
    ["b", "B", AVANT],
    ["c", "C", AVANT],
    ["d", "D", AVANT],
    ["e-avant", "E", AVANT],
    ["e-apres", "E", APRES],
  ].map(([id, clientId, createdAt]) => ({
    id: id as string,
    clientId: clientId as string,
    createdAt: createdAt as Date,
    ...plus,
  }));

export const DEVIS = [
  ...parFiche({ statut: "envoye" as const }),
  { id: "brouillon-a", clientId: "A", createdAt: AVANT, statut: "brouillon" as const },
];
export const MISSIONS = parFiche({});
export const CONTRATS_COACHING = parFiche({});
/** Les projets des fiches absorbées portent déjà le client A : la fusion les a déplacés. */
export const PROJETS = [
  ...parFiche({}).filter((p) => p.id !== "c" && p.id !== "d"),
  { id: "projet-venu-de-c", clientId: "A", createdAt: AVANT },
  { id: "projet-venu-de-d", clientId: "A", createdAt: AVANT },
  { id: "projet-venu-de-f", clientId: "A", createdAt: AVANT },
];

/** Après les deux dates sûres : un projet, puis son document, qui se montrent. */
export const SUR = LE("2027-01-10");

const projetADocuments = (
  id: string,
  clientId: string,
  plus: Partial<ProjetADocuments> = {},
): ProjetADocuments => ({
  id,
  clientId,
  createdAt: SUR,
  activite: null,
  suivi: { type: "formation" },
  devisDeCoaching: false,
  ...plus,
});

/** Les mêmes projets, récents, puis ceux qui ne montrent aucun document. */
export const PROJETS_A_DOCUMENTS: ProjetADocuments[] = [
  ...PROJETS.map((p) =>
    // Celui d'avant le passage en entreprise reste ancien.
    projetADocuments(p.id, p.clientId, p.id === "e-avant" ? { createdAt: AVANT } : {}),
  ),
  projetADocuments("coaching", "A", { suivi: { type: "coaching" } }),
  projetADocuments("coaching-par-activite", "A", { activite: "un_a_un" }),
  projetADocuments("coaching-par-devis", "A", { devisDeCoaching: true }),
  projetADocuments("sans-suivi", "A", { suivi: null }),
  projetADocuments("type-inconnu", "A", { suivi: { type: "valeur_de_demain" } }),
  projetADocuments("ancien", "A", { createdAt: AVANT }),
];

interface DocumentProjetJeu {
  id: string;
  clientId: string;
  projetId: string;
  createdAt: Date;
  cote: string;
  envoyeLe: Date | null;
  nature: string;
  lienUrl: string | null;
  fichierFormat: string | null;
  archiveLe: Date | null;
  analyseAntivirus: string | null;
}

/** Ce qui suffit, à soi seul, à cacher un document. */
export const DOCUMENT_CACHE: Readonly<Record<string, Partial<DocumentProjetJeu>>> = {
  interne: { cote: "interne", envoyeLe: null },
  archive: { archiveLe: SUR },
  infecte: { analyseAntivirus: "infecte" },
  "non-analyse": { analyseAntivirus: "non_analyse" },
  lien: { lienUrl: "https://exemple.invalid", fichierFormat: null, analyseAntivirus: null },
  ancien: { createdAt: AVANT },
  ...Object.fromEntries(
    ["pdf", "autre", "devis", "email", "note", "page_en_ligne", "nature_de_demain"].map(
      (nature) => [`nature-${nature}`, { nature }],
    ),
  ),
  ...Object.fromEntries(
    ["html", "eml", "txt", "md", "csv", "format_de_demain"].map((fichierFormat) => [
      `format-${fichierFormat}`,
      { fichierFormat },
    ]),
  ),
};

export const DOCUMENTS_PROJET: DocumentProjetJeu[] = PROJETS_A_DOCUMENTS.flatMap((p) => {
  const montre: DocumentProjetJeu = {
    id: p.id,
    clientId: p.clientId,
    projetId: p.id,
    createdAt: SUR,
    cote: "envoye_au_client",
    envoyeLe: SUR,
    nature: "compte_rendu",
    lienUrl: null,
    fichierFormat: "pdf",
    archiveLe: null,
    analyseAntivirus: "sain",
  };
  return [
    montre,
    ...Object.entries(DOCUMENT_CACHE).map(([cas, plus]) => ({
      ...montre,
      ...plus,
      id: `${p.id}-${cas}`,
    })),
  ];
});
