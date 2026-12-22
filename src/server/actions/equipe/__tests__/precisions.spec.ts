/**
 * @vitest-environment node
 */
// B6b : « Demander des précisions » depuis « À valider ». Un seul e-mail par jour (#3 photo + #4 précisions).
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  v2: vi.fn(),
  revalidatePath: vi.fn(),
  tm: { findUnique: vi.fn(), updateMany: vi.fn() },
  ev: { create: vi.fn() },
  ap: { findUnique: vi.fn() },
  log: { findFirst: vi.fn() },
  precisions: vi.fn(),
  photo: vi.fn(),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (typeof v === "string" ? v.replace(/^enc:/, "") : v),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({ maPageV2Active: m.v2 }));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  envoyerEmailPrecisionsPage: m.precisions,
  envoyerPhotoARefaire: m.photo,
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    apporteurReseau: m.ap,
    emailLog: m.log,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import { demanderPrecisionsAction } from "../precisions";

const ID = "11111111-1111-4111-8111-111111111111";
const APPORTEUR = "22222222-2222-4222-8222-222222222222";
const VERSION = "2026-12-07T10:00:00.000Z";
const ECRAN = "/fr/pilotage/collaborateurs/a-valider";

const fiche = (over: Record<string, unknown> = {}) => ({
  id: ID,
  slug: "claire-69",
  status: "a_valider",
  firstName: "Claire",
  photoKind: "reelle",
  photoUrl256: "/api/equipe/photo/x/256",
  apporteurReseauId: APPORTEUR,
  erasureRequestedAt: null,
  updatedAt: new Date(VERSION),
  ...over,
});

function form(champs: Record<string, string | string[]>): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("version", VERSION);
  fd.set("adminPrefix", "pilotage");
  fd.set("photo", "garder");
  for (const [k, v] of Object.entries(champs)) {
    fd.delete(k);
    for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  }
  return fd;
}
async function cible(champs: Record<string, string | string[]> = { motifs: ["presentation"] }) {
  try {
    await demanderPrecisionsAction(form(champs));
  } catch (e) {
    return String((e as Error).message).replace(/^REDIRECT:/, "");
  }
  return "";
}

beforeEach(() => {
  vi.resetAllMocks();
  m.redirect.mockImplementation((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  });
  m.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  m.v2.mockResolvedValue(true);
  m.tm.findUnique.mockResolvedValue(fiche());
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.ev.create.mockResolvedValue({});
  m.ap.findUnique.mockResolvedValue({ email: "enc:claire@exemple.test" });
  m.log.findFirst.mockResolvedValue(null);
  m.precisions.mockResolvedValue("envoye");
  m.photo.mockResolvedValue("envoye");
});

describe("demanderPrecisionsAction", () => {
  it("(a) non-admin → refus, aucune lecture, aucun e-mail", async () => {
    for (const session of [null, { user: { id: "u", role: "editor" } }]) {
      m.auth.mockResolvedValue(session);
      await cible();
    }
    expect(m.tm.findUnique).not.toHaveBeenCalled();
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.precisions).not.toHaveBeenCalled();
  });

  it("le retour nomme la fiche concernée (le message ne s'affiche que sur sa carte)", async () => {
    expect(await cible({ motifs: [] })).toContain(`&fiche=${ID}`);
  });

  it("(b) motif inconnu, ou aucun motif → refus, rien n'est écrit", async () => {
    expect(await cible({ motifs: ["presentation", "invente"] })).toBe(
      `${ECRAN}?precisions=erreur&fiche=${ID}`,
    );
    expect(await cible({ motifs: [] })).toBe(`${ECRAN}?precisions=erreur&fiche=${ID}`);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.precisions).not.toHaveBeenCalled();
  });

  it("(b bis) fiche non « à valider », version périmée, ou sans apporteur → refus", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "en_apercu" }));
    await cible();
    m.tm.findUnique.mockResolvedValue(fiche({ updatedAt: new Date("2026-12-07T11:00:00.000Z") }));
    await cible();
    m.tm.findUnique.mockResolvedValue(fiche({ apporteurReseauId: null }));
    await cible();
    m.v2.mockResolvedValue(false);
    m.tm.findUnique.mockResolvedValue(fiche());
    await cible();
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.precisions).not.toHaveBeenCalled();
  });

  it("(b ter) une note de plus de 1 000 caractères est refusée", async () => {
    expect(await cible({ motifs: ["autre"], note: "x".repeat(1001) })).toBe(
      `${ECRAN}?precisions=erreur&fiche=${ID}`,
    );
    expect(m.precisions).not.toHaveBeenCalled();
  });

  it("(c) précisions + photo à refaire → UN seul e-mail (#4 avec photoMotif), aucun #3", async () => {
    const r = await cible({ motifs: ["presentation", "lieu"], note: "Merci !", photo: "nette" });
    expect(r).toBe(`${ECRAN}?precisions=ok&fiche=${ID}`);
    expect(m.photo).not.toHaveBeenCalled();
    expect(m.precisions).toHaveBeenCalledTimes(1);
    const e = m.precisions.mock.calls[0]![0];
    expect(e).toMatchObject({
      apporteurId: APPORTEUR,
      destinataire: "claire@exemple.test",
      prenom: "Claire",
      texteLibre: "Merci !",
    });
    expect(e.motifs).toHaveLength(2);
    expect(e.photoMotif).toEqual(expect.stringContaining("nette"));
    expect(e.jobId).toMatch(
      new RegExp(`^apporteur-page-precisions-${APPORTEUR}-\\d{8}-${new Date(VERSION).getTime()}$`),
    );
    expect(e.delaiMs).toBeUndefined();
    // la photo est marquée à refaire (transaction partagée avec le bouton existant), sans e-mail #3
    expect(m.tm.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ photoEtat: "a_refaire" }) }),
    );
  });

  it("(d) #3 déjà parti aujourd'hui → #4 retardé (délai > 0), l'écran le dit", async () => {
    m.log.findFirst.mockResolvedValue({ id: "log-1" });
    const r = await cible({ motifs: ["secteurs"] });
    expect(r).toBe(`${ECRAN}?precisions=demain&fiche=${ID}`);
    expect(m.log.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          template: "apporteur-photo-a-refaire",
          entityId: APPORTEUR,
        }),
      }),
    );
    expect(m.precisions.mock.calls[0]![0].delaiMs).toBeGreaterThan(0);
    expect(m.precisions.mock.calls[0]![0].delaiMs).toBeLessThanOrEqual(33 * 3600 * 1000);
  });

  it("(e) la fiche passe en `en_apercu`, un événement `precisions_demandees` est écrit", async () => {
    await cible({ motifs: ["parcours_dates"], note: "Un mot." });
    expect(m.tm.updateMany).toHaveBeenCalledWith({
      where: { id: ID, status: "a_valider", erasureRequestedAt: null },
      data: { status: "en_apercu" },
    });
    expect(m.ev.create).toHaveBeenCalledWith({
      data: {
        memberId: ID,
        action: "precisions_demandees",
        actor: "admin-1",
        details: { motifs: ["parcours_dates"], note: "Un mot.", photo: "garder" },
      },
    });
  });
});
