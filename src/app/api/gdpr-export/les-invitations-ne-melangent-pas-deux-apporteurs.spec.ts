// @vitest-environment node
// Export art. 15 (route exécutée, gardes simulées) avec DEUX apporteurs : les invitations au questionnaire,
// liées par fiche ou par adresse, ne passent jamais de l'un à l'autre. La fausse base applique le `where`.
import type { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { fausseBase } from "../../../../tests/helpers/fausse-base";

const h = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: fausseBase(() => h.tables) }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (e: string) => `h:${e}` }));
// Le jeton de test EST l'adresse qu'il autorise.
vi.mock("@/lib/gdpr-token", () => ({
  verifyGdprToken: async (t: string) => ({
    ok: true,
    email: t.replace("jeton-de-test-pour-", ""),
    jti: "jti",
  }),
}));
vi.mock("@/lib/gdpr-jti", () => ({ consommerJtiExport: async () => "consomme" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/client-ip", () => ({ ipVisiteurOuNull: () => null }));
vi.mock("@/server/crm-sync/gdpr", () => ({ propagateGdprToCrm: async () => ({ status: "off" }) }));
// Les autres rubriques ont leurs propres tests.
vi.mock("@/server/careers/candidature-rgpd", () => ({
  exporterCandidaturesPour: async () => ({ candidatures: [], tronque: false }),
}));
vi.mock("@/features/podcast-request/rgpd", () => ({
  trouverDemandesPodcast: async () => ({ demandes: [], tronque: false }),
}));
vi.mock("@/features/tour-de-france/rgpd", () => ({ exporterDemandesTour: async () => [] }));
vi.mock("@/lib/knowledge/rgpd-export", () => ({
  exportKbDataForEmail: async () => ({ bookmarks: [] }),
}));
vi.mock("@/lib/rgpd-export-chat", () => ({
  exportChatDataForEmail: async () => ({ conversations: [], escalations: [] }),
}));
vi.mock("@/lib/rgpd-dossier-client", () => ({
  exporterArriveesRendezVousPour: async () => [],
  exporterDemandesRendezVousPour: async () => [],
  exporterDossierClientPour: async () => null,
  noticeExclusionsDossier: () => [],
}));
vi.mock("@/lib/rgpd-reseau-apporteur", () => ({
  exporterReseauApporteurPour: async () => ({ apporteur: null }),
}));
vi.mock("@/server/equipe/demandes/export-client", () => ({
  exporterAppelsPour: async () => [],
  exporterDemandesGardePour: async () => [],
}));
vi.mock("@/lib/rgpd-guide-reseau", () => ({
  exporterGuideReseauPour: async () => ({ contacts: [], origines: [], avertissements: [] }),
}));
vi.mock("@/lib/rgpd-formateur-independant", () => ({
  exporterFormateurIndependantPour: async () => null,
}));
vi.mock("@/lib/rgpd-avis", () => ({
  exporterAvisPour: async () => ({
    avisClients: [],
    avisCollaborateurs: [],
    invitations: [],
    avertissements: [],
  }),
}));

import { POST } from "./route";

/** Pour chaque personne : une invitation liée par SA fiche (sans adresse), une liée par SON adresse (sans fiche). */
function lignesDe(lettre: "a" | "b") {
  const adresse = `h:${lettre}@exemple.invalid`;
  return {
    apporteurReseau: [{ id: `dossier-${lettre}`, emailHash: adresse }],
    // La fiche n'est reliée que par le dossier : son empreinte d'adresse manque.
    teamMember: [
      { id: `fiche-${lettre}`, apporteurReseauId: `dossier-${lettre}`, contactEmailHash: null },
    ],
    teamQuestionnaireInvite: [
      { memberId: `fiche-${lettre}`, emailHash: null, questionnaireVersion: `par-fiche-${lettre}` },
      { memberId: null, emailHash: adresse, questionnaireVersion: `par-adresse-${lettre}` },
    ],
  };
}

const a = lignesDe("a");
const b = lignesDe("b");
h.tables = {
  apporteurReseau: [...a.apporteurReseau, ...b.apporteurReseau],
  teamMember: [...a.teamMember, ...b.teamMember],
  teamQuestionnaireInvite: [...a.teamQuestionnaireInvite, ...b.teamQuestionnaireInvite],
};

async function exporter(email: string) {
  const req = new Request("https://exemple.invalid/api/gdpr-export", {
    method: "POST",
    body: JSON.stringify({ email, token: `jeton-de-test-pour-${email}` }),
  });
  const reponse = await POST(req as NextRequest);
  expect(reponse.status).toBe(200);
  return (await reponse.json()) as {
    invitationsQuestionnaire: { questionnaireVersion: string }[];
    avertissements?: string[];
  };
}

describe("export art. 15 : invitations au questionnaire, deux apporteurs", () => {
  it.each(["a", "b"])("%s ne reçoit que ses invitations, par fiche et par adresse", async (moi) => {
    const r = await exporter(`${moi}@exemple.invalid`);
    expect(r.invitationsQuestionnaire.map((i) => i.questionnaireVersion).sort()).toEqual([
      `par-adresse-${moi}`,
      `par-fiche-${moi}`,
    ]);
    expect((r.avertissements ?? []).join(" ")).not.toContain("invitationsQuestionnaire");
  });
});
