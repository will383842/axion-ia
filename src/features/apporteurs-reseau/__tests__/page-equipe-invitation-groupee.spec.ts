// @vitest-environment node
// CON-2c : envoi groupé des invitations — étalement de 6 minutes, écartés comptés par motif, plafond de 50.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({
  eligible: vi.fn(),
  envoyer: vi.fn(),
  noter: vi.fn(),
}));
vi.mock("../page-equipe-invitation", () => ({
  eligibiliteInvitationPage: m.eligible,
  envoyerInvitationPage: m.envoyer,
  noterInvitationRang0: m.noter,
}));

import {
  inviterSelection,
  messageSelection,
  type BilanSelection,
} from "../page-equipe-invitation-groupee";

const ADMIN = { userId: "u" };
const T0 = new Date("2026-12-08T09:00:00Z"); // 10h00 à Paris
const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

beforeEach(() => {
  vi.resetAllMocks();
  m.eligible.mockResolvedValue({ ok: true });
  m.envoyer.mockImplementation(async (e: { apporteurId: string }) => ({
    resultat: "envoye",
    jobId: `j-${e.apporteurId}`,
  }));
  m.noter.mockResolvedValue(undefined);
});

describe("inviterSelection", () => {
  it("12 éligibles : délais de 0 à 66 minutes, source « groupe »", async () => {
    const r = await inviterSelection(ids(12), ADMIN, T0);
    const delais = m.envoyer.mock.calls.map((c) => c[0].delaiMs / 60000);
    expect(delais).toEqual([0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66]);
    expect(m.noter).toHaveBeenCalledTimes(12);
    expect(m.noter.mock.calls[0]![0]).toMatchObject({
      source: "groupe",
      parId: "u",
      variante: "invitation",
    });
    expect(r).toMatchObject({ ok: true });
    if (r.ok) {
      expect(r.bilan.programmees).toBe(12);
      expect(r.bilan.derniereAt).toEqual(new Date(T0.getTime() + 66 * 60000));
      expect(messageSelection(r.bilan)).toBe(
        "12 invitations programmées. La dernière partira vers 11h06.",
      );
    }
  });
  it("écartés comptés par motif, sans décaler les suivants", async () => {
    const motifs: Record<string, string> = {
      "id-0": "refus",
      "id-1": "preavis",
      "id-2": "page_demandee",
    };
    m.eligible.mockImplementation(async (id: string) =>
      motifs[id] ? { ok: false, motif: motifs[id] } : { ok: true },
    );
    m.envoyer.mockImplementation(async (e: { apporteurId: string }) =>
      e.apporteurId === "id-4"
        ? { resultat: "retenu", jobId: "j" }
        : { resultat: "envoye", jobId: `j-${e.apporteurId}` },
    );
    const r = await inviterSelection(ids(7), ADMIN, T0);
    expect(r.ok && r.bilan.programmees).toBe(3);
    // id-3 rang 0, id-4 (retenu) rang 1 sans le consommer, id-5 rang 1, id-6 rang 2.
    expect(m.envoyer.mock.calls.map((c) => c[0].delaiMs / 60000)).toEqual([0, 6, 6, 12]);
    if (r.ok) {
      expect(r.bilan.ecartes).toEqual({
        refus: 1,
        resiliation: 1,
        page_demandee: 1,
        opposition: 1,
        autre: 0,
      });
      expect(messageSelection(r.bilan)).toBe(
        "3 invitations programmées. La dernière partira vers 10h12. 4 personnes écartées : ne souhaite pas de page (a), résiliation notifiée (b), page déjà demandée (c), opposition aux e-mails (d).",
      );
    }
  });
  it("51 cochés : refus « 50 au plus », rien n'est lu ni envoyé", async () => {
    expect(await inviterSelection(ids(51), ADMIN, T0)).toEqual({
      ok: false,
      erreur: "50 au plus.",
    });
    expect(m.eligible).not.toHaveBeenCalled();
    expect(m.envoyer).not.toHaveBeenCalled();
  });
  it("50 cochés : accepté ; doublons ignorés ; aucune case : refus", async () => {
    expect((await inviterSelection(ids(50), ADMIN, T0)).ok).toBe(true);
    m.envoyer.mockClear();
    await inviterSelection(["a", "a"], ADMIN, T0);
    expect(m.envoyer).toHaveBeenCalledTimes(1);
    expect((await inviterSelection([], ADMIN, T0)).ok).toBe(false);
  });
  it("jamais plus de 10 envois par heure", async () => {
    await inviterSelection(ids(50), ADMIN, T0);
    const d = m.envoyer.mock.calls.map((c) => c[0].delaiMs as number);
    for (let i = 10; i < d.length; i++) expect(d[i]! - d[i - 10]!).toBeGreaterThanOrEqual(3600000);
  });
});

describe("messageSelection", () => {
  it("une seule invitation : singulier, sans écartés", () => {
    const b: BilanSelection = {
      programmees: 1,
      derniereAt: T0,
      ecartes: { refus: 0, resiliation: 0, page_demandee: 0, opposition: 0, autre: 0 },
    };
    expect(messageSelection(b)).toBe("1 invitation programmée. La dernière partira vers 10h00.");
  });
});
