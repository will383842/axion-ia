import { describe, expect, it } from "vitest";
import { deposerArticle } from "../depot";
import { lireDepotMarkdown, markdownVersHtml } from "../format";
import { ENCADRES_LISIBILITE } from "../../brand/consigne-lisibilite";
import { mesurerLisibiliteV2 } from "../../quality/lisibilite-v2";
import { sanitizeContentGenHtml } from "../../shared/html-sanitizer";
import { SUJET, markdownValide, portsFactices } from "./outils";

describe("encadrés markdown", () => {
  it("rend > [!retenir] et > [!bref] avec le balisage d'un article généré", () => {
    const html = markdownVersHtml("> [!retenir]\n> Une idée.\n>\n> - un point\n> - un autre");
    expect(html).toContain(
      '<aside class="callout callout-info ax-encadre ax-retenir"><p class="callout-label">À retenir</p>',
    );
    expect(html).toContain("<p>Une idée.</p>");
    expect(html).toContain("<ul><li>un point</li><li>un autre</li></ul>");
    const bref = markdownVersHtml("> [!BREF] Trois choses à savoir.");
    expect(bref).toContain('class="callout callout-note ax-encadre ax-bref"');
    expect(bref).toContain("En bref");
  });

  it("même balisage que la consigne de génération (une seule source de vérité)", () => {
    const h = markdownVersHtml("> [!retenir]\n> x");
    expect(ENCADRES_LISIBILITE.retenir.startsWith(h.slice(0, h.indexOf("</p>") + 4))).toBe(true);
    const b = markdownVersHtml("> [!bref]\n> x");
    expect(ENCADRES_LISIBILITE.bref.startsWith(b.slice(0, b.indexOf("</p>") + 4))).toBe(true);
  });

  it("survit à l'assainissement et est compté par la barrière de lisibilité", () => {
    const html = markdownVersHtml("> [!retenir]\n> Texte.");
    expect(sanitizeContentGenHtml(html)).toBe(html);
    expect(mesurerLisibiliteV2(html).nombreEncadres).toBe(1);
  });

  it("une citation ordinaire reste une citation ; un encadré vide aussi", () => {
    expect(markdownVersHtml("> Une citation.")).toBe(
      "<blockquote><p>Une citation.</p></blockquote>",
    );
    expect(markdownVersHtml("> [!retenir]")).toContain("<blockquote>");
  });

  it("échappe le HTML brut à l'intérieur d'un encadré", () => {
    const html = markdownVersHtml("> [!retenir]\n> <script>alert(1)</script>");
    expect(html).not.toContain("<script>");
  });

  it("un encadré en tête n'empêche pas la réponse directe", () => {
    const md = markdownValide().replace(
      "---\n\nFormer",
      "---\n\n> [!bref]\n> Trois points.\n\nFormer",
    );
    const r = lireDepotMarkdown(md);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.article.reponseDirecte.startsWith("Former une équipe")).toBe(true);
      expect(r.article.corpsHtml).toContain("ax-bref");
    }
  });
});

describe("parité avec un article généré", () => {
  it("encadrés, empreinte de structure et liens internes dans la sortie déposée", async () => {
    const { ports, creer } = portsFactices({
      structure: async () => ({
        tropProche: false,
        simhash: "abc123",
        verdict: "ok",
        articleProcheId: null,
      }),
    });
    const md = markdownValide({
      corps:
        "\n> [!retenir]\n> Commencez petit.\n\nVoir le [diagnostic](/fr/diagnostic) gratuit.\n",
    });
    const r = await deposerArticle(ports, [SUJET], { id: "E01", markdown: md, ecrire: true });
    expect(r.issue).toBe("ecrit");
    const d = (creer.mock.calls[0] as unknown[])[0] as { sortie: Record<string, unknown> };
    expect(String(d.sortie.bodyHtml)).toContain("ax-encadre ax-retenir");
    expect(d.sortie.outlineSimhash).toBe("abc123");
    expect(d.sortie.heroImageFilePath).toBeNull();
    expect(String(d.sortie.bodyHtml)).toContain('href="/fr/diagnostic"');
  });

  it("signale la complétude manquante (point clé, avis d'expert, maillage)", async () => {
    const { ports } = portsFactices();
    const r = await deposerArticle(ports, [SUJET], {
      id: "E01",
      markdown: markdownValide(),
      ecrire: false,
    });
    const a = r.avertissements.join("\n");
    expect(a).toContain("complétude : point clé");
    expect(a).toContain("complétude : citation expert");
  });

  it("l'avis d'expert est signé de la marque, jamais d'une personne", async () => {
    const { ports, creer } = portsFactices();
    const texte =
      "Une équipe apprend mieux sur ses vrais dossiers que sur des exemples génériques, et chaque semaine compte plus qu'une longue session isolée.";
    const md = markdownValide({ entete: `avis_expert: ${texte}\n` });
    await deposerArticle(ports, [SUJET], { id: "E01", markdown: md, ecrire: true });
    const d = (creer.mock.calls[0] as unknown[])[0] as { sortie: Record<string, unknown> };
    expect(d.sortie.expertQuote).toEqual({
      name: "Axion-IA",
      title: "Point de vue d'Axion-IA.com",
      text: texte,
    });
  });

  it("pose la couverture APRÈS l'écriture seulement, et jamais en essai", async () => {
    const appels: string[] = [];
    const { ports } = portsFactices({
      poserCouverture: async (cle) => {
        appels.push(cle);
        return { source: "unsplash" };
      },
    });
    await deposerArticle(ports, [SUJET], { id: "E01", markdown: markdownValide(), ecrire: false });
    expect(appels).toEqual([]);
    const r = await deposerArticle(ports, [SUJET], {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(appels).toEqual(["plan365:v1:E01"]);
    expect(r.couverture).toBe("unsplash");
  });

  it("sans photo : déposé quand même, avec un avertissement", async () => {
    const { ports } = portsFactices({ poserCouverture: async () => null });
    const r = await deposerArticle(ports, [SUJET], {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(r.issue).toBe("ecrit");
    expect(r.avertissements.join()).toContain("photo de couverture");
  });
});
