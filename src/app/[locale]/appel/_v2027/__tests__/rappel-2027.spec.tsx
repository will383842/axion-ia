/** « On vous rappelle » sur la page de rendez-vous : éteint = page inchangée ; allumé = replié, ou direct sans créneau. */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { CHAMPS_RAPPEL as C } from "@/lib/appel/rappel";
import type { CalendlyAvailabilityDay } from "@/server/calendly/availability";

import { CorpsAppel2027 } from "../Corps";
import { CorpsRappel2027 } from "../Rappel";
import { parametresDeLaPorte } from "../rendre";

const JOURS: CalendlyAvailabilityDay[] = [
  {
    dateKey: "2026-12-30",
    slots: [{ startIso: "2026-12-30T08:30:00.000Z", schedulingUrl: "https://calendly.test/x" }],
  },
];
const action = async () => {};
const SUIVI = {} as Parameters<typeof parametresDeLaPorte>[2];
const appel = (jours: CalendlyAvailabilityDay[] | null, allume: boolean) =>
  renderToStaticMarkup(
    <>
      {CorpsAppel2027({
        porte: "rendez-vous",
        jours,
        parametresCreneau: parametresDeLaPorte("rendez-vous", "accueil", SUIVI),
        suiteDesPortes: "",
        locale: "fr",
        ...(allume ? { actionRappel: action } : {}),
      })}
    </>,
  );
const page = (envoye: boolean, erreurs = {}, valeurs = {}) =>
  renderToStaticMarkup(
    <CorpsRappel2027
      action={action}
      locale="fr"
      envoye={envoye}
      erreurs={erreurs}
      valeurs={valeurs}
    />,
  );
const nb = (html: string, motif: RegExp) => (html.match(motif) ?? []).length;

describe("On vous rappelle", () => {
  it("éteint : aucune trace, le message « Nous écrire » reste", () => {
    expect(appel(JOURS, false)).not.toContain(C.telephone);
    const vide = appel([], false);
    expect(vide).not.toContain(C.telephone);
    expect(vide).toContain('class="vide-lien"');
  });

  it("avec des créneaux : replié sous eux", () => {
    const h = appel(JOURS, true);
    expect(nb(h, /<details[^>]*id="rappel"/g)).toBe(1);
    expect(h).toContain("Aucun horaire ne vous convient ? On vous rappelle.");
    expect(h.indexOf('id="rappel"')).toBeGreaterThan(h.indexOf("Choisissez un créneau"));
    for (const nom of Object.values(C)) expect(h).toContain(`name="${nom}"`);
  });

  it("sans créneau, liste vide ou Calendly en panne : formulaire direct, une seule fois", () => {
    for (const jours of [[], null]) {
      const h = appel(jours, true);
      expect(h).not.toMatch(/<details[^>]*id="rappel"/);
      expect(h).not.toContain('class="vide-lien"');
      expect(nb(h, new RegExp(`<input[^>]*name="${C.telephone}"`, "g"))).toBe(1);
    }
  });

  it("sans créneau : les étapes décrivent le rappel, sans e-mail ni rappels de rendez-vous", () => {
    const etapes = (h: string) => h.match(/<ol class="how"[\s\S]*?<\/ol>/)?.[0] ?? "";
    const intro = (h: string) => h.match(/<p class="lede"[\s\S]*?<\/p>/)?.[0] ?? "";
    for (const jours of [[], null]) {
      const e = etapes(appel(jours, true));
      expect(e).toContain("Nous vous rappelons");
      expect(e).not.toMatch(/e-mail|Deux rappels|visio/i);
      expect(intro(appel(jours, true))).not.toContain("créneau");
    }
    // Des créneaux affichés, ou le formulaire éteint : les étapes de la réservation restent.
    for (const h of [appel(JOURS, true), appel(JOURS, false), appel([], false)]) {
      expect(etapes(h)).toContain("Vous recevez un e-mail de confirmation");
      expect(intro(h)).toContain("Vous choisissez votre créneau en ligne.");
    }
  });

  it("aucun identifiant en double sur la page de rendez-vous", () => {
    const ids = [...appel(JOURS, true).matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]);
    expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
  });

  it("page de suite : saisie et erreurs rendues, un seul H1 ; envoyée : plus de formulaire", () => {
    const h = page(
      false,
      { [C.telephone]: "Numéro à revoir" },
      { [C.nom]: "Camille", [C.moment]: "midi" },
    );
    expect(nb(h, /<h1/g)).toBe(1);
    expect(h).toContain('value="Camille"');
    expect(h).toContain(`href="#${C.telephone}"`);
    expect(h).toMatch(
      /<input[^>]*checked=""[^>]*value="midi"|<input[^>]*value="midi"[^>]*checked=""/,
    );
    const ok = page(true);
    expect(nb(ok, /<h1/g)).toBe(1);
    expect(ok).not.toContain("<form");
    expect(ok).toContain("enregistrée");
  });
});

describe("On vous rappelle : accessibilité du formulaire", () => {
  it("l'aide du téléphone est reliée au champ", () => {
    const h = page(false);
    const champ = h.match(new RegExp(`<input[^>]*name="${C.telephone}"[^>]*>`))?.[0] ?? "";
    const id = champ.match(/aria-describedby="([^" ]+)/)?.[1];
    expect(id).toBeTruthy();
    expect(h).toContain(`id="${id}"`);
    expect(h).toContain("Hors de France");
  });

  it("le lien de l'erreur du moment mène à un champ qui prend le focus", () => {
    const h = page(false, { [C.moment]: "Choisissez un moment." });
    expect(h).toContain(`href="#${C.moment}"`);
    const cible = h.match(new RegExp(`<(\\w+)[^>]*\\sid="${C.moment}"`))?.[1];
    expect(cible).toBe("input");
  });
});
