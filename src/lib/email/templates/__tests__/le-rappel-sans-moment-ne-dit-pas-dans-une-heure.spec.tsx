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
    sha: "6bdeb1c7517da0a0fa507c0d54ed579ca4f3b629a3d263836aa47151e99abd7d",
  },
  "fr|confirmation|diagnostic": {
    objet: "Votre échange : vendredi 25 septembre à 11:30",
    sha: "590f6dcf1bc1d76a9fe57ff2a44146c2980a448543106d7cba26962f1fd62304",
  },
  "fr|confirmation|echange_projet": {
    objet: "Échange projet : vendredi 25 septembre à…",
    sha: "52c5e1a24b4e7db59a28efc28c92bc859269b8300ad7c5d489e3275aad4afd0c",
  },
  "fr|j1|defaut": {
    objet: "Rappel : rendez-vous demain à 11:30",
    sha: "ce4b8f1defd4f171f342d260b7b1fd776ab6011734073abc0d08fe37d8f13cc8",
  },
  "fr|j1|diagnostic": {
    objet: "Rappel : votre échange demain à 11:30",
    sha: "9d9bd2df651f22e1713b39881851f0de86c1bc3ac95ecbee91fba778b07badf0",
  },
  "fr|j1|echange_projet": {
    objet: "Rappel : votre échange projet demain à 11:30",
    sha: "a52b3ccb750b4d4fbdcfd77f9c8c55d3e932708d2df14cde0524b2b6ea7d040a",
  },
  "fr|h1|defaut": {
    objet: "Rendez-vous dans une heure, à 11:30",
    sha: "ab0811756c60e1ac0efd326d861599be62f418d004ff345d0fae599480c8ba35",
  },
  "fr|h1|diagnostic": {
    objet: "Votre échange dans une heure, à 11:30",
    sha: "e199d41c9fabab99ebd36e34f099db1fda3a0895cc8694de9561e6d8d1c6b3b5",
  },
  "fr|h1|echange_projet": {
    objet: "Votre échange projet dans une heure, à 11:30",
    sha: "3ae42e4069c00bcb7f4d62580abaef0066bd8e8ea7641e6211a7e89dbff9e322",
  },
  "en|confirmation|defaut": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "3780968ef2f2ed7fae3d18b0ccf169b6e5ed5bbd4cd886df61e652a13ff29e49",
  },
  "en|confirmation|diagnostic": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "3780968ef2f2ed7fae3d18b0ccf169b6e5ed5bbd4cd886df61e652a13ff29e49",
  },
  "en|confirmation|echange_projet": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "3780968ef2f2ed7fae3d18b0ccf169b6e5ed5bbd4cd886df61e652a13ff29e49",
  },
  "en|j1|defaut": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "23f870430a8224e239cfab553e184094e4514d800aedcc026842ba1fe909ee92",
  },
  "en|j1|diagnostic": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "23f870430a8224e239cfab553e184094e4514d800aedcc026842ba1fe909ee92",
  },
  "en|j1|echange_projet": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "23f870430a8224e239cfab553e184094e4514d800aedcc026842ba1fe909ee92",
  },
  "en|h1|defaut": {
    objet: "Meeting in one hour, at 11:30",
    sha: "10760fb169865937aa9f82bfd0598d4bc7711978e4b7b5a81273a7d26bb24e8d",
  },
  "en|h1|diagnostic": {
    objet: "Meeting in one hour, at 11:30",
    sha: "10760fb169865937aa9f82bfd0598d4bc7711978e4b7b5a81273a7d26bb24e8d",
  },
  "en|h1|echange_projet": {
    objet: "Meeting in one hour, at 11:30",
    sha: "10760fb169865937aa9f82bfd0598d4bc7711978e4b7b5a81273a7d26bb24e8d",
  },
};

// Lot EC : les 3 entrées fr|…|diagnostic ont été recalées (objet, surtitre ou titre sans « Diagnostic IA »).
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
