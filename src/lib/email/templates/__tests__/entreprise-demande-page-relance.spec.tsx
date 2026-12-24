// E7a — les deux relances de l'entreprise après une demande faite depuis la page d'un collaborateur
// (#15 à J+2 ouvrés, #16 à J+7 ouvrés, la dernière).
import { describe, expect, it } from "vitest";

import { GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION } from "@/server/email/verdict-envoi";
import { estGabaritConnu, renderEmailTemplate } from "../index";

const NOM = "entreprise-demande-page-relance";
const PAYLOAD = {
  submissionId: "ref-demande-1",
  recueLe: "3 décembre 2026",
  prenom: "Camille",
  civilite: "madame",
  nomFamille: "Dupont",
};
const plat = (s: string) => s.replace(/\s+/g, " ");
const rendre = (etape: "j2" | "j7") =>
  renderEmailTemplate(
    NOM as never,
    "fr",
    { ...PAYLOAD, etape },
    { destinataire: "c@exemple.invalid" },
  );

describe(NOM, () => {
  it("est connu du worker", () => {
    expect(estGabaritConnu(NOM)).toBe(true);
  });

  it("J+2 : objet et texte du message", async () => {
    const r = await rendre("j2");
    const t = plat(r.text);
    expect(r.subject).toBe("Votre demande à Axion-IA.com : on en parle ?");
    expect(t).toContain("Bonjour Madame Dupont,");
    expect(t).toContain(
      "vous avez écrit à Axion-IA.com le 3 décembre 2026. Nous serions heureux d'en parler avec vous.",
    );
    expect(t).toContain(
      "Le plus simple : choisissez un créneau pour un échange gratuit, en visio ou par téléphone.",
    );
    expect(t).toContain("Réserver un appel (gratuit)");
    expect(t).toContain("Une simple question ? Répondez à cet e-mail.");
    // D11 : l'identifiant interne n'est plus montré à l'entreprise.
    expect(t).not.toContain("Référence");
    expect(t).not.toContain("ref-demande-1");
    expect(t).not.toContain("dernier");
    expect(r.html).toContain("/fr/appel?depuis=email-relance-page-1");
  });

  it("J+7 : objet, mot « dernier », lien -2", async () => {
    const r = await rendre("j7");
    const t = plat(r.text);
    expect(r.subject).toBe("Votre demande à Axion-IA.com est-elle toujours d'actualité ?");
    expect(t).toContain(
      "vous avez écrit à Axion-IA.com le 3 décembre 2026. Sans nouvelles de votre part, nous ne vous relancerons plus. Ce message est le dernier à ce sujet.",
    );
    expect(t).toContain(
      "Si votre projet est toujours d'actualité, répondez simplement à cet e-mail ou choisissez un créneau :",
    );
    // §14.3 #16 : pas de ligne « Une simple question ? » (la phrase « répondez simplement » la remplace).
    expect(t).not.toContain("Une simple question");
    expect(t).toContain("Réserver un appel (gratuit)");
    expect(t).not.toContain("Référence");
    expect(r.html).toContain("/fr/appel?depuis=email-relance-page-2");
    expect(r.html).not.toContain("depuis=email-relance-page-1");
  });

  it("aucun collaborateur : ni prénom d'un collaborateur, ni le mot « collaborat »", async () => {
    for (const etape of ["j2", "j7"] as const) {
      const r = await renderEmailTemplate(
        NOM as never,
        "fr",
        // Un prénom de collaborateur égaré dans la charge ne doit jamais sortir.
        { ...PAYLOAD, etape, prenomCollaborateur: "Zoé", collaborateur: "Zoé" },
        { destinataire: "c@exemple.invalid" },
      );
      const tout = `${r.subject} ${r.text} ${r.html}`;
      expect(tout.toLowerCase()).not.toContain("collaborat");
      expect(tout).not.toContain("Zoé");
    }
  });

  it("le pied porte le lien d'opposition", async () => {
    for (const etape of ["j2", "j7"] as const) {
      const r = await rendre(etape);
      expect(r.html).toContain("/api/unsubscribe?token=");
    }
  });

  it("est une sollicitation soumise à l'opposition", () => {
    expect(GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION.has(NOM)).toBe(true);
  });

  it("sans salutation connue : « Bonjour, » ; étape inconnue : premier message", async () => {
    const r = await renderEmailTemplate(
      NOM as never,
      "fr",
      { submissionId: "r", recueLe: "3 décembre 2026", etape: "autre" },
      { destinataire: "c@exemple.invalid" },
    );
    expect(plat(r.text)).toContain("Bonjour,");
    expect(r.subject).toBe("Votre demande à Axion-IA.com : on en parle ?");
  });
});
