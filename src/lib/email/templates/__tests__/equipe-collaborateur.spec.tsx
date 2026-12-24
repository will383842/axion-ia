// A5a — gabarits « équipe » (livrés au worker avant leurs émetteurs).
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { renderEmailTemplate } from "../index";

const norm = (s: string) => s.replace(/\s+/g, " ");
const LIEN = "https://exemple.invalid/fr/equipe/questionnaire/JETON-FICTIF";
const rendre = async (nom: string, payload: Record<string, unknown>) => {
  const r = await renderEmailTemplate(nom as never, "fr", payload);
  return { ...r, t: norm(r.text) };
};
const INVIT = {
  prenom: "Camille",
  lien: LIEN,
  expireLe: "2026-12-19T10:00:00.000Z",
  inviteId: "i",
};

describe("equipe-questionnaire-invitation", () => {
  it("texte de l'invitation, mot pour mot", async () => {
    const r = await rendre("equipe-questionnaire-invitation", INVIT);
    expect(r.subject).toBe("Votre page web sur Axion-IA.com : quelques questions");
    expect(r.t).toContain("Bonjour Camille,");
    expect(r.t).toMatch(/quelques questions pour votre page web(?! web)/i);
    expect(r.t).not.toMatch(/web web/i);
    expect(r.html).not.toMatch(/web web/i);
    expect(r.t).toContain(
      "Nous préparons la page qui vous présentera sur le site d'Axion-IA.com, avec votre accord. Pour cela, nous avons besoin de quelques réponses simples, qui prennent une dizaine de minutes.",
    );
    expect(r.t).toContain(
      "Ce lien est personnel, valable jusqu'au 19 décembre 2026, et ne sert qu'une fois. Vous pourrez relire votre page avant sa mise en ligne, et la retirer quand vous voulez.",
    );
    expect(r.t).toContain("Merci d'avance, et à très vite.");
    // D22 : une seule signature.
    expect(r.t).not.toContain("L'équipe Axion-IA.com");
    expect(r.t).toContain("Williams Jullin");
    expect(r.t).toContain("Répondre au questionnaire");
    expect(r.html).toContain(LIEN);
  });

  it("sans prénom : « Bonjour, »", async () => {
    const r = await rendre("equipe-questionnaire-invitation", { ...INVIT, prenom: undefined });
    expect(r.t).toContain("Bonjour,");
  });

  it("lienExemple : ligne et lien seulement si la charge le porte", async () => {
    const sans = await rendre("equipe-questionnaire-invitation", INVIT);
    expect(sans.t).not.toContain("Voir un exemple de page");
    const ex = "https://exemple.invalid/fr/equipe/exemple";
    const avec = await rendre("equipe-questionnaire-invitation", { ...INVIT, lienExemple: ex });
    expect(avec.t).toContain("Pour voir à quoi ressemble une page avant de vous lancer :");
    expect(avec.t).toContain("Voir un exemple de page");
    expect(avec.html).toContain(ex);
  });

  it("aucune formule interdite", async () => {
    const r = await rendre("equipe-questionnaire-invitation", INVIT);
    expect(formulesInterdites(r.subject)).toEqual([]);
    expect(formulesInterdites(r.t).filter((f) => f !== "« Grenoble »")).toEqual([]);
  });
});

describe("equipe-page-en-ligne", () => {
  const RETRAIT = "https://exemple.invalid/fr/equipe/retrait/JETON-FICTIF";

  it("avec lien : bouton « Retirer ma page web ou une partie »", async () => {
    const r = await rendre("equipe-page-en-ligne", {
      prenom: "Camille",
      lien: RETRAIT,
      memberId: "m",
    });
    expect(r.subject).toBe("Votre page web sur Axion-IA.com est en ligne");
    expect(r.t).toContain("Bonjour Camille,");
    expect(r.t).toContain(
      "Votre page est maintenant en ligne sur le site d'Axion-IA.com. Vous pouvez la retirer, ou ne retirer que votre photo ou votre lien LinkedIn, quand vous voulez, en un clic. Ce lien est personnel : ne le partagez pas.",
    );
    expect(r.t).toContain("Retirer ma page web ou une partie");
    expect(r.html).toContain(RETRAIT);
    // D22 : une seule signature.
    expect(r.t).not.toContain("L'équipe Axion-IA.com");
    expect(r.t).toContain("Williams Jullin");
  });

  it("sans lien : aucun lien de retrait, phrase de repli", async () => {
    const r = await rendre("equipe-page-en-ligne", { prenom: "Camille", memberId: "m" });
    expect(r.html).not.toContain("/fr/equipe/retrait/");
    expect(r.t).not.toContain("Retirer ma page web ou une partie");
    expect(r.t).toContain("Votre page est maintenant en ligne sur le site d'Axion-IA.com.");
    expect(r.t).toContain(
      "Pour la retirer, ou pour toute question, répondez à cet e-mail ou écrivez-nous depuis le site.",
    );
    expect(r.t).not.toContain("Ce lien est personnel");
  });

  it("aucune formule interdite", async () => {
    for (const lien of [RETRAIT, undefined]) {
      const r = await rendre("equipe-page-en-ligne", { prenom: "Camille", lien, memberId: "m" });
      expect(formulesInterdites(r.subject)).toEqual([]);
      expect(formulesInterdites(r.t).filter((f) => f !== "« Grenoble »")).toEqual([]);
    }
  });
});
