// E4a — l'e-mail « Une entreprise a écrit depuis votre page » (#7 avec coordonnées, #17 sans).
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { estGabaritConnu, renderEmailTemplate } from "../index";

const NOM = "apporteur-demande-via-page";

const COORDONNEES = {
  entreprise: "Entreprise Exemple",
  siret: "000 000 000 00000",
  contactNom: "Alex Exemple",
  contactTelephone: "06 00 00 00 00",
  contactEmail: "alex@exemple.invalid",
  ville: "Lyon",
  message: "Bonjour, nous aimerions parler d'un projet.",
};

const BASE = {
  prenom: "Claire",
  recueLe: "5 décembre 2026 à 14 h 10",
  demandeId: "dem-1",
  lienEspace: "https://exemple.invalid/apporteur/dossier/id/jeton",
};

const plat = (s: string) => s.replace(/\s+/g, " ");

describe(NOM, () => {
  it("aucun « dans tous les cas » dans le gabarit", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", {
      ...BASE,
      ...COORDONNEES,
      avecCoordonnees: true,
      fenetreFin: "15/12",
    });
    expect(plat(r.text)).not.toContain("dans tous les cas");
  });

  it("est connu du worker", () => {
    expect(estGabaritConnu(NOM)).toBe(true);
  });

  it("avec coordonnées : entreprise, SIRET, téléphone, message et phrase de l'avenant", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", {
      ...BASE,
      ...COORDONNEES,
      avecCoordonnees: true,
      fenetreFin: "15/12",
    });
    const t = plat(r.text);
    expect(r.subject).toBe("Une entreprise a écrit depuis votre page");
    expect(t).toContain("Bonjour Claire,");
    expect(t).toContain(
      "Entreprise Exemple a écrit à Axion-IA.com depuis votre page, le 5 décembre 2026 à 14 h 10. Axion-IA.com lui répond et la rappelle. Cette information ne vous demande rien.",
    );
    expect(t).toContain("Entreprise : Entreprise Exemple (SIRET 000 000 000 00000)");
    expect(t).toContain("Contact : Alex Exemple");
    expect(t).toContain("Téléphone : 06 00 00 00 00");
    expect(t).toContain("E-mail : alex@exemple.invalid");
    expect(t).toContain("Ville : Lyon");
    expect(t).toContain("Message : « Bonjour, nous aimerions parler d'un projet. »");
    expect(t).toContain(
      "Si vous joignez cette entreprise, vous pouvez la déclarer depuis votre espace jusqu'au 15/12 : une visio fixée pendant ce délai et tenue après votre déclaration comptera alors pour vous.",
    );
    expect(t).toContain("Déclarer cette entreprise (facultatif)");
    expect(r.html).toContain('href="https://exemple.invalid/apporteur/dossier/id/jeton"');
    expect(t).toContain(
      "Vous êtes libre d'y donner suite. Si vous n'indiquez pas dans votre espace avoir parlé au client, Axion-IA.com le rappelle. L'offre, les prix et les délais se discutent avec Axion-IA.com.",
    );
    expect(t).toContain(
      "Ces coordonnées vous sont transmises pour les seules fins de votre contrat (article 7.7) ; elles sont à effacer à la fin de celui-ci.",
    );
  });

  it("rappel souhaité : la ligne s'ajoute, sinon elle n'y est pas", async () => {
    const avec = await renderEmailTemplate(NOM as never, "fr", {
      ...BASE,
      ...COORDONNEES,
      avecCoordonnees: true,
      rappelSouhaite: true,
    });
    expect(plat(avec.text)).toContain("Souhaite, si possible, être rappelé par vous : oui");
    const sans = await renderEmailTemplate(NOM as never, "fr", {
      ...BASE,
      ...COORDONNEES,
      avecCoordonnees: true,
    });
    expect(plat(sans.text)).not.toContain("Souhaite, si possible");
  });

  it("sans fenêtre d'avenant : « règles habituelles », jamais « jusqu'au »", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", {
      ...BASE,
      ...COORDONNEES,
      avecCoordonnees: true,
    });
    const t = plat(r.text);
    expect(t).toContain(
      "Si vous joignez cette entreprise, vous pouvez la déclarer depuis votre espace ; les règles habituelles de votre contrat s'appliquent.",
    );
    expect(t).not.toContain("jusqu'au");
  });

  // Verdict n° 2, B4 : deux textes distincts, aucun ne parle de prise en charge par la Société (art. 3.5).
  for (const [motif, attendu] of [
    ["doublon", "Cette entreprise vous a de nouveau écrit depuis votre page."],
    ["occupee", "Cette entreprise n'est pas disponible pour vous."],
    [undefined, "Cette entreprise n'est pas disponible pour vous."],
  ] as const) {
    for (const avecCoordonnees of [false, true]) {
      it(`reprise « ${motif ?? "sans motif"} » (avecCoordonnees ${avecCoordonnees}) : texte propre, jamais « prise en charge »`, async () => {
        const r = await renderEmailTemplate(NOM as never, "fr", {
          ...BASE,
          ...COORDONNEES,
          avecCoordonnees,
          repriseGarde: true,
          ...(motif ? { repriseMotif: motif } : {}),
        });
        const t = plat(r.text);
        expect(t).toContain(attendu);
        const autre =
          motif === "doublon"
            ? "Cette entreprise n'est pas disponible pour vous."
            : "Cette entreprise vous a de nouveau écrit";
        expect(t).not.toContain(autre);
        expect(t).not.toMatch(/prise en charge|article 3\.5|s'occupe de cette demande/i);
        expect(t).not.toMatch(/sans commission|Rien d'autre ne change|aucun blocage/i);
        // L'entreprise et la ville (intro) sont permises ; le nom, l'e-mail, le téléphone et le message ne le sont pas.
        const {
          entreprise: _e,
          ville: _v,
          siret: _s,
          ...contact
        } = COORDONNEES as Record<string, string>;
        for (const v of Object.values(contact)) expect(t).not.toContain(v);
      });
    }
  }

  it("sans coordonnées : muet sur toute coordonnée, même présente dans la charge", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", {
      ...BASE,
      ...COORDONNEES,
      avecCoordonnees: false,
      rappelSouhaite: true,
      fenetreFin: "15/12",
    });
    const t = plat(r.text);
    const h = plat(r.html);
    for (const v of Object.values(COORDONNEES)) {
      expect(t).not.toContain(v);
      expect(h).not.toContain(v);
    }
    expect(r.subject).toBe("Une entreprise a écrit depuis votre page");
    expect(t).toContain(
      "Une demande est arrivée depuis votre page, le 5 décembre 2026 à 14 h 10. Axion-IA.com s'en occupe. Cette information ne vous demande rien.",
    );
    expect(t).toContain(
      "Les coordonnées ne sont transmises que pour une entreprise identifiée par son numéro SIRET et disponible à la déclaration. Ce n'est pas le cas de cette demande : elle ne vous est donc pas transmise en détail.",
    );
    expect(t).not.toContain("jusqu'au");
    expect(t).not.toContain("Déclarer cette entreprise");
    expect(t).not.toContain("Souhaite, si possible");
    expect(t).not.toContain("SIRET 0");
  });

  it("aucune formule interdite ni mot d'obligation, dans les deux variantes", async () => {
    for (const avecCoordonnees of [true, false]) {
      const r = await renderEmailTemplate(NOM as never, "fr", {
        ...BASE,
        ...COORDONNEES,
        avecCoordonnees,
        fenetreFin: "15/12",
      });
      // Le corps seulement : le châssis commun ajoute, sous le message, le lien d'espace et sa
      // signature (« espace d'apporteur », adresse de la société).
      const t =
        plat(r.text)
          .replace(/https?:\/\/\S+/g, "")
          .split(/ce lien vous est personnel|ouvrir mon espace|Williams/i)[0] ?? "";
      expect(t).toContain("Cette information ne vous demande rien.");
      expect(formulesInterdites(t)).toEqual([]);
      for (const mot of ["vous devez", "obligatoire", "urgent", "apporteur"]) {
        expect(t.toLowerCase()).not.toContain(mot);
      }
      // « délai » : les deux phrases du texte validé (fenêtre de l'avenant, offre et prix) le
      // disent ; nulle part ailleurs.
      const sansPhrasesValidees = t
        .replace("une visio fixée pendant ce délai et tenue", "")
        .replace("Les prix et les délais", "")
        .replace("les prix et les délais", "");
      expect(sansPhrasesValidees.toLowerCase()).not.toContain("délai");
    }
  });

  it("sous l'offre de priorité : AUCUNE coordonnée du client, même présente dans une charge ancienne (verdict G4)", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", {
      ...BASE,
      ...COORDONNEES,
      avecCoordonnees: true,
      gardeJusqu: "18 h 00",
      rappelSouhaite: true,
    });
    const t = plat(r.text);
    for (const v of Object.values(COORDONNEES)) {
      if (v === COORDONNEES.entreprise || v === COORDONNEES.siret || v === COORDONNEES.ville)
        continue;
      expect(t).not.toContain(v);
    }
    expect(t).toContain("Cette entreprise a accepté d'être rappelée.");
    expect(t).toContain("Vous pouvez prendre cette demande jusqu'à 18 h 00.");
    expect(t).toContain("ce n'est pas une pénalité");
    expect(t).not.toMatch(/sans commission|aucun blocage|Rien d'autre ne change/i);
  });
});
