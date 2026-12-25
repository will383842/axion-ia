/**
 * Décision du pilote (17/12/2026, refonte 2027, lot EC) : aucun objet d'e-mail ne dit
 * « Diagnostic IA ». Le rendez-vous s'appelle « échange » ; le mot « gratuit » reste dans
 * le corps, jamais dans l'objet.
 *
 * Les 216 noms d'envoi sont rendus (FR et EN), plus les trois gabarits de rendez-vous avec
 * le type « diagnostic » (la variante qui portait la formule). La liste des gabarits n'est
 * jamais recopiée : elle vient de `EMAIL_TEMPLATE_NAMES`.
 *
 * EXCEPTION DOCUMENTÉE : `apporteur-demarrage.tsx` est en zone V10 (touché par la PR #3485) ;
 * sa phrase « un Diagnostic IA de 45 minutes, gratuit… » n'est pas un objet mais du corps.
 * Si l'un de ses objets contenait un jour la formule, il serait listé ici dans
 * `EXCEPTIONS_V10` (cliquet à deux sens : une exception qui ne se produit plus fait rougir).
 */
import { describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../index";

const FORMULE = /diagnostic\s+ia/i;

/** Gabarit et langue dont l'objet contient encore la formule, hors zone du lot EC. */
const EXCEPTIONS_V10: ReadonlySet<string> = new Set<string>([]);

const CHARGE: Record<string, unknown> = { ...PAYLOAD_EXEMPLE };

describe("aucun objet ne dit « Diagnostic IA »", () => {
  it("le registre compte au moins 216 noms d'envoi", () => {
    expect(EMAIL_TEMPLATE_NAMES.length).toBeGreaterThanOrEqual(216);
  });

  it("tous les objets rendus, en français et en anglais, sans la formule (hors exceptions)", async () => {
    const fautifs: string[] = [];
    for (const nom of EMAIL_TEMPLATE_NAMES) {
      for (const locale of ["fr", "en"] as const) {
        const { subject } = await renderEmailTemplate(nom, locale, CHARGE);
        if (FORMULE.test(subject)) fautifs.push(`${nom}|${locale}`);
      }
    }
    const inattendus = fautifs.filter((f) => !EXCEPTIONS_V10.has(f));
    const soldees = [...EXCEPTIONS_V10].filter((e) => !fautifs.includes(e));
    expect(inattendus, `Objet(s) qui disent « Diagnostic IA » : ${inattendus.join(", ")}`).toEqual(
      [],
    );
    expect(
      soldees,
      `Exception(s) soldée(s), à retirer de la liste : ${soldees.join(", ")}`,
    ).toEqual([]);
  }, 120_000);

  it.each([
    ["appel-confirme", "confirmation"],
    ["appel-rappel-j1", "j1"],
    ["appel-rappel", "h1"],
  ] as const)(
    "%s au type « diagnostic » : l'objet dit « échange », jamais « gratuit »",
    async (nom, moment) => {
      const { subject } = await renderEmailTemplate(nom, "fr", {
        prenom: "Camille",
        date: "vendredi 9 octobre",
        heure: "11:30",
        moment,
        typeRendezVous: "diagnostic",
      });
      expect(subject).toMatch(/échange/);
      expect(subject).not.toMatch(FORMULE);
      expect(subject).not.toMatch(/gratuit/i);
    },
  );

  it("le corps de la confirmation garde « gratuit »", async () => {
    const { text } = await renderEmailTemplate("appel-confirme", "fr", {
      prenom: "Camille",
      date: "vendredi 9 octobre",
      heure: "11:30",
      moment: "confirmation",
      typeRendezVous: "diagnostic",
    });
    expect(text).toMatch(/gratuit/i);
  });
});
