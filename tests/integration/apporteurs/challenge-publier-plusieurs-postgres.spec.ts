/**
 * Publier plusieurs challenges d'un seul geste (lot A11), contre un vrai Postgres, base jetable NEUVE.
 * Titres, montants, dates et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/challenge-publier-plusieurs-postgres.spec.ts
 */
import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  admin: "7a1c2e90-4a4a-4b7e-9c31-0f6a1b2c3d4e",
  role: "super_admin",
  envois: [] as Array<{ entityId?: string }>,
  pageIllisible: false,
}));
vi.mock("@/features/apporteurs-reseau/envois", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/envois")>()),
  envoyer: async (e: (typeof h.envois)[number]) => {
    h.envois.push(e);
    return "envoye";
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (a: Array<{ id: string }>) => new Map(a.map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));
vi.mock("@/features/apporteurs-reseau/challenge-periode-personne", async (original) => {
  const vrai =
    await original<typeof import("@/features/apporteurs-reseau/challenge-periode-personne")>();
  return {
    ...vrai,
    chargerReferences: async (...a: Parameters<typeof vrai.chargerReferences>) => {
      if (h.pageIllisible) throw new Error("panne d'essai");
      return vrai.chargerReferences(...a);
    },
  };
});
vi.mock("@/features/apporteurs-reseau/challenge-public-rafraichir", () => ({
  rafraichirPagePubliqueChallenges: async () => {},
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.admin, role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("redirection"), { url });
  },
}));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

import { genererReglement } from "@/features/apporteurs-reseau/challenge-reglement-genere";

const D = (j: string, heure = "10:00") => new Date(`${j}T${heure}:00.000Z`);
const ACCORD = "2031-04-15";
const NIVEAUX = [
  [1, 70],
  [3, 290],
] as const;

describe.skipIf(!jetable)("publier plusieurs challenges d'un seul geste", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-calendrier-console");
  let donnees: typeof import("@/features/apporteurs-reseau/challenge-donnees");
  const poses: string[] = [];
  /** `vi.spyOn` ne sait pas rendre une méthode d'un délégué Prisma : remplacée puis rendue à la main. */
  const aRendre: Array<() => void> = [];
  function remplacer(
    methode: "findMany" | "findFirst",
    faux: (vraie: (a?: never) => unknown, a: never) => unknown,
  ) {
    const delegue = prisma.challengeApporteur as unknown as Record<string, unknown>;
    const vraie = prisma.challengeApporteur[methode].bind(prisma.challengeApporteur) as never;
    delegue[methode] = (a: never) => faux(vraie, a);
    aRendre.push(() => {
      delegue[methode] = vraie;
    });
  }
  const rendre = () => {
    for (const f of aRendre.splice(0).reverse()) f();
  };

  interface Brouillon {
    titre: string;
    debut: string;
    fin: string;
    paiement: string;
    niveau?: string;
    reserveApresId?: string;
  }

  async function brouillon(o: Brouillon): Promise<string> {
    const id = randomUUID();
    poses.push(id);
    await prisma.challengeApporteur.create({
      data: {
        id,
        titre: o.titre,
        debutLe: D(o.debut, "00:00"),
        finLe: D(o.fin, "00:00"),
        paiementJusquAu: D(o.paiement, "00:00"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        produitsEligibles: ["journee-ia"],
        seuil: NIVEAUX[0][0],
        primeHtCents: NIVEAUX[0][1] * 100,
        reglement: genererReglement({
          debutLe: o.debut,
          finLe: o.fin,
          paiementJusquAu: o.paiement < o.fin ? o.fin : o.paiement,
          marches: NIVEAUX.map(([seuil, euros]) => ({
            seuil,
            montantHtCents: euros * 100,
            typeRecompense: "argent" as const,
            libelleRecompense: null,
          })),
          prixNetMinimumCents: null,
          carenceJours: null,
          ...(o.reserveApresId ? { reserve: { dureeJours: 100, departLe: "2031-03-01" } } : {}),
        }),
        niveau: o.niveau ?? "mensuel",
        version: 1,
        statut: "brouillon",
        creePar: h.admin,
        reserveApresId: o.reserveApresId ?? null,
      },
    });
    await prisma.challengePalier.createMany({
      data: NIVEAUX.map(([seuil, euros], i) => ({
        challengeId: id,
        versionReglement: 1,
        rang: i + 1,
        seuilJournees: seuil,
        montantHtCents: euros * 100,
        libelle: `Palier ${i + 1}`,
      })),
    });
    return id;
  }

  const juin = (o: Partial<Brouillon> = {}) =>
    brouillon({
      titre: "Essai A",
      debut: "2031-06-01",
      fin: "2031-06-30",
      paiement: "2031-08-31",
      ...o,
    });
  const juillet = (o: Partial<Brouillon> = {}) =>
    brouillon({
      titre: "Essai B",
      debut: "2031-07-01",
      fin: "2031-07-31",
      paiement: "2031-09-30",
      ...o,
    });
  const automne = () =>
    brouillon({ titre: "Essai C", debut: "2031-09-01", fin: "2031-11-30", paiement: "2032-01-31" });
  const propre = () =>
    brouillon({
      titre: "Essai D",
      debut: "2032-02-01",
      fin: "2032-02-28",
      paiement: "2032-04-30",
      niveau: "cooptation",
    });

  async function demarrage(statut: "publie" | "brouillon"): Promise<string> {
    const id = randomUUID();
    poses.push(id);
    await prisma.challengeApporteur.create({
      data: {
        id,
        titre: "Premiers pas d'essai",
        debutLe: D("2031-03-01", "00:00"),
        finLe: D("2032-04-30", "00:00"),
        paiementJusquAu: D("2032-06-30", "00:00"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 1,
        primeHtCents: 11_000,
        reglement: "Règlement d'essai.",
        niveau: "demarrage",
        version: 1,
        dureeIndividuelleJours: 100,
        departAuPlusTotLe: D("2031-03-01", "00:00"),
        entrantsJusquAu: D("2031-12-31", "00:00"),
        statut,
        publieAt: statut === "publie" ? D("2031-02-20") : null,
      },
    });
    return id;
  }

  async function fiche(): Promise<string> {
    const id = randomUUID();
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: "123456789",
        signeParSocieteAt: D("2030-10-01"),
      },
    });
    return id;
  }

  const lire = (id: string) => prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
  const version = async (id: string) => (await lire(id)).majAt.toISOString();

  async function formulaire(
    ids: string[],
    o: { annoncer?: boolean; nombre?: string; versions?: Record<string, string> } = {},
  ): Promise<FormData> {
    const fd = new FormData();
    for (const id of ids) {
      fd.append("id", id);
      fd.set(`version-${id}`, o.versions?.[id] ?? (await version(id)));
    }
    if (o.annoncer !== false) fd.set("annoncer", "oui");
    fd.set("nombre", o.nombre ?? String(ids.length));
    return fd;
  }

  /** Le message du refus, ou l'adresse de la redirection. */
  async function accorder(fd: FormData): Promise<{ message: string | null; vers: string | null }> {
    try {
      const r = await actions.publierPlusieursAction({ message: null }, fd);
      return { message: r.message, vers: null };
    } catch (err) {
      const vers = (err as { url?: string }).url;
      if (!vers) throw err;
      return { message: null, vers };
    }
  }

  const statuts = async (ids: string[]) =>
    Promise.all(ids.map(async (id) => (await lire(id)).statut));
  const historique = (ids: string[]) =>
    prisma.challengeHistorique.count({ where: { objetId: { in: ids }, motif: "publication" } });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-calendrier-console");
    donnees = await import("@/features/apporteurs-reseau/challenge-donnees");
  });
  beforeEach(async () => {
    for (const k of ["PALIERS", "ESPACE", "CONSOLE", "ANNONCE", "PRIMES", "PAGE_PUBLIQUE"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${k}_ENABLED`, "true");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(D(ACCORD));
    h.role = "super_admin";
    h.envois = [];
    h.pageIllisible = false;
    // La base interdit de supprimer un challenge publié : archivé avant son début, il ne compte plus.
    const avant = poses.splice(0);
    await prisma.challengeApporteur.updateMany({
      where: { id: { in: avant } },
      data: { statut: "archive", archiveAt: D("2031-01-01"), annonceDecision: "annulee" },
    });
  });
  afterEach(() => {
    rendre();
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("trois cochés, annonce cochée : trois publiés, annonces dues les 20/05, 20/06 et 20/08", async () => {
    const ids = [await juin(), await juillet(), await automne()];
    await fiche();
    const relu = await actions.lireRelectureAction(ids);
    if (!relu.ok) throw new Error(relu.message);
    expect(relu.challenges.map((c) => c.jourAnnonce)).toEqual([
      "2031-05-20",
      "2031-06-20",
      "2031-08-20",
    ]);
    expect(relu.challenges[0]!.destinataires).toBeGreaterThan(0);
    expect(relu.challenges[0]!.niveaux).toEqual([
      { seuil: 1, montantHtCents: 7000 },
      { seuil: 3, montantHtCents: 29_000 },
    ]);
    expect(relu.controles.map((c) => c.etat)).toEqual(["oui", "oui", "oui", "oui", "oui"]);

    const r = await accorder(await formulaire(ids));
    expect(r.message).toBeNull();
    expect(r.vers).toContain("retour=publies");
    expect(await statuts(ids)).toEqual(["publie", "publie", "publie"]);
    for (const id of ids) expect((await lire(id)).annonceDecision).toBe("a_envoyer");
    expect(await historique(ids)).toBe(3);
    // L'action n'envoie aucun e-mail.
    expect(h.envois).toEqual([]);
  });

  it("cinq brouillons publiés d'un geste", async () => {
    const ids: string[] = [];
    for (const mois of ["06", "07", "08", "09", "10"])
      ids.push(
        await brouillon({
          titre: `Essai ${mois}`,
          debut: `2031-${mois}-01`,
          fin: `2031-${mois}-28`,
          paiement: "2031-12-31",
        }),
      );
    const r = await accorder(await formulaire(ids));
    expect(r.message).toBeNull();
    expect(await statuts(ids)).toEqual(Array(5).fill("publie"));
    expect(await historique(ids)).toBe(5);
  });

  it("B avec une date limite de paiement avant sa fin : la base le refuse déjà ; écrit de force, rien n'est publié", async () => {
    await expect(juillet({ paiement: "2031-07-15" })).rejects.toThrow(/paiement_check/);
    const ids = [await juin(), await juillet()];
    const contrainte = (sql: string) =>
      prisma.$executeRawUnsafe(`ALTER TABLE challenges_apporteur ${sql}`);
    const regle = "CHECK (paiement_jusqu_au IS NULL OR paiement_jusqu_au >= fin_le)";
    await contrainte("DROP CONSTRAINT challenges_apporteur_paiement_check");
    try {
      await prisma.challengeApporteur.update({
        where: { id: ids[1]! },
        data: { paiementJusquAu: D("2031-07-15", "00:00") },
      });
      await contrainte(`ADD CONSTRAINT challenges_apporteur_paiement_check ${regle} NOT VALID`);
      expect((await accorder(await formulaire(ids))).message).toMatch(/^Essai B : /);
      expect(await statuts(ids)).toEqual(["brouillon", "brouillon"]);
      expect(await historique(ids)).toBe(0);
    } finally {
      await contrainte("DROP CONSTRAINT IF EXISTS challenges_apporteur_paiement_check");
      await prisma.challengeApporteur.update({
        where: { id: ids[1]! },
        data: { paiementJusquAu: D("2031-09-30", "00:00") },
      });
      await contrainte(`ADD CONSTRAINT challenges_apporteur_paiement_check ${regle}`);
    }
  });

  it("un refus de la publication sur le second annule le premier", async () => {
    const ids = [await juin(), await juillet()];
    await prisma.challengeApporteur.update({
      where: { id: ids[1]! },
      data: { paiementJusquAu: null },
    });
    const r = await accorder(await formulaire(ids));
    expect(r.message).toBe(
      "Essai B : Indiquez la date limite de paiement du client avant de publier.",
    );
    expect(await statuts(ids)).toEqual(["brouillon", "brouillon"]);
    expect(await historique(ids)).toBe(0);
  });

  it("B modifié dans un autre onglet : rien n'est publié", async () => {
    const ids = [await juin(), await juillet()];
    const fd = await formulaire(ids);
    vi.setSystemTime(D(ACCORD, "11:00"));
    await prisma.challengeApporteur.update({
      where: { id: ids[1]! },
      data: { titre: "Essai B bis" },
    });
    expect((await accorder(fd)).message).toBe("Relisez : un challenge a changé.");
    expect(await statuts(ids)).toEqual(["brouillon", "brouillon"]);
  });

  it("modifié entre la relecture et l'écriture : la transaction refuse tout", async () => {
    const ids = [await juin(), await juillet()];
    const r = await donnees.publierPlusieurs(
      [
        { id: ids[0]!, version: await version(ids[0]!) },
        { id: ids[1]!, version: D("2031-01-01").toISOString() },
      ],
      h.admin,
      { aujourdhui: ACCORD, confirmeDejaCommence: false },
    );
    expect(r).toMatchObject({ ok: false, id: ids[1], code: "modifie" });
    expect(await statuts(ids)).toEqual(["brouillon", "brouillon"]);
    expect(await historique(ids)).toBe(0);
  });

  it("A et D, D à règle propre à chacun : refus au contrôle de l'annonce", async () => {
    const ids = [await juin(), await propre()];
    const r = await accorder(await formulaire(ids));
    expect(r.message).toContain("Chaque challenge coché s’annonce : non");
    expect(await statuts(ids)).toEqual(["brouillon", "brouillon"]);
  });

  it("A seul : le même résultat qu'une publication seule, empreinte comprise", async () => {
    const champs = async (id: string) => {
      const c = await lire(id);
      return {
        statut: c.statut,
        empreinte: c.reglementSha256,
        accord: c.acceptationRequise,
        annonce: c.annonceDecision,
        decideePar: c.annonceDecideePar,
        publiePar: c.publiePar,
      };
    };
    const premier = await juin();
    expect((await accorder(await formulaire([premier]))).message).toBeNull();
    const enLot = await champs(premier);
    await prisma.challengeApporteur.update({
      where: { id: premier },
      data: { statut: "archive", archiveAt: D("2031-01-01") },
    });
    const second = await juin();
    const seul = await donnees.publierChallenge(second, h.admin, await version(second), {
      aujourdhui: ACCORD,
      confirmeDejaCommence: false,
      annoncer: true,
    });
    expect(seul.ok).toBe(true);
    expect(enLot).toEqual(await champs(second));
    expect(enLot.empreinte).toMatch(/^[0-9a-f]{64}$/);
  });

  it("annonce décochée : publiés, sans décision d'annonce", async () => {
    const ids = [await juin(), await juillet()];
    expect((await accorder(await formulaire(ids, { annoncer: false }))).message).toBeNull();
    for (const id of ids) expect((await lire(id)).annonceDecision).toBeNull();
  });

  it("double clic : une seule publication", async () => {
    for (let essai = 0; essai < 5; essai += 1) {
      const ids = [await juin(), await juillet()];
      const fd = await formulaire(ids);
      const r = await Promise.all([accorder(fd), accorder(fd)]);
      expect(r.map((x) => x.message)).toEqual([null, null]);
      expect(r.map((x) => x.vers?.split("retour=")[1]).sort()).toEqual(["deja_publie", "publies"]);
      expect(await statuts(ids)).toEqual(["publie", "publie"]);
      expect(await historique(ids)).toBe(2);
      await prisma.challengeApporteur.updateMany({
        where: { id: { in: ids } },
        data: { statut: "archive", archiveAt: D("2031-01-01"), annonceDecision: "annulee" },
      });
    }
  });

  it("deux onglets aux listes différentes : le second ne publie rien", async () => {
    const [a, b] = [await juin(), await juillet()];
    const ancien = await formulaire([a, b]);
    expect((await accorder(await formulaire([a]))).message).toBeNull();
    expect((await accorder(ancien)).message).toBe("Relisez : un challenge a changé.");
    expect(await statuts([a, b])).toEqual(["publie", "brouillon"]);
  });

  it("annonce à sa date et pas avant ; rien de visible avant l'ouverture", async () => {
    const ids = [await juin(), await juillet(), await automne()];
    const personne = await fiche();
    expect((await accorder(await formulaire(ids))).message).toBeNull();

    const publics = await import("@/features/apporteurs-reseau/challenge-public");
    const { etapeAnnonceChallenge } =
      await import("@/features/apporteurs-reseau/etape-annonce-challenge");
    const rienDeVisible = async (jour: string) => {
      expect(await donnees.lireEncartChallenge(jour, personne)).toBeNull();
      expect(await donnees.lireAnnonceChallenge(jour, personne)).toBeNull();
      expect(await publics.lireChallengesPublics(D(jour))).toEqual([]);
    };
    await rienDeVisible(ACCORD);
    await rienDeVisible("2031-05-19");

    vi.setSystemTime(D("2031-05-19"));
    await etapeAnnonceChallenge(new Date());
    expect(h.envois).toEqual([]);
    vi.setSystemTime(D("2031-05-20"));
    await etapeAnnonceChallenge(new Date());
    const annonces = await prisma.challengeAnnonce.findMany({
      where: { challengeId: { in: ids } },
    });
    expect(annonces.length).toBeGreaterThan(0);
    expect(new Set(annonces.map((a) => a.challengeId))).toEqual(new Set([ids[0]]));
    expect(await publics.lireChallengesPublics(D("2031-05-31"))).toEqual([]);
  });

  it("un réservé dont la référence est publiée se publie avec les autres", async () => {
    const reference = await demarrage("publie");
    const ids = [await juin({ reserveApresId: reference }), await juillet()];
    const r = await accorder(await formulaire(ids));
    expect(r.message).toBeNull();
    expect(await statuts(ids)).toEqual(["publie", "publie"]);
  });

  describe("chaque contrôle à « non » et à « inconnu » : accord refusé côté serveur", () => {
    const refuse = async (ids: string[], attendu: string, fd?: FormData) => {
      const r = await accorder(fd ?? (await formulaire(ids)));
      expect(r.vers).toBeNull();
      expect(r.message).toContain(attendu);
      rendre();
      h.pageIllisible = false;
      expect(await statuts(ids)).toEqual(ids.map(() => "brouillon"));
    };
    const colonne = "La colonne des réservés se lit en base";
    const reference = "Chaque réservé a sa référence publiée et complète";
    const page = "La page publique sait dire « réservé »";
    const annonce = "Chaque challenge coché s’annonce";
    const recouvre = "Les challenges cochés ne se recouvrent pas";

    it("colonne des réservés : non, puis inconnu", async () => {
      const ids = [await juin()];
      const fd = await formulaire(ids);
      const renommer = (de: string, en: string) =>
        prisma.$executeRawUnsafe(`ALTER TABLE challenges_apporteur RENAME COLUMN ${de} TO ${en}`);
      await renommer("reserve_apres_id", "reserve_absente");
      let message: string | null;
      try {
        message = (await accorder(fd)).message;
      } finally {
        await renommer("reserve_absente", "reserve_apres_id");
      }
      expect(message).toContain(`${colonne} : non`);
      expect(await statuts(ids)).toEqual(["brouillon"]);

      remplacer("findFirst", () => Promise.reject(new Error("panne")));
      await refuse(ids, `${colonne} : inconnu`);
    });

    it("référence : non, puis inconnu", async () => {
      const ids = [await juin({ reserveApresId: await demarrage("brouillon") })];
      await refuse(ids, `${reference} : non`);

      const autres = [await juillet({ reserveApresId: await demarrage("publie") })];
      remplacer("findMany", (vraie, a) =>
        (a as { select?: { dureeIndividuelleJours?: boolean } })?.select?.dureeIndividuelleJours
          ? Promise.reject(new Error("panne"))
          : vraie(a),
      );
      await refuse(autres, `${reference} : inconnu`);
    });

    it("page publique : non (un titre qu'elle tairait), puis inconnu", async () => {
      const apres = await demarrage("publie");
      const tu = [await juin({ titre: "Essai à 500 €", reserveApresId: apres })];
      await refuse(tu, `${page} : non`);

      const ids = [await juillet({ reserveApresId: apres })];
      const fd = await formulaire(ids);
      h.pageIllisible = true;
      await refuse(ids, `${page} : inconnu`, fd);
    });

    it("annonce et recouvrement : non, puis inconnu", async () => {
      await refuse([await juin(), await propre()], `${annonce} : non`);
      const doubles = [
        await juillet(),
        await juillet({ titre: "Essai B2", debut: "2031-07-31", fin: "2031-08-31" }),
      ];
      await refuse(doubles, `${recouvre} : non`);

      const ids = [await automne()];
      const fd = await formulaire(ids);
      remplacer("findMany", (vraie, a) =>
        (a as { where?: { id?: { in?: string[] } } })?.where?.id?.in?.includes(ids[0]!)
          ? Promise.reject(new Error("panne"))
          : vraie(a),
      );
      const r = await accorder(fd);
      expect(r.message).toContain(`${annonce} : inconnu`);
      expect(r.message).toContain(`${recouvre} : inconnu`);
      rendre();
      expect(await statuts(ids)).toEqual(["brouillon"]);
    });
  });

  it("un nombre tapé faux : refus", async () => {
    const ids = [await juin(), await juillet()];
    const r = await accorder(await formulaire(ids, { nombre: "3" }));
    expect(r.message).toBe("Pour confirmer, tapez le nombre de challenges cochés : 2.");
    expect(await statuts(ids)).toEqual(["brouillon", "brouillon"]);
  });

  it("un administrateur relit, sans annonce ni publication ; un autre rôle n'apprend rien", async () => {
    const ids = [await juin()];
    const fd = await formulaire(ids);
    h.role = "admin";
    expect(await actions.lireRelectureAction(ids)).toMatchObject({
      ok: true,
      annonceDisponible: false,
    });
    expect((await accorder(fd)).message).toContain("super administrateur");
    expect(await statuts(ids)).toEqual(["brouillon"]);
    h.role = "editor";
    expect((await actions.lireRelectureAction(ids)).ok).toBe(false);
  });

  it("annonces éteintes entre la relecture et l'accord : refus, jamais publié en silence", async () => {
    const ids = [await juin()];
    const fd = await formulaire(ids);
    vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "false");
    expect((await accorder(fd)).message).toContain("éteinte");
    expect(await statuts(ids)).toEqual(["brouillon"]);
  });
});
