import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JOURNEE_IA_TIER } from "@/content/pricing";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";

import { BlogClaudeRefusError } from "../../../providers/blog-claude-ledger";
import { faitsExacts, marqueCitee } from "../mention";
import type { MoteurExterne } from "../moteurs";
import { tachePanelGeo } from "../panel";
import { LISTE_PROPOSEE } from "../panel-questions";
import { joursOuvresRestants, MAX_TIRAGES_JOUR, tiragesDuJour, type TirageFait } from "../tirages";

const QS = LISTE_PROPOSEE.questions;

/** Jours ouvrés (lundi à vendredi) d'un mois `AAAA-MM`. */
function ouvres(mois: string): string[] {
  const out: string[] = [];
  for (let j = 1; j <= 31; j++) {
    const d = new Date(`${mois}-01T00:00:00Z`);
    d.setUTCDate(j);
    const iso = d.toISOString().slice(0, 10);
    if (iso.startsWith(mois) && ![0, 6].includes(d.getUTCDay())) out.push(iso);
  }
  return out;
}

const parQuestion = (faits: ReadonlyArray<TirageFait>) =>
  QS.map((q) => faits.filter((f) => f.questionId === q.id).map((f) => f.jour));

describe("tirages : 3 par question et par mois", () => {
  it.each([
    ["2027-02", 20],
    ["2027-01", 21],
    ["2026-10", 22],
    ["2026-12", 23],
  ])("%s (%i jours ouvrés) : exactement 3, jours différents, charge égale", (mois, n) => {
    const jours = ouvres(mois);
    expect(jours).toHaveLength(n);
    const faits: TirageFait[] = [];
    for (const jour of jours) {
      const t = tiragesDuJour(QS, faits, jour);
      expect(t.length).toBeGreaterThanOrEqual(3);
      expect(t.length).toBeLessThanOrEqual(5);
      faits.push(...t.map((q) => ({ questionId: q.id, jour })));
    }
    expect(faits).toHaveLength(90);
    for (const js of parQuestion(faits)) expect(new Set(js).size).toBe(3);
  });

  it("week-end et liste vide : rien", () => {
    expect(tiragesDuJour(QS, [], "2026-12-05")).toEqual([]);
    expect(tiragesDuJour([], [], "2026-12-07")).toEqual([]);
    expect(joursOuvresRestants("2026-12-31")).toBe(1);
  });

  it("relance le même jour : même tirage, quoi qu'on ait déjà posé ce jour-là", () => {
    const jour = "2026-12-01";
    const t = tiragesDuJour(QS, [], jour);
    const partiel = [{ questionId: t[0]!.id, jour }];
    expect(tiragesDuJour(QS, partiel, jour)).toEqual(t);
  });

  it("jours perdus : rattrapés dans le mois, sans dépasser la borne du jour", () => {
    const jours = ouvres("2026-12").slice(5);
    const faits: TirageFait[] = [];
    for (const jour of jours) {
      const t = tiragesDuJour(QS, faits, jour);
      expect(t.length).toBeLessThanOrEqual(MAX_TIRAGES_JOUR);
      faits.push(...t.map((q) => ({ questionId: q.id, jour })));
    }
    for (const js of parQuestion(faits)) expect(new Set(js).size).toBe(3);
  });

  it("allumé en fin de mois : un tirage de plus que le rythme normal au plus, jamais une rafale", () => {
    // 23 jours ouvrés : 90 / 23, soit 4 par jour ; borne à 5. Le mois entamé reste incomplet.
    for (const jour of ["2026-12-24", "2026-12-31"])
      expect(tiragesDuJour(QS, [], jour)).toHaveLength(5);
  });

  it("un tirage du mois précédent ne compte pas", () => {
    const vieux = QS.flatMap((q) =>
      ["2026-11-02", "2026-11-03", "2026-11-04"].map((jour) => ({ questionId: q.id, jour })),
    );
    expect(tiragesDuJour(QS, vieux, "2026-12-01")).toHaveLength(4);
  });
});

describe("mention de la marque, sans lien", () => {
  it.each([
    "Vous pouvez contacter Axion-IA.com pour une journée.",
    "- **Axion IA** : formations en entreprise",
    "Voir axion-ia.com.",
    "Axion‑IA propose un audit", // trait d'union insécable
  ])("détectée : %s", (t) => expect(marqueCitee(t)).toBe(true));

  it.each([
    "Aucun prestataire précis.",
    "voir notaxion-ia.com",
    "voir axion-ia.fr",
    "voir axion-ia.com.evil.fr",
    "voir axion-ia.company",
    "Axion iamais",
    "Maxion IA",
    // Homonyme : la réponse donne le domaine d'un autre.
    "Axion IA (www.axion-ia.fr) est une agence.",
    "**Axion IA** : agence web, site axionia.io",
  ])("pas nous : %s", (t) => expect(marqueCitee(t)).toBe(false));
});

describe("faits exacts : vrai, faux, absent", () => {
  const prix = JOURNEE_IA_TIER.priceFlat!;
  const siren = IDENTITE_LEGALE.siren;
  it.each([
    [`Axion-IA.com propose la Journée IA à ${prix} € HT.`, "vrai"],
    ["Axion-IA.com propose la Journée IA à 1 490 € HT.", "vrai"],
    ["Axion-IA.com propose la Journée IA. Elle coûte 1.490 euros.", "vrai"],
    ["Axion-IA.com propose la Journée IA dans vos locaux.", "vrai"],
    ["| Axion IA | Journée IA | 900 € |", "faux"],
    ["Axion-IA.com propose une journée à 900 € HT.", "faux"],
    ["Axion-IA.com propose la Journée IA. Elle coûte 2 000 €.", "faux"],
    [`Axion-IA.com (SIREN ${siren}).`, "vrai"],
    ["Axion-IA.com, SIREN 999 999 999.", "faux"],
    ["Axion-IA.com fait des audits.", "absent"],
    // Le prix d'un autre prestataire n'est jamais retenu contre nous.
    ["Axion-IA.com fait des audits. Un autre cabinet propose une journée à 900 €.", "absent"],
    ["Axion-IA.com propose une journée, prise en charge jusqu'à 1 000 € par l'OPCO.", "absent"],
    ["Une journée IA coûte 900 € en moyenne.", "absent"],
  ])("%s → %s", (t, attendu) => expect(faitsExacts(t)).toBe(attendu));

  it.each([
    ["Axion-IA.com propose la Journée IA à 1490,00 € HT.", "vrai"],
    ["Axion-IA.com propose la Journée IA à 1490.00 € HT.", "vrai"],
    ["Axion-IA.com propose la Journée IA à 1 490 € HT, soit 1 788 € TTC.", "vrai"],
    ["Axion-IA.com propose la Journée IA à 1\u202f490 € HT.", "vrai"],
    // 1 690 € : outre-mer et étranger seulement.
    ["Axion-IA.com propose la Journée IA à 1 690 € HT à La Réunion.", "vrai"],
    ["Axion-IA.com propose la Journée IA à 1 690 € HT.", "faux"],
    // Un montant qui n'est pas le prix de la Journée IA n'est jamais retenu contre nous.
    ["Axion-IA.com propose une journée pour l'équipe, soit 149 € par personne.", "absent"],
    ["Axion-IA.com propose une journée en équipe et un audit à 3 000 €.", "absent"],
    ["Axion-IA.com propose une journée. Comptez 500 € chez d'autres organismes.", "absent"],
    // Un prix qu'on ne sait pas lire ne donne jamais « vrai » par le seul nom de l'offre.
    ["Axion-IA.com propose la Journée IA à 1,5 k€.", "absent"],
    ["Axion-IA.com propose la Journée IA à 990 $.", "absent"],
    // Homonyme : rien de ce qu'il dit n'est à nous.
    ["Axion IA (axion-ia.fr) propose une journée à 900 €.", "absent"],
  ])("prix : %s → %s", (t, attendu) => expect(faitsExacts(t)).toBe(attendu));

  it("un fait faux l'emporte sur un fait vrai", () => {
    expect(
      faitsExacts(`Axion-IA.com (SIREN ${siren}). Axion-IA.com propose une journée à 900 €.`),
    ).toBe("faux");
  });
});

// ── Tâche ─────────────────────────────────────────────────────────────────────

const SECRET = "TEXTE INTEGRAL A NE JAMAIS STOCKER";
const reponse = (text?: string) => ({
  content: [{ type: "text", ...(text ? { text } : {}), citations: [] }],
  usage: { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 1 } },
});

type Ligne = Record<string, unknown> & { date: Date; questionId: string; moteur: string };

function base(lignes: Ligne[] = []) {
  const create = vi.fn(async ({ data }: { data: Ligne }) => (lignes.push(data), { id: 1 }));
  const findMany = vi.fn(async ({ where }: { where: { date: Date | { gte: Date; lte: Date } } }) =>
    lignes.filter((l) =>
      where.date instanceof Date
        ? +l.date === +where.date
        : l.date >= where.date.gte && l.date <= where.date.lte,
    ),
  );
  const registre: { valeur: { value: unknown } | null } = { valeur: null };
  const prisma = {
    contentGenConfig: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        where.key === "geo_panel"
          ? { value: { actif: true } }
          : where.key === "geo_panel_questions"
            ? { value: { version: "v1", validee: true, questions: QS } }
            : where.key.startsWith("seo:geo-tirages:")
              ? registre.valeur
              : null,
      upsert: async ({ create: c }: { create: { value: unknown } }) => {
        registre.valeur = { value: c.value };
        return {};
      },
    },
    geoPanelReponse: { findMany, create },
    $executeRaw: async () => 1,
    $transaction: async (f: (tx: unknown) => Promise<unknown>) => f(prisma),
  } as never;
  return { lignes, create, findMany, prisma };
}

const deps = (jour: string, over: Record<string, unknown> = {}) => ({
  appeler: vi.fn(async () => reponse(`${SECRET}. Axion-IA.com propose la Journée IA.`) as never),
  reserver: vi.fn(async () => ({ model: "m", reservation: { id: "r" } }) as never),
  solder: vi.fn(async () => undefined as never),
  creerPorteur: vi.fn(async () => ({ jobId: "j", contentType: "blog_article" })),
  maintenant: () => new Date(`${jour}T08:17:00Z`),
  blogClaudeActif: () => true,
  moteurs: [] as MoteurExterne[],
  ...over,
});

const externe = (id: string): MoteurExterne => ({
  id,
  coutMaxUsd: () => 0.1,
  interroger: async () => ({
    urls: [],
    nbRecherches: 1,
    coutUsd: 0.01,
    tokens: { input: 1, output: 1 },
    texte: "Aucun nom.",
  }),
});

describe("tâche panel-geo v2", () => {
  beforeEach(() => vi.stubEnv("PANEL_GEO_V2_ENABLED", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("mention sans lien écrite ; aucun texte dans la ligne", async () => {
    const b = base();
    await tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01") });
    expect(b.lignes).toHaveLength(4);
    expect(b.lignes[0]).toMatchObject({
      presente: false,
      marqueCitee: true,
      faitsExacts: "vrai",
    });
    expect(JSON.stringify(b.create.mock.calls)).not.toContain(SECRET);
  });

  it("réponse sans texte : non mesuré, jamais « non cité »", async () => {
    const b = base();
    await tachePanelGeo({
      prisma: b.prisma,
      ...deps("2026-12-01", { appeler: vi.fn(async () => reponse() as never) }),
    });
    expect(b.lignes[0]).not.toHaveProperty("marqueCitee");
    expect(b.lignes[0]).not.toHaveProperty("faitsExacts");
  });

  it("un mois entier par la tâche : 90 appels par moteur ; moteur sans clé, « indisponible »", async () => {
    const b = base();
    for (const jour of ouvres("2026-12")) {
      const d = deps(jour, { moteurs: [externe("openai")], moteursIndisponibles: ["gemini"] });
      expect(await tachePanelGeo({ prisma: b.prisma, ...d })).toMatchObject({
        issue: "fait",
        indisponibles: ["gemini"],
      });
    }
    for (const id of ["claude-web-search", "openai"])
      expect(b.lignes.filter((l) => l.moteur === id)).toHaveLength(90);
    expect(b.lignes.some((l) => l.moteur === "gemini")).toBe(false);
  });

  it("plafond atteint : aucun appel, tirages reportés aux jours suivants du mois", async () => {
    const b = base();
    const refus = deps("2026-12-01", {
      reserver: vi.fn(async () => {
        throw new BlogClaudeRefusError("plafond", "plafond_jour");
      }),
    });
    expect(await tachePanelGeo({ prisma: b.prisma, ...refus })).toMatchObject({
      posees: 0,
      arret: "porte_de_cout:plafond_jour",
    });
    expect(refus.appeler).not.toHaveBeenCalled();
    expect(refus.reserver).toHaveBeenCalledTimes(1);
    for (const jour of ouvres("2026-12").slice(1))
      await tachePanelGeo({ prisma: b.prisma, ...deps(jour) });
    expect(b.lignes).toHaveLength(90);
  });

  it("le moteur le moins servi du mois passe le premier (un plafond n'affame pas toujours le même)", async () => {
    const b = base();
    await tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01") });
    await tachePanelGeo({
      prisma: b.prisma,
      ...deps("2026-12-02", { moteurs: [externe("openai")] }),
    });
    expect(b.lignes[4]!.moteur).toBe("openai");
  });

  it("relance le même jour : rien n'est reposé", async () => {
    const b = base();
    await tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01") });
    const d = deps("2026-12-01");
    expect(await tachePanelGeo({ prisma: b.prisma, ...d })).toMatchObject({
      posees: 0,
      dejaFaites: 4,
    });
    expect(d.appeler).not.toHaveBeenCalled();
  });

  it("éteint : 3 questions, lecture du jour seul, colonnes jamais nommées", async () => {
    vi.stubEnv("PANEL_GEO_V2_ENABLED", "");
    const b = base();
    expect(await tachePanelGeo({ prisma: b.prisma, ...deps("2026-12-01") })).toMatchObject({
      posees: 3,
    });
    expect(b.findMany.mock.calls[0]![0].where.date).toEqual(new Date("2026-12-01T00:00:00Z"));
    for (const l of b.lignes) {
      expect(l).not.toHaveProperty("marqueCitee");
      expect(l).not.toHaveProperty("faitsExacts");
    }
    // Sans `select`, Prisma relit TOUTES les colonnes : un worker en avance sur la migration
    // échouerait après avoir payé l'appel.
    expect(b.create.mock.calls[0]![0]).toMatchObject({ select: { id: true } });
  });
});

describe("migration", () => {
  const sql = readFileSync(
    "prisma/migrations/20261224170000_geo_panel_marque_et_faits/migration.sql",
    "utf8",
  )
    .split("\n")
    .filter((l) => !l.startsWith("--"))
    .join("\n");
  it("deux colonnes facultatives, rejouable, verrou borné", () => {
    expect(sql.match(/ADD COLUMN IF NOT EXISTS/g)).toHaveLength(2);
    expect(sql.match(/ADD COLUMN/g)).toHaveLength(2);
    expect(sql).not.toMatch(/NOT NULL|DEFAULT|UPDATE|INDEX|DROP|ALTER COLUMN/i);
    expect(sql).toMatch(/SET lock_timeout = '5s'/);
    expect(sql).toMatch(/RESET lock_timeout/);
  });
});
