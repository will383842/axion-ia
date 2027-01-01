// CHALLENGE DU MOIS dans l'e-mail du contrat (gabarit « apporteur-dossier-lien »).
//
// Lu en base au moment de l'envoi, montré seulement s'il est PUBLIÉ, en cours à la date de
// l'envoi, et sans formule de pression. Un challenge est une INVITATION LIBRE : aucun objectif
// imposé, aucun classement, aucune rareté. Aucun challenge, texte refusé par le filtre, table
// illisible : aucun bloc, et jamais d'erreur — l'e-mail part quand même.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findFirst: (...a: unknown[]) => h.findFirst(...a),
      findMany: (...a: unknown[]) => h.findMany(...a),
    },
  },
}));

import { lireChallengeDuMois } from "../challenge-donnees";
import { renderEmailTemplate } from "@/lib/email/templates";

const REGLEMENT =
  "Une prime de 300 € HT est versée à tout apporteur pour qui au moins deux Journées IA ont été facturées entre le 1er et le 31 décembre 2026 et payées en entier. Rien n'est attendu de vous : ne pas l'obtenir ne change rien à votre contrat ni à vos commissions.";

const LIGNE = {
  titre: "Prime exceptionnelle de décembre",
  reglement: REGLEMENT,
  debutLe: new Date("2026-12-01T00:00:00.000Z"),
  finLe: new Date("2026-12-31T00:00:00.000Z"),
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("lireChallengeDuMois", () => {
  it("challenge publié en cours : titre, période en lettres et règlement", async () => {
    h.findFirst.mockResolvedValue(LIGNE);
    expect(await lireChallengeDuMois("2026-12-10")).toEqual({
      titre: "Prime exceptionnelle de décembre",
      periode: "entre le 1er et le 31 décembre 2026",
      reglement: REGLEMENT,
      premiersPas: null,
    });
    // Seuls les challenges PUBLIÉS dont la période couvre le jour de l'envoi sont lus.
    const filtre = h.findFirst.mock.calls[0]?.[0] as { where: Record<string, unknown> };
    expect(filtre.where["statut"]).toBe("publie");
    expect(filtre.where["debutLe"]).toEqual({ lte: expect.any(Date) });
    expect(filtre.where["finLe"]).toEqual({ gte: expect.any(Date) });
  });

  it("🔴 interrupteur de l'espace éteint : aucun bloc, aucune requête (P3)", async () => {
    h.findFirst.mockResolvedValue(LIGNE);
    for (const v of [undefined, "TRUE", "1", " true ", "false"]) {
      if (v === undefined) delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
      else process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = v;
      expect(await lireChallengeDuMois("2026-12-10")).toBeNull();
    }
    expect(h.findFirst).not.toHaveBeenCalled();
  });

  it("aucun challenge publié en cours : aucun bloc, aucune erreur", async () => {
    h.findFirst.mockResolvedValue(null);
    expect(await lireChallengeDuMois("2026-12-10")).toBeNull();
  });

  it("🔴 formule de pression dans le titre ou le règlement : aucun bloc", async () => {
    h.findFirst.mockResolvedValue({ ...LIGNE, titre: "Dernière chance : plus que 3 jours" });
    expect(await lireChallengeDuMois("2026-12-10")).toBeNull();
    h.findFirst.mockResolvedValue({ ...LIGNE, reglement: `${REGLEMENT} Dépêchez-vous !` });
    expect(await lireChallengeDuMois("2026-12-10")).toBeNull();
  });

  it("table absente ou base en panne : aucun bloc, rien n'est levé", async () => {
    h.findFirst.mockRejectedValue(new Error("base en panne"));
    await expect(lireChallengeDuMois("2026-12-10")).resolves.toBeNull();
  });
});

describe("bloc « Le challenge du mois » dans l'e-mail du contrat", () => {
  const base = {
    contactName: "Claire Martin",
    dossierUrl: "https://axion-ia.com/apporteur/dossier/x/y",
  };

  it("rendu avec le titre, la période et le règlement", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      challengeDuMois: {
        titre: "Prime exceptionnelle de décembre",
        periode: "entre le 1er et le 31 décembre 2026",
        reglement: REGLEMENT,
      },
    });
    const texte = r.text.replace(/\s+/g, " ");
    expect(texte).toContain("Le challenge du mois");
    expect(texte).toContain("Prime exceptionnelle de décembre");
    expect(texte).toContain("entre le 1er et le 31 décembre 2026");
    expect(texte).toContain("Rien n'est attendu de vous");
  });

  it("règlement de trois lignes : trois lignes dans le HTML, sans les coller (P3)", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      challengeDuMois: {
        titre: "Prime exceptionnelle de décembre",
        periode: "entre le 1er et le 31 décembre 2026",
        reglement:
          "Première ligne du règlement.\nDeuxième ligne du règlement.\nTroisième ligne du règlement.",
      },
    });
    const m = r.html.match(
      /<p[^>]*>(Première ligne du règlement\.(?:<br\s*\/?>)Deuxième ligne du règlement\.(?:<br\s*\/?>)Troisième ligne du règlement\.)<\/p>/,
    );
    expect(m).not.toBeNull();
    expect(m![1]!.split(/<br\s*\/?>/)).toHaveLength(3);
  });

  it("règlement de trois lignes : trois lignes aussi dans la version texte", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      challengeDuMois: {
        titre: "Prime exceptionnelle de décembre",
        periode: "entre le 1er et le 31 décembre 2026",
        reglement:
          "Première ligne du règlement.\nDeuxième ligne du règlement.\nTroisième ligne du règlement.",
      },
    });
    expect(r.text).toContain(
      "Première ligne du règlement.\nDeuxième ligne du règlement.\nTroisième ligne du règlement.",
    );
  });

  it("sans challenge dans le payload : aucun bloc", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", base);
    expect(r.text).not.toContain("Le challenge du mois");
  });

  it("🔴 un texte de pression glissé dans le payload n'est JAMAIS affiché", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      challengeDuMois: {
        titre: "Plus que 3 jours !",
        periode: "entre le 1er et le 31 décembre 2026",
        reglement: REGLEMENT,
      },
    });
    expect(r.text).not.toContain("Le challenge du mois");
    expect(r.text).not.toContain("Plus que");
  });

  it("payload incomplet : aucun bloc", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      challengeDuMois: { titre: "Prime exceptionnelle de décembre" },
    });
    expect(r.text).not.toContain("Le challenge du mois");
  });
});

describe("« Premiers pas » lu pour l'e-mail du contrat", () => {
  const PREMIERS_PAS = {
    titre: "Premiers pas",
    reglement: "Rien n'est attendu de vous.",
    statut: "publie",
    niveau: "demarrage",
    suspenduLe: null,
    dureeIndividuelleJours: 100,
    departAuPlusTotLe: new Date("2026-12-01T00:00:00.000Z"),
    entrantsJusquAu: new Date("2027-06-30T00:00:00.000Z"),
    finLe: new Date("2027-12-31T00:00:00.000Z"),
  };
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "");
    h.findFirst.mockResolvedValue(null);
    h.findMany.mockResolvedValue([PREMIERS_PAS]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("ouvert, aucun challenge du mois : lu, sans le réglage de la page publique", async () => {
    expect(await lireChallengeDuMois("2026-12-10")).toEqual({
      premiersPas: { titre: "Premiers pas", dureeJours: 100 },
    });
  });
  it("les deux ouverts : les deux", async () => {
    h.findFirst.mockResolvedValue(LIGNE);
    const v = await lireChallengeDuMois("2026-12-10");
    expect(v?.titre).toBe(LIGNE.titre);
    expect(v?.premiersPas).toEqual({ titre: "Premiers pas", dureeJours: 100 });
  });
  it("suspendu : rien de lui", async () => {
    h.findMany.mockResolvedValue([{ ...PREMIERS_PAS, suspenduLe: new Date() }]);
    expect(await lireChallengeDuMois("2026-12-10")).toBeNull();
  });
  it("base en panne : rien, rien n'est levé", async () => {
    h.findFirst.mockRejectedValue(new Error("base en panne"));
    h.findMany.mockRejectedValue(new Error("base en panne"));
    await expect(lireChallengeDuMois("2026-12-10")).resolves.toBeNull();
  });
  it("interrupteur de l'espace éteint : rien, aucune requête", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "");
    expect(await lireChallengeDuMois("2026-12-10")).toBeNull();
    expect(h.findMany).not.toHaveBeenCalled();
  });
});

describe("bloc « Premiers pas » dans l'e-mail du contrat", () => {
  const base = {
    contactName: "Claire Martin",
    dossierUrl: "https://axion-ia.com/apporteur/dossier/x/y",
  };
  const premiersPas = { titre: "Premiers pas", dureeJours: 100 };
  const aPlat = (s: string) => s.replace(/\s+/g, " ");

  it("sans challenge du mois : le bloc seul, sans montant", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      challengeDuMois: { premiersPas },
    });
    const texte = aPlat(r.text);
    expect(texte).toContain("Pour bien commencer : Premiers pas");
    expect(texte).toContain(
      "Pendant vos 100 premiers jours, vos premières Journées IA payées donnent une prime, en plus de la commission. Vos 100 jours commencent le jour où Axion-IA.com signe à son tour votre contrat. Le règlement est dans votre espace.",
    );
    expect(texte).not.toContain("Le challenge du mois");
    expect(texte).not.toContain("€");
  });

  it("les deux : « Premiers pas » avant « Le challenge du mois »", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      challengeDuMois: {
        titre: "Prime exceptionnelle de décembre",
        periode: "entre le 1er et le 31 décembre 2026",
        reglement: REGLEMENT,
        premiersPas,
      },
    });
    const i = r.text.indexOf("Pour bien commencer");
    expect(i).toBeGreaterThan(-1);
    expect(r.text.indexOf("Le challenge du mois")).toBeGreaterThan(i);
  });

  it.each([null, {}, { titre: "x", dureeJours: 0 }, { titre: "x", dureeJours: "100" }])(
    "charge %j : aucun bloc",
    async (v) => {
      const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
        ...base,
        challengeDuMois: { premiersPas: v },
      });
      expect(r.text).not.toContain("Pour bien commencer");
    },
  );
});
