import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { JsonLd } from "./JsonLd";

describe("<JsonLd>", () => {
  it("emits a script tag with application/ld+json type", () => {
    const { container } = render(
      <JsonLd
        data={{ "@context": "https://schema.org", "@type": "Organization", name: "Axion-IA" }}
      />,
    );
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).toBeTruthy();
    expect(script?.innerHTML).toContain("Organization");
    expect(script?.innerHTML).toContain("Axion-IA");
  });

  it("does not double-escape JSON entities", () => {
    const { container } = render(<JsonLd data={{ name: "Will & Co" }} />);
    const script = container.querySelector("script");
    // & must NOT be escaped to & by React; we serialize ourselves.
    expect(script?.innerHTML).toContain("Will & Co");
  });

  it("est dans le HTML servi, sans JavaScript, avec ou sans scriptId", () => {
    const attendu = '<script type="application/ld+json">{"@type":"FAQPage"}</script>';
    const data = { "@type": "FAQPage" };
    expect(renderToStaticMarkup(<JsonLd data={data} />)).toBe(attendu);
    expect(renderToStaticMarkup(<JsonLd data={data} scriptId="jsonld-test-faq" />)).toBe(attendu);
  });

  it("n'importe pas next/script (poids client de chaque page à JSON-LD)", () => {
    for (const fichier of ["JsonLd.tsx", "JsonLdGraph.tsx"]) {
      const source = readFileSync(join(process.cwd(), "src/components/marketing", fichier), "utf8");
      expect(source).toContain("application/ld+json");
      expect(source).not.toMatch(/from\s+["']next\/script["']/);
    }
  });

  it("n'ouvre jamais de balise : « < » est échappé (une transcription ne ferme pas le script)", () => {
    const piege = '</script><a href="https://exemple.test">cliquez</a>';
    const { container } = render(<JsonLd data={{ transcript: piege }} />);
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(container.querySelector("a")).toBeNull();
    expect(script?.innerHTML).not.toContain("<");
    // Le JSON reste fidèle : une fois relu, le texte d'origine est intact.
    expect(JSON.parse(script?.innerHTML ?? "{}").transcript).toBe(piege);
  });
});
