/**
 * @vitest-environment node
 */
// PUB-1b : l'émetteur de l'e-mail « Votre page est en ligne » (gabarit `apporteur-page-en-ligne`).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ enqueue: vi.fn() }));

vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueue }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: vi.fn().mockResolvedValue(null) },
    presentationEntreprise: { findUnique: vi.fn().mockResolvedValue(null) },
  },
}));
vi.mock("../retrait", async (orig) => ({
  ...(await orig<typeof import("../retrait")>()),
  retraitDe: vi.fn().mockResolvedValue(null),
  argentEnJeu: vi.fn().mockResolvedValue(false),
}));
vi.mock("../modeles-emails", () => ({
  appliquerModele: vi.fn(async (e: { payload: Record<string, unknown> }) => e.payload),
}));
vi.mock("@/server/email/envoi-monde", async (orig) => ({
  ...(await orig<typeof import("@/server/email/envoi-monde")>()),
  retirerEnvoiEchoue: vi.fn().mockResolvedValue(undefined),
}));

import { SITE_URL } from "@/lib/site-url";
import { envoyerPageEnLigne, INFORMATION_DEMANDES_V1A } from "../envois";

const base = {
  apporteurId: "app-1",
  memberId: "11111111-1111-4111-8111-111111111111",
  destinataire: "camille@exemple.invalid",
  prenom: "Camille",
  slug: "camille-lyon",
  validatedAt: new Date("2026-12-07T10:00:00Z"),
  modifieeSurLeFond: false,
  informationDemandes: INFORMATION_DEMANDES_V1A,
} as const;

beforeEach(() => {
  h.enqueue.mockReset();
  h.enqueue.mockResolvedValue({ enqueued: true });
});

describe("envoyerPageEnLigne", () => {
  it("met en file `apporteur-page-en-ligne` avec le repli, l'adresse du site et la clé d'idempotence", async () => {
    const r = await envoyerPageEnLigne({ ...base });
    expect(r).toBe("envoye");
    expect(h.enqueue).toHaveBeenCalledTimes(1);
    const [nom, dest, , payload, options] = h.enqueue.mock.calls[0]!;
    expect(nom).toBe("apporteur-page-en-ligne");
    expect(dest).toBe("camille@exemple.invalid");
    expect(payload).toMatchObject({
      prenom: "Camille",
      adresse: `${SITE_URL}/fr/equipe/camille-lyon`,
      modifieeSurLeFond: false,
      informationDemandes: "aucune",
      gabaritRepli: "equipe-page-en-ligne",
    });
    expect(options).toMatchObject({
      entityType: "ApporteurReseau",
      entityId: "app-1",
      jobId: `apporteur-page-en-ligne-${base.memberId}-${base.validatedAt.getTime()}`,
    });
  });

  it("aucune chaîne /retrait/ ni jeton dans la charge", async () => {
    await envoyerPageEnLigne({ ...base });
    const payload = h.enqueue.mock.calls[0]![3] as Record<string, unknown>;
    expect(JSON.stringify(payload)).not.toContain("/retrait/");
    expect(payload).not.toHaveProperty("jetonHash");
    expect(payload).not.toHaveProperty("lien");
  });

  it("en V1a, informationDemandes vaut « aucune » (E9a la calculera en V1b)", () => {
    expect(INFORMATION_DEMANDES_V1A).toBe("aucune");
  });

  it("transmet modifieeSurLeFond", async () => {
    await envoyerPageEnLigne({ ...base, modifieeSurLeFond: true });
    expect(h.enqueue.mock.calls[0]![3]).toMatchObject({ modifieeSurLeFond: true });
  });

  it("une republication (nouvelle validatedAt) donne un nouveau jobId", async () => {
    await envoyerPageEnLigne({ ...base });
    await envoyerPageEnLigne({ ...base, validatedAt: new Date("2026-12-08T10:00:00Z") });
    const [a, b] = h.enqueue.mock.calls.map((c) => (c[4] as { jobId: string }).jobId);
    expect(a).not.toBe(b);
  });
});
