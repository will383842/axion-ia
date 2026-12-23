// CHALLENGE DU MOIS dans l'e-mail du contrat (gabarit « apporteur-dossier-lien »).
//
// Lu en base au moment de l'envoi, montré seulement s'il est PUBLIÉ, en cours à la date de
// l'envoi, et sans formule de pression. Un challenge est une INVITATION LIBRE : aucun objectif
// imposé, aucun classement, aucune rareté. Aucun challenge, texte refusé par le filtre, table
// illisible : aucun bloc, et jamais d'erreur — l'e-mail part quand même.

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findFirst: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { challengeApporteur: { findFirst: (...a: unknown[]) => h.findFirst(...a) } },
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
