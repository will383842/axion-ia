/**
 * @vitest-environment node
 */
// Le stockage refuse de signer au-delà de 7 jours, et l'erreur était avalée : l'e-mail
// partait sans aucun bouton.
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ signer: vi.fn(), enqueue: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    interventionDocumentVersion: {
      findUnique: vi.fn().mockResolvedValue({
        statut: "publie",
        version: 2,
        sourceKey: "source",
        pdfKey: "pdf",
        sourceFormat: "pptx",
        changeNote: null,
        document: {
          titre: "Support",
          famille: "formation",
          interventionSlug: "journee-ia",
          visibilite: "formateur",
        },
      }),
    },
    documentRecipient: {
      findMany: vi.fn().mockResolvedValue([{ id: "r1", email: "a@example.invalid" }]),
    },
  },
}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => true, getSignedUrlR2: m.signer }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));

import { renderEmailTemplate } from "@/lib/email/templates";

import { notifyNewVersion } from "./notifications";

const SEPT_JOURS = 7 * 24 * 3600;

describe("nouvelle version d'un document", () => {
  it("les liens sont signés dans la limite du stockage, et le texte dit la même durée", async () => {
    // Comme le SDK : au-delà de 7 jours, la signature lève.
    m.signer.mockImplementation(async (cle: string, ttl: number) => {
      if (ttl > SEPT_JOURS) throw new Error("expiration trop longue");
      return `https://stockage.example.invalid/${cle}`;
    });
    m.enqueue.mockResolvedValue({ enqueued: true });
    await notifyNewVersion("v1");
    const payload = m.enqueue.mock.calls[0]![3];
    expect(payload.sourceUrl).toContain("/source");
    expect(payload.pdfUrl).toContain("/pdf");
    expect(m.signer.mock.calls[0]![1]).toBe(SEPT_JOURS);

    const r = await renderEmailTemplate("documents-nouvelle-version", "fr", payload);
    expect(r.html).toContain("7 jours");
    expect(r.html).not.toContain("14 jours");
  });
});
