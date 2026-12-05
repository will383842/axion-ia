/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  reglage: vi.fn(),
  findFirst: vi.fn(),
  createMany: vi.fn(),
  devis: vi.fn(),
  port: { refusAvis: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewInvitation: { findFirst: m.findFirst, createMany: m.createMany },
    devis: { findUnique: m.devis },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => (v == null ? v : `enc:${Buffer.from(v).toString("base64")}`),
  decryptPii: (v: string | null) =>
    v == null ? v : Buffer.from(v.replace(/^enc:/, ""), "base64").toString("utf8"),
  isDecryptedEmailUsable: (v: string | null) => !!v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
}));
vi.mock("../demandes-reglages", () => ({ lireReglageDemandes: m.reglage }));

import {
  demanderAvisClient,
  demanderAvisPourDevis,
  ecarterPrestation,
} from "../invitations-clients";
import { brancherEnvoiAvis } from "../envoi-avis";

const DEPUIS = new Date("2026-12-10T08:00:00Z");
const LIVRE = new Date("2026-12-12T10:00:00Z");
const NOW = new Date("2026-12-12T10:00:05Z");

const base = {
  entiteType: "Devis",
  entiteId: "22222222-2222-4222-8222-222222222222",
  signal: "devis_livre" as const,
  dateSignal: LIVRE,
  email: "Client@Societe.fr",
  prenom: "Paul",
  entreprise: "Société Exemple",
  offre: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  m.reglage.mockResolvedValue({ actif: true, depuis: DEPUIS });
  m.findFirst.mockResolvedValue(null);
  m.createMany.mockResolvedValue({ count: 1 });
  brancherEnvoiAvis(m.port);
});

describe("demanderAvisClient", () => {
  it("livraison → une invitation, SANS envoi immédiat", async () => {
    const r = await demanderAvisClient(base, NOW);
    expect(r.statut).toBe("creee");
    expect(m.createMany).toHaveBeenCalledTimes(1);
    const data = m.createMany.mock.calls[0]![0].data[0];
    expect(data.publicCible).toBe("client");
    expect(data.motif).toBe("prestation_livree");
    expect(data.envoyeeAt).toBeUndefined();
    expect(JSON.stringify(data)).not.toContain("client@societe.fr");
    expect(m.port.refusAvis).not.toHaveBeenCalled();
  });

  it("deux livraisons du même devis → 1 invitation", async () => {
    await demanderAvisClient(base, NOW);
    m.findFirst.mockResolvedValueOnce({ id: "deja" });
    const r = await demanderAvisClient(base, NOW);
    expect(r).toEqual({ statut: "deja_demandee" });
    expect(m.createMany).toHaveBeenCalledTimes(1);
  });

  it("course entre deux appels (clé unique) → pas de doublon", async () => {
    m.createMany.mockResolvedValue({ count: 0 });
    expect(await demanderAvisClient(base, NOW)).toEqual({ statut: "deja_demandee" });
  });

  it("interrupteur éteint → 0", async () => {
    m.reglage.mockResolvedValue({ actif: false, depuis: null });
    expect(await demanderAvisClient(base, NOW)).toEqual({
      statut: "refusee",
      raison: "interrupteur_eteint",
    });
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("devis livré avant l'allumage → 0 (non rétroactif, mesuré sur la date du signal)", async () => {
    const r = await demanderAvisClient({ ...base, dateSignal: new Date("2026-12-01") }, NOW);
    expect(r).toEqual({ statut: "refusee", raison: "avant_activation" });
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("sans adresse → raison aucune_adresse", async () => {
    const r = await demanderAvisClient({ ...base, email: null }, NOW);
    expect(r).toEqual({ statut: "refusee", raison: "aucune_adresse" });
  });

  it("adresse « Ne pas solliciter » → 0", async () => {
    m.findFirst
      .mockResolvedValueOnce(null) // pas de ligne pour ce devis
      .mockResolvedValueOnce({ id: "revoquee" }); // adresse révoquée avec motif
    const r = await demanderAvisClient(base, NOW);
    expect(r).toEqual({ statut: "refusee", raison: "adresse_ne_pas_solliciter" });
    const where = m.findFirst.mock.calls[1]![0].where;
    expect(where.revocationMotif.in).toEqual(["remise_temoignage", "client_refuse", "litige"]);
  });

  it("même adresse sollicitée il y a moins de 90 jours → 0", async () => {
    m.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "recente" });
    const r = await demanderAvisClient(base, NOW);
    expect(r).toEqual({ statut: "refusee", raison: "adresse_deja_sollicitee" });
    const gte = m.findFirst.mock.calls[2]![0].where.creeAt.gte as Date;
    expect(NOW.getTime() - gte.getTime()).toBe(90 * 86_400_000);
  });

  it("manuel : canal éteint → refus net, aucune ligne créée", async () => {
    m.reglage.mockResolvedValue({ actif: false, depuis: null });
    const r = await demanderAvisClient({ ...base, signal: "manuel", dateSignal: NOW }, NOW);
    expect(r).toEqual({ statut: "refusee", raison: "interrupteur_eteint" });
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("manuel : canal allumé → crée la ligne et garde les autres gardes", async () => {
    m.reglage.mockResolvedValue({ actif: true, depuis: new Date(NOW.getTime() - 86_400_000) });
    const ok = await demanderAvisClient({ ...base, signal: "manuel", dateSignal: NOW }, NOW);
    expect(ok.statut).toBe("creee");
    expect(m.createMany.mock.calls[0]![0].data[0].motif).toBe("manuel");
    m.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "x" });
    const ko = await demanderAvisClient(
      { ...base, signal: "manuel", dateSignal: NOW, entiteId: "autre" },
      NOW,
    );
    expect(ko).toEqual({ statut: "refusee", raison: "adresse_ne_pas_solliciter" });
  });
});

describe("demanderAvisPourDevis", () => {
  const devis = (journeeIa: boolean) => ({
    id: base.entiteId,
    journeeIa,
    livreAt: LIVRE,
    client: {
      contactEmail: `enc:${Buffer.from("client@societe.fr").toString("base64")}`,
      contactPrenom: "Paul",
      contactNom: "Martin",
      raisonSociale: "Société Exemple",
      type: "entreprise",
    },
  });

  it("Journée IA → offre = journee_ia ; destinataire = le commanditaire du devis", async () => {
    m.devis.mockResolvedValue(devis(true));
    const r = await demanderAvisPourDevis(base.entiteId, "devis_livre", "adm-1", NOW);
    expect(r.statut).toBe("creee");
    const data = m.createMany.mock.calls[0]![0].data[0];
    expect(data.offre).toBe("journee_ia");
    expect(data.entreprise).toBe("Société Exemple");
    expect(data.entiteType).toBe("Devis");
    expect(data.dateExperience).toEqual(LIVRE);
  });

  it("autre devis → offre laissée à la console (jamais devinée)", async () => {
    m.devis.mockResolvedValue(devis(false));
    await demanderAvisPourDevis(base.entiteId, "devis_livre", null, NOW);
    expect(m.createMany.mock.calls[0]![0].data[0].offre).toBeNull();
  });

  it("particulier : aucune entreprise affichée", async () => {
    const d = devis(false);
    d.client.type = "particulier";
    m.devis.mockResolvedValue(d);
    await demanderAvisPourDevis(base.entiteId, "devis_livre", null, NOW);
    expect(m.createMany.mock.calls[0]![0].data[0].entreprise).toBeNull();
  });

  it("devis introuvable", async () => {
    m.devis.mockResolvedValue(null);
    expect(await demanderAvisPourDevis("x", "manuel", null, NOW)).toEqual({
      statut: "refusee",
      raison: "devis_introuvable",
    });
  });
});

describe("ecarterPrestation", () => {
  const devis = { id: "d1", livreAt: LIVRE, client: { contactEmail: null } };

  it("une demande existe déjà pour ce devis (publicCible + entité) : aucune seconde ligne", async () => {
    m.devis.mockResolvedValue(devis);
    m.findFirst.mockResolvedValue({ id: "inv-manuelle" });
    expect(await ecarterPrestation("d1", "autre", "console", NOW)).toBe("deja_traitee");
    expect(m.findFirst.mock.calls[0]![0].where).toEqual({
      publicCible: "client",
      entiteType: "Devis",
      entiteId: "d1",
    });
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("aucune demande : la prestation est écartée par une invitation déjà révoquée", async () => {
    m.devis.mockResolvedValue(devis);
    expect(await ecarterPrestation("d1", "autre", "console", NOW)).toBe("ecartee");
    expect(m.createMany.mock.calls[0]![0].data[0].revoqueeAt).toEqual(NOW);
  });
});
