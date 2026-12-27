/** « Corriger un passage » : texte saisi à la main, sans modèle, sans jamais couper une balise. */
import { describe, expect, it } from "vitest";

import { messageRefusNonForcable } from "@/server/content-gen/quality/refus-non-forcables";
import { corrigerPassage } from "../corriger-passage";

const sortie = (bodyHtml: string, plus: Record<string, unknown> = {}) => ({
  title: "Un titre",
  bodyHtml,
  bodyText: "ancien",
  chaine: { issue: "a_relire", relectureObligatoire: true },
  ...plus,
});

const reussi = (r: ReturnType<typeof corrigerPassage>) => {
  if (!r.ok) throw new Error(r.message);
  return r.sortie;
};

describe("corrigerPassage", () => {
  it("remplace dans le corps et le texte brut, garde la marque, et lève le refus", () => {
    const avant = sortie("<p>Nous proposons une formation à 123 € HT.</p><p>Suite.</p>");
    expect(messageRefusNonForcable("blog_from_title", avant)).not.toBeNull();
    const s = reussi(
      corrigerPassage(avant, "Nous proposons une formation à 123 € HT.", "Parlons-en."),
    );
    expect(s["bodyHtml"]).toBe("<p>Parlons-en.</p><p>Suite.</p>");
    expect(s["bodyText"]).toContain("Parlons-en.");
    expect(s["bodyText"]).not.toContain("123");
    expect(s["chaine"]).toEqual(avant.chaine);
    expect(messageRefusNonForcable("blog_from_title", s)).toBeNull();
  });

  it("le texte saisi reste du texte : il est échappé", () => {
    const s = reussi(corrigerPassage(sortie("<p>Un mot.</p>"), "mot", "<script>x</script>"));
    expect(s["bodyHtml"]).toBe("<p>Un &lt;script&gt;x&lt;/script&gt;.</p>");
  });

  it("un passage coupé par une balise est refusé clairement", () => {
    const r = corrigerPassage(sortie("<p>Un <strong>grand</strong> mot.</p>"), "Un grand mot", "");
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("mise en forme") });
  });

  it("introuvable ou présent deux fois : refus", () => {
    expect(corrigerPassage(sortie("<p>Un mot.</p>"), "absent", "")).toMatchObject({ ok: false });
    expect(corrigerPassage(sortie("<p>mot mot</p>"), "mot", "x")).toMatchObject({
      ok: false,
      message: expect.stringContaining("2 fois"),
    });
  });

  it("présent à deux endroits : on choisit l'endroit", () => {
    const avant = sortie("<p>Même phrase.</p>", { directAnswer: "Même phrase." });
    expect(corrigerPassage(avant, "Même phrase.", "Autre.")).toMatchObject({
      ok: false,
      message: expect.stringContaining("Choisissez l'endroit"),
    });
    const s = reussi(corrigerPassage(avant, "Même phrase.", "Autre.", "directAnswer"));
    expect(s["directAnswer"]).toBe("Autre.");
    expect(s["bodyHtml"]).toBe("<p>Même phrase.</p>");
  });

  it("corrige aussi la FAQ (les deux copies) et le titre", () => {
    const faq = [{ question: "Combien ?", answer: "Trop cher." }];
    const s = reussi(
      corrigerPassage(sortie("<p>a</p>", { faq, faqJson: faq }), "Trop cher.", "Voyons."),
    );
    expect(s["faq"]).toEqual([{ question: "Combien ?", answer: "Voyons." }]);
    expect(s["faqJson"]).toEqual(s["faq"]);
    const t = reussi(corrigerPassage(sortie("<p>a</p>", { metaTitle: "m" }), "Un titre", "Neuf"));
    expect(t["title"]).toBe("Neuf");
  });

  it("retirer tout un bloc masqué enlève la balise vide et lève le refus", () => {
    const avant = sortie('<p>Vu.</p><div style="display:none"><p>Caché.</p></div>');
    const s = reussi(corrigerPassage(avant, "Caché.", ""));
    expect(s["bodyHtml"]).toBe("<p>Vu.</p>");
    expect(messageRefusNonForcable("blog_from_title", s)).toBeNull();
  });

  it("les entités sont lues comme à l'écran ; les scripts ne sont pas cherchés", () => {
    const s = reussi(corrigerPassage(sortie("<p>L&#39;audit &amp; vous.</p>"), "L'audit &", "A"));
    expect(s["bodyHtml"]).toBe("<p>A vous.</p>");
    expect(corrigerPassage(sortie("<script>secret</script>"), "secret", "")).toMatchObject({
      ok: false,
    });
  });
});
