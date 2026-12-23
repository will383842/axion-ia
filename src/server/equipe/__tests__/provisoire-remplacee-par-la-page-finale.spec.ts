/**
 * @vitest-environment node
 *
 * CARTE-2B, 5 : de bout en bout, avec une base en mémoire commune. La fiche créée à la contresignature (page générique)
 * est publiée par `publierFicheEquipe` : MÊME fiche, MÊME adresse, UN seul point, `etatPublic` = « publie ».
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const base = vi.hoisted(() => ({ fiches: [] as Array<Record<string, unknown>>, seq: 0 }));

/** Filtre minimal : égalité, `not`, `in`, `has`, `OR`, `AND` : assez pour les lectures de ces modules. */
function colle(ligne: Ligne, where: Ligne | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([cle, cond]) => {
    if (cle === "OR") return (cond as Ligne[]).some((w) => colle(ligne, w));
    if (cle === "AND") return (cond as Ligne[]).every((w) => colle(ligne, w));
    const v = ligne[cle];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      const c = cond as Ligne;
      if ("not" in c) return c.not === null ? v !== null && v !== undefined : v !== c.not;
      if ("in" in c) return (c.in as unknown[]).includes(v);
      if ("has" in c) return Array.isArray(v) && v.includes(c.has);
      return true;
    }
    return (v ?? null) === (cond ?? null);
  });
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const teamMember = {
    findUnique: async ({ where }: { where: Ligne }) =>
      base.fiches.find((f) => colle(f, where)) ?? null,
    findFirst: async ({ where }: { where: Ligne }) =>
      base.fiches.find((f) => colle(f, where)) ?? null,
    findMany: async ({ where }: { where: Ligne }) => base.fiches.filter((f) => colle(f, where)),
    create: async ({ data }: { data: Ligne }) => {
      const ligne = { id: `m${(base.seq += 1)}`, previousSlugs: [], ...data };
      base.fiches.push(ligne);
      return ligne;
    },
    updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
      const l = base.fiches.filter((f) => colle(f, where));
      for (const f of l) Object.assign(f, data);
      return { count: l.length };
    },
  };
  const dossier = {
    id: "d1",
    statut: "signe",
    prenom: "Pierre",
    nom: "Zorglub",
    email: "p@example.invalid",
    resilieAt: null,
    effaceLe: null,
    signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
    contratSigneCle: "contrats/x.pdf",
    siren: "000000000",
    adresse: "1 rue A, 38000 Grenoble",
    noteInterne: null,
  };
  const prisma = {
    teamMember,
    teamMemberEvent: {
      create: async () => ({}),
      findMany: async () => [],
      findFirst: async () => null,
    },
    apporteurReseau: {
      findUnique: async () => dossier,
      findMany: async () => [dossier],
    },
    apporteurPageProvisoireAccord: { findUnique: async () => null, findMany: async () => [] },
    apporteurResiliation: { findFirst: async () => null, findMany: async () => [] },
    teamPageRefus: {
      findMany: async () => [],
      findFirst: async () => null,
      findUnique: async () => null,
    },
    communeGeo: { findUnique: async () => null },
    city: { findFirst: async () => null },
    authorProfile: { findUnique: async () => null },
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/server/equipe/examen/dossier", () => ({
  construireDossierPage: async () => ({
    empreinte: "A",
    etatGardes: { textesPersonne: [], textesPage: [], villePropre: null },
  }),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  encryptPii: (v: string) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (e: string) => `h:${e}` }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    pageProvisoire: "equipe.page_provisoire",
    provisoireSurCarte: "equipe.provisoire_sur_carte",
    signalementMoteurs: "equipe.signalement_moteurs",
    examenPages: "equipe.examen_pages",
  },
  interrupteurEquipeActif: async (cle: string) =>
    cle === "equipe.page_provisoire" || cle === "equipe.provisoire_sur_carte",
  lireAutorisesForcage: async () => [],
}));
vi.mock("@/lib/equipe/redirections", () => ({ estSlugRedirige: async () => false }));
vi.mock("@/server/equipe/types/slugs-hubs", () => ({ slugEstUnHub: async () => false }));
vi.mock("@/features/apporteurs-reseau/page-equipe-eligibilite", () => ({
  exclusionsCommunesPage: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/lib/equipe/revalider", () => ({
  revaliderFicheEquipe: async () => ({
    cheminsRevalides: [],
    urlsPurgees: [],
    edgeConfigure: true,
    urlsEcartees: 0,
  }),
}));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn(), signalerAuxMoteurs: vi.fn() }));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));

import { creerPageProvisoire } from "@/features/apporteurs-reseau/page-provisoire";
import { etatPublic } from "@/features/apporteurs-reseau/page-provisoire-regles";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { lireFicheProvisoire, listPointsProvisoires } from "@/lib/equipe/provisoire-lecture";
import { publierFicheEquipe } from "../publier";

const MAINTENANT = new Date("2026-12-21T10:00:00Z");

beforeEach(() => {
  base.fiches.length = 0;
  base.seq = 0;
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
});

describe("la page finale REMPLACE la page générique", () => {
  it("même fiche, même adresse, un seul point, état public « publie »", async () => {
    const cree = await creerPageProvisoire("d1", MAINTENANT, async () => true);
    expect(cree).toMatchObject({ cree: true, slug: "pierre-isere" });
    if (!cree.cree) return;
    expect(await lireFicheProvisoire("pierre-isere", MAINTENANT)).toMatchObject({
      prenom: "Pierre",
    });
    expect(await listPointsProvisoires(MAINTENANT)).toHaveLength(1);

    // La personne remplit « Ma page », l'équipe valide la photo : la fiche porte l'accord v2 et une photo validée.
    Object.assign(base.fiches[0]!, {
      status: "a_valider",
      publicationConsentAt: new Date("2026-12-15T10:00:00Z"),
      publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
      consentSource: "questionnaire",
      photoKind: "reelle",
      photoUrl256: "https://x/256.avif",
      photoEtat: "validee",
      photoConsentAt: new Date("2026-12-15T10:00:00Z"),
      photoValideeAt: new Date("2026-12-16T10:00:00Z"),
      updatedAt: new Date("2026-12-16T10:00:00Z"),
    });
    // La page générique reste en ligne pendant la relecture (a_valider).
    expect(await lireFicheProvisoire("pierre-isere", MAINTENANT)).not.toBeNull();

    const publie = await publierFicheEquipe(
      cree.memberId,
      { type: "admin", userId: "a1" },
      MAINTENANT,
    );
    expect(publie).toMatchObject({ ok: true, slug: "pierre-isere" });

    // Une seule fiche, la même, à la même adresse.
    expect(base.fiches).toHaveLength(1);
    const f = base.fiches[0]!;
    expect(f.id).toBe(cree.memberId);
    expect(f.slug).toBe("pierre-isere");
    expect(f.status).toBe("publie");
    // Un seul point : la fiche publiée ; la page générique ne s'y ajoute pas.
    expect(base.fiches.filter((x) => x.showOnMap === true)).toHaveLength(1);
    expect(await listPointsProvisoires(MAINTENANT)).toEqual([]);
    expect(await lireFicheProvisoire("pierre-isere", MAINTENANT)).toBeNull();
    expect(
      etatPublic(
        {
          status: f.status as string,
          provisoireEnLigneAt: f.provisoireEnLigneAt as Date | null,
          erasureRequestedAt: null,
        },
        { dossierSigne: true, maintenant: MAINTENANT },
      ),
    ).toBe("publie");
  });

  it("D : renvoi en brouillon par la console : la page générique reste en ligne, puis publication", async () => {
    const cree = await creerPageProvisoire("d1", MAINTENANT, async () => true);
    if (!cree.cree) throw new Error("page non créée");
    const f = base.fiches[0]!;
    // Envoi, renvoi en brouillon (`refuserFiche`, `enregistrerEnBrouillon`), nouvel envoi.
    for (const status of ["a_valider", "brouillon", "a_valider"]) {
      f.status = status;
      expect(await lireFicheProvisoire("pierre-isere", MAINTENANT)).not.toBeNull();
      expect(await listPointsProvisoires(MAINTENANT)).toHaveLength(1);
    }
    expect(f.provisoireEnLigneAt).toBeInstanceOf(Date);
  });
});
