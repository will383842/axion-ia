/**
 * @vitest-environment node
 */
// « Ma page » · demandes de contact : interrupteur éteint = rien ; export sans note interne ;
// effacement = mise à l'écart (jamais de suppression), adresse lue dans le dossier.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  allume: vi.fn(),
  dossier: vi.fn(),
  emprunt: vi.fn(),
  ecarter: vi.fn(),
  demandes: { findMany: vi.fn() },
  subs: { findMany: vi.fn() },
  apporteur: { findUnique: vi.fn(), delete: vi.fn(), update: vi.fn() },
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "1.2.3.4" }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: m.demandes,
    submission: m.subs,
    apporteurReseau: m.apporteur,
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accesDemandesContact: "equipe.acces_demandes_contact" },
  interrupteurEquipeActif: m.allume,
}));
vi.mock("@/server/rgpd/ecarter-au-lieu-d-effacer", () => ({
  ecarterPourDemandeEffacement: m.ecarter,
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: m.emprunt,
}));

import { demanderEffacementDemandesContactAction } from "../actions";
import { GET } from "../export/route";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireAccesDemandesContact } from "@/server/equipe/demandes/acces-collaborateur";

const ID = "33333333-3333-4333-8333-333333333333";

function form(confirme = true): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("jeton", "jeton");
  if (confirme) fd.set("confirme", "oui");
  return fd;
}
async function cible(confirme = true): Promise<string> {
  try {
    await demanderEffacementDemandesContactAction(form(confirme));
  } catch (e) {
    return String((e as Error).message).replace(/^REDIRECT:/, "");
  }
  return "";
}

beforeEach(() => {
  vi.clearAllMocks();
  m.allume.mockResolvedValue(true);
  m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: false });
  m.emprunt.mockResolvedValue(null);
  m.ecarter.mockResolvedValue({ etapesEnEchec: [] });
  m.apporteur.findUnique.mockResolvedValue({ email: "marie@example.org" });
  m.demandes.findMany.mockResolvedValue([
    {
      submissionId: "s1",
      creeAt: new Date("2026-12-01T10:00:00Z"),
      informe: "avec_coordonnees",
      rappelSouhaite: true,
      rappelPersonneAt: new Date("2026-12-01T11:00:00Z"),
      rappelPersonneIssue: "joint",
      secondEssaiAt: null,
      secondEssaiIssue: null,
    },
    {
      submissionId: "s2",
      creeAt: new Date("2026-12-02T10:00:00Z"),
      informe: "sans_coordonnees_deja_suivie",
      rappelSouhaite: true,
      rappelPersonneAt: null,
      rappelPersonneIssue: null,
      secondEssaiAt: null,
      secondEssaiIssue: null,
    },
  ]);
  m.subs.findMany.mockResolvedValue([
    {
      id: "s1",
      companyName: "Boulangerie Martin",
      contactName: "Paul Martin",
      contactPhone: "0600000000",
      contactEmail: "paul@example.org",
      details: { ville: "Lyon", message: "Bonjour" },
    },
  ]);
});

describe("export (art. 15)", () => {
  it("rend les coordonnées seulement des demandes « avec coordonnées », jamais de note interne", async () => {
    const r = await lireAccesDemandesContact(ID);
    expect(r.demandes).toHaveLength(2);
    expect(r.demandes[0]).toMatchObject({
      entreprise: "Boulangerie Martin",
      rappelPersonneIssue: "joint",
    });
    expect(r.demandes[1]).toMatchObject({ avecCoordonnees: false, email: null, entreprise: null });
    const json = JSON.stringify(r);
    for (const interdit of ["verification", "derogation", "siret", "siren", "empreinte"])
      expect(json.toLowerCase()).not.toContain(interdit);
    const select = m.demandes.findMany.mock.calls[0]![0].select as Record<string, boolean>;
    expect(Object.keys(select).some((k) => /verification|derogation|siret|siren/i.test(k))).toBe(
      false,
    );
  });
  it("cloisonnement : lit SEULEMENT les demandes transmises de cet apporteur, et seulement ses submissions « avec coordonnées »", async () => {
    await lireAccesDemandesContact(ID);
    expect(m.demandes.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { apporteurId: ID, transmiseAt: { not: null } } }),
    );
    expect(m.subs.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ["s1"] } } }),
    );
  });
  it("aucune demande avec coordonnées : submission.findMany n'est pas appelé", async () => {
    m.demandes.findMany.mockResolvedValue([
      {
        submissionId: "s2",
        creeAt: new Date("2026-12-02T10:00:00Z"),
        informe: "sans_coordonnees_deja_suivie",
        rappelSouhaite: false,
        rappelPersonneAt: null,
        rappelPersonneIssue: null,
        secondEssaiAt: null,
        secondEssaiIssue: null,
      },
    ]);
    const r = await lireAccesDemandesContact(ID);
    expect(m.subs.findMany).not.toHaveBeenCalled();
    expect(r.demandes[0]).toMatchObject({ avecCoordonnees: false, entreprise: null });
  });
  it("l'affichage est plafonné, l'export non (art. 15 : rien ne manque)", async () => {
    await lireAccesDemandesContact(ID);
    expect(m.demandes.findMany.mock.calls[0]![0].take).toBe(200);
    m.demandes.findMany.mockClear();
    await lireAccesDemandesContact(ID, new Date(), null);
    expect(m.demandes.findMany.mock.calls[0]![0]).not.toHaveProperty("take");
  });
  it("route : l'export n'est pas plafonné", async () => {
    await GET(new Request("http://x"), { params: Promise.resolve({ id: ID, jeton: "jeton" }) });
    expect(m.demandes.findMany.mock.calls[0]![0]).not.toHaveProperty("take");
  });
  it("route : dossier restreint = 404", async () => {
    m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: true });
    const r = await GET(new Request("http://x"), {
      params: Promise.resolve({ id: ID, jeton: "jeton" }),
    });
    expect(r.status).toBe(404);
  });
  it("route : interrupteur éteint = 404 sans lire le dossier", async () => {
    m.allume.mockResolvedValue(false);
    const r = await GET(new Request("http://x"), {
      params: Promise.resolve({ id: ID, jeton: "jeton" }),
    });
    expect(r.status).toBe(404);
    expect(m.dossier).not.toHaveBeenCalled();
  });
  it("route : lien faux = 404 ; lien bon = JSON en téléchargement", async () => {
    m.dossier.mockResolvedValueOnce(null);
    const p = { params: Promise.resolve({ id: ID, jeton: "jeton" }) };
    expect((await GET(new Request("http://x"), p)).status).toBe(404);
    const ok = await GET(new Request("http://x"), p);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-disposition")).toContain("attachment");
    expect((await ok.json()).demandes).toHaveLength(2);
  });
  it("route : panne de lecture = 500, avec une phrase claire et aucun détail", async () => {
    m.demandes.findMany.mockRejectedValue(new Error("détail technique secret"));
    const r = await GET(new Request("http://x"), {
      params: Promise.resolve({ id: ID, jeton: "jeton" }),
    });
    expect(r.status).toBe(500);
    expect(await r.text()).toBe(
      "L'export n'a pas pu être préparé. Réessayez dans quelques minutes.",
    );
  });
});

describe("demande d'effacement = mise à l'écart", () => {
  it("interrupteur éteint : rien n'est écrit", async () => {
    m.allume.mockResolvedValue(false);
    expect(await cible()).toBe(`/apporteur/dossier/${ID}/jeton/ma-page`);
    expect(m.ecarter).not.toHaveBeenCalled();
  });
  it("lien faux ou dossier non signé : rien n'est écrit", async () => {
    m.dossier.mockResolvedValueOnce(null);
    await cible();
    m.dossier.mockResolvedValueOnce({ id: ID, statut: "en_attente", restreint: false });
    await cible();
    expect(m.ecarter).not.toHaveBeenCalled();
  });
  it("dossier restreint : refus neutre, rien n'est écrit (comme la page et l'export)", async () => {
    m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: true });
    expect(await cible()).toBe(`/apporteur/dossier/${ID}/jeton/ma-page`);
    expect(m.ecarter).not.toHaveBeenCalled();
  });
  it("lien d'exemple : refus neutre, rien n'est lu ni écrit", async () => {
    const fd = form();
    fd.set("id", ID_DOSSIER_EXEMPLE);
    await expect(demanderEffacementDemandesContactAction(fd)).rejects.toThrow(/REDIRECT:/);
    expect(m.dossier).not.toHaveBeenCalled();
    expect(m.ecarter).not.toHaveBeenCalled();
  });
  it("case de confirmation non cochée : rien n'est écrit", async () => {
    expect(await cible(false)).toContain("?e=confirmer");
    expect(m.ecarter).not.toHaveBeenCalled();
  });
  it("une étape de mise à l'écart en échec : pas de faux succès, reprise à la main annoncée", async () => {
    m.ecarter.mockResolvedValue({ etapesEnEchec: ["marque"] });
    expect(await cible()).toContain("?e=partiel");
  });
  it("emprunt (« agir comme ») : refusé avec l'acte nommé, rien n'est écrit", async () => {
    m.emprunt.mockResolvedValue("non");
    expect(await cible()).toContain("?e=emprunt");
    expect(m.emprunt).toHaveBeenCalledWith(ID, "jeton", "effacement_demandes_contact");
    expect(m.ecarter).not.toHaveBeenCalled();
  });
  it("cas normal : adresse du dossier, mise à l'écart, aucune suppression", async () => {
    expect(await cible()).toContain("?ok=effacement");
    expect(m.ecarter).toHaveBeenCalledTimes(1);
    expect(m.ecarter.mock.calls[0]![0]).toMatchObject({
      email: "marie@example.org",
      cible: { type: "apporteur_reseau", id: ID },
    });
    expect(m.apporteur.delete).not.toHaveBeenCalled();
    expect(m.apporteur.update).not.toHaveBeenCalled();
  });
  it("panne de la mise à l'écart : message d'erreur, pas de faux succès", async () => {
    m.ecarter.mockRejectedValue(new Error("x"));
    expect(await cible()).toContain("?e=erreur");
  });
});
