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
    sha: "69672311286f31efeefabe93473be5e22403cf6528a70870255909bb65f14d70",
  },
  "fr|confirmation|diagnostic": {
    objet: "Votre échange : vendredi 25 septembre à 11:30",
    sha: "971cd7e86a068746b42288970720763bfeb5d18bec62677bd42ce5334974ab65",
  },
  "fr|confirmation|echange_projet": {
    objet: "Échange projet : vendredi 25 septembre à…",
    sha: "f8d2d93c70d7a229bcc9080008f5f7c45bf45ef307b611daa47101c90ed7d3e0",
  },
  "fr|j1|defaut": {
    objet: "Rappel : rendez-vous demain à 11:30",
    sha: "7885031bcd1a294a161678a1d12b881b31e4e9fc3d7deb887da7bf9e28c325d1",
  },
  "fr|j1|diagnostic": {
    objet: "Rappel : votre échange demain à 11:30",
    sha: "ec34cc94f51009b300c8ed199946a00835af3114edc2fdd13f4860bf39098a86",
  },
  "fr|j1|echange_projet": {
    objet: "Rappel : votre échange projet demain à 11:30",
    sha: "945dc04794e1d42785441765dff55e57e5c06d00c58f082e6edb02df857c695f",
  },
  "fr|h1|defaut": {
    objet: "Rendez-vous dans une heure, à 11:30",
    sha: "1a067be1efba79a748b4daccb7bbaf4ce36f800f677210c1b5c67011cda0f31a",
  },
  "fr|h1|diagnostic": {
    objet: "Votre échange dans une heure, à 11:30",
    sha: "4bfb5747256247a801272beebc76c4c3ece5aa900750307e25b7a837def81ae7",
  },
  "fr|h1|echange_projet": {
    objet: "Votre échange projet dans une heure, à 11:30",
    sha: "a0133d2e1b644eef8d27ee255fc3df0e3678af17d9beacd76841fefbe6b58a48",
  },
  "en|confirmation|defaut": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "1731cdb1f3365aa8952dcb47f632459c80b947625081944b76dcc008502cafe5",
  },
  "en|confirmation|diagnostic": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "1731cdb1f3365aa8952dcb47f632459c80b947625081944b76dcc008502cafe5",
  },
  "en|confirmation|echange_projet": {
    objet: "Confirmed: vendredi 25 septembre at 11:30",
    sha: "1731cdb1f3365aa8952dcb47f632459c80b947625081944b76dcc008502cafe5",
  },
  "en|j1|defaut": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "837b08ca5a7450394f463f5dce7cfbf1b1ec7b7382c4544e38eccdfe470a223b",
  },
  "en|j1|diagnostic": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "837b08ca5a7450394f463f5dce7cfbf1b1ec7b7382c4544e38eccdfe470a223b",
  },
  "en|j1|echange_projet": {
    objet: "Reminder: meeting tomorrow at 11:30",
    sha: "837b08ca5a7450394f463f5dce7cfbf1b1ec7b7382c4544e38eccdfe470a223b",
  },
  "en|h1|defaut": {
    objet: "Meeting in one hour, at 11:30",
    sha: "637281cb7fbb92c7cd247270e2604a49f51640d109a74901c71ef0c4f767d64d",
  },
  "en|h1|diagnostic": {
    objet: "Meeting in one hour, at 11:30",
    sha: "637281cb7fbb92c7cd247270e2604a49f51640d109a74901c71ef0c4f767d64d",
  },
  "en|h1|echange_projet": {
    objet: "Meeting in one hour, at 11:30",
    sha: "637281cb7fbb92c7cd247270e2604a49f51640d109a74901c71ef0c4f767d64d",
  },
};

// Lot EC : les 3 entrées fr|…|diagnostic ont été recalées (objet, surtitre ou titre sans « Diagnostic IA »).
// Slogan unique (22/12/2026) : les 18 empreintes recalées ; seule la ligne du slogan change dans l'en-tête.
// Recette du 26/12/2026 : les 18 empreintes recalées ; seuls les tirets longs du texte changent.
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
