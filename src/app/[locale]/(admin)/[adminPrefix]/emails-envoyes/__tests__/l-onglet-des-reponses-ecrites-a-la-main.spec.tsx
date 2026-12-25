// I3-2 — l'onglet « Écrits à la main » de « E-mails envoyés » : droits par rôle, liens vers les
// fiches, onglet par défaut inchangé. La vraie page et le vrai chargeur ; la base est doublée.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";

const h = vi.hoisted(() => ({
  role: "admin",
  subFindMany: vi.fn(),
  subCount: vi.fn(),
  jobFindMany: vi.fn(),
  jobCount: vi.fn(),
  chargerEmails: vi.fn(),
  resumer: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: h.role } }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submissionReply: { findMany: h.subFindMany, count: h.subCount },
    jobApplicationReply: { findMany: h.jobFindMany, count: h.jobCount },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v.replace(/^chiffre:/, "") }));
vi.mock("@/features/admin-emails/query", async (orig) => ({
  ...(await orig<typeof import("@/features/admin-emails/query")>()),
  chargerEmails: h.chargerEmails,
  resumerEchecsRenvoyables: h.resumer,
}));
vi.mock("@/server/email/rebond-dur", () => ({ adressesEnRebondDur: async () => new Set() }));
vi.mock("@/server/email/sonde-livraison-etat", () => ({ lireDerniereSonde: async () => null }));
vi.mock("@/server/email/webhook-battement", () => ({
  lireDernierAppelRecu: async () => null,
  lireDernierAppelWebhook: async () => null,
}));

import Page from "../page";

const ligne = (id: string, quand: string) => ({
  id,
  repliedAt: new Date(quand),
  repliedByName: "Le fondateur",
  toEmail: `chiffre:${id}@example.invalid`,
  subject: `Objet ${id}`,
  deliveryStatus: "sent",
});

async function rendre(search: Record<string, string> = {}): Promise<string> {
  const el = (await Page({
    params: Promise.resolve({ adminPrefix: "p" }),
    searchParams: Promise.resolve(search),
  })) as ReactElement;
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "admin";
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
  h.subFindMany.mockResolvedValue([
    { ...ligne("dem", "2026-12-10T10:00:00Z"), submissionId: "sub-1" },
  ]);
  h.jobFindMany.mockResolvedValue([
    { ...ligne("cand", "2026-12-11T10:00:00Z"), applicationId: "app-1" },
  ]);
  h.subCount.mockResolvedValue(1);
  h.jobCount.mockResolvedValue(2);
  h.resumer.mockResolvedValue({ total: 0, sansJob: 0 });
  h.chargerEmails.mockResolvedValue({
    lignes: [],
    total: 0,
    page: 1,
    pages: 1,
    gabarits: [],
    client: null,
    session: null,
    parStatut: {
      envoyes: 0,
      echecs: 0,
      enAttente: 0,
      annules: 0,
      rebonds: 0,
      rebondsDurs: 0,
    },
  });
});

describe("onglet « Écrits à la main »", () => {
  it("liste les réponses et mène à la fiche, sans charger le journal automatique", async () => {
    const html = await rendre({ origine: "manuelles" });
    expect(html).toContain('href="/fr/p/submissions/sub-1"');
    expect(html).toContain('href="/fr/p/contacts/candidatures/app-1"');
    expect(html).toContain("dem@example.invalid");
    expect(html).toContain("Écrits à la main (3)");
    expect(html).not.toContain("Gabarits utilisés");
    expect(h.chargerEmails).not.toHaveBeenCalled();
    expect(h.resumer).not.toHaveBeenCalled();
  });

  it.each(["admin", "super_admin", "responsable_qualite", "secretaire"])(
    "%s voit les demandes et les candidatures",
    async (role) => {
      h.role = role;
      const html = await rendre({ origine: "manuelles" });
      expect(html).toContain("sub-1");
      expect(html).toContain("app-1");
    },
  );

  it.each(["reader", "editor"])("%s ne lit aucune réponse à un candidat", async (role) => {
    h.role = role;
    const html = await rendre({ origine: "manuelles" });
    expect(html).toContain("sub-1");
    expect(html).not.toContain("app-1");
    expect(html).not.toContain("cand@example.invalid");
    expect(h.jobFindMany).not.toHaveBeenCalled();
    expect(h.jobCount).not.toHaveBeenCalled();
  });

  it("un rôle inconnu ne déclenche aucune lecture", async () => {
    h.role = "inconnu";
    const html = await rendre({ origine: "manuelles" });
    expect(html).toContain("Aucune réponse sur cette sélection");
    expect(h.subFindMany).not.toHaveBeenCalled();
    expect(h.jobFindMany).not.toHaveBeenCalled();
  });

  it("une recherche partielle est signalée comme non appliquée", async () => {
    const html = await rendre({ origine: "manuelles", destinataire: "dem" });
    expect(html).toContain("elle n&#x27;a pas été appliquée");
  });

  it("le statut « echec » filtre ; une valeur du journal est ignorée", async () => {
    await rendre({ origine: "manuelles", statut: "echec" });
    expect(h.subFindMany.mock.calls[0]![0].where.deliveryStatus).toEqual({ in: ["failed"] });
    h.subFindMany.mockClear();
    await rendre({ origine: "manuelles", statut: "failed" });
    expect(h.subFindMany.mock.calls[0]![0].where.deliveryStatus).toBeUndefined();
  });

  it("l'onglet par défaut reste le journal, avec le nombre de l'autre", async () => {
    const html = await rendre();
    expect(h.chargerEmails).toHaveBeenCalledTimes(1);
    expect(html).toContain("Gabarits utilisés");
    expect(html).toContain("Journal automatique");
    expect(html).toContain("Écrits à la main (3)");
    expect(html).not.toContain("sub-1");
  });

  it("compte illisible : le journal s'affiche, l'onglet sans nombre", async () => {
    h.subCount.mockRejectedValue(new Error("base"));
    const html = await rendre();
    expect(html).toContain("Gabarits utilisés");
    expect(html).toContain(">Écrits à la main</a>");
  });
});

describe("période « Tout » (fenetre=0)", () => {
  it("la liste et son compte ne sont bornés par aucune date", async () => {
    await rendre({ origine: "manuelles", fenetre: "0" });
    expect(h.subFindMany.mock.calls[0]![0].where.repliedAt).toBeUndefined();
    expect(h.jobCount.mock.calls[0]![0].where.repliedAt).toBeUndefined();
  });

  it("le nombre affiché sur l'onglet voisin du journal non plus", async () => {
    await rendre({ fenetre: "0" });
    expect(h.subCount.mock.calls[0]![0].where.repliedAt).toBeUndefined();
    expect(h.jobCount.mock.calls[0]![0].where.repliedAt).toBeUndefined();
  });
});

describe("fiches supprimées ou effacées", () => {
  it("les réponses d'une demande à la corbeille ou effacée ne sortent ni de la liste ni du compte", async () => {
    await rendre({ origine: "manuelles" });
    const attendu = { deletedAt: null, contactName: { not: "[erased-rgpd-art17]" } };
    expect(h.subFindMany.mock.calls[0]![0].where.submission).toEqual(attendu);
    expect(h.subCount.mock.calls[0]![0].where.submission).toEqual(attendu);
  });
});
