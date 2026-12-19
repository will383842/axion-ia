import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CODES_REFUS } from "../contrat-appel";
import { TEXTES_APPEL } from "../textes-appel";
import { moteurSimule } from "./moteur-simule";

const m = moteurSimule();
const h = vi.hoisted(() => ({
  lien: true,
  statut: "signe",
  restreint: false,
  propre: true,
  emprunt: null as string | null,
  autorise: true,
  autoriseIp: true,
  cles: [] as string[],
  panne: false,
  requetes: [] as unknown[],
  redirige: vi.fn((_u: string, _t: unknown) => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: h.redirige,
  RedirectType: { push: "push", replace: "replace" },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "1.1.1.1" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string) => {
    h.cles.push(cle);
    return { allowed: cle.includes("appel-ip:") ? h.autoriseIp : h.autorise };
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () =>
    h.lien ? { id: "app1", restreint: h.restreint, statut: h.statut } : null,
}));
vi.mock("@/features/apporteurs-reseau/signature", () => ({
  etatDeLaPage: (s: string) => (s === "signe" ? "signe" : "autre"),
}));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: async () => {
    if (h.panne) throw new Error("panne avec donnée personnelle");
    return h.emprunt;
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findFirst: async (a: unknown) => {
        h.requetes.push(a);
        return h.propre ? { id: "x" } : null;
      },
    },
  },
}));
vi.mock("../gestes", () => ({ gestesAppel: () => m.gestes }));

import {
  demanderMessageAppel,
  noterContactAppel,
  noterEssaiAppel,
  prendreAppel,
} from "../appel-actions";

const ID = "11111111-1111-4111-8111-111111111111";
const CLE = "22222222-2222-4222-8222-222222222222";
const fd = (extra: Record<string, string> = {}) => {
  const f = new FormData();
  f.set("id", "app1");
  f.set("jeton", "jet");
  f.set("demandeId", ID);
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};
const essai = (extra: Record<string, string> = {}) =>
  fd({
    cleEnvoi: CLE,
    prolongationsVues: "0",
    comment: "telephone",
    quand: "maintenant",
    ...extra,
  });
const contact = (extra: Record<string, string> = {}) =>
  fd({
    cleEnvoi: CLE,
    comment: "telephone",
    quand: "maintenant",
    souhait: "rdv",
    certifie: "oui",
    ...extra,
  });

/** Lance l'action ; rend l'adresse de redirection, ou null si aucune. */
async function lancer(action: (f: FormData) => Promise<void>, f: FormData): Promise<string | null> {
  h.redirige.mockClear();
  try {
    await action(f);
  } catch (e) {
    if ((e as Error).message !== "NEXT_REDIRECT") throw e;
  }
  return h.redirige.mock.calls[0]?.[0] ?? null;
}
const BASE = "/apporteur/dossier/app1/jet/demandes";
const cible = (q: string) => `${BASE}?${q}&demande=${ID}`;

beforeEach(() => {
  Object.assign(h, {
    lien: true,
    statut: "signe",
    restreint: false,
    propre: true,
    emprunt: null,
    autorise: true,
    autoriseIp: true,
    panne: false,
  });
  h.cles.length = 0;
  h.requetes.length = 0;
  m.vider();
});

describe("garde commune", () => {
  it("prendre : appelle le moteur avec l'identité relue (jamais celle du formulaire) et redirige en replace", async () => {
    const u = await lancer(prendreAppel, fd({ apporteurId: "pirate" }));
    expect(u).toBe(cible("fait=pris"));
    expect(h.redirige.mock.calls[0]![1]).toBe("replace");
    expect(m.appels).toEqual([
      { geste: "prendre", entree: { apporteurId: "app1", demandeId: ID } },
    ]);
  });
  it("la demande est cherchée avec son id ET l'apporteur relu du lien, jamais celui du formulaire", async () => {
    await lancer(prendreAppel, fd({ apporteurId: "pirate" }));
    expect(h.requetes).toHaveLength(1);
    expect((h.requetes[0] as { where: unknown }).where).toEqual({ id: ID, apporteurId: "app1" });
  });
  it("demande d'un autre apporteur : rien au moteur, mais un résultat visible (adresse générique)", async () => {
    h.propre = false;
    expect(await lancer(prendreAppel, fd())).toBe(cible("refus=indisponible"));
    expect(m.appels).toHaveLength(0);
  });
  it("statut non signé, dossier restreint, lien faux : rien au moteur, même adresse générique pour tous (rien ne se révèle)", async () => {
    for (const cas of [{ statut: "brouillon" }, { restreint: true }, { lien: false }]) {
      Object.assign(h, { statut: "signe", restreint: false, lien: true, autorise: true }, cas);
      expect(await lancer(prendreAppel, fd()), JSON.stringify(cas)).toBe(
        cible("refus=indisponible"),
      );
    }
    expect(m.appels).toHaveLength(0);
  });
  it("débit par apporteur dépassé : texte propre au débit, rien au moteur ; la clé est celle de l'apporteur, pas de l'adresse IP", async () => {
    h.autorise = false;
    expect(await lancer(prendreAppel, fd())).toBe(cible("refus=debit"));
    expect(m.appels).toHaveLength(0);
    expect(h.cles).toContain("apporteur-demandes:appel:app1");
    expect(TEXTES_APPEL.refus.debit).toBe(
      "Beaucoup de clics en peu de temps. Réessayez dans quelques minutes.",
    );
  });
  it("deux apporteurs derrière la même adresse IP ne se bloquent pas : seul le plafond de l'apporteur compte tant que l'IP est sous son plafond large", async () => {
    h.autorise = true;
    expect(await lancer(prendreAppel, fd())).toBe(cible("fait=pris"));
    expect(h.cles.some((c) => c.startsWith("apporteur-demandes:appel-ip:"))).toBe(true);
  });
  it("plafond large par adresse IP dépassé : même texte de débit, avant toute lecture du dossier", async () => {
    h.autoriseIp = false;
    expect(await lancer(prendreAppel, fd())).toBe(cible("refus=debit"));
    expect(m.appels).toHaveLength(0);
    expect(h.cles.some((c) => c === "apporteur-demandes:appel:app1")).toBe(false);
  });
  it("demande d'un autre apporteur au plafond : adresse générique, le débit ne se dit pas (rien ne se révèle)", async () => {
    h.propre = false;
    h.autorise = false;
    expect(await lancer(prendreAppel, fd())).toBe(cible("refus=indisponible"));
  });
  it("formulaire sans lien (ni id ni jeton) : rien, aucune adresse inventée", async () => {
    const f = fd();
    f.set("jeton", "");
    h.lien = false;
    expect(await lancer(prendreAppel, f)).toBeNull();
  });
  it("identifiant de demande invalide : rien au moteur, retour sans numéro de demande", async () => {
    expect(await lancer(prendreAppel, fd({ demandeId: "x" }))).toBe(`${BASE}?refus=indisponible`);
    expect(m.appels).toHaveLength(0);
  });
  it("emprunt d'un apporteur réel : code emprunt, le moteur n'est pas appelé", async () => {
    h.emprunt = "Action impossible";
    expect(await lancer(prendreAppel, fd())).toBe(cible("refus=emprunt"));
    expect(await lancer(noterEssaiAppel, essai())).toBe(cible("refus=emprunt"));
    expect(m.appels).toHaveLength(0);
  });
  it("panne : code indisponible, la panne n'est pas rejouée et rien de personnel n'est journalisé", async () => {
    h.panne = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await lancer(prendreAppel, fd())).toBe(cible("refus=indisponible"));
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
  it("redirect est appelé hors du try : sa levée n'est jamais avalée", async () => {
    await expect(prendreAppel(fd())).rejects.toThrow("NEXT_REDIRECT");
    const src = readFileSync(join(__dirname, "..", "appel-actions.ts"), "utf8");
    const corps = src.slice(
      src.indexOf("async function lancer"),
      src.indexOf("export async function prendreAppel"),
    );
    const apresCatch = corps.slice(corps.indexOf("catch"));
    expect(apresCatch.indexOf("redirect(")).toBeGreaterThan(apresCatch.indexOf("}\n"));
    expect(src).toContain("RedirectType.replace");
  });
});

describe("double envoi et résultats du moteur", () => {
  it("même cleEnvoi envoyée deux fois : fait=deja la seconde fois", async () => {
    expect(await lancer(noterEssaiAppel, essai())).toBe(cible("fait=essai"));
    expect(await lancer(noterEssaiAppel, essai())).toBe(cible("fait=deja"));
  });
  it("un refus du moteur est rendu tel quel, et chaque code a un texte", async () => {
    for (const code of CODES_REFUS) {
      m.repondre({ ok: false, code });
      expect(await lancer(prendreAppel, fd())).toBe(cible(`refus=${code}`));
    }
    const t = TEXTES_APPEL;
    const textes: Record<string, string | undefined> = {
      trop_tard: t.tropTard,
      deja_prise: t.dejaPrise,
      reprise_equipe: t.repriseEquipe,
      non_prenable: t.nonPrenable,
      conflit: t.refus.conflit,
      essai_trop_tot: t.refus.essaiTropTot("x"),
      essais_epuises: t.refus.essaisEpuises("x"),
      saisie: t.refus.saisie,
      emprunt: t.refus.emprunt,
      indisponible: t.refus.indisponible,
      refus: t.refus.indisponible,
    };
    for (const code of CODES_REFUS) expect(textes[code], code).toBeTruthy();
  });
  it("demanderMessage passe par le moteur", async () => {
    expect(await lancer(demanderMessageAppel, fd())).toBe(cible("fait=message"));
  });
});

describe("saisie de l'essai", () => {
  const saisie = cible("refus=saisie");
  it.each([
    ["clé invalide", { cleEnvoi: "pas-un-uuid" }],
    ["clé absente", { cleEnvoi: "" }],
    ["prolongations hors liste", { prolongationsVues: "3" }],
    ["moyen hors liste", { comment: "pigeon" }],
    ["quand inconnu", { quand: "hier" }],
    ["date illisible", { quand: "autre", quandAt: "bientôt" }],
    ["date future", { quand: "autre", quandAt: "2999-01-01T10:00" }],
    ["30 février", { quand: "autre", quandAt: "2026-02-30T10:00" }],
    ["31 avril", { quand: "autre", quandAt: "2026-04-31T10:00" }],
    ["24 h 00", { quand: "autre", quandAt: "2026-01-15T24:00" }],
    ["29 février d'une année non bissextile", { quand: "autre", quandAt: "2026-02-29T10:00" }],
    ["mois 13", { quand: "autre", quandAt: "2026-13-01T10:00" }],
    ["minute 60", { quand: "autre", quandAt: "2026-01-15T10:60" }],
    [
      "heure inexistante (passage à l'heure d'été)",
      { quand: "autre", quandAt: "2026-03-29T02:30" },
    ],
  ])("%s : code saisie, moteur non appelé", async (_n, extra) => {
    expect(await lancer(noterEssaiAppel, essai(extra))).toBe(saisie);
    expect(m.appels).toHaveLength(0);
  });
  it("date passée lue en heure de Paris", async () => {
    expect(
      await lancer(noterEssaiAppel, essai({ quand: "autre", quandAt: "2026-01-15T10:30" })),
    ).toBe(cible("fait=essai"));
    const e = m.appels[0]!.entree as { faitAt: Date; prolongationsVues: number };
    expect(e.faitAt.toISOString()).toBe("2026-01-15T09:30:00.000Z");
    expect(e.prolongationsVues).toBe(0);
  });
});

describe("saisie du contact", () => {
  const saisie = cible("refus=saisie");
  it.each([
    ["motif hors liste", { souhait: "rien:caprice" }],
    ["rien sans motif", { souhait: "rien" }],
    ["motif sur une suite", { souhait: "rdv:budget" }],
    ["souhait hors liste", { souhait: "dormir" }],
    ["non certifié", { certifie: "" }],
    ["moyen hors liste", { comment: "telepathie" }],
    ["date future", { quand: "autre", quandAt: "2999-01-01T10:00" }],
    ["note trop longue", { note: "x".repeat(501) }],
    ["personne trop longue", { avecQui: "x".repeat(121) }],
    ["date prévue illisible", { datePrevue: "demain" }],
    ["30 février (heure du fait)", { quand: "autre", quandAt: "2026-02-30T10:00" }],
    ["24 h 00 (heure du fait)", { quand: "autre", quandAt: "2026-01-15T24:00" }],
    ["heure du fait inexistante (heure d'été)", { quand: "autre", quandAt: "2026-03-29T02:30" }],
    ["date prévue : 30 février", { datePrevue: "2026-02-30" }],
    ["date prévue : 31 avril", { datePrevue: "2999-04-31" }],
    ["date prévue : mois 00", { datePrevue: "2999-00-10" }],
    [
      "date prévue avant le jour du fait",
      { quand: "autre", quandAt: "2026-01-15T10:00", datePrevue: "2026-01-14" },
    ],
    ["souhait à trois morceaux", { souhait: "rien:budget:xxx" }],
    ["souhait à trois morceaux (rien:budget:)", { souhait: "rien:budget:" }],
  ])("%s : code saisie", async (_n, extra) => {
    expect(await lancer(noterContactAppel, contact(extra))).toBe(saisie);
    expect(m.appels).toHaveLength(0);
  });
  it("saisie complète : transmise bornée au moteur", async () => {
    const u = await lancer(
      noterContactAppel,
      contact({
        souhait: "rappel",
        avecQui: "  Mme Roux ",
        datePrevue: "2999-02-03",
        note: " ok ",
      }),
    );
    expect(u).toBe(cible("fait=contact"));
    const e = m.appels[0]!.entree as Record<string, unknown>;
    expect(e).toMatchObject({
      apporteurId: "app1",
      demandeId: ID,
      cleEnvoi: CLE,
      moyen: "telephone",
      personneJointe: "Mme Roux",
      suite: "rappel",
      motifSansSuite: null,
      note: "ok",
      certifie: true,
    });
    expect((e.suiteAt as Date).toISOString().slice(0, 10)).toBe("2999-02-03");
  });
  it("date prévue le jour même du fait : acceptée ; un jour après : acceptée", async () => {
    for (const [i, jour] of ["2026-01-15", "2026-01-16"].entries()) {
      m.appels.length = 0;
      expect(
        await lancer(
          noterContactAppel,
          contact({
            cleEnvoi: `22222222-2222-4222-8222-22222222222${i}`,
            souhait: "rdv",
            quand: "autre",
            quandAt: "2026-01-15T16:00",
            datePrevue: jour,
          }),
        ),
      ).toBe(cible("fait=contact"));
      expect(m.appels).toHaveLength(1);
    }
  });
  it("date prévue le jour même, fait à 15:00 : suiteAt = l'heure du fait, jamais avant ; fait le matin : midi", async () => {
    await lancer(
      noterContactAppel,
      contact({
        souhait: "rdv",
        quand: "autre",
        quandAt: "2026-01-15T15:00",
        datePrevue: "2026-01-15",
      }),
    );
    const apres = m.appels[0]!.entree as { faitAt: Date; suiteAt: Date };
    expect(apres.faitAt.toISOString()).toBe("2026-01-15T14:00:00.000Z");
    expect(apres.suiteAt.toISOString()).toBe("2026-01-15T14:00:00.000Z");
    m.appels.length = 0;
    await lancer(
      noterContactAppel,
      contact({
        souhait: "rdv",
        quand: "autre",
        quandAt: "2026-01-15T09:00",
        datePrevue: "2026-01-15",
      }),
    );
    const matin = m.appels[0]!.entree as { faitAt: Date; suiteAt: Date };
    expect(matin.suiteAt.toISOString()).toBe("2026-01-15T11:00:00.000Z");
    expect(matin.suiteAt.getTime()).toBeGreaterThanOrEqual(matin.faitAt.getTime());
  });
  it("le lendemain du passage à l'heure d'été et l'heure d'avant sont lues sans décalage", async () => {
    await lancer(noterEssaiAppel, essai({ quand: "autre", quandAt: "2026-03-29T03:30" }));
    expect((m.appels[0]!.entree as { faitAt: Date }).faitAt.toISOString()).toBe(
      "2026-03-29T01:30:00.000Z",
    );
  });
  it("« rien:budget » : suite rien, motif budget, pas de date prévue", async () => {
    await lancer(noterContactAppel, contact({ souhait: "rien:budget", datePrevue: "2026-03-01" }));
    expect(m.appels[0]!.entree).toMatchObject({
      suite: "rien",
      motifSansSuite: "budget",
      suiteAt: null,
      personneJointe: null,
      note: null,
    });
  });
});
