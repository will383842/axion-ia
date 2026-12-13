/**
 * Réponse écrite à la main : deux paragraphes dans une même puce restent séparés dans l'HTML
 * (comme dans la partie texte), et une puce vide ne part pas (relecture PR 3580, N6 et N7).
 */
import { describe, it, expect } from "vitest";
import { renderEmailTemplate } from "@/lib/email/templates";
import { analyserCorps, corpsEnTexte } from "@/lib/email/corps-reponse";

const para = (texte: string) => ({
  type: "paragraph",
  content: [{ type: "text", text: texte }],
});

describe("submission-reply : puces", () => {
  it("sépare par un saut de ligne deux paragraphes d'une même puce", async () => {
    const r = analyserCorps({
      type: "doc",
      content: [
        para("Bonjour"),
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [para("premier"), para("second")] }],
        },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { html, text } = await renderEmailTemplate("submission-reply", "fr", {
      subject: "Re: test",
      corps: r.corps,
    });
    expect(html).toMatch(/premier<\/span><br\s*\/?><span>second/);
    expect(text).toContain("premier");
    expect(text).toContain("second");
    expect(corpsEnTexte(r.corps)).toContain("- premier\n  second");
  });

  it("ne rend aucune puce vide (modèle « Suivi intervention » laissé tel quel)", async () => {
    const vide = { type: "listItem", content: [{ type: "paragraph" }] };
    const r = analyserCorps({
      type: "doc",
      content: [
        para("Bonjour"),
        { type: "bulletList", content: [vide, vide, vide] },
        para("Cordialement,"),
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { html, text } = await renderEmailTemplate("submission-reply", "fr", {
      subject: "Re: test",
      corps: r.corps,
    });
    expect(html).not.toContain("<li");
    expect(html).not.toContain("<ul");
    expect(text).not.toMatch(/^- *$/m);
  });
});
