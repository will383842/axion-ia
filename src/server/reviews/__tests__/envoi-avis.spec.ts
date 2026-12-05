import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ enqueue: vi.fn(), setting: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { siteSetting: { findUnique: m.setting } } }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));

import {
  brancherEnvoiAvis,
  debrancherEnvoiAvis,
  ENVOI_AVIS_REEL,
  envoiAvis,
  PORT_INERTE,
} from "../envoi-avis";

afterEach(() => {
  debrancherEnvoiAvis();
  vi.clearAllMocks();
});

const refus = {
  avisId: "a",
  publicCible: "client" as const,
  destinataire: "a@b.fr",
  prenom: "Ana",
  motif: "hors_sujet",
  motifLibelle: "x",
  lienRedepot: "https://x/fr/avis/deposer",
  jobId: "avis-refuse-a-hors_sujet",
};

describe("interface d'envoi du refus d'avis, branchée sur le service réel (L8)", () => {
  it("par défaut (interrupteur éteint, absent ou illisible) : inerte, n'enfile rien", async () => {
    m.enqueue.mockResolvedValue({ enqueued: true });
    m.setting.mockResolvedValue(null);
    expect(await envoiAvis().refusAvis(refus)).toBe("non_branche");
    m.setting.mockResolvedValue({ value: false });
    expect(await envoiAvis().refusAvis(refus)).toBe("non_branche");
    m.setting.mockResolvedValue({ value: "true" });
    expect(await envoiAvis().refusAvis(refus)).toBe("non_branche");
    m.setting.mockRejectedValue(new Error("db"));
    expect(await envoiAvis().refusAvis(refus)).toBe("non_branche");
    expect(await PORT_INERTE.refusAvis(refus)).toBe("non_branche");
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("interrupteur `avis.refus.notifier` allumé : enfile `avis-refuse`", async () => {
    m.enqueue.mockResolvedValue({ enqueued: true });
    m.setting.mockResolvedValue({ value: true });
    expect(await envoiAvis().refusAvis(refus)).toBe("mis_en_file");
    expect(m.setting.mock.calls[0]![0].where.key).toBe("avis.refus.notifier");
    expect(m.enqueue).toHaveBeenCalledTimes(1);
  });

  it("service réel : enfile `avis-refuse` avec le code du motif et le jobId", async () => {
    m.enqueue.mockResolvedValue({ enqueued: true });
    expect(await ENVOI_AVIS_REEL.refusAvis(refus)).toBe("mis_en_file");
    const [gabarit, to, , payload, opts] = m.enqueue.mock.calls[0]!;
    expect(gabarit).toBe("avis-refuse");
    expect(to).toBe("a@b.fr");
    expect(payload).toMatchObject({ motif: "hors_sujet", lien: "https://x/fr/avis/deposer" });
    expect(opts).toMatchObject({ jobId: "avis-refuse-a-hors_sujet" });
  });

  it("file absente / en échec : non_branche, aucune preuve à poser", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false });
    expect(await ENVOI_AVIS_REEL.refusAvis(refus)).toBe("non_branche");
  });

  it("opposition ou corbeille : retenu", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false, retenu: true });
    expect(await ENVOI_AVIS_REEL.refusAvis(refus)).toBe("retenu");
  });

  it("brancher remplace, débrancher rétablit le port par défaut", () => {
    const port = { refusAvis: async () => "retenu" as const };
    brancherEnvoiAvis(port);
    expect(envoiAvis()).toBe(port);
    debrancherEnvoiAvis();
    expect(envoiAvis()).not.toBe(port);
  });
});
