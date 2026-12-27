/** Le jeu fixe du plan (§ 10.1). Toutes les données sont fictives. */

import type { FicheLue, FusionLue, InscriptionLue } from "../perimetre-espace-client";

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
}

const session = (
  id: string,
  interEntreprises: boolean,
  clientId: string | null,
  createdAt = AVANT,
): SessionJeu => ({ id, interEntreprises, clientId, financementType: null, createdAt });

/** Session inter portée par A, avec des salariés de A et de B. */
export const INTER = session("inter", true, "A");
export const INTRA_A = session("intra-a", false, "A");
export const INTRA_B = session("intra-b", false, "B");
/** Repassée d'inter à intra : elle garde ses anciennes inscriptions. */
export const REPASSEE = session("repassee", false, "A");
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
  inscription("intra-a-cpf", INTRA_A, null, { financementType: "cpf" }),
  inscription("intra-a-facturee-au-stagiaire", INTRA_A, null, {
    facturesFormation: [{ destinataire: "stagiaire" }],
  }),
  inscription("intra-a-efface", INTRA_A, null, { trainee: { deletedAt: APRES } }),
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
  INTRA_B,
  REPASSEE,
  INTRA_C,
  INTRA_D,
  INTRA_E_AVANT,
  INTRA_E_APRES,
].map((s) => ({ ...s, enrollments: INSCRIPTIONS.filter((i) => i.sessionId === s.id) }));

const inscrit = (id: string): InscriptionJeu => INSCRIPTIONS.find((i) => i.id === id)!;

export interface FactureJeu {
  id: string;
  clientId: string | null;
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

const facture = (id: string, plus: Partial<FactureJeu>): FactureJeu => ({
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
});

const facturePlace = (id: string, inscriptionId: string, plus: Partial<FactureJeu> = {}) =>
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
export const DOCUMENTS_PROJET = PROJETS.flatMap((p) => {
  const base = {
    clientId: p.clientId,
    projetId: p.id,
    createdAt: p.createdAt,
    cote: "envoye_au_client",
    archiveLe: null as Date | null,
    analyseAntivirus: "sain" as string | null,
  };
  return [
    { ...base, id: p.id },
    { ...base, id: `${p.id}-interne`, cote: "interne" },
    { ...base, id: `${p.id}-archive`, archiveLe: APRES },
    { ...base, id: `${p.id}-infecte`, analyseAntivirus: "infecte" },
    { ...base, id: `${p.id}-non-analyse`, analyseAntivirus: null },
  ];
});
