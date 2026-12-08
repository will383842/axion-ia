// F1 (lot L3) : rendu de la page fondateur sur le gabarit d'un collaborateur homme (maquette v10b).
// Sans contenu fourni = aucune section vide ni texte provisoire ; avec parcours = section « parcours » ;
// garde lexicale de la charte sur tout le texte visible.
import { renderSansStyle } from "../../__tests__/sans-style";
import { describe, expect, it, vi } from "vitest";

import { faqFondateurV8 } from "@/content/equipe/fondateur-v8";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";
import { buildGrapheFondateur } from "@/lib/seo/fondateur-jsonld";
import { PageFondateur } from "../PageFondateur";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, unoptimized: _u, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
// Les avis lisent la base : leur rendu est vérifié par les tests du bloc d'avis.
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));
vi.mock("@/i18n/navigation", () => {
  type Cible = string | { pathname: string; params?: Record<string, string> };
  const resoudre = (h: Cible): string => {
    if (typeof h === "string") return `/fr${h}`;
    let chemin = h.pathname;
    for (const [k, v] of Object.entries(h.params ?? {})) chemin = chemin.replace(`[${k}]`, v);
    return `/fr${chemin}`;
  };
  return {
    Link: ({ href, children, ...props }: { href: Cible; children?: unknown }) => (
      <a href={resoudre(href)} {...(props as object)}>
        {children as never}
      </a>
    ),
  };
});

const DATE = "2026-12-08T00:00:00.000Z";
const faq = faqFondateurV8({ financementPublic: false });

function rendre(contenu: ContenuFondateur = {}) {
  return renderSansStyle(<PageFondateur contenu={contenu} faq={faq} dateModified={DATE} />)
    .container;
}
const texteDe = (c: HTMLElement) => (c.textContent ?? "").replace(/\s+/g, " ");

describe("page fondateur — sans aucun contenu fourni", () => {
  it("même gabarit qu'un collaborateur homme : palette « collaborateur », un seul H1", () => {
    const c = rendre();
    expect(c.querySelector('[data-fiche][data-palette="collaborateur"]')).not.toBeNull();
    const h1 = c.querySelectorAll("h1");
    expect(h1).toHaveLength(1);
    expect(texteDe(h1[0] as HTMLElement)).toBe("Williams Jullin, fondateur d’Axion-IA.com");
  });

  it("le héros garde la pastille, la réponse de tête et les deux boutons", () => {
    const c = rendre();
    expect(texteDe(c)).toContain("Fondateur · Axion-IA.com");
    const reponse = c.querySelector("[data-answer]");
    expect(reponse?.textContent).toContain("dirige l’équipe d’Axion-IA.com");
    const liens = Array.from(c.querySelectorAll("a")).map((a) => a.textContent ?? "");
    expect(liens.some((t) => t.includes("Écrire à Axion-IA.com"))).toBe(true);
    expect(liens.some((t) => t.includes("Réserver un appel avec Axion-IA.com"))).toBe(true);
  });

  it("sections du gabarit, dans son ordre ; ni parcours ni citation sans contenu fourni", () => {
    const h2 = Array.from(rendre().querySelectorAll("h2")).map((h) => h.textContent);
    expect(h2).toEqual([
      "Williams Jullin en bref",
      "Avant, après",
      "Ce que nous faisons",
      "Notre méthode",
      "Qui est Williams Jullin ?",
      "Où Williams Jullin intervient habituellement",
      "Comment se passe le premier échange",
      "Ce qu'Axion-IA.com réalise pour les entreprises",
      "Axion-IA.com partout en France",
      "Questions fréquentes",
      "Parler de votre projet avec Axion-IA.com",
      "Qui dirige Axion-IA.com",
    ]);
    expect(texteDe(rendre())).not.toMatch(/à fournir|provisoire/i);
  });

  it("FAQ : 4 questions, exactement celles du FAQPage", () => {
    const c = rendre();
    const questions = Array.from(c.querySelectorAll("details summary [data-faq-q]")).map((s) =>
      (s.textContent ?? "").trim(),
    );
    expect(questions).toHaveLength(4);
    const graphe = buildGrapheFondateur({ contenu: {}, faq, dateModified: DATE });
    const faqPage = graphe.find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string }>;
    };
    expect(faqPage.mainEntity.map((q) => q.name)).toEqual(questions);
  });

  it("date visible « Mis à jour le » = dateModified", () => {
    const t = rendre().querySelector("time");
    expect(t?.getAttribute("dateTime")).toBe(DATE);
  });

  it("portrait : alt avec « Axion-IA.com », aucune image en base64", () => {
    const img = rendre().querySelector("img");
    expect(img?.getAttribute("alt")).toBe("Portrait de Williams Jullin, fondateur d’Axion-IA.com");
    expect(img?.getAttribute("src")).not.toMatch(/^data:/);
  });

  it("la carte « Qui dirige » ne renvoie pas à la page où elle se trouve", () => {
    const liens = Array.from(rendre().querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(liens).not.toContain("/fr/equipe/williams");
  });

  it("le schéma avant / après est présenté comme exemples, pas comme cas clients", () => {
    expect(texteDe(rendre())).toContain("Trois exemples de ce que nous changeons.");
  });
});

describe("page fondateur — avec contenus fournis", () => {
  const parcours: ContenuFondateur["parcours"] = [
    { periode: "2001 – 2009", fonction: "FONCTION-A" },
    { periode: "2010 – 2022", fonction: "FONCTION-B" },
  ];

  it("parcours : la section du gabarit apparaît, étapes dans l'ordre fourni", () => {
    const c = rendre({ parcours });
    const titre = Array.from(c.querySelectorAll("h2")).map((h) => h.textContent);
    expect(titre).toContain("Le parcours de Williams Jullin");
    const etapes = Array.from(c.querySelectorAll("#parcours h4")).map((h) => h.textContent);
    expect(etapes).toEqual(["FONCTION-A", "FONCTION-B"]);
  });

  it("déclic fourni : section « chemin vers l'IA »", () => {
    const c = rendre({ declic: "DÉCLIC-TEXTE" });
    expect(c.querySelector("#chemin-ia")?.textContent).toContain("DÉCLIC-TEXTE");
  });

  it("cas fournis avec accord : remplacent les exemples", () => {
    const c = rendre({
      cas: [{ titre: "CAS", avant: "AV-X", apres: "AP-X", accordClient: "2026-11-02" }],
    });
    const t = texteDe(c);
    expect(t).toContain("AV-X");
    expect(t).not.toContain("Devis à la main");
  });

  it("le JSON-LD ne bouge pas quand on ajoute un parcours", () => {
    const sans = buildGrapheFondateur({ contenu: {}, faq, dateModified: DATE });
    const avec = buildGrapheFondateur({ contenu: { parcours }, faq, dateModified: DATE });
    expect(avec).toEqual(sans);
  });
});

describe("page fondateur — garde lexicale (texte visible)", () => {
  const texte = texteDe(rendre());

  it.each([
    ["réseau", /r[ée]seau/i],
    ["apporteur", /apporteur/i],
    ["gratuit", /gratuit/i],
    ["€", /€/],
    ["Will (sans s)", /\bWill\b/],
    ["indépendant", /ind[ée]pendant/i],
    ["freelance", /freelance/i],
  ])("aucun « %s »", (_nom, motif) => {
    expect(texte).not.toMatch(motif);
  });

  it("Grenoble : seulement comme siège", () => {
    const mentions = texte.match(/.{0,20}grenoble.{0,20}/gi) ?? [];
    expect(mentions).toHaveLength(1);
    expect(mentions[0]).toMatch(/Siège\s*:?\s*Grenoble/i);
  });

  it("jamais « Axion-IA » sans « .com » dans le texte visible", () => {
    expect(texte).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
