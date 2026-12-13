// L'aperçu du contrat apporteur montre AUSSI le challenge du mois, et reste un aperçu : le
// titre et le règlement viennent de la base, donc du balisage y est ÉCHAPPÉ — jamais interprété
// dans le HTML de la console. Sans challenge publié, le bloc disparaît.

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  challenge: null as { titre: string; periode: string; reglement: string } | null,
  evt: { linkedSubmissionId: "sub_1", typeRendezVous: "apporteur" } as Record<
    string,
    unknown
  > | null,
  relie: null as Record<string, unknown> | null,
}));

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findUnique: vi.fn(async () => h.evt) },
    apporteurReseau: {
      findUnique: vi.fn(async () => h.relie),
      findMany: vi.fn(async () => (h.relie ? [h.relie] : [])),
    },
    submission: {
      findUnique: vi.fn(async () => ({ contactName: "Léa Martin", contactEmail: "lea@x.fr" })),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  ouvrirDossierDepuisCandidature: vi.fn(async () => ({
    ok: false,
    ferme: false,
    message: "aucun dossier",
  })),
}));
vi.mock("@/features/apporteurs-reseau/documents-joints", () => ({
  annexesDeLEnvoiDuLien: async () => ({ attachments: [], payload: {} }),
}));
vi.mock("@/features/apporteurs-reseau/jeton", () => ({ urlDossierExemple: () => "https://ex/x" }));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireChallengeDuMois: async () => h.challenge,
}));

import { apercuContratApporteurAction } from "../apercu-contrat-apporteur";

beforeEach(() => {
  vi.clearAllMocks();
  h.challenge = null;
  h.evt = { linkedSubmissionId: "sub_1", typeRendezVous: "apporteur" };
  h.relie = null;
  auth.mockResolvedValue({ user: { id: "u_1", role: "admin" } });
});

describe("apercuContratApporteurAction : le challenge du mois", () => {
  it("présent : le bloc part dans l'aperçu, le balisage est échappé", async () => {
    h.challenge = {
      titre: 'Prime <script>alert("x")</script>',
      periode: "entre le 1er et le 31 décembre 2026",
      reglement: "Rien <b>d'imposé</b> : ne pas l'obtenir ne change rien.",
    };
    const r = await apercuContratApporteurAction({ calendlyEventId: "evt_1" });
    if (r.etat !== "apercu") throw new Error(`aperçu attendu, reçu : ${r.etat}`);

    expect(r.apercu.html).toContain("Le challenge du mois");
    expect(r.apercu.html).toContain("&lt;script&gt;");
    expect(r.apercu.html).toContain("&lt;b&gt;");
    expect(r.apercu.html).not.toContain('<script>alert("x")</script>');
    expect(r.apercu.html).not.toContain("<b>d'imposé</b>");
  });

  it("absent : aucun bloc « Le challenge du mois »", async () => {
    const r = await apercuContratApporteurAction({ calendlyEventId: "evt_1" });
    if (r.etat !== "apercu") throw new Error(`aperçu attendu, reçu : ${r.etat}`);
    expect(r.apercu.html).not.toContain("Le challenge du mois");
    expect(r.apercu.texte ?? "").not.toContain("Le challenge du mois");
  });
});
