import { describe, expect, it, vi } from "vitest";
import type { PageApporteur } from "../types";

import { chiffresPages } from "../chiffres";
import {
  DROIT_VERIFIE,
  FAMILLES_ALLUMEES,
  PAGES_APPORTEURS_ALLUMEES,
  PAGES_OUVERTES,
} from "../interrupteurs";
import { developper } from "../jetons";
import {
  blocagesOuverture,
  etatReel,
  lireContenu,
  pageOuverteParSlug,
  pagesOuvertes,
  type EtatPublication,
} from "../publication";
import { liensCommission, liensComprendre } from "../liens-entree";
import { REGISTRE, entreeParSlug } from "../registre";
import { TEMOIN, temoin } from "./essais";

const datee = () => ({ ...temoin(), publieLe: "2026-12-26" });
const GUIDE = "comment-fonctionne-l-apport-d-affaires";

const tout: EtatPublication = {
  allumees: true,
  familles: {
    argent: true,
    guide: true,
    question: true,
    comparatif: true,
    sommaire: true,
    profil: true,
    metier: true,
    situation: true,
  },
  ouvertes: [TEMOIN],
  montants: true,
  droitVerifie: [],
  lire: async (slug) => (slug === TEMOIN ? datee() : lireContenu(slug)),
};

describe("première ouverture", () => {
  it("exactement les quatorze pages de la liste, aucune autre", async () => {
    expect(PAGES_APPORTEURS_ALLUMEES).toBe(true);
    expect(PAGES_OUVERTES).toHaveLength(14);
    expect((await pagesOuvertes()).map((p) => p.entree.slug).sort()).toEqual(
      [...PAGES_OUVERTES].sort(),
    );
    for (const e of REGISTRE) {
      const page = await pageOuverteParSlug(e.slug);
      expect(page !== null, e.slug).toBe(PAGES_OUVERTES.includes(e.slug));
    }
  });

  it("toutes les familles sont allumées : seule la liste des pages décide", () => {
    expect(Object.values(FAMILLES_ALLUMEES).every(Boolean)).toBe(true);
  });

  it("droit : toute page de droit ouverte est relue, toute relecture vise une page de droit", () => {
    const relues = DROIT_VERIFIE.map((r) => r.slug);
    expect(new Set(relues).size).toBe(relues.length);
    for (const s of PAGES_OUVERTES.filter((x) => entreeParSlug(x)!.droit))
      expect(relues).toContain(s);
    for (const r of DROIT_VERIFIE) {
      expect(entreeParSlug(r.slug)?.droit, r.slug).toBe(true);
      expect(entreeParSlug(r.slug)?.numero, r.slug).not.toBe("102");
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Set(r.relecteurs).size).toBe(2);
    }
  });

  it("interrupteur général éteint : plus aucune page", async () => {
    const eteint = { ...etatReel(), allumees: false };
    expect(await pagesOuvertes(eteint)).toEqual([]);
    for (const e of REGISTRE) expect(await pageOuverteParSlug(e.slug, eteint)).toBeNull();
  });

  it("liens de la page d'entrée : seulement vers des pages ouvertes", () => {
    const liens = [...liensCommission(), ...liensComprendre()];
    expect(liens).toHaveLength(5);
    for (const l of liens) expect(PAGES_OUVERTES).toContain(l.href.split("/").pop());
    const etat = {
      allumees: true,
      familles: FAMILLES_ALLUMEES,
      ouvertes: PAGES_OUVERTES,
      montants: true,
    };
    expect(liensCommission({ ...etat, allumees: false })).toEqual([]);
    expect(liensCommission({ ...etat, ouvertes: [] })).toEqual([]);
    expect(liensCommission({ ...etat, montants: false })).toEqual([]);
    expect(liensComprendre({ ...etat, familles: { guide: true } })).toHaveLength(1);
  });
});

describe("ouverture à trois niveaux", () => {
  it("général, famille et liste", async () => {
    expect((await pagesOuvertes(tout)).map((p) => p.entree.slug)).toEqual([TEMOIN]);
    expect(await pagesOuvertes({ ...tout, allumees: false })).toEqual([]);
    expect(await pagesOuvertes({ ...tout, ouvertes: [] })).toEqual([]);
    expect(await pagesOuvertes({ ...tout, familles: { ...tout.familles, argent: false } })).toEqual(
      [],
    );
  });

  it("montants éteints : les pages 1 et 61 sont fermées, sans erreur", async () => {
    expect(await pagesOuvertes({ ...tout, montants: false })).toEqual([]);
  });

  it("sans publieLe : ouverture refusée", async () => {
    await expect(pagesOuvertes({ ...tout, lire: async () => temoin() })).rejects.toThrow(
      /publieLe/,
    );
  });

  it("gabarit pas encore écrit : page absente, sans erreur", async () => {
    const etat: EtatPublication = {
      ...tout,
      ouvertes: [GUIDE],
      lire: async () => datee(),
      gabarit: async () => false,
    };
    expect(await pagesOuvertes(etat)).toEqual([]);
    expect(await pageOuverteParSlug(GUIDE, etat)).toBeNull();
  });

  it("cas concrets : un identifiant et son slug ne comptent qu'une fois", () => {
    const entree = entreeParSlug("recommander-la-journee-ia-industriel")!;
    const casPublie = (x: string) => x.replace("slug-", "id-");
    const compter = (casLies: string[]) =>
      blocagesOuverture({ ...datee(), casLies }, entree, { droitVerifie: [], casPublie }).join();
    expect(compter(["id-a", "slug-a", "id-b"])).toMatch(/moins de 3 cas/);
    expect(compter(["id-a", "slug-b", "id-c"])).not.toMatch(/moins de 3 cas/);
  });

  it.each([
    ["sujet inconnu", { ouvertes: ["x"] }, /absent du registre/],
    ["sans contenu", { lire: async (): Promise<PageApporteur | null> => null }, /aucun contenu/],
    [
      "page [D] non relue",
      {
        ouvertes: ["simulateur-commission-apporteur-d-affaires"],
        lire: async () => temoin(),
      },
      /DROIT_VERIFIE/,
    ],
    [
      "métier sans 3 cas",
      {
        ouvertes: ["recommander-la-journee-ia-industriel"],
        lire: async () => ({ ...temoin(), casLies: ["a", "b", "c"] }),
        casPublie: (x: string) => x !== "c",
      },
      /moins de 3 cas/,
    ],
  ])("configuration incohérente (%s) : erreur levée", async (_, diff, attendu) => {
    await expect(pagesOuvertes({ ...tout, ...diff })).rejects.toThrow(attendu);
  });

  it("le drapeau des commissions publiques coupe aussi les montants", async () => {
    vi.resetModules();
    vi.doMock("@/content/recrutement/commission-publique", () => ({
      COMMISSIONS_PUBLIQUES_AFFICHEES: false,
    }));
    const { chiffresPages: c } = await import("../chiffres");
    expect(c().affiches).toBe(false);
    vi.doUnmock("@/content/recrutement/commission-publique");
    vi.resetModules();
  });
});

describe("montants éteints : aucun chiffre ne reste", () => {
  it("ni montant, ni tableau, ni exemple du contrat", () => {
    const page = developper(temoin(), chiffresPages(false));
    const texte = JSON.stringify({ ...page, sections: page.sections.map((s) => s.bloc) }, (k, v) =>
      k === "sources" ? undefined : (v as unknown),
    );
    expect(texte).not.toMatch(/€|\d[\s\u00a0]%|\{\{/);
    expect(page.sections.map((s) => s.bloc.type)).not.toContain("tableau-commission");
    expect(page.reponse).toContain("une commission".replace("u", "U"));
  });
});
