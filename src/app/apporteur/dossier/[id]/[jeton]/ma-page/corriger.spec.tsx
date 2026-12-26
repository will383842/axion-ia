/**
 * @vitest-environment node
 */
// B2c2 : corriger un texte de l'aperçu. Ajout seulement (`version: "personne"`), rien n'est écrasé.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  dossier: vi.fn(),
  demandable: vi.fn(),
  v2: vi.fn(),
  membre: { findUnique: vi.fn() },
  vigueur: vi.fn(),
  ecrire: vi.fn(),
  debit: vi.fn(),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.debit }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: m.demandable,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({ maPageV2Active: m.v2 }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: m.membre } }));
vi.mock("@/server/equipe/textes/lecture", () => ({ lireTextesEnVigueur: m.vigueur }));
vi.mock("@/server/equipe/textes/ecrire", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/equipe/textes/ecrire")>()),
  ecrireTexte: m.ecrire,
}));

import { corrigerTextesAction } from "./actions-corriger";
import { FormulaireCorriger } from "./FormulaireCorriger";

const ID = "33333333-3333-4333-8333-333333333333";
const racine = `/apporteur/dossier/${ID}/jeton/ma-page`;
const base = racine;
const texte = (t: string) => ({
  texte: t,
  version: "amelioree",
  changeLeFond: false,
  creeLe: new Date(),
});

function form(champs: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("jeton", "jeton");
  for (const [k, v] of Object.entries(champs)) fd.set(k, v);
  return fd;
}
async function cible(champs: Record<string, string>): Promise<string> {
  try {
    await corrigerTextesAction(form(champs));
  } catch (e) {
    return String((e as Error).message).replace(/^REDIRECT:/, "");
  }
  return "";
}

beforeEach(() => {
  vi.clearAllMocks();
  m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: false, prenom: "Camille" });
  m.demandable.mockResolvedValue(true);
  m.v2.mockResolvedValue(true);
  m.membre.findUnique.mockResolvedValue({ id: "f1", status: "en_apercu", categoryAnswers: null });
  m.vigueur.mockResolvedValue({
    intitule: texte("Je guide les dirigeants."),
    presentation: texte("Bonjour, je m'appelle Camille."),
  });
  m.ecrire.mockResolvedValue({ id: "t1" });
  m.debit.mockResolvedValue({ allowed: true });
});

describe("corrigerTextesAction", () => {
  it("(a) n'écrit que les questions modifiées, section = identifiant de question", async () => {
    const r = await cible({
      q_intitule: "Je guide les dirigeants.",
      q_presentation: "Bonjour, je suis Camille.",
    });
    expect(r).toBe(`${base}/apercu`);
    expect(m.ecrire).toHaveBeenCalledTimes(1);
    expect(m.ecrire).toHaveBeenCalledWith({
      memberId: "f1",
      section: "presentation",
      version: "personne",
      texte: "Bonjour, je suis Camille.",
      auteur: "personne",
    });
  });

  it("(a bis) ignore une question qui n'a pas de texte proposé (période, terrain)", async () => {
    await cible({
      q_etape_1_periode: "2020",
      q_terrain_hesitation: "Lancez-vous.",
      q_inconnue: "x",
    });
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("(a ter) un texte vidé n'écrase rien et n'écrit rien", async () => {
    await cible({ q_presentation: "   " });
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("(b) fiche hors `en_apercu` → rien n'est écrit", async () => {
    m.membre.findUnique.mockResolvedValue({ id: "f1", status: "a_valider", categoryAnswers: null });
    expect(await cible({ q_presentation: "Autre texte" })).toBe(base);
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("(b bis) lien faux ou interrupteur éteint → rien n'est écrit", async () => {
    m.dossier.mockResolvedValue(null);
    await cible({ q_presentation: "Autre texte" });
    m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: false });
    m.v2.mockResolvedValue(false);
    await cible({ q_presentation: "Autre texte" });
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("au-delà de la limite de fréquence : rien n'est écrit, message sur l'écran de correction", async () => {
    m.debit.mockResolvedValue({ allowed: false });
    expect(await cible({ q_presentation: "Autre texte" })).toBe(`${base}/corriger?corriger=limite`);
    expect(m.ecrire).not.toHaveBeenCalled();
    // Même choix que le brouillon : une panne du compteur laisse passer.
    expect(m.debit).toHaveBeenCalledWith(`apporteur-page-corriger:id:${ID}`, {
      limit: 30,
      windowSec: 3600,
      surPanne: "laisser-passer",
    });
    const html = renderToStaticMarkup(
      <FormulaireCorriger id={ID} jeton="j" prenom="Camille" accord="n" textes={{}} limite />,
    );
    expect(html).toContain("Réessayez dans une heure");
  });

  it("dépasse `max` → refus, rien d'écrit", async () => {
    await cible({ q_intitule: "x".repeat(5000) });
    expect(m.ecrire).not.toHaveBeenCalled();
  });
});

describe("FormulaireCorriger", () => {
  it("(c) formulaire natif, textes en vigueur, groupés par section, périodes et terrain absents", () => {
    const html = renderToStaticMarkup(
      <FormulaireCorriger
        id={ID}
        jeton="jeton"
        prenom="Camille"
        accord="n"
        textes={{
          intitule: "Je guide les dirigeants.",
          presentation: "Bonjour, je m'appelle Camille.",
          terrain_hesitation: "Lancez-vous.",
        }}
      />,
    );
    expect(html).toContain("<form");
    expect(html).toContain('name="q_intitule"');
    expect(html).toContain('name="q_presentation"');
    expect(html).not.toContain("terrain_hesitation");
    expect(html).not.toContain("_periode");
    expect(html).toContain("Enregistrer mes corrections");
    expect(html).toContain("← Revenir à l&#x27;aperçu");
    expect(html).toContain("Corrigez ce que vous voulez. Votre texte d&#x27;origine est gardé.");
    expect(html).not.toMatch(/Axion-IA(?!\.com)/);
    expect(html.indexOf("q_intitule")).toBeLessThan(html.indexOf("q_presentation"));
  });
});
