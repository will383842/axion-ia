// P-mesure-9 : valeur commerciale par page d'arrivée (tenu, devis, Journée IA signée). Sommes seules,
// cases < 3 masquées y compris par soustraction, aucune donnée personnelle, éteint par défaut.
// La fausse base APPLIQUE les filtres des requêtes : un filtre retiré doit faire rougir un test.
import { describe, expect, it, vi } from "vitest";
import { MAX_LIGNES_ENTONNOIR } from "../../lecture-unique/prospects";
import { lireProspects, protegerEntonnoir, type ValeurEcran } from "../prospects";

const MAINTENANT = new Date("2026-12-23T12:00:00Z"); // mercredi ; semaine ouverte le 21/12
const ALLUME = { PROSPECTS_VALEUR_ENABLED: "true", PROSPECTS_ARRIVEE_ENABLED: "true" };
const AVANT = new Date("2026-11-01T10:00:00Z");
const RDV = new Date("2026-11-03T10:00:00Z");
const PARTI = new Date("2026-11-05T00:00:00Z");
const SIGNE = new Date("2026-11-10T00:00:00Z");

interface Ligne {
  [k: string]: unknown;
}
interface Base {
  arrivees: Ligne[];
  evenements: Ligne[];
  rencontres: Ligne[];
  reports: Ligne[];
  devis: Ligne[];
  tests: Ligne[];
}

/** Sous-ensemble des filtres Prisma utilisés par la lecture. */
function garde(ligne: Ligne, where: Ligne | undefined): boolean {
  return Object.entries(where ?? {}).every(([champ, cond]) => {
    if (champ === "OR") return (cond as Ligne[]).some((w) => garde(ligne, w));
    const v = ligne[champ];
    const j = cond as { path?: string[]; equals?: unknown } | null;
    if (j?.path) {
      const trouve = j.path.reduce<unknown>((o, k) => (o as Ligne | undefined)?.[k], v);
      return trouve === j.equals;
    }
    if (cond === null || typeof cond !== "object" || cond instanceof Date) return v === cond;
    const c = cond as { in?: unknown[]; not?: unknown; gte?: Date; lt?: Date };
    if (c.in && !c.in.includes(v)) return false;
    if ("not" in c && v === c.not) return false;
    if (c.gte && !(v instanceof Date && v >= c.gte)) return false;
    if (c.lt && !(v instanceof Date && v < c.lt)) return false;
    return true;
  });
}

function fausseBase(donnees: Base) {
  const config = new Map<string, unknown>();
  const table = (lignes: () => Ligne[]) =>
    vi.fn(async (a: { where?: Ligne; take?: number } = {}) => {
      const r = lignes().filter((l) => garde(l, a.where));
      return a.take === undefined ? r : r.slice(0, a.take);
    });
  const vide = vi.fn(async () => [] as unknown[]);
  const db = {
    contentGenConfig: {
      findUnique: vi.fn(async (a: { where: { key: string } }) =>
        config.has(a.where.key) ? { value: config.get(a.where.key) } : null,
      ),
      create: vi.fn(async (a: { data: { key: string; value: unknown } }) => {
        if (config.has(a.data.key)) throw new Error("clé déjà prise");
        config.set(a.data.key, JSON.parse(JSON.stringify(a.data.value)));
      }),
      updateMany: vi.fn(
        async (a: {
          where: { key: string; value: { equals: unknown } };
          data: { value: unknown };
        }) => {
          if (JSON.stringify(config.get(a.where.key)) !== JSON.stringify(a.where.value.equals))
            return { count: 0 };
          config.set(a.where.key, JSON.parse(JSON.stringify(a.data.value)));
          return { count: 1 };
        },
      ),
    },
    submission: { groupBy: vide },
    rendezVousArrivee: {
      groupBy: vi.fn(async (_a: { by: string[] }) => [] as unknown[]),
      findMany: table(() =>
        [...donnees.arrivees].sort(
          (a, b) => (a["createdAt"] as Date).getTime() - (b["createdAt"] as Date).getTime(),
        ),
      ),
      findFirst: vi.fn(async () => {
        const dates = donnees.arrivees.map((a) => (a["createdAt"] as Date).getTime());
        return dates.length ? { createdAt: new Date(Math.min(...dates)) } : null;
      }),
    },
    calendlyEvent: { findMany: table(() => donnees.evenements) },
    calendlyReport: { findMany: table(() => donnees.reports) },
    rencontre: { findMany: table(() => donnees.rencontres) },
    clientTestInterne: { findMany: table(() => donnees.tests) },
    devis: { findMany: table(() => donnees.devis) },
  };
  return { db, config, donnees };
}

interface Personne {
  readonly page: string | null;
  readonly email?: string;
  readonly client?: string;
  readonly issue?: "eu_lieu" | "absent";
  readonly devis?: boolean;
  readonly signee?: boolean;
  readonly type?: string;
  readonly nom?: string;
  readonly candidature?: string;
  readonly test?: boolean;
  readonly rattachement?: "valide" | "propose";
  readonly arrivee?: Date;
  readonly rdv?: Date | null;
}

let compteur = 0;
function base(personnes: ReadonlyArray<Personne>) {
  const d: Base = {
    arrivees: [],
    evenements: [],
    rencontres: [],
    reports: [],
    devis: [],
    tests: [],
  };
  for (const p of personnes) {
    const uri = `uri-${compteur++}`;
    d.arrivees.push({ eventUri: uri, pageArrivee: p.page, createdAt: p.arrivee ?? AVANT });
    d.evenements.push({
      eventUri: uri,
      inviteeEmail: p.email ?? `${uri}@exemple.test`,
      status: "scheduled",
      startTime: p.rdv === undefined ? RDV : p.rdv,
      typeRendezVous: p.type ?? "echange_projet",
      eventTypeName: p.nom ?? "Discutons de votre projet",
      linkedJobApplicationId: p.candidature ?? null,
      suivi: p.issue ? { issue: p.issue } : null,
    });
    if (!p.client) continue;
    d.rencontres.push({
      calendlyEventUri: uri,
      clientId: p.client,
      rattachementStatut: p.rattachement ?? "valide",
      statut: null,
      estTestInterne: p.test === true,
      debutPrevu: RDV,
      suivi: null,
    });
    if (p.devis || p.signee)
      d.devis.push({
        clientId: p.client,
        sentAt: PARTI,
        acceptedAt: p.signee ? SIGNE : null,
        journeeIa: p.signee === true,
        statut: p.signee ? "accepte" : "envoye",
      });
  }
  return fausseBase(d);
}

async function ecran(
  b: ReturnType<typeof base>,
  env: Record<string, string> = ALLUME,
  maintenant: Date = MAINTENANT,
) {
  return lireProspects({ prisma: b.db as never, maintenant, env });
}
const lire = async (personnes: ReadonlyArray<Personne>, env?: Record<string, string>) =>
  (await ecran(base(personnes), env)).valeur;
const lignes = (v: ValeurEcran) => (v.statut === "ok" ? v.lignes : []);

const n = (k: number, p: Partial<Personne> & { page: string }, depart = 0): Personne[] =>
  Array.from({ length: k }, (_, i) => ({
    client: `c-${p.page}-${depart + i}`,
    issue: "eu_lieu" as const,
    ...p,
    email: `${p.page}-${depart + i}@exemple.test`,
  }));

const TOUT_INDISPONIBLE = {
  tenus: "indisponible",
  devis: "indisponible",
  signees: "indisponible",
};

describe("interrupteurs", () => {
  it("éteint par défaut : aucune requête de plus", async () => {
    for (const env of [{}, { PROSPECTS_VALEUR_ENABLED: "1" }]) {
      const b = base(n(5, { page: "/fr/a" }));
      expect((await ecran(b, env)).valeur).toEqual({ statut: "eteint" });
      for (const lecture of [
        b.db.rendezVousArrivee.findMany,
        b.db.rendezVousArrivee.findFirst,
        b.db.calendlyEvent.findMany,
        b.db.calendlyReport.findMany,
        b.db.rencontre.findMany,
        b.db.devis.findMany,
        b.db.contentGenConfig.create,
        b.db.contentGenConfig.updateMany,
      ])
        expect(lecture).not.toHaveBeenCalled();
      // Une seule lecture de réglage : l'instantané des pages d'arrivée, qui existait déjà.
      expect(b.db.contentGenConfig.findUnique).toHaveBeenCalledTimes(1);
    }
  });

  it("suivi des arrivées éteint : le dit, sans affirmer qu'aucune page n'a amené personne", async () => {
    const b = base(n(5, { page: "/fr/a" }));
    expect((await ecran(b, { PROSPECTS_VALEUR_ENABLED: "true" })).valeur).toEqual({
      statut: "suivi_eteint",
    });
    expect(b.db.rendezVousArrivee.findMany).not.toHaveBeenCalled();
  });

  it("historique de moins de 90 jours : « relevé depuis le … » ; au-delà, rien", async () => {
    expect(await lire(n(3, { page: "/fr/a" }))).toMatchObject({ depuisLe: "2026-11-01" });
    const vieux = new Date("2026-06-01T00:00:00Z");
    expect(await lire(n(3, { page: "/fr/a", arrivee: vieux }))).toMatchObject({ depuisLe: null });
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
    expect(protegerEntonnoir([5, 4, 4])).toEqual([5, "masque", "masque"]);
  });

  it("masque aussi à 1 ou 2 d'écart d'une valeur déjà visible à l'écran", () => {
    expect(protegerEntonnoir([9, 6, 3], [10])).toEqual(["masque", 6, 3]);
    expect(protegerEntonnoir([9, 6, 3], [9])).toEqual([9, 6, 3]);
    expect(protegerEntonnoir([9, 6, 0], [7, 12])).toEqual(["masque", "masque", 0]);
  });

  it("aucune paire de cases affichées ou visibles ne révèle 1 ou 2 (balayage)", () => {
    for (let v = 0; v <= 9; v++)
      for (let t = 0; t <= 9; t++)
        for (let d = 0; d <= t; d++)
          for (let s = 0; s <= d; s++) {
            const visibles = v >= 3 ? [v] : [];
            const vus = protegerEntonnoir([t, d, s], visibles).filter(
              (c): c is number => typeof c === "number",
            );
            for (const a of vus) {
              expect(a === 1 || a === 2).toBe(false);
              for (const b of [...vus, ...visibles]) expect([1, 2]).not.toContain(Math.abs(a - b));
            }
          }
  });

  it("le bloc voisin de 28 jours compte : /fr/a et /fr/a/ sont la même page", async () => {
    const b = base(n(9, { page: "/fr/a" }));
    b.db.rendezVousArrivee.groupBy = vi.fn(async (a: { by: string[] }) =>
      a.by[0] === "pageArrivee" ? [{ pageArrivee: "/fr/a/", _count: { _all: 8 } }] : [],
    );
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ tenus: "masque" });
  });

  it("l'écart avec les personnes arrivées masque aussi (1 personne non reçue)", async () => {
    const r = await lire([
      ...n(8, { page: "/fr/a" }),
      ...n(1, { page: "/fr/a", issue: "absent" }, 8),
    ]);
    expect(lignes(r)[0]).toMatchObject({ tenus: "masque" });
  });
});

describe("valeur par page d'arrivée", () => {
  const neuf = () => [
    ...n(3, { page: "/fr/a", signee: true }),
    ...n(3, { page: "/fr/a", devis: true }, 3),
    ...n(3, { page: "/fr/a" }, 6),
  ];

  it("compte tenus, devis et Journées IA signées, sans montant ni donnée personnelle", async () => {
    const r = await lire(neuf());
    expect(lignes(r)).toEqual([{ page: "/fr/a", tenus: 9, devis: 6, signees: 3 }]);
    const texte = JSON.stringify(r);
    for (const interdit of ["@", "c-/fr", "uri-", "Cents", "€"])
      expect(texte).not.toContain(interdit);
  });

  it("une signature transformée en convention compte ; signée avant l'arrivée, non", async () => {
    const b = base(neuf());
    for (const d of b.donnees.devis) if (d["journeeIa"]) d["statut"] = "transforme_convention";
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ signees: 3 });
    const b2 = base(neuf());
    for (const d of b2.donnees.devis)
      if (d["journeeIa"]) d["acceptedAt"] = new Date("2026-10-01T00:00:00Z");
    expect(lignes((await ecran(b2)).valeur)[0]).toMatchObject({ devis: 6, signees: 0 });
  });

  it("devis envoyé avant l'arrivée : non attribué, même accepté après ; sans envoi daté, l'acceptation", async () => {
    const b = base(neuf());
    for (const d of b.donnees.devis) d["sentAt"] = new Date("2026-10-01T00:00:00Z");
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ devis: 0, signees: 0 });
    const b2 = base(neuf());
    for (const d of b2.donnees.devis) if (d["journeeIa"]) d["sentAt"] = null;
    expect(lignes((await ecran(b2)).valeur)[0]).toMatchObject({ devis: 6, signees: 3 });
  });

  it("un devis au brouillon ne compte pas", async () => {
    const b = base(neuf());
    for (const d of b.donnees.devis) d["statut"] = "brouillon";
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ devis: 0, signees: 0 });
  });

  it("personne sur sa PREMIÈRE page : pages et dates différentes", async () => {
    const tard = new Date("2026-11-20T00:00:00Z");
    const personnes = [0, 1, 2].flatMap((i) => [
      {
        page: "/fr/seconde",
        email: `x${i}@exemple.test`,
        issue: "eu_lieu" as const,
        arrivee: tard,
      },
      { page: "/fr/premiere", email: `x${i}@exemple.test`, issue: "eu_lieu" as const },
    ]);
    expect(lignes(await lire(personnes)).map((l) => l.page)).toEqual(["/fr/premiere"]);
  });

  it("/fr/a et /fr/a/ : une seule page", async () => {
    const r = await lire([...n(3, { page: "/fr/a" }), ...n(3, { page: "/fr/a/" }, 3)]);
    expect(lignes(r)).toMatchObject([{ page: "/fr/a", tenus: 6 }]);
  });

  it("deux adresses d'un même client comptent une fois", async () => {
    const deux = [0, 1].map((i) => ({
      page: "/fr/a",
      email: `adresse${i}@exemple.test`,
      client: "meme-client",
      issue: "eu_lieu" as const,
    }));
    const r = await lire([...n(3, { page: "/fr/a" }), ...deux]);
    expect(lignes(r)[0]).toMatchObject({ tenus: 4 });
  });

  it("plusieurs invités d'un même rendez-vous : un seul dossier, et un test l'écarte", async () => {
    const b = base(n(4, { page: "/fr/a" }));
    const premier = b.donnees.evenements[0] as Ligne;
    b.donnees.evenements.push({ ...premier, inviteeEmail: "invite@exemple.test" });
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ tenus: 4 });
    b.config.clear();
    const avecTest = await ecran(b, {
      ...ALLUME,
      VISIO_ADRESSES_DE_TEST: "invite@exemple.test",
    });
    // Ses comptes sont figés : nouvelle base pour relire avec l'adresse de test.
    expect(lignes(avecTest.valeur)[0]).toMatchObject({ tenus: 3 });
  });

  it.each([
    ["apporteur classé", { type: "apporteur" }],
    ["formateur classé", { type: "formateur" }],
    ["formateur reconnu à son nom", { type: "autre", nom: "Échange formateur indépendant" }],
    ["apporteur reconnu à son nom", { type: "autre", nom: "Appel apporteur d'affaires" }],
    ["candidature liée", { candidature: "cand-1" }],
    ["rencontre de test", { test: true }],
  ])("écarté : %s", async (_nom, p) => {
    expect(lignes(await lire(n(5, { page: "/fr/x", ...p })))).toEqual([]);
  });

  it("client marqué test interne, adresse de test : écartés", async () => {
    const b = base(n(5, { page: "/fr/x" }));
    for (let i = 0; i < 5; i++) b.donnees.tests.push({ clientId: `c-/fr/x-${i}` });
    expect(lignes((await ecran(b)).valeur)).toEqual([]);
    const adresses = [0, 1, 2, 3, 4].map((i) => `/fr/x-${i}@exemple.test`).join(",");
    const r = await lire(n(5, { page: "/fr/x" }), {
      ...ALLUME,
      VISIO_ADRESSES_DE_TEST: adresses,
    });
    expect(lignes(r)).toEqual([]);
  });

  it("page de moins de 3 personnes ou privée : absente", async () => {
    const r = await lire([...n(2, { page: "/fr/petite" }), ...n(5, { page: "/fr/portail/jeton" })]);
    expect(lignes(r)).toEqual([]);
  });

  it("rattachement seulement proposé : devis et signatures « indisponible »", async () => {
    const r = await lire(n(5, { page: "/fr/a", rattachement: "propose", signee: true }));
    expect(lignes(r)[0]).toMatchObject({
      tenus: 5,
      devis: "indisponible",
      signees: "indisponible",
    });
  });

  it("une partie seulement des reçus a une fiche client : « indisponible », pas un faux chiffre", async () => {
    const sansFiche = [0, 1, 2].map(() => ({ page: "/fr/a", issue: "eu_lieu" as const }));
    const r = await lire([...n(3, { page: "/fr/a" }), ...sansFiche]);
    expect(lignes(r)[0]).toMatchObject({
      tenus: 6,
      devis: "indisponible",
      signees: "indisponible",
    });
  });

  it("un seul rendez-vous passé sans issue, ou sans date : toute la ligne « indisponible »", async () => {
    for (const rdv of [RDV, null]) {
      const r = await lire([...n(6, { page: "/fr/a" }), { page: "/fr/a", rdv }]);
      expect(lignes(r)[0]).toMatchObject(TOUT_INDISPONIBLE);
    }
  });

  it("un rendez-vous à venir sans issue ne rend rien indisponible", async () => {
    const r = await lire([
      ...n(6, { page: "/fr/a" }),
      ...[0, 1, 2].map(() => ({ page: "/fr/a", rdv: new Date("2027-01-10T00:00:00Z") })),
    ]);
    expect(lignes(r)[0]).toMatchObject({ tenus: 6 });
  });

  it("rendez-vous introuvable en base : « indisponible »", async () => {
    const b = base(n(6, { page: "/fr/a" }));
    b.donnees.arrivees.push({ eventUri: "uri-perdu", pageArrivee: "/fr/a", createdAt: AVANT });
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject(TOUT_INDISPONIBLE);
  });

  it("rendez-vous reporté deux fois : suivi jusqu'au dernier", async () => {
    const b = base(n(3, { page: "/fr/a", signee: true }));
    for (let i = 0; i < 3; i++) {
      const uri = b.donnees.arrivees[i]?.["eventUri"] as string;
      const dernier = `${uri}-c`;
      const e = b.donnees.evenements.find((x) => x["eventUri"] === uri) as Ligne;
      const r = b.donnees.rencontres.find((x) => x["calendlyEventUri"] === uri) as Ligne;
      b.donnees.evenements.push({ ...e, eventUri: `${uri}-b`, suivi: null, status: "canceled" });
      b.donnees.evenements.push({ ...e, eventUri: dernier });
      e["suivi"] = null;
      r["calendlyEventUri"] = dernier;
      b.donnees.reports.push(
        { ancienEventUri: uri, nouvelEventUri: `${uri}-b` },
        { ancienEventUri: `${uri}-b`, nouvelEventUri: dernier },
      );
    }
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ tenus: 3, devis: 3, signees: 3 });
  });

  it("plafond de lignes dépassé : « indisponible », jamais un compte tronqué", async () => {
    const b = base([]);
    for (let i = 0; i <= MAX_LIGNES_ENTONNOIR; i++)
      b.donnees.arrivees.push({ eventUri: `u${i}`, pageArrivee: "/fr/a", createdAt: AVANT });
    expect((await ecran(b)).valeur).toEqual({ statut: "indisponible" });
  });

  it("comptes figés pour la semaine : un changement en cours de semaine ne se voit pas", async () => {
    const b = base(neuf());
    const lundi = await ecran(b);
    b.donnees.devis.length = 0;
    const jeudi = await ecran(b, ALLUME, new Date("2026-12-24T12:00:00Z"));
    expect(jeudi.valeur).toEqual(lundi.valeur);
    const apres = await ecran(b, ALLUME, new Date("2026-12-29T12:00:00Z"));
    expect(lignes(apres.valeur)[0]).toMatchObject({ devis: 0 });
    // Ce qui est gardé en base est déjà masqué et sans donnée personnelle.
    expect(JSON.stringify([...b.config.values()])).not.toMatch(/@|c-\/fr|uri-/);
  });

  it("ce qui s'est passé depuis lundi n'est pas compté", async () => {
    const b = base(neuf());
    for (const d of b.donnees.devis) {
      d["sentAt"] = new Date("2026-12-22T00:00:00Z");
      d["acceptedAt"] = null;
    }
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ devis: 0 });
  });

  it("panne de lecture : indisponible", async () => {
    const b = base(n(4, { page: "/fr/a" }));
    b.db.devis.findMany = vi.fn(async () => {
      throw new Error("panne");
    });
    expect((await ecran(b)).valeur).toEqual({ statut: "indisponible" });
  });
});

/** Report fait par le lien Calendly : aucun `calendly_reports`, seules les charges le disent. */
function reporterParLeLien(b: ReturnType<typeof base>, i: number, avecNouveau = true) {
  const uri = b.donnees.arrivees[i]?.["eventUri"] as string;
  const ancien = b.donnees.evenements.find((x) => x["eventUri"] === uri) as Ligne;
  const rencontre = b.donnees.rencontres.find((x) => x["calendlyEventUri"] === uri) as Ligne;
  if (avecNouveau) {
    b.donnees.evenements.push({
      ...ancien,
      eventUri: `${uri}-n`,
      inviteeUri: `inv-${uri}-n`,
      rawPayload: { _refreshedAt: "x", invitee: { old_invitee: `inv-${uri}` } },
    });
    rencontre["calendlyEventUri"] = `${uri}-n`;
  }
  ancien["inviteeUri"] = `inv-${uri}`;
  ancien["rawPayload"] = { _refreshedAt: "x", invitee: { rescheduled: true } };
  ancien["status"] = "canceled";
  ancien["suivi"] = null;
}

describe("relectures locales du 23/12 (A1 à A10)", () => {
  it("A1 : une donnée manquante marque la PREMIÈRE page de la personne, pas celle de l'arrivée", async () => {
    const tard = new Date("2026-11-20T00:00:00Z");
    const r = await lire([
      ...n(6, { page: "/fr/premiere" }),
      ...n(6, { page: "/fr/seconde" }),
      { page: "/fr/premiere", email: "x@exemple.test", issue: "absent" },
      { page: "/fr/seconde", email: "x@exemple.test", arrivee: tard },
    ]);
    const par = Object.fromEntries(lignes(r).map((l) => [l.page, l]));
    expect(par["/fr/premiere"]).toMatchObject(TOUT_INDISPONIBLE);
    expect(par["/fr/seconde"]).toMatchObject({ tenus: 6 });
  });

  it("A2 : report fait par le lien Calendly, suivi par old_invitee", async () => {
    const b = base(n(3, { page: "/fr/a", signee: true }));
    for (let i = 0; i < 3; i++) reporterParLeLien(b, i);
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ tenus: 3, devis: 3, signees: 3 });
  });

  it("A2 : reporté mais nouveau rendez-vous introuvable : « indisponible »", async () => {
    const b = base(n(4, { page: "/fr/a" }));
    reporterParLeLien(b, 0, false);
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject(TOUT_INDISPONIBLE);
  });

  it.each([
    ["aucun rendez-vous relié", []],
    ["premier rendez-vous relié depuis lundi", n(5, { page: "/fr/a", arrivee: MAINTENANT })],
  ])("A3 : %s : « relevé trop récent », pas « aucune page »", async (_n, personnes) => {
    expect(await lire(personnes)).toEqual({ statut: "releve_trop_recent" });
  });

  it("A4 : bloc de 28 jours figé à la semaine, une case masquée le reste", async () => {
    const b = base(n(9, { page: "/fr/a" }));
    let visibles = 10;
    const groupe = vi.fn(async (a: { by: string[] }) =>
      a.by[0] === "pageArrivee"
        ? [{ pageArrivee: "/fr/a", _count: { _all: visibles } }]
        : [{ canalArrivee: "google", _count: { _all: visibles } }],
    );
    b.db.rendezVousArrivee.groupBy = groupe;
    const mercredi = await ecran(b);
    visibles = 14;
    const jeudi = await ecran(b, ALLUME, new Date("2026-12-24T12:00:00Z"));
    expect(lignes(jeudi.valeur)[0]).toMatchObject({ tenus: "masque" });
    expect(jeudi.rendezVous).toEqual(mercredi.rendezVous);
    expect(mercredi.rendezVous).toMatchObject({ total: 10, arreteLe: "2026-12-20T23:00:00.000Z" });
    const where = (groupe.mock.calls[0]?.[0] as unknown as { where: { createdAt: Ligne } }).where;
    expect(where.createdAt).toEqual({
      gte: new Date("2026-11-22T23:00:00.000Z"),
      lt: new Date("2026-12-20T23:00:00.000Z"),
    });
  });

  it("A5 : un autre a figé entre-temps : on relit le sien", async () => {
    const b = base(n(5, { page: "/fr/a" }));
    const premier = await ecran(b);
    const autre = [...b.config.entries()].find(([k]) => k.includes("valeur"))!;
    b.config.delete(autre[0]);
    b.db.contentGenConfig.create = vi.fn(async () => {
      b.config.set(autre[0], autre[1]);
      throw new Error("clé déjà prise");
    });
    b.donnees.arrivees.push(...base(n(4, { page: "/fr/b" })).donnees.arrivees);
    const second = await ecran(b);
    expect(second.valeur).toEqual(premier.valeur);
  });

  it("A6 : un rendez-vous tenu depuis lundi n'est pas compté", async () => {
    const r = await lire([
      ...n(3, { page: "/fr/a" }),
      ...n(3, { page: "/fr/a", rdv: new Date("2026-12-22T10:00:00Z") }, 3),
    ]);
    expect(lignes(r)[0]).toMatchObject({ tenus: 3 });
  });

  it("A7 : une ligne « indisponible » n'est pas figée pour la semaine", async () => {
    const b = base(n(6, { page: "/fr/a" }));
    const e = b.donnees.evenements[0] as Ligne;
    e["suivi"] = null;
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject(TOUT_INDISPONIBLE);
    e["suivi"] = { issue: "eu_lieu" };
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ tenus: 6 });
  });

  it("A7 : un chiffre déjà montré qui change pendant le recalcul est masqué", async () => {
    const b = base(n(6, { page: "/fr/a", rattachement: "propose" }));
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ tenus: 6 });
    for (const r of b.donnees.rencontres) r["rattachementStatut"] = "valide";
    (b.donnees.evenements[0] as Ligne)["suivi"] = { issue: "absent" };
    expect(lignes((await ecran(b)).valeur)[0]).toMatchObject({ tenus: "masque", devis: 0 });
  });

  it("A9 : une chaîne de reports trop longue ne marque que sa page", async () => {
    const b = base([...n(4, { page: "/fr/a" }), ...n(4, { page: "/fr/long" })]);
    let courant = b.donnees.arrivees[4]?.["eventUri"] as string;
    for (let i = 0; i < 12; i++) {
      b.donnees.reports.push({ ancienEventUri: courant, nouvelEventUri: `r${i}` });
      courant = `r${i}`;
    }
    const par = Object.fromEntries(lignes((await ecran(b)).valeur).map((l) => [l.page, l]));
    expect(par["/fr/a"]).toMatchObject({ tenus: 4 });
    expect(par["/fr/long"]).toMatchObject(TOUT_INDISPONIBLE);
  });

  it.each(["rapport du site", "lien Calendly"])(
    "A10 : nouvelle prise après un report (%s) d'un rendez-vous sans page : pas une arrivée",
    async (mode) => {
      const b = base(n(4, { page: "/fr/a" }));
      for (const [i, a] of b.donnees.arrivees.entries()) {
        if (mode === "rapport du site")
          b.donnees.reports.push({ ancienEventUri: `sans-${i}`, nouvelEventUri: a["eventUri"] });
        else {
          const e = b.donnees.evenements[i] as Ligne;
          e["rawPayload"] = { _refreshedAt: "x", invitee: { old_invitee: `inv-sans-${i}` } };
        }
      }
      expect(lignes((await ecran(b)).valeur)).toEqual([]);
    },
  );
});
