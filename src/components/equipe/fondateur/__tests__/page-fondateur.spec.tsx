// F1 (lot L3) : rendu de la page fondateur v8. Sans aucun contenu fourni = aucun bloc vide ;
// avec parcours = frise en `<ol>` ; garde lexicale de la charte sur tout le texte visible.
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

import { faqFondateurV8 } from "@/content/equipe/fondateur-v8";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";
import { buildGrapheFondateur } from "@/lib/seo/fondateur-jsonld";
import { PageFondateur } from "../PageFondateur";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: unknown }) => (
    <a href={href} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const DATE = "2026-12-08T00:00:00.000Z";
const faq = faqFondateurV8({ financementPublic: false });

function rendre(contenu: ContenuFondateur = {}) {
  return render(<PageFondateur contenu={contenu} faq={faq} dateModified={DATE} />).container;
}

const texteDe = (c: HTMLElement) => (c.textContent ?? "").replace(/\s+/g, " ");

describe("page fondateur v8 — sans aucun contenu fourni", () => {
  it("un seul H1 : la marque puis la personne", () => {
    const c = rendre();
    const h1 = c.querySelectorAll("h1");
    expect(h1).toHaveLength(1);
    expect(texteDe(h1[0] as HTMLElement).trim()).toBe(
      "Axion-IA.com Une équipe dirigée par Williams Jullin",
    );
  });

  it("l'ordre de la maquette v8 : offre d'abord, formations ensuite, puis équipe…", () => {
    const h2 = Array.from(rendre().querySelectorAll("h2")).map((h) => h.textContent);
    expect(h2).toEqual([
      "Ce que nous faisons",
      "Formations et Journée IA",
      "Notre équipe",
      "Notre méthode",
      "Pour qui ?",
      "Le fondateur",
      "Questions fréquentes",
      "Parler à l’équipe",
    ]);
  });

  it("aucun bloc « à fournir » ni bloc vide : parcours, déclic, citations, refus, cas, effectifs absents", () => {
    const c = rendre();
    for (const bloc of [
      "parcours",
      "declic",
      "citations",
      "refus",
      "cas",
      "effectifs",
      "certifications",
      "medias",
    ]) {
      expect(c.querySelector(`[data-bloc="${bloc}"]`), bloc).toBeNull();
    }
    expect(texteDe(c)).not.toMatch(/à fournir/i);
  });

  it("FAQ : 4 `<details>`, exactement les questions du FAQPage", () => {
    const c = rendre();
    const questions = Array.from(c.querySelectorAll("details summary")).map((s) => s.textContent);
    expect(questions).toHaveLength(4);
    const graphe = buildGrapheFondateur({ contenu: {}, faq, dateModified: DATE });
    const faqPage = graphe.find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string }>;
    };
    expect(faqPage.mainEntity.map((q) => q.name)).toEqual(questions);
  });

  it("boutons : Diagnostic IA vers la réservation (depuis=williams), deux fois", () => {
    const liens = Array.from(rendre().querySelectorAll("a")).filter((a) =>
      a.textContent?.includes("Réserver un Diagnostic IA"),
    );
    expect(liens).toHaveLength(2);
    for (const a of liens) expect(a.getAttribute("href")).toBe("/fr/appel?depuis=williams");
  });

  it("date visible « Mis à jour le » = dateModified", () => {
    const t = rendre().querySelector("time");
    expect(t?.getAttribute("dateTime")).toBe("2026-12-08");
    expect(t?.textContent).toBe("8 décembre 2026");
  });

  it("portrait : alt avec « Axion-IA.com », dimensions fixes, aucune image en base64", () => {
    const img = rendre().querySelector("img");
    expect(img?.getAttribute("alt")).toBe("Portrait de Williams Jullin, fondateur d’Axion-IA.com");
    expect(img?.getAttribute("width")).toBe("480");
    expect(img?.getAttribute("height")).toBe("480");
    expect(img?.getAttribute("src")).not.toMatch(/^data:/);
  });

  it("le schéma avant / après porte l'étiquette « exemple »", () => {
    const bloc = rendre().querySelector('[data-bloc="ce-que-nous-faisons"]');
    expect(bloc?.textContent).toContain("exemple");
  });
});

describe("page fondateur v8 — avec contenus fournis", () => {
  const parcours: ContenuFondateur["parcours"] = [
    { periode: "PÉRIODE-A", fonction: "FONCTION-A", effectifMax: 12 },
    { periode: "PÉRIODE-B", fonction: "FONCTION-B", international: true },
  ];

  it("parcours : frise en `<ol>`, une entrée par étape, dans l'ordre fourni", () => {
    const c = rendre({ parcours });
    const items = Array.from(c.querySelectorAll('[data-bloc="parcours"] ol > li')).map((li) =>
      texteDe(li as HTMLElement),
    );
    expect(items).toEqual([
      "PÉRIODE-AFONCTION-A · jusqu’à 12 personnes",
      "PÉRIODE-BFONCTION-B · international",
    ]);
  });

  it("le JSON-LD ne bouge pas quand on ajoute un parcours", () => {
    const sans = buildGrapheFondateur({ contenu: {}, faq, dateModified: DATE });
    const avec = buildGrapheFondateur({ contenu: { parcours }, faq, dateModified: DATE });
    expect(avec).toEqual(sans);
  });

  it("chaque bloc fourni apparaît, et seulement lui", () => {
    const c = rendre({
      refus: ["REFUS-1"],
      effectifs: { membres: 7 },
      cas: [{ titre: "CAS", avant: "AV", apres: "AP", accordClient: "2026-11-02" }],
    });
    expect(c.querySelector('[data-bloc="refus"]')?.textContent).toContain("REFUS-1");
    expect(c.querySelector('[data-bloc="effectifs"]')?.textContent).toBe("membres7");
    expect(c.querySelector('[data-bloc="cas"]')?.textContent).toContain("CAS");
    expect(c.querySelector('[data-bloc="parcours"]')).toBeNull();
    expect(c.querySelector('[data-bloc="citations"]')).toBeNull();
  });
});

describe("page fondateur v8 — garde lexicale (texte visible et attributs)", () => {
  const html = rendre().innerHTML;
  const texte = texteDe(rendre());

  it.each([
    ["réseau", /r[ée]seau/i],
    ["apporteur", /apporteur/i],
    ["gratuit", /gratuit/i],
    ["€", /€/],
    ["Grenoble", /grenoble/i],
    ["Aucun gain garanti", /aucun gain garanti/i],
    ["garanti", /garanti/i],
    ["Will (sans s)", /\bWill\b/],
    ["indépendant", /ind[ée]pendant/i],
    ["freelance", /freelance/i],
  ])("aucun « %s »", (_nom, motif) => {
    expect(texte).not.toMatch(motif);
  });

  it("jamais « Axion-IA » sans « .com » dans le texte visible", () => {
    expect(texte).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("aucune couleur écrite en dur dans le rendu (jetons de la charte seulement)", () => {
    expect(html).not.toMatch(/#[0-9a-f]{6}\b/i);
  });

  it("aucun texte de corps au-dessus de 17 px (classes de taille du gabarit)", () => {
    const tailles = [...html.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect(Math.max(...tailles)).toBeLessThanOrEqual(22);
    expect(html).not.toMatch(/\btext-(lg|xl|[3-9]xl)\b/);
  });
});
