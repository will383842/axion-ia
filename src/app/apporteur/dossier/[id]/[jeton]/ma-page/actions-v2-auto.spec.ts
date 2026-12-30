/**
 * @vitest-environment node
 *
 * Enregistrement automatique (A4) et retour du brouillon manuel (A2) : jamais de photo ni de consentement,
 * lien faux refusé, `modifier=1` conservé, limiteurs.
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
  statut: vi.fn(),
  evenement: vi.fn(),
  valider: vi.fn(),
  dejaEnvoyee: vi.fn(),
  photoEspace: vi.fn(),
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
vi.mock("@/features/apporteurs-reseau/page-equipe-photo-espace", () => ({
  CHAMP_PHOTO_ESPACE: "photo_espace",
  ficheAUnePhotoUtilisable: () => false,
  photoEspaceAReprendre: m.photoEspace,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: m.vue,
  pageEquipeDemandable: m.demandable,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMemberTexte: { findFirst: m.findFirst },
    teamMember: { findUnique: m.statut },
    teamMemberEvent: { create: m.evenement },
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/features/apporteurs-reseau/page-equipe-apercu", () => ({
  validerApercu: m.valider,
  pageDejaEnvoyee: m.dejaEnvoyee,
}));
vi.mock("@/server/equipe/textes/ecrire", () => ({ ecrireTexte: m.ecrire }));

import {
  enregistrerBrouillonAction,
  enregistrerBrouillonAutoAction,
  preparerMaPageAction,
} from "./actions-v2";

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
const BASE = `/apporteur/dossier/${ID}/jeton-secret/ma-page`;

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
  m.statut.mockResolvedValue({ status: "en_apercu" });
  m.evenement.mockResolvedValue({});
  m.valider.mockResolvedValue({ appliquee: true });
  m.dejaEnvoyee.mockResolvedValue(false);
  m.ecrire.mockResolvedValue({ id: "t" });
  m.vider.mockResolvedValue(undefined);
  m.photoEspace.mockResolvedValue(null);
});

describe("langues trop longues", () => {
  it("le champ est nommé, jamais « un souci de notre côté »", async () => {
    const u = await destination(preparerMaPageAction(fd({ ...COMPLET, q_langues: longue(50) })));
    expect(u).toContain("langues");
    expect(u).not.toMatch(/[=,]erreur/);
  });
});

describe("enregistrerBrouillonAutoAction", () => {
  it("rend { ok:true, heure } à l'heure de Paris, sans redirection", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-13T13:32:00Z")); // 14 h 32 à Paris (hiver)
    try {
      const r = await enregistrerBrouillonAutoAction(fd());
      expect(r).toEqual({ ok: true, heure: "14 h 32" });
      expect(m.redirect).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
  it("heure d'été et minutes sur deux chiffres : « 9 h 05 »", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-01T07:05:00Z"));
    try {
      expect(await enregistrerBrouillonAutoAction(fd())).toEqual({ ok: true, heure: "9 h 05" });
    } finally {
      vi.useRealTimers();
    }
  });
  it("n'écrit que le texte : photo nulle, même avec un fichier et un accord dans le formulaire", async () => {
    const formulaire = fd({ ...COMPLET }, true);
    formulaire.set("photo", new File(["x"], "p.jpg", { type: "image/jpeg" }));
    formulaire.set("photo_espace", "garder");
    await enregistrerBrouillonAutoAction(formulaire);
    expect(m.enregistrer).toHaveBeenCalledTimes(1);
    expect(m.enregistrer.mock.calls[0]![1].photo).toBeNull();
    expect(m.photoEspace).not.toHaveBeenCalled();
    expect(m.lirePhoto).not.toHaveBeenCalled();
    expect(m.demander).not.toHaveBeenCalled();
    expect(m.valider).not.toHaveBeenCalled();
    expect(m.vue).not.toHaveBeenCalled();
  });
  it("n'enregistre jamais l'accord ni l'adresse IP", async () => {
    await enregistrerBrouillonAutoAction(fd());
    expect(JSON.stringify(m.enregistrer.mock.calls[0])).not.toMatch(/203\.0\.113|accord/);
  });
  it("lien invalide : refusé, rien n'est écrit", async () => {
    m.dossier.mockResolvedValue(null);
    expect(await enregistrerBrouillonAutoAction(fd())).toEqual({ ok: false });
    expect(m.enregistrer).not.toHaveBeenCalled();
  });
  it("interrupteur éteint : refusé", async () => {
    m.actif.mockResolvedValue(false);
    expect(await enregistrerBrouillonAutoAction(fd())).toEqual({ ok: false });
    expect(m.enregistrer).not.toHaveBeenCalled();
  });
  it("limiteur propre : apporteur-page-auto:<id>, 240 par heure, panne = on laisse passer", async () => {
    await enregistrerBrouillonAutoAction(fd());
    expect(m.rate).toHaveBeenCalledWith(`apporteur-page-auto:${ID}`, {
      limit: 240,
      windowSec: 3600,
      surPanne: "laisser-passer",
    });
  });
  it("limite atteinte : { ok:false }, rien d'écrit", async () => {
    m.rate.mockResolvedValue({ allowed: false });
    expect(await enregistrerBrouillonAutoAction(fd())).toEqual({ ok: false });
    expect(m.enregistrer).not.toHaveBeenCalled();
  });
  it("échec d'écriture : { ok:false } sans lever", async () => {
    m.enregistrer.mockRejectedValue(new Error("db"));
    expect(await enregistrerBrouillonAutoAction(fd())).toEqual({ ok: false });
  });
  it("garde les choix cochés (les trois listes)", async () => {
    const f = fd();
    f.set("choix_redaction_present", "oui");
    f.append("q_types_entreprises", "artisans");
    await enregistrerBrouillonAutoAction(f);
    expect(m.enregistrer.mock.calls[0]![1].reponses["types_entreprises"]).toBe("artisans");
  });
});

describe("brouillon manuel", () => {
  it("A2 : avec modifier=1, revient vers ?ok=brouillon&modifier=1", async () => {
    const f = fd();
    f.set("modifier", "1");
    expect(await destination(enregistrerBrouillonAction(f))).toBe(
      `${BASE}?ok=brouillon&modifier=1`,
    );
  });
  it("sans modifier : inchangé", async () => {
    expect(await destination(enregistrerBrouillonAction(fd()))).toBe(`${BASE}?ok=brouillon`);
  });
  it("panne du limiteur : on autorise (brouillon) ; la préparation garde « refuser »", async () => {
    await destination(enregistrerBrouillonAction(fd()));
    expect(m.rate.mock.calls[0]![1].surPanne).toBe("laisser-passer");
    m.rate.mockClear();
    await destination(preparerMaPageAction(fd()));
    expect(m.rate.mock.calls[0]![1].surPanne).toBe("refuser");
  });
});
