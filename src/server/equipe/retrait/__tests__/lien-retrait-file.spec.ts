/**
 * @vitest-environment node
 * [A5b] Le lien de retrait part par la file ; le jeton nouveau n'est posé que par le worker.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: { findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  enqueue: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: m.tm, teamMemberEvent: { create: vi.fn() } },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: vi.fn() }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/lib/equipe/revalider", () => ({ revaliderFicheEquipe: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (s: string) => s.replace("enc:", "") }));
vi.mock("../../photo-collaborateur", () => ({ retirerPhotoCollaborateur: vi.fn() }));

import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { hacherJetonEquipe } from "@/lib/equipe/jeton-pur";
import { renderEmailTemplate } from "@/lib/email/templates";

import { remettreLienRetrait } from "../retrait";

const ID = "11111111-1111-4111-8111-111111111111";
const FICHE = { id: ID, firstName: "Manon", contactEmailEnc: "enc:manon@example.org" };

beforeEach(() => {
  vi.clearAllMocks();
  m.tm.findUnique.mockResolvedValue(FICHE);
  m.tm.findFirst.mockResolvedValue({ id: ID });
  m.enqueue.mockResolvedValue({ enqueued: true });
});

describe("lien de retrait par la file", () => {
  it("(a) l'application n'écrit jamais withdrawTokenHash ; le hash part dans la charge", async () => {
    expect(await remettreLienRetrait(ID)).toEqual({ ok: true });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.tm.update).not.toHaveBeenCalled();
    const [nom, to, , charge, options] = m.enqueue.mock.calls[0]!;
    expect(nom).toBe("equipe-page-en-ligne");
    expect(to).toBe("manon@example.org");
    const jeton = /retrait\/([A-Za-z0-9_-]{43})/.exec(charge.lien)![1]!;
    expect(charge.jetonHash).toBe(hacherJetonEquipe(jeton));
    expect(charge.memberId).toBe(ID);
    expect(options).toMatchObject({ entityType: "TeamMember", entityId: ID });
    expect(options.jobId).toMatch(new RegExp(`^equipe-page-en-ligne-${ID}-\\d+$`));
    expect(options.jobId).not.toContain(":");
  });

  it("(b) fiche non publiée : introuvable, rien enfilé", async () => {
    m.tm.findFirst.mockResolvedValue(null);
    expect(await remettreLienRetrait(ID)).toEqual({ ok: false, raison: "introuvable" });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("sans adresse : rien n'est enfilé", async () => {
    m.tm.findUnique.mockResolvedValue({ ...FICHE, contactEmailEnc: null });
    expect(await remettreLienRetrait(ID)).toEqual({ ok: false, raison: "sans_email" });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("(c) échec d'enfilage : « envoi », et aucun hash n'est touché (l'ancien lien marche encore)", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false });
    expect(await remettreLienRetrait(ID)).toEqual({ ok: false, raison: "envoi" });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.tm.update).not.toHaveBeenCalled();
  });

  it("garé en validation : succès ; retenu : échec (audit n°14)", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false, garePourValidation: true });
    expect(await remettreLienRetrait(ID)).toEqual({ ok: true });
    m.enqueue.mockResolvedValue({ enqueued: false, retenu: "rebond_dur" });
    expect(await remettreLienRetrait(ID)).toEqual({ ok: false, raison: "envoi" });
  });

  it("deux clics dans la même minute : même jobId, donc un seul e-mail (audit n°27)", async () => {
    await remettreLienRetrait(ID);
    await remettreLienRetrait(ID);
    const [a, b] = m.enqueue.mock.calls.map((c) => (c[4] as { jobId: string }).jobId);
    expect(a).toBe(b);
  });

  it("(d) la copie gardée ne contient pas le jeton", async () => {
    await remettreLienRetrait(ID);
    const charge = m.enqueue.mock.calls[0]![3];
    const jeton = /retrait\/([A-Za-z0-9_-]{43})/.exec(charge.lien)![1]!;
    const rendu = await renderEmailTemplate("equipe-page-en-ligne" as never, "fr", charge);
    expect(rendu.html).toContain(jeton);
    const copie = masquerSecretsEmail({
      subject: rendu.subject,
      html: rendu.html,
      text: rendu.text,
    });
    expect(copie.masques).toBeGreaterThan(0);
    for (const partie of [copie.html, copie.text, copie.subject]) {
      expect(partie).not.toContain(jeton);
    }
  });
});
