/** K10 (V2-8) : tâche hebdomadaire, écriture dans SeoOpportunite (détecteur « m »). */
import { describe, it, expect } from "vitest";
import { tachePropositionsMotifs, propositionsMotifsActif } from "../tache";

const ENV = { SEO_PROPOSITIONS_MOTIFS_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };
const NOW = new Date("2026-12-14T11:17:00Z"); // lundi

interface Opp {
  semaine: Date;
  detecteur: string;
  cible: string;
  etat: string;
  priorite: number;
  details: unknown;
}

function faux(inventaire: unknown[], erreur?: unknown) {
  const appels = { n: 0 };
  const lignes: Opp[] = [];
  const g = () => {
    appels.n += 1;
    if (erreur) throw erreur;
  };
  const prisma = {
    seoUrlConnue: { findMany: async () => (g(), inventaire) },
    articleSlugHistory: { findMany: async () => (g(), []) },
    contentGenConfig: { findUnique: async () => (g(), null) },
    seoOpportunite: {
      findMany: async () => (
        g(),
        lignes.filter((l) => l.etat !== "ouverte").map((l) => ({ cible: l.cible }))
      ),
      upsert: async (a: {
        where: { semaine_detecteur_cible: { semaine: Date; detecteur: string; cible: string } };
        create: Opp;
        update: Partial<Opp>;
      }) => {
        g();
        const k = a.where.semaine_detecteur_cible;
        const e = lignes.find(
          (l) =>
            l.semaine.getTime() === k.semaine.getTime() &&
            l.detecteur === k.detecteur &&
            l.cible === k.cible,
        );
        if (e) Object.assign(e, a.update);
        else lignes.push({ ...a.create, etat: a.create.etat ?? "ouverte" });
        return {};
      },
    },
  };
  return { prisma, appels, lignes };
}

const ligne = (chemin: string, o: Record<string, unknown> = {}) => ({
  chemin,
  famille: "faq_track_b",
  etatAttendu: "noindex_voulu",
  dernierCode: "noindex",
  codeChangeLe: null,
  creeLe: new Date("2026-10-01T00:00:00Z"),
  vuGscPerfLe: null,
  statutHttp: null,
  ...o,
});

describe("tachePropositionsMotifs", () => {
  it("éteint ⇒ aucun appel", async () => {
    const f = faux([ligne("/fr/faq/a")]);
    const r = await tachePropositionsMotifs({
      prisma: f.prisma as never,
      env: {},
      maintenant: () => NOW,
    });
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(f.appels.n).toBe(0);
    expect(propositionsMotifsActif(ENV)).toBe(true);
    expect(propositionsMotifsActif({ SEO_PROPOSITIONS_MOTIFS_ENABLED: "true" })).toBe(false);
  });

  it("table absente ⇒ saute", async () => {
    const f = faux([], { code: "P2021" });
    const r = await tachePropositionsMotifs({
      prisma: f.prisma as never,
      env: ENV,
      maintenant: () => NOW,
    });
    expect(r).toEqual({ issue: "saute", motif: "table_absente" });
  });

  it("écrit des lignes « m » ouvertes, détail sans clé ni donnée personnelle", async () => {
    const f = faux([ligne("/fr/faq/a"), ligne("/fr/faq/b")]);
    const r = await tachePropositionsMotifs({
      prisma: f.prisma as never,
      env: ENV,
      maintenant: () => NOW,
    });
    expect(r.issue).toBe("fait");
    expect(f.lignes).toHaveLength(1);
    const l = f.lignes[0]!;
    expect(l.detecteur).toBe("m");
    expect(l.etat).toBe("ouverte");
    expect((l.details as { action: string }).action).toBe("decision_will_1");
    expect(l.semaine.toISOString().slice(0, 10)).toBe("2026-12-14");
  });

  it("R10 : gabarits de titre proposés seulement si l'instantané est frais (≤ 3 jours)", async () => {
    const instantane = (joursAvant: number) => ({
      version: 1,
      calculeLe: new Date(NOW.getTime() - joursAvant * 86_400_000).toISOString(),
      annee: 2026,
      pagesAnalysees: 6,
      familles: {},
      gabarits: [
        {
          famille: "villes",
          gabarit: "/fr/gabarit-invente/[ville]",
          modele: "Formation inventée à … | Exemple",
          pages: 6,
          exemples: ["/fr/gabarit-invente/brissac"],
        },
      ],
    });
    const titres = async (joursAvant: number) => {
      const f = faux([]);
      f.prisma.contentGenConfig.findUnique = async () =>
        ({ value: instantane(joursAvant) }) as never;
      await tachePropositionsMotifs({ prisma: f.prisma as never, env: ENV, maintenant: () => NOW });
      return f.lignes.map((l) => l.cible);
    };
    expect(await titres(1)).toEqual(["reecrire_titres:/fr/gabarit-invente/[ville]"]);
    expect(await titres(10)).toEqual([]);
  });

  it("une décision humaine survit au recalcul (l'état n'est jamais réécrit)", async () => {
    const f = faux([ligne("/fr/faq/a")]);
    const d = { prisma: f.prisma as never, env: ENV, maintenant: () => NOW };
    await tachePropositionsMotifs(d);
    f.lignes[0]!.etat = "ecartee";
    await tachePropositionsMotifs(d);
    expect(f.lignes).toHaveLength(1);
    expect(f.lignes[0]!.etat).toBe("ecartee");
  });
});
