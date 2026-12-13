/**
 * L'aperçu du composeur montre le HTML que l'envoi produira : même fonction, même résultat.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const submission: {
  id: string;
  locale: string;
  details: object;
  contactEmail: string;
  status: string;
} = {
  id: "11111111-1111-1111-1111-111111111111",
  locale: "fr",
  details: {},
  contactEmail: "enc:x",
  status: "in_progress",
};
const creer = vi.fn();
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", role: "admin", name: "Test" } }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findUnique: vi.fn(async () => submission), update: vi.fn() },
    submissionReply: { create: (a: unknown) => creer(a), update: vi.fn() },
    $transaction: async (f: (tx: unknown) => unknown) =>
      f({
        submissionReply: { create: (a: unknown) => creer(a) },
        submission: { update: vi.fn() },
      }),
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: () => "test@example.invalid",
  isDecryptedEmailUsable: () => true,
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(async () => ({ enqueued: true })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../transitions", () => ({ appliquerTransition: vi.fn(), marquerPretASigner: vi.fn() }));
vi.mock("@/features/admin-rendezvous/dossier-ouvert", () => ({ refusSiDossierOuvert: vi.fn() }));
vi.mock("@/server/email/opposition", () => ({ enregistrerOppositionPourAdresse: vi.fn() }));
vi.mock("../garde-suppression-candidat", () => ({ garderSuppressionCandidat: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));

import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { rendreLiensOuvrables } from "@/lib/email/apercu-lecteur";
import { jetonOpposition } from "@/server/email/opposition-jeton";
import { apercuReponseAction, replyToSubmissionAction } from "../reply-actions";

const corps = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Bonjour " },
        { type: "text", text: "vous", marks: [{ type: "bold" }] },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: "un" }] }],
        },
      ],
    },
  ],
};

beforeEach(() => {
  creer.mockReset().mockResolvedValue({ id: "r1" });
  submission.details = {};
});

describe("apercu = envoi", () => {
  it("le HTML de l'aperçu est celui enregistré pour l'envoi", async () => {
    const apercu = await apercuReponseAction({
      submissionId: submission.id,
      subject: "Re: votre demande",
      corps,
    });
    expect(apercu.ok).toBe(true);
    const envoi = await replyToSubmissionAction({
      submissionId: submission.id,
      subject: "Re: votre demande",
      corps,
    });
    expect(envoi.ok).toBe(true);
    const html = (creer.mock.calls[0]?.[0] as { data: { bodyHtml: string } }).data.bodyHtml;
    // L'aperçu = le HTML de l'envoi, seulement rendu inerte pour l'affichage (secrets masqués).
    if (apercu.ok) {
      const masque = masquerSecretsEmail({ subject: "", html, text: "" });
      expect(apercu.html).toBe(rendreLiensOuvrables(masque.html));
    }
    expect(html).toContain("<strong>vous</strong>");
    expect(html).toContain("<ul");
  });

  it("refuse un corps invalide ou vide, à l'aperçu comme à l'envoi", async () => {
    const mauvais = { type: "doc", content: [{ type: "heading" }] };
    expect(
      (await apercuReponseAction({ submissionId: submission.id, subject: "x", corps: mauvais })).ok,
    ).toBe(false);
    const r = await replyToSubmissionAction({
      submissionId: submission.id,
      subject: "Sujet",
      corps: mauvais,
    });
    expect(r).toMatchObject({ ok: false, error: "corps_invalide" });
    const vide = await replyToSubmissionAction({
      submissionId: submission.id,
      subject: "Sujet",
      corps: { type: "doc", content: [{ type: "paragraph" }] },
    });
    expect(vide).toMatchObject({ ok: false, error: "corps_vide" });
    expect(creer).not.toHaveBeenCalled();
  });

  it("l'ancien champ bodyMarkdown fonctionne toujours", async () => {
    const r = await replyToSubmissionAction({
      submissionId: submission.id,
      subject: "Sujet",
      bodyMarkdown: "Bonjour **vous**",
    });
    expect(r.ok).toBe(true);
  });
});

describe("aperçu d'un candidat apporteur (relecture PR 3580, N8)", () => {
  it("le lien d'opposition signé est dans l'envoi, jamais dans l'aperçu du navigateur", async () => {
    submission.details = { unifiedType: "recrutement", subType: "candidature-commerciale" };
    const jeton = jetonOpposition("test@example.invalid");
    const envoi = await replyToSubmissionAction({
      submissionId: submission.id,
      subject: "Re: votre candidature",
      corps,
    });
    expect(envoi.ok).toBe(true);
    const html = (creer.mock.calls[0]?.[0] as { data: { bodyHtml: string } }).data.bodyHtml;
    // Le rendu apporteur porte bien le jeton (sinon ce test ne prouverait rien).
    expect(html).toContain(encodeURIComponent(jeton));

    const apercu = await apercuReponseAction({
      submissionId: submission.id,
      subject: "Re: votre candidature",
      corps,
    });
    expect(apercu.ok).toBe(true);
    if (apercu.ok) {
      expect(apercu.html).not.toContain(jeton);
      expect(apercu.html).not.toContain(encodeURIComponent(jeton));
    }
  });
});
