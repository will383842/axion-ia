/**
 * 🔴 Un job `appel-rappel` posé avant que les émetteurs fournissent `moment` retombait sur
 * « h1 » : il annonçait « dans une heure » quel que soit l'instant réel. Sans moment, le
 * message est neutre ; avec un moment, rien ne change.
 */
import { render } from "@react-email/render";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AppelRappelEmail, appelRappelSubject } from "../appel-rappel";

const BASE = { prenom: "Camille", date: "vendredi 25 septembre", heure: "11:30" };

async function texte(locale: "fr" | "en", payload: Record<string, unknown>): Promise<string> {
  const html = await render(<AppelRappelEmail locale={locale} payload={payload} />);
  return html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/© \d{4}/, "© ANNEE")
    .replace(/\s+/g, " ");
}

describe("rappel sans moment", () => {
  for (const [locale, interdit] of [
    ["fr", /dans une heure|dans 1 h|demain/i],
    ["en", /in one hour|in an hour|tomorrow/i],
  ] as const) {
    for (const extra of [
      {},
      { typeRendezVous: "diagnostic" },
      { typeRendezVous: "echange_projet" },
    ]) {
      it(`${locale} ${JSON.stringify(extra)} : ni « dans une heure » ni « demain »`, async () => {
        const payload = { ...BASE, ...extra };
        const objet = appelRappelSubject(locale, payload);
        const corps = await texte(locale, payload);
        expect(objet).not.toMatch(interdit);
        expect(corps).not.toMatch(interdit);
        expect(objet).toMatch(/Rappel de votre rendez-vous|Reminder of your meeting/);
        expect(objet.length).toBeLessThanOrEqual(80);
      });
    }
  }

  it("sans date ni heure : variante neutre sans « undefined »", async () => {
    const objet = appelRappelSubject("fr", {});
    const corps = await texte("fr", {});
    expect(objet).toBe("Rappel de votre rendez-vous");
    expect(corps).toContain("Rappel de votre rendez-vous");
    expect(corps).not.toMatch(/undefined|dans une heure/);
  });

  it("une valeur de moment inconnue est traitée comme absente", () => {
    expect(appelRappelSubject("fr", { ...BASE, moment: "bientot" })).not.toMatch(/une heure/);
  });
});

describe("rappel avec moment : inchangé", () => {
  it("objets", () => {
    expect(appelRappelSubject("fr", { ...BASE, moment: "h1" })).toBe(
      "Rendez-vous dans une heure, à 11:30",
    );
    expect(appelRappelSubject("fr", { ...BASE, moment: "j1" })).toBe(
      "Rappel : rendez-vous demain à 11:30",
    );
    expect(appelRappelSubject("fr", { ...BASE, moment: "confirmation" })).toBe(
      "Confirmé : vendredi 25 septembre à 11:30",
    );
    expect(appelRappelSubject("en", { ...BASE, moment: "h1" })).toBe(
      "Meeting in one hour, at 11:30",
    );
  });

  it("corps", async () => {
    expect(await texte("fr", { ...BASE, moment: "h1" })).toContain(
      "Votre rendez-vous a lieu dans une heure",
    );
    expect(await texte("fr", { ...BASE, moment: "h1" })).toContain(
      "nous nous retrouvons à 11:30 (heure de Paris)",
    );
    expect(await texte("fr", { ...BASE, moment: "j1" })).toContain(
      "nous nous retrouvons demain à 11:30",
    );
    expect(await texte("fr", { ...BASE, moment: "confirmation" })).toContain("C'est confirmé");
  });
});

describe("rappel sans moment : seul ce qui est connu est dit", () => {
  const cas = [
    {
      nom: "heure seule",
      payload: { prenom: "Camille", heure: "11:30" },
      fr: "votre rendez-vous a lieu à 11:30 (heure de Paris)",
      en: "your meeting is at 11:30 (Paris time)",
    },
    {
      nom: "date seule",
      payload: { prenom: "Camille", date: "vendredi 25 septembre" },
      fr: "votre rendez-vous a lieu le vendredi 25 septembre.",
      en: "your meeting is on vendredi 25 septembre.",
    },
    {
      nom: "date et heure",
      payload: { prenom: "Camille", date: "vendredi 25 septembre", heure: "11:30" },
      fr: "votre rendez-vous a lieu le vendredi 25 septembre à 11:30 (heure de Paris)",
      en: "your meeting is on vendredi 25 septembre at 11:30 (Paris time)",
    },
    {
      nom: "ni date ni heure",
      payload: { prenom: "Camille" },
      fr: "Petit rappel de votre rendez-vous.",
      en: "A quick reminder of your meeting.",
    },
  ];
  for (const c of cas) {
    for (const locale of ["fr", "en"] as const) {
      it(`${locale} ${c.nom}`, async () => {
        const corps = await texte(locale, c.payload);
        expect(corps).toContain(c[locale]);
        expect(corps).not.toMatch(/undefined|le 11:30|on 11:30|dans une heure|in one hour/);
        if (c.nom === "date seule") {
          expect(corps).not.toMatch(/heure de Paris|Paris time|undefined/);
        }
      });
    }
  }
});

/**
 * Fiche L4b : « objet et corps identiques à avant pour chacun des trois moments ». Valeurs
 * calculées en rendant le gabarit de origin/main (avant ce correctif) : objet en clair,
 * corps complet (année du pied de page neutralisée) figé par son empreinte SHA-256.
 */
const AVANT: Record<string, { objet: string; sha: string }> = {
  "fr|confirmation|defaut": {
    objet: "Confirmé : vendredi 25 septembre à 11:30",
    sha: "e9b98a3813eb009c2927d998b842d9dcf3a0bbdf622e21b53004b9e7769dc480",
  },
  "fr|confirmation|diagnostic": {
    objet: "Votre échange : vendredi 25 septembre à 11:30",
    sha: "a422e60495252d89d04653a30aee00f2c86e9b1cbc80a9cf184c22ec3ef5dae9",
  },
  "fr|confirmation|echange_projet": {
    objet: "Échange projet : vendredi 25 septembre à…",
    sha: "17172eaa013bfe46f6fc0f87f33b256fa1f8377f02aa4ca0b31d3481d577080d",
  },
  "fr|j1|defaut": {
    objet: "Rappel : rendez-vous demain à 11:30",
    sha: "56859b53ca4f3299fd5efb9d1c275a8be27d9274f8e30dec487954fe15f42ee9",
  },
  "fr|j1|diagnostic": {
    objet: "Rappel : votre échange demain à 11:30",
    sha: "d647a4f01fe8641c7f401c43effdf0c144e8be8d675c072922ec08f35af66faf",
  },
  "fr|j1|echange_projet": {
    objet: "Rappel : votre échange projet demain à 11:30",
    sha: "f97f34655362d7f2075a77314e78580be1fcf0b152b6fc5817834c2edd9963ed",
  },
  "fr|h1|defaut": {
    objet: "Rendez-vous dans une heure, à 11:30",
    sha: "9d551184f92dbe34f4d054c0d79a17102f21ef1ec598f91e885c7027a7ff40b3",
  },
  "fr|h1|diagnostic": {
    objet: "Votre échange dans une heure, à 11:30",
    sha: "a3a07fdaf2633901e6c85af69ee4444081818e51b4b82f9e37f6147dc4c1d236",
  },
  "fr|h1|echange_projet": {
    objet: "Votre échange projet dans une heure, à 11:30",
    sha: "9ca58f223561ecf31a2757addf131c914284416b1517577dd7ab33c644c6c557",
  },
  "en|confirmation|defaut": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "7b3d83305c51b3100dc590ace75dfdcf8889765d24d0fa306b92ef6c374139a2",
  },
  "en|confirmation|diagnostic": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "7b3d83305c51b3100dc590ace75dfdcf8889765d24d0fa306b92ef6c374139a2",
  },
  "en|confirmation|echange_projet": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "7b3d83305c51b3100dc590ace75dfdcf8889765d24d0fa306b92ef6c374139a2",
  },
  "en|j1|defaut": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "e8d557ef7b37f62f429ae34afa15e52da15cb11e778c8928fcd1a09757862778",
  },
  "en|j1|diagnostic": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "e8d557ef7b37f62f429ae34afa15e52da15cb11e778c8928fcd1a09757862778",
  },
  "en|j1|echange_projet": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "e8d557ef7b37f62f429ae34afa15e52da15cb11e778c8928fcd1a09757862778",
  },
  "en|h1|defaut": {
    objet: "Meeting in one hour, at 11:30",
    sha: "3b8adae9ed7c5ea2b7d02c149b84843b4feafaf069f5420d5ceb2cc61bd4c364",
  },
  "en|h1|diagnostic": {
    objet: "Meeting in one hour, at 11:30",
    sha: "3b8adae9ed7c5ea2b7d02c149b84843b4feafaf069f5420d5ceb2cc61bd4c364",
  },
  "en|h1|echange_projet": {
    objet: "Meeting in one hour, at 11:30",
    sha: "3b8adae9ed7c5ea2b7d02c149b84843b4feafaf069f5420d5ceb2cc61bd4c364",
  },
};

// Lot EC : les 3 entrées fr|…|diagnostic ont été recalées (objet, surtitre ou titre sans « Diagnostic IA »).
// Slogan unique (22/12/2026) : les 18 empreintes recalées ; seule la ligne du slogan change dans l'en-tête.
describe("rappel avec moment : identique à origin/main", () => {
  const DETAIL = {
    prenom: "Camille",
    date: "vendredi 25 septembre",
    heure: "11:30",
    dureeMinutes: 45,
    besoin: "automatiser mes devis",
  };
  for (const [cle, attendu] of Object.entries(AVANT)) {
    it(cle, async () => {
      const [locale, moment, type] = cle.split("|") as ["fr" | "en", string, string];
      const payload = { ...DETAIL, moment, ...(type === "defaut" ? {} : { typeRendezVous: type }) };
      expect(appelRappelSubject(locale, payload)).toBe(attendu.objet);
      const corps = await texte(locale, payload);
      expect(createHash("sha256").update(corps).digest("hex")).toBe(attendu.sha);
    });
  }
});
