import { describe, expect, it, vi } from "vitest";
import { declarerIntention, type PortsDeclaration } from "../declarer-intention";
import { cleIntention } from "../intentions-registre";
import { prefixeReservation } from "../contexte-reel";
import { completerContexteReel } from "../contexte-reel";
import { evaluerB05 } from "../criteres/intention";

type Ligne = {
  requeteNormalisee: string;
  etat: string;
  pageProprietaire: string | null;
  source: string | null;
};

function ports(initial: Ligne[] = [], proprietaire: string | null | "panne" = null) {
  const table = new Map(initial.map((l) => [l.requeteNormalisee, { ...l }]));
  const p: PortsDeclaration = {
    pageProprietaire: async () => {
      if (proprietaire === "panne") throw new Error("carte illisible");
      return proprietaire;
    },
    lire: async (cle) => table.get(cle) ?? null,
    creer: vi.fn(async (l) => {
      if (table.has(l.requeteNormalisee)) return "deja_presente" as const;
      table.set(l.requeteNormalisee, { ...l });
      return "cree" as const;
    }),
    reserverSiLibre: vi.fn(async (cle, source) => {
      const l = table.get(cle);
      if (!l || l.etat !== "libre") return false;
      l.etat = "reservee";
      l.source = source;
      return true;
    }),
  };
  return { p, table };
}

const K = cleIntention("former équipe ia");
const lireIntention = (table: Map<string, Ligne>) => async (cle: string) => table.get(cle) ?? null;

async function b05(table: Map<string, Ligne>, jobId: string, motCle: string) {
  const x = await completerContexteReel(
    { hotesInternes: [] } as never,
    { jobId, contenu: { corpsHtml: "<p>x</p>" } as never, sortie: { primaryKeyword: motCle } },
    {
      pageProprietaire: async () => null,
      lireIntention: lireIntention(table),
      voisins: async () => [],
      testerLien: async () => "sain",
    },
  );
  return evaluerB05({} as never, x);
}

describe("declarerIntention (B05)", () => {
  it("intention absente : la déclare réservée pour CE job, et B05 passe", async () => {
    const { p, table } = ports();
    const r = await declarerIntention(p, { jobId: "j1", motCle: "Former une équipe à l'IA" });
    expect(r.issue).toBe("declaree");
    expect([...table.values()][0]).toMatchObject({
      etat: "reservee",
      source: prefixeReservation("j1"),
    });
    expect((await b05(table, "j1", "Former une équipe à l'IA")).statut).toBe("ok");
  });

  it("idempotent : une seconde déclaration par le même job n'écrit rien", async () => {
    const { p } = ports();
    await declarerIntention(p, { jobId: "j1", motCle: "former équipe ia" });
    const r = await declarerIntention(p, { jobId: "j1", motCle: "former équipe ia" });
    expect(r.issue).toBe("deja_a_ce_job");
    expect(p.creer).toHaveBeenCalledOnce();
  });

  it("DEUX contenus, même intention : le second est refusé par la porte, jamais réservé", async () => {
    const { p, table } = ports();
    await declarerIntention(p, { jobId: "j1", motCle: "former équipe ia" });
    const r2 = await declarerIntention(p, { jobId: "j2", motCle: "Former équipe IA" });
    expect(r2.issue).toBe("conflit");
    expect((await b05(table, "j2", "former équipe ia")).statut).toBe("echec");
    expect((await b05(table, "j1", "former équipe ia")).statut).toBe("ok");
  });

  it("intention libre au registre : réservée pour le job", async () => {
    const { p, table } = ports([
      {
        requeteNormalisee: K,
        etat: "libre",
        pageProprietaire: null,
        source: null,
      },
    ]);
    expect((await declarerIntention(p, { jobId: "j1", motCle: "former équipe ia" })).issue).toBe(
      "declaree",
    );
    expect(table.get(K)?.source).toBe(prefixeReservation("j1"));
  });

  it("déjà servie par une page : écrite `couverte` (la porte refuse), jamais réservée", async () => {
    const { p, table } = ports([], "/fr/blog/former-equipe-ia");
    const r = await declarerIntention(p, { jobId: "j1", motCle: "former équipe ia" });
    expect(r.issue).toBe("couverte");
    expect(table.get(K)).toMatchObject({
      etat: "couverte",
      pageProprietaire: "/fr/blog/former-equipe-ia",
    });
    expect((await b05(table, "j1", "former équipe ia")).statut).toBe("echec");
  });

  it("carte illisible : rien n'est écrit (échec fermé), la porte garde « absente »", async () => {
    const { p, table } = ports([], "panne");
    const r = await declarerIntention(p, { jobId: "j1", motCle: "former équipe ia" });
    expect(r.issue).toBe("indisponible");
    expect(table.size).toBe(0);
  });

  it("ne touche jamais `couverte`, `a_fusionner` ni la réservation d'un autre", async () => {
    for (const etat of ["couverte", "a_fusionner", "reservee"]) {
      const { p, table } = ports([
        { requeteNormalisee: "x y", etat, pageProprietaire: "/fr/p", source: "porte:autre" },
      ]);
      const r = await declarerIntention(p, { jobId: "j1", motCle: "x y" });
      expect(r.issue).toBe("conflit");
      expect(table.get("x y")?.etat).toBe(etat);
    }
  });

  it("mot-clé vide ou trop long : non déclarable", async () => {
    const { p } = ports();
    expect((await declarerIntention(p, { jobId: "j1", motCle: "  " })).issue).toBe(
      "non_declarable",
    );
    expect((await declarerIntention(p, { jobId: "j1", motCle: "a".repeat(400) })).issue).toBe(
      "non_declarable",
    );
  });
});
