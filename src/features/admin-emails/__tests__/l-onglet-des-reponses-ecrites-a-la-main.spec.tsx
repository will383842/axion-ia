/**
 * I3-2 — onglet « Écrits à la main » des e-mails envoyés.
 *
 * La vraie page et ses vraies vues ; la session, la base et le chargeur des réponses
 * sont doublés. Les droits par source du chargeur ont leurs tests
 * (`reponses-manuelles.spec.ts`) : ici on vérifie que la page lui passe le rôle.
 */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ListeReponses } from "@/features/admin-emails/reponses-manuelles";

const d = vi.hoisted(() => ({
  role: "admin",
  lister: vi.fn(),
  charger: vi.fn(),
  resumer: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: () => Promise.resolve({ user: { id: "u-1", role: d.role } }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/features/admin-emails/reponses-manuelles", async (original) => ({
  ...(await original<typeof import("@/features/admin-emails/reponses-manuelles")>()),
  listerReponsesManuelles: (...a: unknown[]) => d.lister(...a),
}));
vi.mock("@/features/admin-emails/query", async (original) => ({
  ...(await original<typeof import("@/features/admin-emails/query")>()),
  chargerEmails: (...a: unknown[]) => d.charger(...a),
  resumerEchecsRenvoyables: (...a: unknown[]) => d.resumer(...a),
}));
vi.mock("@/features/admin-emails/actions", () => ({
  renvoyerEchecsEnLotFormulaire: vi.fn(),
  renvoyerEmailActionFormulaire: vi.fn(),
}));
vi.mock("@/server/email/rebond-dur", () => ({
  adressesEnRebondDur: () => Promise.resolve(new Set()),
}));
vi.mock("@/server/email/webhook-battement", () => ({
  lireDernierAppelRecu: () => Promise.resolve(null),
  lireDernierAppelWebhook: () => Promise.resolve(null),
}));
vi.mock("@/server/email/sonde-livraison-etat", () => ({
  lireDerniereSonde: () => Promise.resolve(null),
}));

import Page from "../../../app/[locale]/(admin)/[adminPrefix]/emails-envoyes/page";

const liste = (modif: Partial<ListeReponses> = {}): ListeReponses => ({
  lignes: [
    {
      source: "candidature",
      id: "rep-c",
      parentId: "cand-1",
      sujet: "Votre candidature",
      destinataire: "bob@example.invalid",
      statut: "envoye",
      date: new Date("2026-12-20T10:00:00Z"),
      auteur: "Le fondateur",
    },
    {
      source: "demande",
      id: "rep-d",
      parentId: "dem-1",
      sujet: "Votre demande",
      destinataire: "alice@example.invalid",
      statut: "echec",
      date: new Date("2026-12-19T10:00:00Z"),
      auteur: "Le fondateur",
    },
  ],
  page: 1,
  pageBornee: false,
  total: 3,
  rechercheNonApplicable: false,
  ...modif,
});

const journal = {
  lignes: [],
  total: 0,
  page: 1,
  totalPages: 1,
  gabarits: [],
  session: null,
  client: null,
  parStatut: {
    envoyes: 0,
    echecs: 0,
    enAttente: 0,
    annules: 0,
    rebonds: 0,
    rebondsDurs: 0,
  },
};

async function rendre(sp: Record<string, string> = {}): Promise<string> {
  const el = (await Page({
    params: Promise.resolve({ adminPrefix: "p" }),
    searchParams: Promise.resolve(sp),
  })) as ReactElement;
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  vi.clearAllMocks();
  d.role = "admin";
  d.lister.mockResolvedValue(liste());
  d.charger.mockResolvedValue(journal);
  d.resumer.mockResolvedValue({ total: 0, sansJob: 0 });
});

describe("onglet « Écrits à la main »", () => {
  it("affiche les réponses du chargeur sans charger le journal", async () => {
    const h = await rendre({ origine: "manuelles" });
    expect(h).toContain("Votre candidature");
    expect(h).toContain("alice@example.invalid");
    expect(d.charger).not.toHaveBeenCalled();
    expect(d.resumer).not.toHaveBeenCalled();
  });

  it("chaque ligne mène à la fiche, pas à une page à part", async () => {
    const h = await rendre({ origine: "manuelles" });
    expect(h).toContain('href="/fr/p/contacts/candidatures/cand-1"');
    expect(h).toContain('href="/fr/p/contacts/messages/dem-1"');
    expect(h).not.toContain("emails-envoyes/reponses/");
  });

  it("porte son nombre sur les deux onglets", async () => {
    expect(await rendre({ origine: "manuelles" })).toContain("Écrits à la main (3)");
    expect(await rendre()).toContain("Écrits à la main (3)");
  });

  it("n'a ni tuiles de compteurs ni renvoi des échecs", async () => {
    const h = await rendre({ origine: "manuelles" });
    expect(h).not.toContain("Gabarits utilisés");
    expect(h).not.toContain("Renvoyer les envois en échec");
  });

  it("dit quand la recherche partielle n'a pas été appliquée", async () => {
    d.lister.mockResolvedValue(liste({ rechercheNonApplicable: true }));
    const h = await rendre({ origine: "manuelles", destinataire: "bob" });
    expect(h).toContain("elle n&#x27;a pas été appliquée");
  });

  it("transmet la période, le statut connu et le rôle de la session", async () => {
    d.role = "reader";
    await rendre({ origine: "manuelles", statut: "echec", fenetre: "7" });
    const [filtres, role] = d.lister.mock.calls[0]!;
    expect(role).toBe("reader");
    expect(filtres.statut).toBe("echec");
    const jours = (Date.now() - filtres.depuis.getTime()) / 86_400_000;
    expect(Math.round(jours)).toBe(7);
  });

  it("ignore une valeur de statut du journal", async () => {
    await rendre({ origine: "manuelles", statut: "failed" });
    expect(d.lister.mock.calls[0]![0].statut).toBeUndefined();
  });
});

describe("onglet par défaut", () => {
  it("reste le journal, avec son rôle passé au comptage", async () => {
    d.role = "secretaire";
    const h = await rendre();
    expect(d.charger).toHaveBeenCalled();
    expect(h).toContain("Gabarits utilisés");
    expect(d.lister.mock.calls[0]![1]).toBe("secretaire");
  });

  it("reste affiché quand le comptage échoue, onglet sans nombre", async () => {
    d.lister.mockRejectedValue(new Error("base"));
    const h = await rendre();
    expect(h).toContain("Écrits à la main</a>");
    expect(h).toContain("Gabarits utilisés");
  });
});
