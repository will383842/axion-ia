/**
 * Train 10b : des faits justes lus sur des pages ANGLAISES étaient écartés. Chaque cas réel est suivi
 * du cas contraire qui doit rester refusé. Pages et chiffres fictifs, aucun réseau.
 */
import { describe, expect, it, vi } from "vitest";
import { collecterFaits, SYSTEM_COLLECTEUR } from "./roles/collecteur-faits";
import { CompteurCout, type AppelModele } from "./roles/commun";
import { sansAnneesDEdition } from "./roles/equivalents-anglais";
import { completerExtrait } from "./roles/extrait-complete";
import { nombresSansEquivalent, valeurDansExtrait } from "./roles/nombres-equivalents";

const MAINTENANT = new Date("2026-12-25T10:00:00Z");
const URL_PAGE = "https://exemple.org/page";
const TETE = "Published 12 September 2025.";

async function collecter(
  phrase: string,
  fait: { enonce: string; valeur?: string; extrait?: string },
) {
  const texte = `${TETE}\n${phrase}`;
  const reponse = {
    texte: JSON.stringify({
      faits: [
        {
          extrait: phrase,
          url: URL_PAGE,
          datePublication: "2025-09-12",
          confiance: "haute",
          ...fait,
        },
      ],
    }),
    arret: "end_turn",
    coutUsd: 0,
    sources: [{ url: URL_PAGE, texte }],
  };
  const appel = vi.fn(async () => reponse) as unknown as AppelModele;
  return collecterFaits(
    { sujet: "sujet", questionsFactuelles: ["?"], sujetSensible: false, maintenant: MAINTENANT },
    appel,
    new CompteurCout(),
  );
}

async function verdict(
  phrase: string,
  fait: { enonce: string; valeur?: string; extrait?: string },
): Promise<string> {
  const r = await collecter(phrase, fait);
  return r.faits.length > 0 ? "retenu" : (r.ecartes[0]?.raison ?? "?");
}

const sansEquivalent = (enonce: string, extrait: string, page = extrait) =>
  nombresSansEquivalent(enonce, [extrait], new Set([2025]), [page]).map((n) => n.cle);

describe("(a) même date écrite en anglais", () => {
  const enonce = "La règle s'applique depuis le 16 septembre 2026.";
  const valeur = "16 septembre 2026";

  it.each([
    "The rule applies from September 16, 2026.",
    "The rule applies from 16 September 2026.",
    "The rule applies from Sept. 16, 2026.",
    "The rule applies from September 16th, 2026.",
  ])("reconnue : %s", async (phrase) => {
    expect(await verdict(phrase, { enonce, valeur })).toBe("retenu");
  });

  it.each([
    "The rule applies from September 18, 2026.",
    "The rule applies from October 16, 2026.",
    "The rule applies from September 16, 2027.",
    "The rule applies from September 2026.",
  ])("autre date, ou jour absent : refusée (%s)", async (phrase) => {
    expect(await verdict(phrase, { enonce, valeur })).not.toBe("retenu");
  });

  it("un mois sans jour : « September 2026 », pas « October 2026 »", async () => {
    const f = {
      enonce: "La règle s'applique depuis septembre 2026.",
      valeur: "septembre 2026",
    };
    expect(await verdict("The rule applies from September 2026.", f)).toBe("retenu");
    expect(await verdict("The rule applies from October 2026.", f)).not.toBe("retenu");
  });
});

describe("(b) nombres anglais en lettres, avec la même unité", () => {
  const phrase = "Companies must comply within three years.";

  it.each(["trois ans", "3 ans"])("« %s » contre « three years »", async (duree) => {
    const f = { enonce: `Les entreprises ont ${duree} pour se conformer.`, valeur: duree };
    expect(await verdict(phrase, f)).toBe("retenu");
    expect(await verdict("Companies must comply within three months.", f)).not.toBe("retenu");
    expect(await verdict("Companies must comply within four years.", f)).not.toBe("retenu");
    expect(await verdict("Companies must comply within twenty-three years.", f)).not.toBe("retenu");
  });

  it.each([
    ["six mois", "six months"],
    ["douze jours", "twelve days"],
    ["cinquante heures", "fifty hours"],
    ["cent jours", "one hundred days"],
    ["30 jours", "thirty days"],
    ["vingt ans", "a twenty-year period"],
  ])("« %s » = « %s »", (fr, en) => {
    expect(sansEquivalent(`Le délai est de ${fr} ici.`, `The period is ${en} here.`)).toEqual([]);
  });

  it("un autre nombre, un composé ou une proportion restent refusés", () => {
    const extrait = "The period is three years.";
    expect(sansEquivalent("Cela concerne 30 % des PME en trois ans.", extrait)).toContain("30%");
    expect(sansEquivalent("Trois ans sur dix sont concernés.", extrait)).not.toEqual([]);
    expect(sansEquivalent("Il faut vingt-trois ans.", extrait)).not.toEqual([]);
    expect(sansEquivalent("Il faut cent ans.", "It takes three hundred years.")).not.toEqual([]);
    expect(valeurDansExtrait("3 ans", "within three months", "x", "within three months")).toBe(
      false,
    );
  });
});

describe("(c) numéro d'une norme présente dans la page", () => {
  const extrait = "The standard sets requirements for a quality management system.";

  it.each(["ISO 9001", "IATF 16949", "EN 9100"])("%s : admis si la page la nomme", (norme) => {
    const enonce = `La norme ${norme} fixe des exigences de qualité.`;
    const page = `${norme} overview. ${extrait}`;
    expect(sansEquivalent(enonce, extrait, page)).toEqual([]);
  });

  it("norme absente, autre numéro ou autre édition : refusé", () => {
    const page = `ISO 9001:2015 overview. ${extrait}`;
    expect(sansEquivalent("La norme ISO 14001 fixe des exigences.", extrait, page)).toEqual([
      "14001",
    ]);
    expect(sansEquivalent("La norme IATF 9001 fixe des exigences.", extrait, page)).toEqual([
      "9001",
    ]);
    expect(sansEquivalent("La norme ISO 9001:2008 fixe des exigences.", extrait, page)).toContain(
      "9001",
    );
  });

  it("de bout en bout", async () => {
    const page = "ISO 9001 overview. The standard sets requirements for quality.";
    const enonce = "La norme ISO 9001 fixe des exigences de qualité.";
    expect(await verdict(page, { enonce, extrait: "The standard sets requirements" })).toBe(
      "retenu",
    );
  });
});

describe("(d) année d'une édition citée", () => {
  it.each([
    "The 2015 edition introduced risk-based thinking.",
    "L'édition 2015 a introduit l'approche par les risques.",
    "ISO 9001:2015 introduced risk-based thinking.",
    "The version 2015 introduced risk-based thinking.",
  ])("ne rend pas l'extrait trop ancien : %s", async (phrase) => {
    const enonce = "La norme a introduit l'approche par les risques.";
    expect(await verdict(phrase, { enonce })).toBe("retenu");
  });

  it.each([
    "In 2015, 40 % of companies used this approach.",
    "The 2015 edition of the survey found that 40 % of companies used it.",
    "The 2015 edition was adopted in 2014 by many companies.",
  ])("toute autre année ancienne reste refusée : %s", async (phrase) => {
    expect(await verdict(phrase, { enonce: "Des entreprises emploient cette approche." })).toBe(
      "source_trop_ancienne",
    );
  });

  it("seule l'année d'édition est retirée", () => {
    expect(sansAnneesDEdition("ISO 9001:2015, adopted in 2014")).toBe("ISO 9001:, adopted in 2014");
  });
});

describe("(e) extrait coupé au milieu d'une phrase", () => {
  const coupe = "Certain industry-specific standards (such as IATF 16949 on quality in";
  const phrase = `${coupe} the automotive sector) add their own requirements.`;

  it("complété jusqu'à la fin de la phrase, copie exacte", async () => {
    const r = await collecter(`${phrase} Another sentence follows.`, {
      enonce: "Certaines normes sectorielles ajoutent leurs propres exigences.",
      extrait: coupe,
    });
    expect(r.faits[0]?.extrait).toBe(phrase);
  });

  it("fin introuvable, phrase trop longue, cellule ou phrase déjà finie : inchangé", () => {
    expect(completerExtrait(coupe, `${coupe}\nautre ligne.`)).toBe(coupe);
    expect(completerExtrait(coupe, `${coupe} ${"mot ".repeat(200)}.`)).toBe(coupe);
    expect(completerExtrait(coupe, `${coupe} | 12.`)).toBe(coupe);
    expect(completerExtrait("Texte absent de la page", phrase)).toBe("Texte absent de la page");
    expect(completerExtrait(phrase, `${phrase} Encore.`)).toBe(phrase);
  });

  it("une abréviation ne finit pas la phrase", () => {
    expect(completerExtrait("Sold in", "Sold in the U.S. Market since May. Next.")).toBe(
      "Sold in the U.S. Market since May.",
    );
  });

  it("un extrait absent de la page reste refusé, et la consigne le dit", async () => {
    expect(
      await verdict(phrase, {
        enonce: "Des normes existent.",
        extrait: "Standards that were never written on",
      }),
    ).toBe("extrait_introuvable");
    expect(SYSTEM_COLLECTEUR).toContain("phrase entière, du début à la fin");
  });
});

describe("(f) les faits écartés sont lisibles dans la trace", () => {
  it("motif, énoncé raccourci à 120 caractères, adresse sans paramètres", async () => {
    const enonce = `La part est de 75 % ${"très ".repeat(60)}élevée.`;
    const r = await collecter("Nothing is said about a share here.", { enonce });
    const ligne = r.trace?.split("\n")[1] ?? "";
    expect(r.trace?.startsWith("collecte : ")).toBe(true);
    expect(ligne).toMatch(
      /^- enonce_hors_extrait : « La part est de 75 % .*… » \[exemple\.org\/page\]/,
    );
    expect(ligne.length).toBeLessThan(220);
  });

  it("aucun écart : la trace est le seul bilan", async () => {
    const r = await collecter("The share is high.", { enonce: "La part est élevée." });
    expect(r.trace).toBe(r.bilan);
  });
});
