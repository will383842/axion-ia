// « Votre page : quelques précisions possibles » (pages des collaborateurs, B6a, #4).
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import { estGabaritConnu, renderEmailTemplate } from "../index";

const NOM = "apporteur-page-precisions";
const rendre = (payload: Record<string, unknown>) =>
  renderEmailTemplate(NOM as never, "fr", payload);
const plat = (t: string) => t.replace(/\s+/g, " ");

describe(NOM, () => {
  it("est connu du worker", () => {
    expect(estGabaritConnu(NOM)).toBe(true);
  });
  it("(a) deux motifs → deux puces", async () => {
    const r = await rendre({ prenom: "Claire Martin", motifs: ["Phrase un.", "Phrase deux."] });
    const t = plat(r.text);
    expect(r.subject).toBe("Votre page : quelques précisions possibles");
    expect(t).toContain("Claire");
    expect(t).not.toContain("Martin");
    expect((r.text.match(/•/g) ?? []).length).toBe(2);
    expect(t).toContain("• Phrase un.");
    expect(t).toContain("Rien ne presse.");
  });
  it("(b) avec photoMotif → paragraphe photo", async () => {
    const r = await rendre({ motifs: ["Une."], photoMotif: "La photo est nette." });
    expect(plat(r.text)).toContain(
      "Votre photo : La photo est nette. Vous pouvez en choisir une autre depuis le même écran.",
    );
    expect(plat((await rendre({ motifs: ["Une."] })).text)).not.toContain("Votre photo :");
  });
  it("(c) texteLibre échappé", async () => {
    const r = await rendre({ motifs: ["Une."], texteLibre: "Bonjour <b>&</b>" });
    expect(r.html).toContain("Bonjour &lt;b&gt;&amp;&lt;/b&gt;");
    expect(r.html).not.toContain("<b>&</b>");
    expect(plat(r.text)).toContain("Un mot de Williams : « Bonjour");
  });
  it("(d) aucun délai ni « corriger »", async () => {
    const r = await rendre({ motifs: ["Une."], texteLibre: "ok", photoMotif: "x" });
    expect(r.text + r.subject).not.toMatch(/corrig/i);
    expect(r.text).not.toMatch(/avant le \d|sous \d+ ?jours|dernier délai/i);
  });
  it("(e) formulesInterdites vide", async () => {
    const r = await rendre({
      prenom: "Camille",
      motifs: ["Une."],
      texteLibre: "ok",
      photoMotif: "x",
    });
    expect(formulesInterdites(r.subject)).toEqual([]);
    // « Grenoble » vient de l'adresse du pied commun à tous les e-mails, pas de ce gabarit.
    expect(formulesInterdites(r.text).filter((f) => !f.includes("Grenoble"))).toEqual([]);
  });
  it("le bouton va vers …/ma-page ; sans lien, une phrase le remplace", async () => {
    const avec = await rendre({
      motifs: ["Une."],
      lienEspace: "https://axion-ia.com/apporteur/dossier/1/jeton/",
    });
    expect(avec.html).toContain("https://axion-ia.com/apporteur/dossier/1/jeton/ma-page");
    const sans = await rendre({ motifs: ["Une."] });
    expect(sans.html).not.toContain("/apporteur/");
    expect(plat(sans.text)).toContain("Ouvrez votre espace depuis le dernier e-mail");
  });
  it("tolère une charge incomplète ou malformée", async () => {
    const r = await rendre({ motifs: "x" as never });
    expect(r.text).toContain("Merci pour votre page.");
  });
});
