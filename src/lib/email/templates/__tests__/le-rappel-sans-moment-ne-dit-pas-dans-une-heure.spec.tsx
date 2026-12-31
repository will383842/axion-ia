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
  return (
    html
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&#x27;/g, "'")
      .replace(/\s+/g, " ")
      // Après la réduction des blancs : le rendu écrit « © <!-- -->2026 ». La valeur figée est
      // celle de l'année où les empreintes ci-dessous ont été calculées.
      .replace(/© \d{4}/, "© 2026")
  );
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
    sha: "7650c393ecef0e24d5111b4cfdc482cc790f47d58a26b3b17002b48538d3a2f6",
  },
  "fr|confirmation|diagnostic": {
    objet: "Votre échange : vendredi 25 septembre à 11:30",
    sha: "6f69c1f5e58bb6e19158aac1408f1c972db0a1fd3dfb5267147e08a73173f33d",
  },
  "fr|confirmation|echange_projet": {
    objet: "Échange projet : vendredi 25 septembre à…",
    sha: "2978be94f0a15a6f708d301b00d12b4da15f87cffada73af68b79ca66a7e3171",
  },
  "fr|j1|defaut": {
    objet: "Rappel : rendez-vous demain à 11:30",
    sha: "b4751d152f4a6acef9c9f6521fd03b41f4d929e7aed3396aa2ba70c2d8d1e5c3",
  },
  "fr|j1|diagnostic": {
    objet: "Rappel : votre échange demain à 11:30",
    sha: "98b96dfd1619c5ca5f5c8c1a9d00bbddad8971565ceb333f09564db3e820b85d",
  },
  "fr|j1|echange_projet": {
    objet: "Rappel : votre échange projet demain à 11:30",
    sha: "e94e0759964732ba66003ac41eb96a4f8850a1518188efa174f380cda25b1858",
  },
  "fr|h1|defaut": {
    objet: "Rendez-vous dans une heure, à 11:30",
    sha: "b6fdf86a41e115c77865ef198881a3c4d2c845c0549fe4583c16328b756f0e44",
  },
  "fr|h1|diagnostic": {
    objet: "Votre échange dans une heure, à 11:30",
    sha: "caa2bf1f703b075217d9173698cc8feed44027bda347b6b3822d1832d3f2b45d",
  },
  "fr|h1|echange_projet": {
    objet: "Votre échange projet dans une heure, à 11:30",
    sha: "92f601acbfc10fed43065e2a01f10d136d265031354a16e11931c622474b14b2",
  },
  "en|confirmation|defaut": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "4e229f4006f113f78fca73529d91acb45ae7c2d20a30defc83805bf2ceec606d",
  },
  "en|confirmation|diagnostic": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "4e229f4006f113f78fca73529d91acb45ae7c2d20a30defc83805bf2ceec606d",
  },
  "en|confirmation|echange_projet": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "4e229f4006f113f78fca73529d91acb45ae7c2d20a30defc83805bf2ceec606d",
  },
  "en|j1|defaut": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "b40cc75c1cda9a56ca545629539e9c38b7cd98deca95bfd52a2691694e991e3d",
  },
  "en|j1|diagnostic": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "b40cc75c1cda9a56ca545629539e9c38b7cd98deca95bfd52a2691694e991e3d",
  },
  "en|j1|echange_projet": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "b40cc75c1cda9a56ca545629539e9c38b7cd98deca95bfd52a2691694e991e3d",
  },
  "en|h1|defaut": {
    objet: "Meeting in one hour, at 11:30",
    sha: "e8be9744a6f1c2972665ad0b3cd5df4418a14f853a7a5ab91e5f5026793d34f2",
  },
  "en|h1|diagnostic": {
    objet: "Meeting in one hour, at 11:30",
    sha: "e8be9744a6f1c2972665ad0b3cd5df4418a14f853a7a5ab91e5f5026793d34f2",
  },
  "en|h1|echange_projet": {
    objet: "Meeting in one hour, at 11:30",
    sha: "e8be9744a6f1c2972665ad0b3cd5df4418a14f853a7a5ab91e5f5026793d34f2",
  },
};

// Lot EC : les 3 entrées fr|…|diagnostic ont été recalées (objet, surtitre ou titre sans « Diagnostic IA »).
// Slogan unique (22/12/2026) : les 18 empreintes recalées ; seule la ligne du slogan change dans l'en-tête.
// Recette du 26/12/2026 : les 18 empreintes recalées ; seuls les tirets longs du texte changent.
// Adresse du 28/12/2026 : les 18 empreintes recalées ; seul le complément d'adresse du pied de page disparaît.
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
