// P-mesure-9 : valeur commerciale par page d'arrivée (tenu, devis, Journée IA signée). Sommes seules,
// cases < 3 masquées y compris par soustraction, aucune donnée personnelle, éteint par défaut.
import { describe, expect, it, vi } from "vitest";
import { lireProspects, protegerEntonnoir } from "../prospects";

const MAINTENANT = new Date("2026-12-23T12:00:00Z");
const ALLUME = { PROSPECTS_VALEUR_ENABLED: "true" };
const AVANT = new Date("2026-11-01T10:00:00Z");

interface Personne {
  readonly page: string | null;
  readonly email?: string;
  readonly client?: string;
  readonly issue?: "eu_lieu" | "absent";
  readonly devis?: boolean;
  readonly signee?: boolean;
  readonly type?: string;
  readonly test?: boolean;
}

function base(personnes: ReadonlyArray<Personne>) {
  const uri = (i: number) => `uri-${i}`;
  const vide = vi.fn(async () => []);
  const arrivees = vi.fn(async () =>
    personnes.map((p, i) => ({ eventUri: uri(i), pageArrivee: p.page, createdAt: AVANT })),
  );
  const db = {
    contentGenConfig: { findUnique: vi.fn(async () => null) },
    submission: { groupBy: vide },
    rendezVousArrivee: { groupBy: vide, findMany: arrivees },
    calendlyEvent: {
      findMany: vi.fn(async () =>
        personnes.map((p, i) => ({
          id: `ev-${i}`,
          eventUri: uri(i),
          inviteeEmail: p.email ?? `p${i}@exemple.test`,
          status: "scheduled",
          typeRendezVous: p.type ?? "echange_projet",
          suivi: p.issue ? { issue: p.issue } : null,
        })),
      ),
    },
    rencontre: {
      findMany: vi.fn(async () =>
        personnes.flatMap((p, i) =>
          p.client
            ? [
                {
                  calendlyEventUri: uri(i),
                  clientId: p.client,
                  rattachementStatut: "valide",
                  statut: null,
                  estTestInterne: p.test === true,
                  suivi: null,
                },
              ]
            : [],
        ),
      ),
    },
    clientTestInterne: { findMany: vide },
    devis: {
      findMany: vi.fn(async () =>
        personnes.flatMap((p) =>
          p.client && (p.devis || p.signee)
            ? [
                {
                  clientId: p.client,
                  sentAt: new Date("2026-11-05T00:00:00Z"),
                  acceptedAt: p.signee ? new Date("2026-11-10T00:00:00Z") : null,
                  journeeIa: p.signee === true,
                  statut: p.signee ? "accepte" : "envoye",
                },
              ]
            : [],
        ),
      ),
    },
  };
  return { db, arrivees };
}

const lire = async (personnes: ReadonlyArray<Personne>, env: Record<string, string> = ALLUME) =>
  (await lireProspects({ prisma: base(personnes).db as never, maintenant: MAINTENANT, env }))
    .valeur;

const n = (k: number, p: Partial<Personne> & { page: string }, depart = 0): Personne[] =>
  Array.from({ length: k }, (_, i) => ({
    client: `c-${p.page}-${depart + i}`,
    issue: "eu_lieu" as const,
    ...p,
    email: `${p.page}-${depart + i}@exemple.test`,
  }));

describe("interrupteur PROSPECTS_VALEUR_ENABLED", () => {
  it("éteint par défaut : rien n'est lu", async () => {
    for (const env of [{}, { PROSPECTS_VALEUR_ENABLED: "1" }]) {
      const { db, arrivees } = base(n(5, { page: "/fr/a" }));
      const r = await lireProspects({ prisma: db as never, maintenant: MAINTENANT, env });
      expect(r.valeur).toEqual({ statut: "eteint" });
      expect(arrivees).not.toHaveBeenCalled();
    }
  });
});

describe("masquage d'une ligne", () => {
  it("masque 1 et 2, et toute différence de 1 ou 2 entre deux cases", () => {
    expect(protegerEntonnoir([9, 6, 3])).toEqual([9, 6, 3]);
    expect(protegerEntonnoir([9, 6, 0])).toEqual([9, 6, 0]);
    expect(protegerEntonnoir([2, 0, 0])).toEqual(["masque", 0, 0]);
    expect(protegerEntonnoir([9, 6, 2])).toEqual([9, 6, "masque"]);
    expect(protegerEntonnoir([9, 6, 5])).toEqual([9, 6, "masque"]);
    expect(protegerEntonnoir([9, 8, 3])).toEqual([9, "masque", 3]);
    // T − S = 1 alors que D est masqué : S doit tomber aussi.
    expect(protegerEntonnoir([5, 4, 4])).toEqual([5, "masque", "masque"]);
  });

  it("aucune paire de cases affichées ne révèle 1 ou 2 (balayage)", () => {
    for (let t = 0; t <= 9; t++)
      for (let d = 0; d <= t; d++)
        for (let s = 0; s <= d; s++) {
          const vus = protegerEntonnoir([t, d, s]).filter(
            (c): c is number => typeof c === "number",
          );
          for (const a of vus) {
            expect(a === 1 || a === 2).toBe(false);
            for (const b of vus) expect([1, 2]).not.toContain(Math.abs(a - b));
          }
        }
  });
});

describe("valeur par page d'arrivée", () => {
  it("compte tenus, devis et Journées IA signées, sans montant ni donnée personnelle", async () => {
    const r = await lire([
      ...n(3, { page: "/fr/a", signee: true }),
      ...n(3, { page: "/fr/a", devis: true }, 3),
      ...n(3, { page: "/fr/a" }, 6),
    ]);
    expect(r).toEqual({
      statut: "ok",
      lignes: [{ page: "/fr/a", tenus: 9, devis: 6, signees: 3 }],
    });
    const texte = JSON.stringify(r);
    for (const interdit of ["@", "c-/fr", "uri-", "ev-", "Cents", "€"])
      expect(texte).not.toContain(interdit);
  });

  it("deux rendez-vous d'une même personne comptent une fois, sur sa première page", async () => {
    const meme: Personne[] = Array.from({ length: 4 }, () => ({
      page: "/fr/a",
      email: "une@exemple.test",
      issue: "eu_lieu" as const,
    }));
    const r = await lire([...n(3, { page: "/fr/a" }), ...meme]);
    expect(r).toMatchObject({ lignes: [{ page: "/fr/a", tenus: 4 }] });
  });

  it("page de moins de 3 personnes, page privée, apporteur et test interne : absents", async () => {
    const r = await lire([
      ...n(2, { page: "/fr/petite" }),
      ...n(5, { page: "/fr/portail/jeton" }),
      ...n(5, { page: "/fr/apporteur", type: "apporteur" }),
      ...n(5, { page: "/fr/test", test: true }),
    ]);
    expect(r).toEqual({ statut: "ok", lignes: [] });
  });

  it("aucune issue connue ou aucun dossier : « indisponible », jamais 0", async () => {
    const sansIssue = Array.from({ length: 4 }, () => ({ page: "/fr/a" }));
    expect(await lire(sansIssue)).toMatchObject({
      lignes: [{ tenus: "indisponible", devis: "indisponible", signees: "indisponible" }],
    });
    const sansDossier = Array.from({ length: 4 }, () => ({
      page: "/fr/a",
      issue: "eu_lieu" as const,
    }));
    expect(await lire(sansDossier)).toMatchObject({
      lignes: [{ tenus: 4, devis: "indisponible", signees: "indisponible" }],
    });
  });

  it("un devis antérieur à l'arrivée n'est pas attribué à la page", async () => {
    const { db } = base(n(4, { page: "/fr/a", devis: true }));
    db.devis.findMany = vi.fn(async () =>
      [0, 1, 2, 3].map((i) => ({
        clientId: `c-/fr/a-${i}`,
        sentAt: new Date("2026-01-01T00:00:00Z"),
        acceptedAt: null,
        journeeIa: false,
        statut: "envoye",
      })),
    );
    const r = await lireProspects({ prisma: db as never, maintenant: MAINTENANT, env: ALLUME });
    expect(r.valeur).toMatchObject({ lignes: [{ tenus: 4, devis: 0, signees: 0 }] });
  });

  it("panne de lecture : indisponible", async () => {
    const { db } = base(n(4, { page: "/fr/a" }));
    db.devis.findMany = vi.fn(async () => {
      throw new Error("panne");
    });
    const r = await lireProspects({ prisma: db as never, maintenant: MAINTENANT, env: ALLUME });
    expect(r.valeur).toEqual({ statut: "indisponible" });
  });
});
