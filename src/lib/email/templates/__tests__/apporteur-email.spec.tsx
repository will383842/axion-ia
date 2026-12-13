// Lot 1 du plan « changement d'adresse e-mail d'un apporteur » (2026-12-12) : gabarits SANS émetteur.
// Textes mot pour mot : PLAN-CHANGEMENT-EMAIL-APPORTEUR-2026-12-12, section 5.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { CATALOGUE } from "@/server/email/apercu/catalogue";
import { SITE_URL as SITE_URL_BRUT } from "@/lib/site-url";
import { estGabaritConnu, GABARITS_SANS_LIEN_ESPACE, renderEmailTemplate } from "../index";

// Le gabarit exige https:// sur l'hôte du site ; en test, SITE_URL est en http://localhost.
const SITE_URL = `https://${new URL(SITE_URL_BRUT).host}`;

const NOMS = [
  "apporteur-email-a-confirmer",
  "apporteur-email-alerte-ancienne",
  "apporteur-email-deja-utilisee",
  "apporteur-email-change",
  "apporteur-email-demande-bloquee",
] as const;

const LIEN_PERSONNEL = /\/apporteur\/dossier\/[0-9a-f-]{8,}\//i;
const ADRESSE_ENTIERE = "claire.martin@exemple.fr";

const CHARGE = {
  prenom: "Claire",
  pourAdresse: "ancienne",
  nouveauMasque: "n***@exemple.fr",
  ancienMasque: "c***@exemple.fr",
  lienConfirmerEmail: `${SITE_URL}/apporteur/dossier/email/D1/SIG-A`,
  lienOpposerEmail: `${SITE_URL}/apporteur/dossier/email/D1/SIG-B`,
};

async function rendu(nom: string, charge: Record<string, unknown> = CHARGE) {
  const r = await renderEmailTemplate(nom as never, "fr", charge);
  return { ...r, t: r.text.replace(/\s+/g, " ") };
}

describe("gabarits de changement d'adresse e-mail (lot 1)", () => {
  it.each(NOMS)("%s est connu du registre et du catalogue d'aperçu", (nom) => {
    expect(estGabaritConnu(nom)).toBe(true);
    expect(Object.keys(CATALOGUE)).toContain(nom);
  });

  it("a-confirmer : texte du plan, bouton « Je confirme cette adresse », lien signé", async () => {
    const r = await rendu("apporteur-email-a-confirmer");
    expect(r.subject).toBe("Confirmez votre nouvelle adresse e-mail");
    expect(r.t).toContain("Bonjour Claire,");
    expect(r.t).toContain(
      "Vous avez demandé à recevoir les messages d'Axion-IA.com sur cette adresse. Cliquez pour la confirmer.",
    );
    expect(r.t).toContain("Le lien marche une seule fois, pendant 24 heures.");
    expect(r.t).toContain("Je confirme cette adresse");
    expect(r.t).toContain("Vous n'avez rien demandé ? Ignorez ce message : rien ne changera.");
    expect(r.html).toContain(CHARGE.lienConfirmerEmail);
    expect(r.html).not.toContain(CHARGE.lienOpposerEmail);
  });

  it("alerte-ancienne : adresse demandée masquée, bouton « Ce n'est pas moi : annuler »", async () => {
    const r = await rendu("apporteur-email-alerte-ancienne");
    expect(r.subject).toBe("Demande de changement de votre adresse e-mail");
    expect(r.t).toContain(
      "Une demande a été faite depuis votre espace pour remplacer cette adresse par n***@exemple.fr. Rien ne change tant que la nouvelle adresse n'est pas confirmée.",
    );
    expect(r.t).toContain("Ce n'est pas moi : annuler");
    expect(r.t).toContain("C'est bien vous ? Vous n'avez rien à faire.");
    expect(r.html).toContain(CHARGE.lienOpposerEmail);
  });

  it("deja-utilisee : sans prénom ni lien", async () => {
    const r = await rendu("apporteur-email-deja-utilisee");
    expect(r.subject).toBe("Votre adresse e-mail chez Axion-IA.com");
    expect(r.t).toContain(
      "Bonjour, Une demande a été faite pour relier cette adresse à un espace apporteur d'Axion-IA.com.",
    );
    expect(r.t).toContain(
      "Cette adresse est déjà reliée à un autre espace : elle ne peut pas l'être deux fois.",
    );
    expect(r.t).toContain("Si c'est vous, répondez à ce message, nous regarderons ensemble.");
    // Même avec un prénom et des liens dans la charge : ce message ne porte ni l'un ni l'autre.
    expect(r.t).not.toContain("Claire");
    expect(r.html).not.toContain("/apporteur/dossier/email/");
  });

  it("change (ancienne adresse) : nouvelle adresse masquée, 7 jours, bouton « Ce n'est pas moi »", async () => {
    const r = await rendu("apporteur-email-change");
    expect(r.subject).toBe("Votre adresse e-mail a été changée");
    expect(r.t).toContain(
      "L'adresse de votre espace Axion-IA.com est maintenant n***@exemple.fr. Nous ne vous écrirons plus ici.",
    );
    expect(r.t).toContain(
      "Ce n'est pas vous ? Cliquez dans les 7 jours : nous remettrons cette adresse et nous couperons l'accès.",
    );
    expect(r.t).toContain("Ce n'est pas moi");
    expect(r.html).toContain(CHARGE.lienOpposerEmail);
  });

  it("change (nouvelle adresse) : sans bouton, le lien d'accès ne change pas", async () => {
    const r = await rendu("apporteur-email-change", {
      ...CHARGE,
      pourAdresse: "nouvelle",
      lienOpposerEmail: undefined,
    });
    expect(r.t).toContain(
      "C'est fait : cette adresse est maintenant celle de votre espace Axion-IA.com. Votre lien d'accès ne change pas.",
    );
    expect(r.t).not.toContain("Ce n'est pas moi");
    expect(r.html).not.toContain("/apporteur/dossier/email/");
  });

  it("demande-bloquee : texte du plan, aucun lien", async () => {
    const r = await rendu("apporteur-email-demande-bloquee");
    expect(r.subject).toBe("Changement d'adresse annulé");
    expect(r.t).toContain("C'est noté : votre adresse reste celle-ci.");
    expect(r.t).toContain(
      "Par sécurité, votre ancien lien d'accès ne marche plus. Un nouveau lien vous arrive dans un message séparé.",
    );
    expect(r.t).toContain("Nous allons vous appeler pour vérifier.");
    expect(r.html).not.toContain("/apporteur/dossier/email/");
  });

  it("demande-bloquee, cas « nouvelle-adresse » : neutre, sans prénom, sans lien", async () => {
    const r = await rendu("apporteur-email-demande-bloquee", {
      cas: "nouvelle-adresse",
      prenom: "Marie",
    });
    expect(r.t).toContain("a été annulée");
    expect(r.t).toContain("Cette adresse ne recevra plus de messages de cet espace.");
    expect(r.t).not.toContain("Marie");
    expect(r.t).not.toContain("votre adresse reste celle-ci");
    expect(r.t).not.toContain("nouveau lien");
    expect(r.html).not.toContain("/apporteur/");
    // Le pied de page commun porte le libellé « Axion-IA LinkedIn » : seul le texte propre à l'e-mail est contrôlé.
    expect(r.t).not.toMatch(/Axion-IA(?!\.com| LinkedIn)/);
  });

  it.each(NOMS)(
    "%s : « Axion-IA.com » jamais « Axion-IA » seul, vouvoiement, aucun point d'exclamation",
    async (nom) => {
      const r = await rendu(nom);
      // Le corps seul : ni l'en-tête, ni la signature du fondateur, ni le pied de page.
      const corps = r.t.split("Une question ?")[0] ?? "";
      expect(corps).not.toMatch(/Axion-IA(?!\.com)/);
      expect(corps).not.toMatch(/\bAxion IA\b/);
      expect(corps).not.toContain("!");
      expect(corps).not.toMatch(/\b(tu|ton|ta|tes|toi)\b/i);
    },
  );

  it.each(NOMS)("%s : une adresse entière arrivée par erreur n'est jamais écrite", async (nom) => {
    const r = await rendu(nom, {
      ...CHARGE,
      nouveauMasque: ADRESSE_ENTIERE,
      ancienMasque: ADRESSE_ENTIERE,
    });
    expect(r.html).not.toContain(ADRESSE_ENTIERE);
    expect(r.t).not.toContain(ADRESSE_ENTIERE);
    expect(r.t).not.toContain("laire.martin");
  });
});

describe("liens exigés et liste blanche", () => {
  const AVEC_LIEN = [
    ["apporteur-email-a-confirmer", "lienConfirmerEmail"],
    ["apporteur-email-alerte-ancienne", "lienOpposerEmail"],
    ["apporteur-email-change", "lienOpposerEmail"],
  ] as const;

  it.each(AVEC_LIEN)("%s : sans %s, le rendu échoue franchement", async (nom, champ) => {
    await expect(rendu(nom, { ...CHARGE, [champ]: undefined })).rejects.toThrow(champ);
    await expect(rendu(nom, { ...CHARGE, [champ]: null })).rejects.toThrow();
    await expect(rendu(nom, { ...CHARGE, [champ]: "" })).rejects.toThrow();
    await expect(rendu(nom, {})).rejects.toThrow();
  });

  it.each(AVEC_LIEN)("%s : refuse un lien hors liste blanche (%s)", async (nom, champ) => {
    const perso = `${SITE_URL}/apporteur/dossier/11111111-2222-3333-4444-555555555555/JETON`;
    const compte = `${SITE_URL}/apporteur/dossier/compte/D1/SIG`;
    for (const lien of [
      perso,
      compte,
      CHARGE.lienOpposerEmail.replace("https:", "http:"),
      "https://autre.example/apporteur/dossier/email/D1/SIG",
      `${CHARGE.lienOpposerEmail}?x=1`,
      `${CHARGE.lienOpposerEmail}#a`,
      CHARGE.lienOpposerEmail.replace("https://", "https://u:p@"),
    ]) {
      await expect(rendu(nom, { ...CHARGE, [champ]: lien })).rejects.toThrow();
    }
  });

  it("change : sans savoir quelle boîte reçoit, le rendu échoue (un repli dirait faux)", async () => {
    await expect(
      rendu("apporteur-email-change", { ...CHARGE, pourAdresse: undefined }),
    ).rejects.toThrow(/pourAdresse/);
    await expect(
      rendu("apporteur-email-change", { ...CHARGE, pourAdresse: "autre" }),
    ).rejects.toThrow(/pourAdresse/);
  });

  it("alerte-ancienne et change (ancienne) : sans adresse masquée (avec « @ »), le rendu échoue, sans repli « *** »", async () => {
    for (const nom of ["apporteur-email-alerte-ancienne", "apporteur-email-change"]) {
      for (const v of [undefined, null, "", "***", 42]) {
        await expect(rendu(nom, { ...CHARGE, nouveauMasque: v })).rejects.toThrow(/nouveauMasque/);
      }
    }
    // la version « nouvelle » ne cite aucune adresse : elle n'en exige pas.
    await expect(
      rendu("apporteur-email-change", {
        ...CHARGE,
        pourAdresse: "nouvelle",
        nouveauMasque: undefined,
      }),
    ).resolves.toBeDefined();
  });

  it("les deux gabarits sans lien rendent même avec une charge vide", async () => {
    for (const nom of ["apporteur-email-deja-utilisee", "apporteur-email-demande-bloquee"]) {
      const r = await rendu(nom, {});
      expect(r.t).not.toContain("undefined");
      expect(r.t).not.toContain("null");
    }
  });
});

describe("lien personnel de l'espace coupé dès le rendu", () => {
  it.each(NOMS)("%s : `lienEspace` dans la charge n'affiche ni bouton ni lien", async (nom) => {
    expect(GABARITS_SANS_LIEN_ESPACE.has(nom)).toBe(true);
    const r = await rendu(nom, {
      ...CHARGE,
      lienEspace: `${SITE_URL}/apporteur/dossier/11111111-2222-3333-4444-555555555555/JETON`,
    });
    expect(r.html).not.toContain('data-bloc="lienEspace"');
    expect(r.html).not.toMatch(LIEN_PERSONNEL);
    expect(r.t).not.toMatch(LIEN_PERSONNEL);
    expect(r.t).not.toContain("Lien perdu");
  });
});

describe("pas de repli, pas dans les modèles modifiables", () => {
  it("aucun gabaritRepli dans le gabarit", () => {
    const src = readFileSync(
      join(process.cwd(), "src/lib/email/templates/apporteur-email.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/gabaritRepli/);
  });

  it("les cinq gabarits ne figurent pas dans les modèles modifiables de la console", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/modeles-emails.ts"),
      "utf8",
    );
    for (const nom of NOMS) expect(src).not.toContain(nom);
  });
});
