// Liste de suppression — audit e-mails du 2026-09-02.
//
// Ce qui est gardé ici : les DEUX portées (rebond dur = tout ; désabonnement =
// marketing seul, opt-in exempté), le repli assumé (base muette = envoi
// maintenu, mais bruyant), et l'alerte dédoublonnée par adresse.

import { describe, it, expect, vi, beforeEach } from "vitest";

const findFirst = vi.fn();
const findUnique = vi.fn();
const creerOuDedup = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findFirst: (...a: unknown[]) => findFirst(...a) },
    newsletterSubscriber: { findUnique: (...a: unknown[]) => findUnique(...a) },
    emailOpposition: { findUnique: (...a: unknown[]) => oppositionFindUnique(...a) },
  },
}));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: (...a: unknown[]) => creerOuDedup(...a),
}));
const oppositionFindUnique = vi.fn();

import { verdictAvantEnvoi, signalerRetenue } from "./suppression";

beforeEach(() => {
  findFirst.mockReset().mockResolvedValue(null);
  findUnique.mockReset().mockResolvedValue(null);
  creerOuDedup.mockReset().mockResolvedValue(null);
  oppositionFindUnique.mockReset().mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("verdictAvantEnvoi — rebond dur", () => {
  it("🔴 retient TOUT envoi vers une adresse qui a rebondi dur, réglementaire compris", async () => {
    findFirst.mockResolvedValue({ bouncedAt: new Date("2026-09-01T10:00:00Z") });
    const v = await verdictAvantEnvoi("mort@client.fr", {
      template: "qualiopi-convocation",
      marketing: false,
    });
    expect(v).toEqual({
      retenu: true,
      motif: "rebond_dur",
      depuis: new Date("2026-09-01T10:00:00Z"),
    });
    // La requête ne regarde QUE les rebonds durs : un mou ne retient rien.
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ bounceType: "hard", recipient: "mort@client.fr" }),
      }),
    );
  });

  it("laisse passer quand aucun rebond dur n'est connu", async () => {
    const v = await verdictAvantEnvoi("ok@client.fr", {
      template: "qualiopi-convocation",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
  });

  it("ne consulte pas la base pour une adresse vide", async () => {
    const v = await verdictAvantEnvoi("   ", { template: "x", marketing: true });
    expect(v).toEqual({ retenu: false });
    expect(findFirst).not.toHaveBeenCalled();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("⚠️ base muette : l'envoi est MAINTENU, et le repli est bruyant", async () => {
    findFirst.mockRejectedValue(new Error("ECONNREFUSED"));
    const v = await verdictAvantEnvoi("x@client.fr", {
      template: "qualiopi-convocation",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("envoi maintenu"),
      // D-STOP-1 : le journal ne porte plus que le nom/code de l'erreur (jamais le message,
      // qui peut citer l'adresse) et plus l'adresse elle-même.
      "Error",
    );
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("@");
  });
});

describe("verdictAvantEnvoi — désabonnement", () => {
  it("🔴 retient un envoi MARKETING vers une personne désabonnée", async () => {
    findUnique.mockResolvedValue({
      status: "unsubscribed",
      unsubscribedAt: new Date("2026-08-15T00:00:00Z"),
    });
    const v = await verdictAvantEnvoi("parti@client.fr", {
      template: "campagne-x",
      marketing: true,
    });
    expect(v).toEqual({
      retenu: true,
      motif: "desabonne",
      depuis: new Date("2026-08-15T00:00:00Z"),
    });
  });

  it("ne retient PAS un envoi transactionnel vers une personne désabonnée", async () => {
    findUnique.mockResolvedValue({ status: "unsubscribed", unsubscribedAt: new Date() });
    const v = await verdictAvantEnvoi("parti@client.fr", {
      template: "facture-envoi",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
    // Sans marketing, on ne lit même pas la table des abonnés.
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("laisse passer « Votre guide » à un désabonné : il porte la porte de réinscription", async () => {
    // Lot L2 : même passé un jour en `marketing`, l'exemption le garde.
    findUnique.mockResolvedValue({ status: "unsubscribed", unsubscribedAt: new Date() });
    const v = await verdictAvantEnvoi("revient@client.fr", {
      template: "guide-ia-envoi",
      marketing: true,
    });
    expect(v).toEqual({ retenu: false });
  });

  it("🔴 lot 1b : une opposition à la prospection retient un envoi marketing", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@client.fr", {
      template: "campagne-x",
      marketing: true,
    });
    expect(v).toEqual({ retenu: true, motif: "oppose", depuis: null });
    // Lu par empreinte, jamais par adresse.
    const lu = oppositionFindUnique.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(lu.where).not.toHaveProperty("email");
    expect(String(lu.where["emailHash"])).toMatch(/^[0-9a-f]{64}$/);
  });

  it("l'opposition ne retient PAS un envoi transactionnel (facture, convocation)", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@client.fr", {
      template: "qualiopi-convocation",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
    expect(oppositionFindUnique).not.toHaveBeenCalled();
  });

  it("🔴 2026-09-19 : l'opposition retient AUSSI les relances et l'invitation du réseau d'apporteurs", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    for (const template of [
      "lead-apporteur-relance",
      "apporteur-invitation-appel",
      "apporteur-invitation-relance",
    ]) {
      const v = await verdictAvantEnvoi("oppose@exemple.fr", { template, marketing: false });
      expect(v, template).toEqual({ retenu: true, motif: "oppose", depuis: null });
    }
  });

  it("…mais un désabonnement NEWSLETTER ne les retient pas (ce n'est pas un refus d'être recontacté)", async () => {
    findUnique.mockResolvedValue({ status: "unsubscribed", unsubscribedAt: new Date() });
    const v = await verdictAvantEnvoi("desabonne@exemple.fr", {
      template: "apporteur-invitation-appel",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("l'accusé d'une démarche reste envoyé malgré une opposition : la personne reprend contact", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "candidature-commercial-confirmee",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
  });

  it("un abonné actif ou inconnu passe", async () => {
    findUnique.mockResolvedValue({ status: "confirmed", unsubscribedAt: null });
    expect(
      await verdictAvantEnvoi("actif@client.fr", { template: "campagne-x", marketing: true }),
    ).toEqual({ retenu: false });
    findUnique.mockResolvedValue(null);
    expect(
      await verdictAvantEnvoi("inconnu@client.fr", { template: "campagne-x", marketing: true }),
    ).toEqual({ retenu: false });
  });

  it("le rebond dur prime sur tout, marketing compris", async () => {
    findFirst.mockResolvedValue({ bouncedAt: null });
    findUnique.mockResolvedValue({ status: "unsubscribed", unsubscribedAt: new Date() });
    const v = await verdictAvantEnvoi("mort@client.fr", {
      template: "campagne-x",
      marketing: true,
    });
    expect(v).toEqual({ retenu: true, motif: "rebond_dur", depuis: null });
  });

  it("reste muette au build (base stub)", async () => {
    const avant = process.env["DATABASE_URL"];
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    try {
      const v = await verdictAvantEnvoi("x@client.fr", { template: "x", marketing: true });
      expect(v).toEqual({ retenu: false });
      expect(findFirst).not.toHaveBeenCalled();
    } finally {
      if (avant === undefined) delete process.env["DATABASE_URL"];
      else process.env["DATABASE_URL"] = avant;
    }
  });
});

describe("signalerRetenue", () => {
  it("lève une alerte console dédoublonnée PAR ADRESSE, avec le geste à faire", async () => {
    await signalerRetenue("mort@client.fr", "qualiopi-convocation", {
      retenu: true,
      motif: "rebond_dur",
      depuis: new Date("2026-09-01T10:00:00Z"),
    });
    expect(creerOuDedup).toHaveBeenCalledTimes(1);
    const alerte = creerOuDedup.mock.calls[0]![0] as Record<string, unknown>;
    expect(alerte["code"]).toBe("email_retenu_rebond_dur");
    expect(alerte["cibleId"]).toEqual(
      expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
    );
    expect(alerte["niveau"]).toBe("important");
    expect(String(alerte["message"])).toContain("qualiopi-convocation");
    expect(String(alerte["message"])).toContain("2026-09-01");
    expect(String(alerte["message"])).toContain("Corriger l'adresse");
  });

  it("n'échoue jamais l'appelant quand l'alerte est impossible", async () => {
    creerOuDedup.mockRejectedValue(new Error("base morte"));
    await expect(
      signalerRetenue("x@client.fr", "campagne-x", {
        retenu: true,
        motif: "desabonne",
        depuis: null,
      }),
    ).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});

describe("2026-09-19 — le verdict vit dans un module pur, `suppression.ts` le réexporte", () => {
  it("réexporte les MÊMES références (aucun appelant ne change)", async () => {
    const pur = await import("./verdict-envoi");
    const reexport = await import("./suppression");
    expect(reexport.verdictAvantEnvoi).toBe(pur.verdictAvantEnvoi);
    expect(reexport.estSollicitationSoumiseAOpposition).toBe(
      pur.estSollicitationSoumiseAOpposition,
    );
    expect(reexport.GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION).toBe(
      pur.GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION,
    );
    expect(reexport.GABARITS_EXEMPTES_DU_DESABONNEMENT).toBe(
      pur.GABARITS_EXEMPTES_DU_DESABONNEMENT,
    );
  });

  it("🔴 une retenue pour OPPOSITION dit l'opposition, pas le désabonnement newsletter", async () => {
    await signalerRetenue("oppose@exemple.fr", "lead-apporteur-relance", {
      retenu: true,
      motif: "oppose",
      depuis: null,
    });
    const alerte = creerOuDedup.mock.calls[0]![0] as Record<string, unknown>;
    const message = String(alerte["message"]);
    expect(message).toContain("s'est opposée aux sollicitations");
    expect(message).toContain("aucune action");
    expect(message.toLowerCase()).not.toContain("newsletter");
  });
});
