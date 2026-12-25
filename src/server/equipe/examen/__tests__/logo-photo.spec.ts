/** Dossier d'examen : les noms de fichiers de la photo suivent l'état de l'interrupteur du logo. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { construireDossierPage } from "../dossier";

const etat = vi.hoisted(() => ({ logo: false, echec: false }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: async () => {
    if (etat.echec) throw new Error("base indisponible");
    return etat.logo;
  },
}));

const D = new Date("2026-11-20T10:00:00Z");
const JETON = "1a2b3c4d" + "5".repeat(24);
const ID = "22222222-2222-4222-8222-222222222222";

const ligne = {
  id: ID,
  status: "a_valider",
  slug: "camille-lyon",
  category: "apporteur",
  firstName: CAMILLE_V2.prenom,
  organizationName: null,
  jobTitle: CAMILLE_V2.jobTitle,
  headline: null,
  bioMd: CAMILLE_V2.bioMd,
  skills: [],
  languages: [],
  categoryAnswers: CAMILLE_V2.categoryAnswers,
  questionnaireVersion: "v2",
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: "lyon",
  afficherVille: true,
  departmentCode: "69",
  locationLabel: "Lyon",
  latitude: null,
  longitude: null,
  showOnMap: true,
  photoKind: "reelle",
  photoUrl256: `/api/equipe/photo/${JETON}/256`,
  photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
  photoAlt: "x",
  photoConsentAt: D,
  linkedinConsentAt: null,
  publishedAt: null,
  updatedAt: D,
  apporteurReseauId: "11111111-1111-4111-8111-111111111111",
  photoValideeAt: D,
  publicationConsentAt: D,
  publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
  withdrawnAt: null,
  erasureRequestedAt: null,
};

const db = {
  teamMember: { findUnique: vi.fn(async () => ligne) },
  teamMemberTexte: { findMany: vi.fn(async () => []) },
  teamPageRefus: { findUnique: vi.fn(async () => null) },
  apporteurReseau: { findUnique: vi.fn(async () => null) },
};

beforeEach(() => {
  etat.logo = false;
  etat.echec = false;
});

describe("dossier d'examen : noms des fichiers de la photo", () => {
  it("allumé : les grandes variantes portent `l2`, la vignette 256 jamais (logo illisible en petit)", async () => {
    etat.logo = true;
    const r = await construireDossierPage(ID, db as never);
    const f = r!.dossier.photo.fichiers;
    expect(f.length).toBe(6);
    const vignettes = f.filter((n) => /-256\./.test(n));
    const grandes = f.filter((n) => !/-256\./.test(n));
    expect(vignettes.length).toBeGreaterThan(0);
    expect(grandes.length).toBeGreaterThan(0);
    expect(grandes.every((n) => /-axion-ia-[a-f0-9]{8}-l2-/.test(n))).toBe(true);
    expect(vignettes.some((n) => n.includes("-l2-"))).toBe(false);
  });
  it("éteint : les noms d'avant, sans `l2`", async () => {
    const r = await construireDossierPage(ID, db as never);
    const f = r!.dossier.photo.fichiers;
    expect(f.length).toBe(6);
    expect(f.some((n) => n.includes("-l2-"))).toBe(false);
  });
  it("lecture en échec : traité comme éteint, le dossier est construit", async () => {
    etat.echec = true;
    const r = await construireDossierPage(ID, db as never);
    expect(r!.dossier.photo.fichiers.some((n) => n.includes("-l2-"))).toBe(false);
  });
  it("l'état change l'empreinte du dossier", async () => {
    const a = await construireDossierPage(ID, db as never);
    etat.logo = true;
    const b = await construireDossierPage(ID, db as never);
    expect(a!.empreinte).not.toBe(b!.empreinte);
  });
});
