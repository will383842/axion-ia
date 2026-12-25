/**
 * @vitest-environment node
 *
 * Actions de « Ma page web » v2 : le brouillon est enregistré AVANT toute validation ; photo du brouillon réutilisée ;
 * succès = fiche `en_apercu` + lignes `origine` + brouillon vidé (update, jamais delete) ; lien faux ou
 * interrupteur éteint = aucune écriture.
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

import { ANCRE_ERREUR_V2, TEXTES_MA_PAGE_V2 } from "./textes-v2";
import {
  enregistrerBrouillonAction,
  preparerMaPageAction,
  validerApercuAction,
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
const grosFichier = () => {
  const f = new File(["x"], "photo.jpg", { type: "image/jpeg" });
  Object.defineProperty(f, "size", { value: 6 * 1024 * 1024 });
  const lecture = vi.fn(async () => new ArrayBuffer(1));
  Object.defineProperty(f, "arrayBuffer", { value: lecture });
  return { f, lecture };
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
});

describe("enregistrerBrouillonAction", () => {
  it("S5 : photo de plus de 5 Mo, jamais copiée en mémoire avant le contrôle", async () => {
    const { f, lecture } = grosFichier();
    const formulaire = fd();
    formulaire.set("photo", f);
    await destination(enregistrerBrouillonAction(formulaire));
    expect(lecture).not.toHaveBeenCalled();
    expect(m.enregistrer.mock.calls[0]![1].photo.length).toBeGreaterThan(5 * 1024 * 1024);
  });
  it("brouillon ancien -> sauvegarde -> secteurs conservés", async () => {
    m.lireBrouillon.mockResolvedValue({
      reponses: { secteur_1_nom: "Bâtiment", secteur_2_nom: "Santé" },
    });
    const { q_secteur_1_nom: _a, ...sans } = COMPLET;
    await destination(enregistrerBrouillonAction(fd(sans)));
    expect(m.enregistrer.mock.calls[0]![1].reponses).toMatchObject({
      secteur_1_nom: "Bâtiment",
      secteur_2_nom: "Santé",
    });
  });
  it("5 secteurs cochés -> secteur_1..5_nom ; Autre décoché -> secteur_autre vidé", async () => {
    const f = fd({ ...COMPLET, q_secteur_autre: "Pêche" });
    for (const s of [
      "Bâtiment et travaux publics",
      "Industrie et fabrication",
      "Commerce de détail",
      "Transport et logistique",
      "Santé : cabinets médicaux et paramédicaux",
    ])
      f.append("q_secteurs_choix", s);
    await destination(enregistrerBrouillonAction(f));
    const r = m.enregistrer.mock.calls[0]![1].reponses;
    expect(r["secteur_5_nom"]).toBe("Santé : cabinets médicaux et paramédicaux");
    expect(r["secteur_autre"]).toBeUndefined();
  });
  it("enregistre et redirige vers ?ok=brouillon", async () => {
    expect(await destination(enregistrerBrouillonAction(fd()))).toBe(`${BASE}?ok=brouillon`);
    expect(m.enregistrer).toHaveBeenCalledTimes(1);
    expect(m.enregistrer.mock.calls[0]![1].reponses).toMatchObject({ prenom: "Camille" });
  });
  it("erreur de photo : redirection vers ?e=photo_petite#groupe-photo", async () => {
    m.enregistrer.mockResolvedValue({ ok: false, code: "photo_petite" });
    expect(await destination(enregistrerBrouillonAction(fd()))).toBe(
      `${BASE}?e=photo_petite#groupe-photo`,
    );
  });
  it("(d) lien faux : page neutre, aucune écriture", async () => {
    m.dossier.mockResolvedValue(null);
    await destination(enregistrerBrouillonAction(fd()));
    expect(m.enregistrer).not.toHaveBeenCalled();
  });
  it("(e) interrupteur éteint : aucune écriture", async () => {
    m.actif.mockResolvedValue(false);
    await destination(enregistrerBrouillonAction(fd()));
    expect(m.enregistrer).not.toHaveBeenCalled();
  });
  it("limite atteinte : ?e=limite, rien d'écrit", async () => {
    m.rate.mockResolvedValue({ allowed: false });
    expect(await destination(enregistrerBrouillonAction(fd()))).toBe(`${BASE}?e=limite`);
    expect(m.enregistrer).not.toHaveBeenCalled();
  });
});

describe("preparerMaPageAction", () => {
  it("(a) envoi incomplet : brouillon ENREGISTRÉ puis redirection ?e=", async () => {
    const d = await destination(
      preparerMaPageAction(fd({ q_prenom: "Camille", q_presentation: "court" }, false)),
    );
    expect(m.enregistrer).toHaveBeenCalledTimes(1);
    expect(d.startsWith(`${BASE}?e=`)).toBe(true);
    const codes = d.split("?e=")[1]!.split("#")[0]!.split(",");
    expect(codes).toEqual(
      expect.arrayContaining([
        "presentation",
        "etape",
        "secteur",
        "chemin_ia",
        "pourquoi_axion",
        "accord",
      ]),
    );
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("un seul secteur coché : code secteurs_nombre, message « Cochez de 2 à 5 secteurs. »", async () => {
    const f = fd();
    f.append("q_secteurs_choix", "Agroalimentaire");
    const d = await destination(preparerMaPageAction(f));
    const codes = d.split("?e=")[1]!.split("#")[0]!.split(",");
    expect(codes).toContain("secteurs_nombre");
    expect(codes).not.toContain("secteur_autre");
    expect(TEXTES_MA_PAGE_V2.erreurs["secteurs_nombre"]).toBe("Cochez de 2 à 5 secteurs.");
    expect(ANCRE_ERREUR_V2["secteurs_nombre"]).toBe("#q-secteurs_choix");
  });
  it("texte d'étape trop court (moins de 10 caractères) : code etape_courte, qui dit la longueur attendue", async () => {
    const d = await destination(
      preparerMaPageAction(fd({ ...COMPLET, q_etape_1_texte: longue(9) })),
    );
    const codes = d.split("?e=")[1]!.split("#")[0]!.split(",");
    expect(codes).toContain("etape_courte");
    expect(codes).not.toContain("etape");
    expect(TEXTES_MA_PAGE_V2.erreurs["etape_courte"]).toMatch(/au moins 10 caractères/);
    expect(TEXTES_MA_PAGE_V2.erreurs["etape_courte"]).not.toMatch(/au moins une étape/);
    expect(ANCRE_ERREUR_V2["etape_courte"]).toBe("#q-etape_1_texte");
  });
  it.each([
    ["q_presentation", 40, "presentation"],
    ["q_chemin_ia", 30, "chemin_ia"],
    ["q_pourquoi_axion", 20, "pourquoi_axion"],
    ["q_etape_1_texte", 10, "etape_courte"],
  ] as const)(
    "serveur, %s : minimum %i, un caractère de moins refusé",
    async (champ, min, code) => {
      const codes = async (n: number) => {
        const d = await destination(preparerMaPageAction(fd({ ...COMPLET, [champ]: longue(n) })));
        return (d.split("?e=")[1] ?? "").split("#")[0]!.split(",");
      };
      expect(await codes(min - 1)).toContain(code);
      expect(await codes(min)).not.toContain(code);
    },
  );
  it("étape absente : le message reste « indiquez au moins une étape »", async () => {
    const d = await destination(
      preparerMaPageAction(fd({ ...COMPLET, q_etape_1_texte: "", q_etape_1_periode: "" })),
    );
    const codes = d.split("?e=")[1]!.split("#")[0]!.split(",");
    expect(codes).toContain("etape");
    expect(codes).not.toContain("etape_courte");
  });
  it("sans accord ni photo : accord et photo_manque", async () => {
    m.lirePhoto.mockResolvedValue(null);
    const d = await destination(preparerMaPageAction(fd(COMPLET, false)));
    const codes = d.split("?e=")[1]!.split("#")[0]!.split(",");
    expect(codes).toEqual(expect.arrayContaining(["accord", "photo_manque"]));
  });
  it("(b) la photo du brouillon est utilisée si le formulaire n'en porte pas", async () => {
    await destination(preparerMaPageAction(fd()));
    expect(m.demander.mock.calls[0]![0].photo).toEqual(Buffer.from("photo"));
  });
  it("(c) succès : v2, en_apercu, accord v2, origines, brouillon vidé", async () => {
    expect(await destination(preparerMaPageAction(fd()))).toBe(BASE);
    expect(m.demander.mock.calls[0]![0]).toMatchObject({
      questionnaire: "v2",
      statutApresEnvoi: "en_apercu",
      versionAccord: "v2",
      accord: true,
    });
    const sections = m.ecrire.mock.calls.map((c) => c[0].section as string);
    expect(sections).toEqual(
      expect.arrayContaining([
        "intitule",
        "presentation",
        "chemin_ia",
        "pourquoi_axion",
        "etape_1_texte",
        "secteur_1_phrase",
      ]),
    );
    expect(sections.some((s) => /_periode$/.test(s) || s.startsWith("terrain_"))).toBe(false);
    for (const c of m.ecrire.mock.calls) {
      expect(c[0]).toMatchObject({ memberId: "fiche-1", version: "origine", auteur: "personne" });
    }
    expect(m.vider).toHaveBeenCalledTimes(1);
  });
  it("nouvelle soumission : une origine identique à la dernière n'est pas réécrite", async () => {
    m.findFirst.mockImplementation(async ({ where }: { where: { section: string } }) =>
      where.section === "presentation" ? { texte: longue(320) } : null,
    );
    await destination(preparerMaPageAction(fd()));
    expect(m.ecrire.mock.calls.map((c) => c[0].section)).not.toContain("presentation");
  });
  it("origines en échec : journal fixe, brouillon NON vidé, ?e=erreur", async () => {
    m.ecrire.mockRejectedValue(new Error("boom contenu secret"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await destination(preparerMaPageAction(fd()))).toBe(`${BASE}?e=erreur`);
    expect(m.vider).not.toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
    log.mockRestore();
  });
  it("demanderMaPage refuse : correspondance des motifs", async () => {
    m.demander.mockResolvedValue({ ok: false, motif: "prenom", message: "x" });
    expect(await destination(preparerMaPageAction(fd()))).toBe(`${BASE}?e=prenom`);
    m.demander.mockResolvedValue({ ok: false, motif: "photo", message: "La photo dépasse 5 Mo." });
    expect(await destination(preparerMaPageAction(fd()))).toBe(`${BASE}?e=photo_lourde`);
    m.demander.mockResolvedValue({
      ok: false,
      motif: "photo",
      message: "Format refusé : JPEG, PNG ou WebP seulement.",
    });
    expect(await destination(preparerMaPageAction(fd()))).toBe(`${BASE}?e=photo_format`);
    m.demander.mockResolvedValue({ ok: false, motif: "invalide", message: "x" });
    expect(await destination(preparerMaPageAction(fd()))).toBe(`${BASE}?e=erreur`);
    expect(m.vider).not.toHaveBeenCalled();
  });
  it("exception : Sentry ne reçoit qu'une erreur neutre", async () => {
    m.demander.mockRejectedValue(new Error("camille@example.fr jeton-secret"));
    expect(await destination(preparerMaPageAction(fd()))).toBe(`${BASE}?e=erreur`);
    expect(JSON.stringify(m.sentry.mock.calls)).not.toMatch(/camille@|jeton-secret/);
  });
  it("(d)(e) lien faux ou interrupteur éteint : aucune écriture", async () => {
    m.actif.mockResolvedValue(false);
    await destination(preparerMaPageAction(fd()));
    m.dossier.mockResolvedValue(null);
    await destination(preparerMaPageAction(fd()));
    expect(m.enregistrer).not.toHaveBeenCalled();
    expect(m.demander).not.toHaveBeenCalled();
  });
});

describe("reprise pendant la relecture (« Modifier mes réponses » depuis l'état envoyé)", () => {
  it("fiche a_valider : une trace « reprise_par_apporteur » est écrite, sans texte de la page", async () => {
    m.statut.mockResolvedValue({ status: "a_valider" });
    expect(await destination(preparerMaPageAction(fd()))).toBe(BASE);
    expect(m.evenement).toHaveBeenCalledTimes(1);
    const data = m.evenement.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      memberId: "fiche-1",
      action: "reprise_par_apporteur",
      actor: "espace_apporteur",
    });
    expect(JSON.stringify(data)).not.toContain("Camille");
  });
  it("fiche en_apercu (cas ordinaire) : aucune trace", async () => {
    await destination(preparerMaPageAction(fd()));
    expect(m.evenement).not.toHaveBeenCalled();
  });
  it("la trace ne bloque jamais la reprise", async () => {
    m.statut.mockResolvedValue({ status: "a_valider" });
    m.evenement.mockRejectedValue(new Error("base"));
    expect(await destination(preparerMaPageAction(fd()))).toBe(BASE);
  });
});

describe("validerApercuAction", () => {
  it("envoi appliqué : ?ok=envoye", async () => {
    expect(await destination(validerApercuAction(fd({}, false)))).toBe(`${BASE}?ok=envoye`);
  });
  it("double clic : rien d'appliqué mais la page est déjà envoyée : ?ok=envoye", async () => {
    m.valider.mockResolvedValue({ appliquee: false });
    m.dejaEnvoyee.mockResolvedValue(true);
    expect(await destination(validerApercuAction(fd({}, false)))).toBe(`${BASE}?ok=envoye`);
  });
  it("rien d'appliqué et pas envoyée (fiche passée en préparation) : retour à l'écran, sans erreur", async () => {
    m.valider.mockResolvedValue({ appliquee: false });
    m.dejaEnvoyee.mockResolvedValue(false);
    expect(await destination(validerApercuAction(fd({}, false)))).toBe(BASE);
  });
  it("exception : ?e=erreur", async () => {
    m.valider.mockRejectedValue(new Error("base"));
    expect(await destination(validerApercuAction(fd({}, false)))).toBe(`${BASE}?e=erreur`);
  });
});
