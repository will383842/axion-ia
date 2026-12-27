// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { PREFIXE_NOTE_ESSAI } from "@/features/apporteurs-reseau/dossier-essai";
import {
  verifierEmpreinteChallenge,
  lireConditionDePrix,
} from "@/features/apporteurs-reseau/challenge-regles";
import { versionContratSignee } from "@/features/apporteurs-reseau/regles";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { decryptPii } from "@/lib/pii-crypto";

import {
  APPORTEURS,
  CHALLENGES,
  construireBacASable,
  factureDe,
  HORLOGE_ESSAI,
  JOURNEES,
  PRIX_MINIMUM_ESSAI,
  refusContenu,
  refusEnvironnement,
  semerBacASable,
  SIREN_APPORTEUR,
  type CleJournee,
} from "../../../prisma/seeds/challenges-bac-a-sable";

const BAC = {
  APPORTEUR_BAC_A_SABLE: "1",
  DATABASE_URL: "postgresql://u:p@localhost:5432/axion_test",
};

describe("jeu d'essai des challenges : la garde refuse tout ce qui ressemble à la production", () => {
  it("admet une base locale d'essai armée", () => {
    expect(refusEnvironnement(BAC)).toBeNull();
  });

  it.each([
    ["non armée", { ...BAC, APPORTEUR_BAC_A_SABLE: undefined }],
    ["mode production", { ...BAC, NODE_ENV: "production" }],
    ["hôte distant", { ...BAC, DATABASE_URL: "postgresql://u:p@db.exemple.fr:5432/axion_test" }],
    [
      "base non déclarée d'essai",
      { ...BAC, DATABASE_URL: "postgresql://u:p@localhost:5432/axion_ia" },
    ],
    ["sans adresse de base", { ...BAC, DATABASE_URL: undefined }],
  ])("refuse : %s", (_cas, env) => {
    expect(refusEnvironnement(env)).toEqual(expect.any(String));
  });

  it("ne prend pas ses propres avoirs pour des données étrangères", async () => {
    const connues: string[] = [];
    const table = {
      count: async (q: { where: { id: { notIn: string[] } } }) => {
        connues.push(...q.where.id.notIn);
        return 0;
      },
    };
    await refusContenu({
      apporteurReseau: table,
      client: table,
      factureFormation: table,
      challengeApporteur: table,
    } as never);
    for (const avoir of construireBacASable().avoirs) expect(connues).toContain(avoir.id);
  });

  it("refuse une base qui porte une seule ligne hors du jeu", async () => {
    const compte = (n: number) => ({ count: async () => n });
    const base = (factures: number) =>
      ({
        apporteurReseau: compte(0),
        client: compte(0),
        factureFormation: compte(factures),
        challengeApporteur: compte(0),
      }) as never;
    expect(await refusContenu(base(0))).toBeNull();
    expect(await refusContenu(base(1))).toContain("factures : 1");
  });
});

describe("jeu d'essai des challenges : les données", () => {
  it("se construit deux fois à l'identique, sans identifiant en double", () => {
    const jeu = construireBacASable();
    for (const lignes of Object.values(jeu)) {
      const ids = (lignes as { id?: string }[]).map((l) => l.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(construireBacASable().challenges).toEqual(jeu.challenges);
  });
});

describe("jeu d'essai des challenges : la semence porte elle-même la garde", () => {
  afterEach(() => vi.unstubAllEnvs());

  const base = (etrangers: number) => {
    const create = vi.fn();
    const table = { count: async () => etrangers, create, findUnique: async () => null };
    const prisma = new Proxy({}, { get: () => table }) as never;
    return { prisma, create };
  };
  const armer = (bac: string) => {
    vi.stubEnv("APPORTEUR_BAC_A_SABLE", bac);
    vi.stubEnv("DATABASE_URL", BAC.DATABASE_URL);
  };

  it.each([
    ["sans la variable", "", 0, "APPORTEUR_BAC_A_SABLE"],
    ["base qui porte des données étrangères", "1", 1, "hors du jeu"],
  ])("appel direct %s : refus, aucune écriture", async (_cas, bac, etrangers, motif) => {
    armer(bac);
    const { prisma, create } = base(etrangers);
    await expect(semerBacASable(prisma, HORLOGE_ESSAI.pendantLeMois)).rejects.toThrow(motif);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("jeu d'essai des challenges : chaque cas limite décide d'une prime", () => {
  const journee = (cle: CleJournee) => JOURNEES.find((j) => j.cle === cle)!;
  const moisDe = (apporteur: keyof typeof APPORTEURS, mois: string) =>
    JOURNEES.filter((j) => j.apporteur === apporteur && j.le.startsWith(mois));
  const seuil = (id: string) => construireBacASable().challenges.find((c) => c.id === id)!.seuil;

  it.each([
    ["a", "a-remboursee-avant"],
    ["b", "b-sous-le-minimum"],
    ["entrantDeDecembre", "entrant-auto-achat"],
    ["presente", "presente-sans-rapport"],
  ] as const)("mois : %s atteint tout juste le seuil, grâce à %s", (apporteur, limite) => {
    const lignes = moisDe(apporteur, "2027-03");
    expect(lignes).toHaveLength(2);
    expect(lignes.reduce((s, j) => s + j.n, 0)).toBe(seuil(CHALLENGES.mois));
    expect(lignes.map((j) => j.cle)).toContain(limite);
  });

  it("les cas limites portent bien ce que leur nom dit", () => {
    const rembourse = journee("a-remboursee-avant").remboursee!;
    expect(rembourse > "2027-04-01" && rembourse < "2027-04-11").toBe(true);
    expect(journee("b-sous-le-minimum").net).toBeLessThan(PRIX_MINIMUM_ESSAI);
    expect(journee("presente-sans-rapport").sansRapport).toBe(true);
    const jeu = construireBacASable();
    const mois = jeu.challenges.find((c) => c.id === CHALLENGES.mois)!;
    expect(lireConditionDePrix(mois.reglement)).toEqual({
      etat: "minimum",
      cents: PRIX_MINIMUM_ESSAI,
    });
    const rapport = jeu.rapports.find((r) => r.factureId === factureDe("presente-sans-rapport"));
    expect(rapport?.rapportRemisLe).toBeNull();
    const clientId = jeu.factures.find((f) => f.id === factureDe("entrant-auto-achat"))!.clientId;
    expect(jeu.clients.find((c) => c.id === clientId)!.siren).toBe(
      SIREN_APPORTEUR.entrantDeDecembre,
    );
    for (const j of JOURNEES.filter((x) => x.cle !== "b-sous-le-minimum" && !x.payeeLe))
      if (j.cle !== "dec-petit-prix") expect(j.net / j.n).toBeGreaterThan(PRIX_MINIMUM_ESSAI);
  });

  it("le dossier d'essai atteindrait le seuil et porte la note qui l'écarte", () => {
    expect(moisDe("dossierEssai", "2027-03").reduce((s, j) => s + j.n, 0)).toBe(
      seuil(CHALLENGES.mois),
    );
    const dossier = construireBacASable().apporteurs.find((x) => x.id === APPORTEURS.dossierEssai)!;
    expect(dossier.noteInterne?.startsWith(PREFIXE_NOTE_ESSAI)).toBe(true);
  });

  it("forme de décembre : limite de paiement et petit prix décident", () => {
    const limite = construireBacASable().challenges.find((c) => c.id === CHALLENGES.decembre)!;
    const jusquAu = (limite.paiementJusquAu as Date).toISOString().slice(0, 10);
    expect(journee("dec-payee-a-la-limite").payeeLe).toBe(jusquAu);
    expect(journee("dec-payee-trop-tard").payeeLe! > jusquAu).toBe(true);
    expect(journee("dec-petit-prix").net).toBeLessThan(PRIX_MINIMUM_ESSAI);
    expect(moisDe("entrantDeDecembre", "2026-12")).toHaveLength(seuil(CHALLENGES.decembre));
    expect(moisDe("b", "2026-12")).toHaveLength(seuil(CHALLENGES.decembre));
  });

  it("l'horloge ne montre rien avant sa date", () => {
    const a = (quand: Date) => construireBacASable(quand);
    const factures = (quand: Date) => a(quand).factures.map((f) => f.id);
    expect(factures(HORLOGE_ESSAI.apresDecembre)).toEqual(
      expect.arrayContaining([factureDe("dec-petit-prix")]),
    );
    expect(factures(HORLOGE_ESSAI.apresDecembre)).not.toContain(factureDe("a-une"));
    expect(a(HORLOGE_ESSAI.lendemainDeLaFin).avoirs).toHaveLength(0);
    expect(a(HORLOGE_ESSAI.apresLeRemboursementAvant).avoirs).toHaveLength(1);
    expect(a(HORLOGE_ESSAI.apresLeRemboursementAvant).primes).toHaveLength(0);
    expect(a(HORLOGE_ESSAI.apresLeVirement).primes).toHaveLength(1);
    expect(a(HORLOGE_ESSAI.apresLeVirement).avoirs).toHaveLength(1);
    expect(a(HORLOGE_ESSAI.apresLeRemboursementApres).avoirs).toHaveLength(2);
  });

  it("empreintes et contrats suivent les règles du site", () => {
    const jeu = construireBacASable();
    for (const c of jeu.challenges)
      expect(
        verifierEmpreinteChallenge({
          ...c,
          debutLe: (c.debutLe as Date).toISOString().slice(0, 10),
          finLe: (c.finLe as Date).toISOString().slice(0, 10),
          paiementJusquAu: (c.paiementJusquAu as Date).toISOString().slice(0, 10),
        } as never),
      ).toBe(true);
    for (const x of jeu.apporteurs) {
      expect(x.emailHash).toBe(hashEmailForLookup(decryptPii(x.email)));
      expect(versionContratSignee(x.signatureApporteur)).not.toBeNull();
      expect(x.siren).toEqual(expect.any(String));
    }
  });
});
