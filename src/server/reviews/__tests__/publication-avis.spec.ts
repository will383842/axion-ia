/**
 * @vitest-environment node
 */
// L16 (M23) : e-mail `avis-publie`, éteint par défaut, première publication seulement.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  settings: vi.fn(),
  client: vi.fn(),
  collab: vi.fn(),
  enqueue: vi.fn(),
  upsert: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteSetting: { findMany: m.settings, upsert: m.upsert },
    customerReview: { findUnique: m.client },
    collaboratorReview: { findUnique: m.collab },
    $transaction: m.transaction,
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  isDecryptedEmailUsable: (v: string | null) => !!v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));

import {
  CLE_NOTIFIER_PUBLICATION,
  CLE_NOTIFIER_PUBLICATION_DEPUIS,
  ecrireReglagePublication,
  notifierPublicationAvis,
} from "../publication";

const DEPUIS = "2026-12-10T08:00:00.000Z";
const NOW = new Date("2026-12-12T10:00:00Z");
const allume = () =>
  m.settings.mockResolvedValue([
    { key: CLE_NOTIFIER_PUBLICATION, value: true },
    { key: CLE_NOTIFIER_PUBLICATION_DEPUIS, value: DEPUIS },
  ]);
const avis = { avisId: "a1", publicCible: "client" as const, premierePublicationAvant: null };

beforeEach(() => {
  vi.clearAllMocks();
  m.settings.mockResolvedValue([]);
  m.client.mockResolvedValue({
    contactEmailEnc: "auteur@example.invalid",
    authorFirstName: "Léa",
    slug: "avis-de-lea",
  });
  m.collab.mockResolvedValue({ contactEmailEnc: "collab@example.invalid", auteurPrenom: "Max" });
  m.enqueue.mockResolvedValue({ enqueued: true });
});

describe("avis-publie — éteint par défaut", () => {
  it("clé absente → rien en file, aucune lecture de l'auteur", async () => {
    expect(await notifierPublicationAvis(avis, NOW)).toBe("eteint");
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.client).not.toHaveBeenCalled();
  });
  it("valeur non booléenne, date absente ou lecture en erreur → éteint", async () => {
    m.settings.mockResolvedValue([
      { key: CLE_NOTIFIER_PUBLICATION, value: "true" },
      { key: CLE_NOTIFIER_PUBLICATION_DEPUIS, value: DEPUIS },
    ]);
    expect(await notifierPublicationAvis(avis, NOW)).toBe("eteint");
    m.settings.mockResolvedValue([{ key: CLE_NOTIFIER_PUBLICATION, value: true }]);
    expect(await notifierPublicationAvis(avis, NOW)).toBe("eteint");
    m.settings.mockRejectedValue(new Error("x"));
    expect(await notifierPublicationAvis(avis, NOW)).toBe("eteint");
    expect(m.enqueue).not.toHaveBeenCalled();
  });
});

describe("avis-publie — allumé", () => {
  it("première publication d'un avis client → un e-mail, jobId stable, lien vers SON avis", async () => {
    allume();
    expect(await notifierPublicationAvis(avis, NOW)).toBe("envoye");
    const [gabarit, to, , payload, opts] = m.enqueue.mock.calls[0]!;
    expect(gabarit).toBe("avis-publie");
    expect(to).toBe("auteur@example.invalid");
    expect(payload).toMatchObject({ prenom: "Léa", publicCible: "client" });
    expect(payload.url).toMatch(/\/fr\/avis\/avis-de-lea$/);
    expect(opts.jobId).toBe("avis-publie-a1");
  });
  it("slug absent : repli sur la liste", async () => {
    allume();
    m.client.mockResolvedValue({ contactEmailEnc: "auteur@example.invalid" });
    await notifierPublicationAvis(avis, NOW);
    expect(m.enqueue.mock.calls[0]![3].url).toMatch(/\/fr\/avis$/);
  });
  it("avis collaborateur : jamais de lien vers le hub des avis clients", async () => {
    allume();
    await notifierPublicationAvis({ ...avis, publicCible: "collaborateur" }, NOW);
    expect(m.enqueue.mock.calls[0]![3].url).toBeUndefined();
  });
  it("JAMAIS pour un avis déjà publié avant (même republié après masquage)", async () => {
    allume();
    const r = await notifierPublicationAvis(
      { ...avis, premierePublicationAvant: new Date("2026-11-01T00:00:00Z") },
      NOW,
    );
    expect(r).toBe("deja_publie");
    expect(m.enqueue).not.toHaveBeenCalled();
  });
  it("jamais avant la date d'allumage", async () => {
    allume();
    expect(await notifierPublicationAvis(avis, new Date("2026-12-01T00:00:00Z"))).toBe(
      "avant_allumage",
    );
    expect(m.enqueue).not.toHaveBeenCalled();
  });
  it("sans adresse utilisable → rien", async () => {
    allume();
    m.client.mockResolvedValue({ contactEmailEnc: null, authorFirstName: "Léa" });
    expect(await notifierPublicationAvis(avis, NOW)).toBe("sans_adresse");
    expect(m.enqueue).not.toHaveBeenCalled();
  });
  it("la file en panne ne casse jamais la publication", async () => {
    allume();
    m.enqueue.mockRejectedValue(new Error("redis"));
    await expect(notifierPublicationAvis(avis, NOW)).resolves.toBe("echec");
  });
});

describe("avis-publie — l'interrupteur", () => {
  it("l'allumage pose la date ; l'extinction ne la repose pas", async () => {
    m.upsert.mockImplementation((a: unknown) => a);
    await ecrireReglagePublication(true, "u1", NOW);
    const [ops] = m.transaction.mock.calls[0]!;
    expect(ops).toHaveLength(2);
    expect(m.upsert.mock.calls[1]![0].where.key).toBe(CLE_NOTIFIER_PUBLICATION_DEPUIS);
    m.upsert.mockClear();
    m.transaction.mockClear();
    allume();
    await ecrireReglagePublication(false, "u1", NOW);
    expect(m.transaction.mock.calls[0]![0]).toHaveLength(1);
  });
});

describe("avis reçu sans vérification anti-spam", () => {
  it("publication : aucun e-mail à l'adresse saisie", async () => {
    allume();
    m.client.mockResolvedValue({
      contactEmailEnc: "tiers@example.invalid",
      authorFirstName: "Léa",
      source: "form-non-verifie",
    });
    const r = await notifierPublicationAvis(
      { avisId: "a1", publicCible: "client", premierePublicationAvant: null },
      NOW,
    );
    expect(r).toBe("non_verifie");
    expect(m.enqueue).not.toHaveBeenCalled();
  });
});
