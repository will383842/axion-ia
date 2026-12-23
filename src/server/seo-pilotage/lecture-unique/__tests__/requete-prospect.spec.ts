import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  JOURS_ESTIMATION,
  LIMITE_LIGNES,
  estimerProspectsParRequete,
  lireDemandesParPageArrivee,
  lireRequeteProspect,
  normaliserChemin,
  type ClicsRequetePage,
} from "../requete-prospect";

const ligne = (
  requete: string,
  chemin: string,
  clics: number,
  impressions = 100,
): ClicsRequetePage => ({
  requete,
  chemin,
  clics,
  impressions,
});

describe("estimerProspectsParRequete", () => {
  it("répartit les demandes d'une page au prorata des clics, toujours marqué « estimé »", () => {
    const r = estimerProspectsParRequete(
      [
        ligne("formation ia entreprise", "/fr/formation", 30),
        ligne("cours ia", "/fr/formation", 10),
      ],
      [{ chemin: "/fr/formation", demandes: 8 }],
    );
    expect(r.estime).toBe(true);
    expect(r.demandesAttribuees).toBe(8);
    expect(r.lignes).toEqual([
      { requete: "formation ia entreprise", clics: 30, prospectsEstimes: 6, estime: true },
    ]);
    // « cours ia » : 2 prospects estimés < 3 → sous le seuil, jamais détaillé.
    expect(r.sousSeuil).toBe("moins de 3");
    expect(r.vide).toBe(false);
  });

  it("une requête à moins de 3 clics n'est JAMAIS nommée, même avec ≈ 3 prospects estimés", () => {
    const r = estimerProspectsParRequete(
      [ligne("nom d'une société", "/fr/x", 1, 50), ligne("autre", "/fr/x", 1, 50)],
      [{ chemin: "/fr/x", demandes: 6 }],
    );
    expect(r.lignes).toEqual([]);
  });

  it("l'estimation d'une requête est plafonnée à ses clics (10 demandes, 1 clic ≠ ≈ 10 prospects)", () => {
    const r = estimerProspectsParRequete(
      [ligne("seule", "/fr/y", 4, 100)],
      [{ chemin: "/fr/y", demandes: 10 }],
    );
    expect(r.lignes[0]?.prospectsEstimes).toBe(4);
  });

  it("zéro demande reste 0, jamais « moins de 3 » ; 1 ou 2 est masqué", () => {
    expect(estimerProspectsParRequete([], []).demandesAttribuees).toBe(0);
    expect(estimerProspectsParRequete([], [{ chemin: "/a", demandes: 2 }]).demandesAttribuees).toBe(
      "moins de 3",
    );
    expect(
      estimerProspectsParRequete([ligne("q", "/a", 5)], [{ chemin: "/b", demandes: 5 }]).sousSeuil,
    ).toBe("moins de 3");
  });

  it("une page à 1 ou 2 demandes n'est jamais répartie (seuil « moins de 3 »)", () => {
    const r = estimerProspectsParRequete(
      [ligne("devis ia", "/fr/devis", 50)],
      [{ chemin: "/fr/devis", demandes: 2 }],
    );
    expect(r.lignes).toEqual([]);
    expect(r.demandesAttribuees).toBe("moins de 3");
  });

  it("additionne les pages d'une même requête et normalise les chemins (barre finale, requête, ancre)", () => {
    const r = estimerProspectsParRequete(
      [ligne("ia pme", "/fr/a", 10), ligne("ia pme", "/fr/b", 10)],
      [
        { chemin: "/fr/a/", demandes: 3 },
        { chemin: "/fr/b?utm=x#haut", demandes: 3 },
      ],
    );
    expect(r.lignes[0]).toMatchObject({ requete: "ia pme", clics: 20, prospectsEstimes: 6 });
    expect(normaliserChemin("/")).toBe("/");
    expect(normaliserChemin("/fr/x//")).toBe("/fr/x");
  });

  it("écarte les requêtes rares (< 3 affichages) et celles qui portent un mot interdit", () => {
    const r = estimerProspectsParRequete(
      [
        ligne("rare", "/fr/p", 5, 2),
        ligne("formation ia qualiopi", "/fr/p", 5, 100),
        ligne("ia pme", "/fr/p", 10, 100),
      ],
      [{ chemin: "/fr/p", demandes: 6 }],
    );
    expect(r.lignes.map((l) => l.requete)).toEqual(["ia pme"]);
    // La répartition se fait entre les requêtes retenues seulement.
    expect(r.lignes[0]!.prospectsEstimes).toBe(6);
  });

  it("ne met plus Grenoble de côté", () => {
    const r = estimerProspectsParRequete(
      [ligne("formation ia grenoble", "/fr/p", 10, 100)],
      [{ chemin: "/fr/p", demandes: 4 }],
    );
    expect(r.lignes.map((l) => l.requete)).toEqual(["formation ia grenoble"]);
  });

  it("sans demande attribuée : vide, jamais un faux zéro de prospects", () => {
    const r = estimerProspectsParRequete([ligne("ia pme", "/fr/p", 5)], []);
    expect(r.vide).toBe(true);
    expect(r.lignes).toEqual([]);
    expect(r.demandesAttribuees).toBe(0); // 0 = 0, aligné sur l'onglet Prospects
  });

  it("aucune clé personnelle dans la sortie (comptes par requête seulement)", () => {
    const r = estimerProspectsParRequete(
      [ligne("ia pme", "/fr/p", 5)],
      [{ chemin: "/fr/p", demandes: 6 }],
    );
    expect(Object.keys(r).sort()).toEqual(
      ["demandesAttribuees", "estime", "jours", "lignes", "sousSeuil", "vide"].sort(),
    );
    expect(Object.keys(r.lignes[0]!).sort()).toEqual(
      ["clics", "estime", "prospectsEstimes", "requete"].sort(),
    );
    expect(r.jours).toBe(JOURS_ESTIMATION);
  });

  it("le code de lecture ne touche à aucune colonne de contact ni d'identification", () => {
    const src = readFileSync(path.resolve(__dirname, "../requete-prospect.ts"), "utf8");
    // Le commentaire d'en-tête parle de ces colonnes pour dire qu'on ne les lit pas : on teste le code.
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    for (const interdit of [
      "contact_name",
      "contact_email",
      "contact_phone",
      "contactName",
      "contactEmail",
      "contactPhone",
      "ip_hash",
      "ipHash",
      "ip_address",
      "user_agent",
      "userAgent",
      "referer",
      "SELECT *",
    ]) {
      expect(code, interdit).not.toContain(interdit);
    }
  });
});

describe("lectures", () => {
  it("additionne rendez-vous et formulaires par page d'arrivée", async () => {
    const db = {
      rendezVousArrivee: {
        groupBy: async () => [{ pageArrivee: "/fr/a", _count: { _all: 2 } }],
      },
      $queryRaw: async () => [
        { chemin: "/fr/a", n: BigInt(3) },
        { chemin: null, n: 9 },
      ],
    } as never;
    expect(await lireDemandesParPageArrivee(db, new Date())).toEqual([
      { chemin: "/fr/a", demandes: 2 },
      { chemin: "/fr/a", demandes: 3 },
    ]);
  });

  it("seules les arrivées du canal google sont comptées (rendez-vous et formulaires)", async () => {
    let filtreRdv: unknown;
    let sql = "";
    const db = {
      rendezVousArrivee: {
        groupBy: async (a: { where: unknown }) => {
          filtreRdv = a.where;
          return [];
        },
      },
      $queryRaw: async (s: TemplateStringsArray) => {
        sql = s.join("?");
        return [];
      },
    } as never;
    await lireDemandesParPageArrivee(db, new Date());
    expect(filtreRdv).toMatchObject({ canalArrivee: "google" });
    expect(sql).toContain("'ca' = 'google'");
  });

  it("plafond de lecture atteint : erreur (« indisponible »), jamais une coupe muette", async () => {
    const db = {
      gscPageRequeteJour: {
        groupBy: async () =>
          Array.from({ length: LIMITE_LIGNES }, (_, i) => ({
            requeteId: i,
            chemin: "/p",
            _sum: { clics: 1, impressions: 5 },
          })),
      },
      gscRequete: { findMany: async () => [] },
      rendezVousArrivee: { groupBy: async () => [] },
      $queryRaw: async () => [],
    } as never;
    await expect(lireRequeteProspect(db, new Date())).rejects.toThrow("incomplète");
  });

  it("lecture complète : requêtes jointes par identifiant, estimation rendue", async () => {
    const db = {
      gscPageRequeteJour: {
        groupBy: async () => [
          { requeteId: 1, chemin: "/fr/p", _sum: { clics: 10, impressions: 100 } },
          { requeteId: 99, chemin: "/fr/p", _sum: { clics: 10, impressions: 100 } },
        ],
      },
      gscRequete: { findMany: async () => [{ id: 1, texte: "ia pme" }] },
      rendezVousArrivee: { groupBy: async () => [{ pageArrivee: "/fr/p", _count: { _all: 4 } }] },
      $queryRaw: async () => [],
    } as never;
    const r = await lireRequeteProspect(db, new Date("2026-12-08T10:00:00Z"));
    expect(r.lignes).toEqual([{ requete: "ia pme", clics: 10, prospectsEstimes: 4, estime: true }]);
  });

  it("une panne remonte l'erreur (l'écran dit « indisponible »)", async () => {
    const db = {
      gscPageRequeteJour: {
        groupBy: async () => {
          throw new Error("panne");
        },
      },
      gscRequete: { findMany: async () => [] },
      rendezVousArrivee: { groupBy: async () => [] },
      $queryRaw: async () => [],
    } as never;
    await expect(lireRequeteProspect(db, new Date())).rejects.toThrow("panne");
  });
});
