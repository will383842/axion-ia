/**
 * @vitest-environment node
 *
 * Lot 2b : les choix à cliquer font l'aller-retour formulaire -> enregistrement -> consigne ;
 * valeurs hors liste jamais enregistrées ni acceptées ; listes non affichées = ancien choix conservé.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const m = vi.hoisted(() => ({
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
  sentry: vi.fn(),
  dossier: vi.fn(),
  actif: vi.fn(),
  demander: vi.fn(),
  enregistrer: vi.fn(),
  lireBrouillon: vi.fn(),
  lirePhoto: vi.fn(),
  vider: vi.fn(),
  vue: vi.fn(),
  demandable: vi.fn(),
  rate: vi.fn(),
  ecrire: vi.fn(),
  findFirst: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@sentry/nextjs", () => ({ captureException: m.sentry }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "ua",
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: m.actif,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe", () => ({ demanderMaPage: m.demander }));
vi.mock("@/features/apporteurs-reseau/page-equipe-brouillon", () => ({
  enregistrerBrouillon: m.enregistrer,
  lireBrouillon: m.lireBrouillon,
  lirePhotoBrouillon: m.lirePhoto,
  viderBrouillon: m.vider,
  codePhoto: (e: string) =>
    e.startsWith("La photo dépasse")
      ? "photo_lourde"
      : e.startsWith("La photo doit mesurer au moins")
        ? "photo_petite"
        : "photo_format",
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: m.vue,
  pageEquipeDemandable: m.demandable,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMemberTexte: { findFirst: m.findFirst },
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/server/equipe/textes/ecrire", () => ({ ecrireTexte: m.ecrire }));

import { IDS_CHOIX_REDACTION } from "@/lib/equipe/donnees/choix-redaction";
import { schemaReponse } from "@/lib/equipe/donnees/questionnaires";
import { construireBlocChoix } from "@/server/content-gen/pages-collaborateurs/consigne";
import { choixEnvoyesAuModele } from "@/server/content-gen/pages-collaborateurs/questions-envoyees";
import { enregistrerBrouillonAction, preparerMaPageAction } from "./actions-v2";

const longue = (n: number) => "a".repeat(n);
const COMPLET: Record<string, string> = {
  q_prenom: "Camille",
  q_presenteeComme: "collaboratrice",
  q_lieu: "Lyon",
  q_intitule: "Je fais connaître Axion-IA.com",
  q_presentation: longue(320),
  q_etape_1_periode: "2008 à 2020",
  q_etape_1_texte: longue(60),
  q_secteur_1_nom: "Bâtiment",
  q_secteur_1_phrase: longue(60),
  q_chemin_ia: longue(130),
  q_pourquoi_axion: longue(90),
  q_terrain_phrase: "Ils perdent du temps.",
};
const fd = (champs: Record<string, string> = COMPLET, accord = true) => {
  const f = new FormData();
  f.set("id", ID);
  f.set("jeton", "jeton-secret");
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  if (accord) f.set("accord", "oui");
  return f;
};
const destination = async (p: Promise<void>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as Error).message.replace("REDIRECT:", "");
  }
  throw new Error("aucune redirection");
};

beforeEach(() => {
  vi.clearAllMocks();
  m.dossier.mockResolvedValue({
    id: ID,
    statut: "signe",
    restreint: undefined,
    prenom: "Camille",
    nom: "Martin",
  });
  m.demandable.mockResolvedValue(true);
  m.actif.mockResolvedValue(true);
  m.rate.mockResolvedValue({ allowed: true });
  m.enregistrer.mockResolvedValue({ ok: true });
  m.lireBrouillon.mockResolvedValue(null);
  m.lirePhoto.mockResolvedValue(Buffer.from("photo"));
  m.vue.mockResolvedValue({ eligible: true, etat: "aucune", aUnePhoto: false });
  m.demander.mockResolvedValue({
    ok: true,
    photo: "deposee",
    appliquee: true,
    memberId: "fiche-1",
  });
  m.findFirst.mockResolvedValue(null);
  m.ecrire.mockResolvedValue({ id: "t" });
  m.vider.mockResolvedValue(undefined);
});

const COCHES = {
  q_types_entreprises: ["artisans", "TPE"],
  q_qualites: ["l'écoute", "le franc-parler"],
  q_facon_travailler: ["visioconférence"],
};
const avecChoix = (extra: Record<string, string[]> = COCHES, present = true) => {
  const f = fd();
  if (present) f.set("choix_redaction_present", "oui");
  for (const [k, vs] of Object.entries(extra)) for (const v of vs) f.append(k, v);
  return f;
};

describe("lot 2b : choix à cliquer, de l'envoi à la consigne", () => {
  it("brouillon : les choix cochés sont enregistrés, dans l'ordre de la liste", async () => {
    await destination(enregistrerBrouillonAction(avecChoix()));
    expect(m.enregistrer.mock.calls[0]![1].reponses).toMatchObject({
      types_entreprises: "artisans ; TPE",
      qualites: "l'écoute ; le franc-parler",
      facon_travailler: "visioconférence",
    });
  });
  it("valeurs hors liste ou en double écartées, jamais enregistrées", async () => {
    await destination(
      enregistrerBrouillonAction(
        avecChoix({
          q_types_entreprises: ["TPE", "TPE", "<script>", "multinationales"],
          q_qualites: ["inventée"],
        }),
      ),
    );
    const r = m.enregistrer.mock.calls[0]![1].reponses;
    expect(r["types_entreprises"]).toBe("TPE");
    expect(r["qualites"]).toBeUndefined();
  });
  it("listes non affichées (interrupteur éteint) : le formulaire actuel ne vide pas l'ancien choix", async () => {
    m.lireBrouillon.mockResolvedValue({ reponses: { qualites: "la rigueur" } });
    await destination(enregistrerBrouillonAction(avecChoix({}, false)));
    expect(m.enregistrer.mock.calls[0]![1].reponses["qualites"]).toBe("la rigueur");
  });
  it("listes affichées et tout décoché : le choix est effacé", async () => {
    m.lireBrouillon.mockResolvedValue({ reponses: { qualites: "la rigueur" } });
    await destination(enregistrerBrouillonAction(avecChoix({})));
    expect(m.enregistrer.mock.calls[0]![1].reponses["qualites"]).toBeUndefined();
  });
  it("envoi : les trois identifiants passent dans `categorie`, valides pour le schéma, puis dans le bloc <choix>", async () => {
    expect(await destination(preparerMaPageAction(avecChoix()))).not.toContain("e=");
    const categorie = m.demander.mock.calls[0]![0].reponse.categorie as Record<string, string>;
    expect(categorie["types_entreprises"]).toBe("artisans ; TPE");
    expect(categorie["qualites"]).toBe("l'écoute ; le franc-parler");
    expect(categorie["facon_travailler"]).toBe("visioconférence");
    const parse = schemaReponse("apporteur", "v2").safeParse({
      commun: m.demander.mock.calls[0]![0].reponse.commun,
      categorie,
      consentements: { publication: true, photo: true, linkedin: false },
    });
    expect(parse.success).toBe(true);
    const bloc = construireBlocChoix(choixEnvoyesAuModele(categorie));
    expect(bloc).toContain("la personne met en avant : l'écoute, le franc-parler");
  });
  it("sans choix cochés : `categorie` ne porte aucun des trois identifiants", async () => {
    await destination(preparerMaPageAction(avecChoix({})));
    const categorie = m.demander.mock.calls[0]![0].reponse.categorie as Record<string, string>;
    for (const id of IDS_CHOIX_REDACTION) expect(categorie[id]).toBeUndefined();
  });
  it("schéma serveur : une valeur hors liste glissée à la main est refusée", () => {
    const parse = schemaReponse("apporteur", "v2").safeParse({
      commun: {},
      categorie: { qualites: "n'importe quoi" },
      consentements: { publication: true, photo: true, linkedin: false },
    });
    expect(parse.success).toBe(false);
  });
});
