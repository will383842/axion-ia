/**
 * Page « Rejoindre l'équipe » enrichie (`/devenir-commercial-ia`) et données structurées de `/apporteur-affaires` :
 * FAQ visible = FAQPage, commission lue de sa source et « à titre indicatif » (ou phrase de repli), aucun montant de
 * prime, mots interdits absents, carte hors du socle 2027, aucun JavaScript client ajouté, pas de JobPosting sur la page
 * des apporteurs.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: string;
    children?: ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import { PageAnnexeApporteurs2027 } from "@/app/[locale]/devenir-commercial-ia/_v2027/PageAnnexe";
import {
  COMMENT,
  COMMISSION,
  COMMISSIONS,
  COMMENCER,
  FAQ,
} from "@/app/[locale]/devenir-commercial-ia/_v2027/contenu-2027";
import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";
import {
  DATE_MAJ,
  DESCRIPTION_PAGE,
  FAQ_REJOINDRE,
  PROFILS,
} from "@/components/recrutement/rejoindre/contenu";
import { STYLE_TYPO } from "@/components/recrutement/rejoindre/echelle";
import { jsonLdRejoindre } from "@/components/recrutement/rejoindre/jsonld";
import { PageRejoindre } from "@/components/recrutement/rejoindre/PageRejoindre";
import { TUNNEL_FACEBOOK_META } from "@/content/recrutement/tunnel-facebook";
import { composerPresenceRegions } from "@/lib/equipe/presence-par-region";
import { trouverInterdits } from "./outils/garde-valeurs";
import { atteints, estClient } from "./outils/imports";

const RACINE = resolve(__dirname, "../../..");
const presence = composerPresenceRegions([]);
const html = renderToStaticMarkup(<PageRejoindre presence={presence} />);
const analyser = (h: string) => new DOMParser().parseFromString(h, "text/html");
const doc = analyser(html);

/** Texte affiché ; `sansCarte` retire la section de la carte, qui a ses propres gardes. */
function texte(d: Document, sansCarte = false): string {
  const copie = d.body.cloneNode(true) as HTMLElement;
  copie.querySelectorAll("style, script").forEach((e) => e.remove());
  if (sansCarte) copie.querySelector("#rejoindre-regions")?.remove();
  return (copie.textContent ?? "").replace(/\s+/g, " ");
}

const faqVisible = (d: Document) =>
  [...d.querySelectorAll("[data-faq-q]")].map((q) => ({
    q: q.textContent,
    r: q.parentElement?.querySelector("[data-faq-a]")?.textContent,
  }));

interface Noeud {
  "@type": string;
  mainEntity?: Array<{ name: string; acceptedAnswer: { text: string } }>;
  [cle: string]: unknown;
}
const enNoeuds = (v: unknown) => JSON.parse(JSON.stringify(v)) as Noeud[];
const faqBalisee = (noeuds: Noeud[]) =>
  noeuds
    .find((n) => n["@type"] === "FAQPage")!
    .mainEntity!.map((m) => ({ q: m.name, r: m.acceptedAnswer.text }));

describe("page Rejoindre : FAQ et données structurées", () => {
  const noeuds = enNoeuds(jsonLdRejoindre("fr"));

  it("10 à 12 questions, sans doublon, visibles dans le HTML et identiques au FAQPage", () => {
    const visibles = faqVisible(doc);
    expect(visibles.length).toBeGreaterThanOrEqual(10);
    expect(visibles.length).toBeLessThanOrEqual(12);
    expect(new Set(visibles.map((v) => v.q)).size).toBe(visibles.length);
    expect(visibles).toEqual(faqBalisee(noeuds));
    expect(visibles).toEqual(FAQ_REJOINDRE.map((f) => ({ q: f.question, r: f.reponse })));
    // Deux questions de la source, et seulement elles, sont écartées (doublon, et question propre à la page
    // principale) : si l'une est renommée ou si une autre disparaît, ceci rougit.
    expect(FAQ.filter((f) => !visibles.some((v) => v.q === f.q)).map((f) => f.q)).toEqual([
      "Axion-IA.com cherche-t-elle des apporteurs d’affaires ?",
      "Y a-t-il des frais, un quota, une exclusivité ?",
    ]);
    expect(visibles).toHaveLength(4 + FAQ.length - 2);
  });

  it("WebPage : date de mise à jour affichée, sélecteurs lus à voix haute présents dans la page", () => {
    const page = noeuds.find((n) => n["@type"] === "WebPage")!;
    expect(page.dateModified).toBe(DATE_MAJ.iso);
    expect(doc.querySelector("time")?.getAttribute("datetime")).toBe(DATE_MAJ.iso);
    const { cssSelector } = page.speakable as { cssSelector: string[] };
    expect(cssSelector).toEqual(["h1", "[data-en-bref]"]);
    for (const s of cssSelector) expect(doc.querySelectorAll(s)).toHaveLength(1);
  });

  it("description d'environ 150 caractères, distincte de celle de la page des apporteurs", () => {
    expect(DESCRIPTION_PAGE.length).toBeGreaterThanOrEqual(140);
    expect(DESCRIPTION_PAGE.length).toBeLessThanOrEqual(158);
    expect(DESCRIPTION_PAGE).not.toBe(TUNNEL_FACEBOOK_META.description);
  });
});

describe("page Rejoindre : argent", () => {
  const t = texte(doc, true);

  it("commission de la source, « à titre indicatif » à côté", () => {
    const ligne = doc.querySelector("[data-commission]")!.textContent!.replace(/\s+/g, " ");
    expect(ligne).toContain(COMMISSION.replace(/\s+/g, " "));
    expect(ligne).toContain("à titre indicatif");
    expect(doc.querySelector("[data-en-bref]")!.textContent).toContain("à titre indicatif");
  });

  it("aucun autre montant (donc aucun montant de prime), aucun mot de seuil", () => {
    expect(t.split(COMMISSION.replace(/\s+/g, " ")).join(" ")).not.toMatch(/\d\s?(?:€|euros|%)/i);
    expect(t).not.toMatch(/palier|classement/i);
    // Les captures des primes portent un montant : jamais ici.
    expect(html).not.toMatch(/primes-(?:tel|bureau)/);
  });
});

describe("page Rejoindre : commission masquée (interrupteur R7)", () => {
  afterEach(() => {
    vi.doUnmock("@/content/recrutement/commission-publique");
    vi.resetModules();
  });

  it("phrase de repli, aucun montant, aucune capture qui en montre un", async () => {
    vi.resetModules();
    vi.doMock("@/content/recrutement/commission-publique", () => ({
      COMMISSIONS_PUBLIQUES_AFFICHEES: false,
    }));
    const { PageRejoindre: Page } =
      await import("@/components/recrutement/rejoindre/PageRejoindre");
    const h = renderToStaticMarkup(<Page presence={presence} />);
    const t = texte(analyser(h), true);
    expect(t).toContain(
      "Une commission sur chaque Journée IA payée, détaillée dans votre contrat.",
    );
    expect(t).not.toMatch(/\d\s?€/);
    expect(h).not.toContain("espace-bureau");
  });
});

describe("page Rejoindre : sections, vocabulaire, liens", () => {
  it("les sections dans l'ordre voulu", () => {
    expect([...doc.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([
      "En bref",
      "Comment cela se passe",
      "Qui est dans votre région ?",
      "À qui cela s’adresse",
      "Ce que vous recevez",
      "Votre liberté, votre statut",
      "Questions fréquentes",
      "Prêt à nous rejoindre ?",
    ]);
    for (const h of doc.querySelectorAll("h2")) expect(h.className).toContain("p27-h p27-h--2");
  });

  it("quatre étapes de la source, six profils illustrés, statut et règle de paiement", () => {
    const t = texte(doc);
    for (const e of COMMENT.etapes) {
      expect(t).toContain(e.titre);
      expect(t).toContain(e.texte);
    }
    expect(PROFILS).toHaveLength(6);
    const cartes = doc.querySelectorAll('[aria-labelledby="rejoindre-profils-titre"] li');
    expect(cartes).toHaveLength(6);
    for (const c of cartes) expect(c.querySelector("svg")).not.toBeNull();
    expect(t).toContain(COMMENCER.statut);
    expect(t).toContain(COMMISSIONS.regle);
  });

  it("aucun mot interdit", () => {
    const t = `${texte(doc, true)} ${DESCRIPTION_PAGE}`;
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(
      /Qualiopi|certifi|Aucun gain|interlocuteur unique|\bETI\b|grands groupes|votre espace apporteur|parrainage|Présenter un contact|\d+\s?min/i,
    );
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("liens internes vers la Journée IA et la page des apporteurs", () => {
    for (const h of ["/journee-ia", "/apporteur-affaires"])
      expect(doc.querySelectorAll(`a[href="${h}"]`)).toHaveLength(1);
  });

  it("images du dépôt, dimensions réservées, texte de remplacement", () => {
    const images = [...doc.querySelectorAll("img")];
    expect(images).toHaveLength(3);
    for (const i of images) {
      expect(i.getAttribute("alt")!.length).toBeGreaterThan(20);
      expect(Number(i.getAttribute("width"))).toBeGreaterThan(0);
      expect(Number(i.getAttribute("height"))).toBeGreaterThan(0);
      const src = decodeURIComponent(i.getAttribute("src")!).match(/\/refonte\/[^&?]+\.webp/)![0];
      expect(existsSync(join(RACINE, "public", src)), src).toBe(true);
    }
  });
});

describe("page Rejoindre : socle 2027", () => {
  it("la carte reste hors `.p27` ; chaque bloc `.p27` garde l'échelle de la page", () => {
    expect(doc.querySelector("#rejoindre-regions")!.closest(".p27")).toBeNull();
    // Seul le titre de la section est sous le socle, jamais la carte.
    expect(doc.querySelector("#rejoindre-regions .p27 :not(h2, em)")).toBeNull();
    const blocs = [...doc.querySelectorAll(".p27")];
    expect(blocs.length).toBeGreaterThan(0);
    const h2 = (STYLE_TYPO as Record<string, string>)["--fs-h2"]!;
    for (const b of blocs) expect(b.getAttribute("style")).toContain(`--fs-h2:${h2}`);
  });

  it("feuille de la page : écrite une fois, avant le contenu, sous `.p27`, sans couleur en dur ni taille de titre", () => {
    expect(html.split('data-feuille="/refonte/pages/rejoindre-apporteurs.css"')).toHaveLength(2);
    expect(html.indexOf("data-feuille=")).toBeLessThan(html.indexOf("<section"));
    const css = readFileSync(
      join(RACINE, "public/refonte/pages/rejoindre-apporteurs.css"),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|--color-primary|font-size/);
    const selecteurs = [...css.matchAll(/([^{}]+)\{/g)]
      .map((m) => m[1]!.trim())
      .filter((s) => !s.startsWith("@"))
      .flatMap((s) => s.split(","))
      .map((s) => s.trim());
    expect(selecteurs.filter((s) => !s.startsWith(".p27 "))).toEqual([]);
  });

  it("aucun module client hors de la carte et du lien du site", () => {
    const dossier = join(RACINE, "src/components/recrutement/rejoindre");
    const clients = [
      ...atteints(RACINE, [join(dossier, "PageRejoindre.tsx")], (f) =>
        /CarteRegions\.tsx$|i18n[\\/]navigation/.test(f),
      ),
    ].filter(estClient);
    expect(clients).toEqual([]);
  });
});

describe("/apporteur-affaires (annexe facebook) : données structurées", () => {
  const h = renderToStaticMarkup(
    PageAnnexeApporteurs2027({
      locale: "fr",
      annexe: "facebook",
      Mesure: () => null,
      Coquille: TunnelFacebookShell,
    }),
  );
  const d = analyser(h);
  const noeuds = [...d.querySelectorAll('script[type="application/ld+json"]')].map(
    (s) => JSON.parse(s.textContent!) as Noeud,
  );

  it("WebPage, BreadcrumbList et FAQPage, une fois chacun ; aucun JobPosting", () => {
    expect(noeuds.map((n) => n["@type"])).toEqual(["WebPage", "BreadcrumbList", "FAQPage"]);
    expect(h).not.toMatch(/JobPosting|hiringOrganization/);
  });

  it("le fil relie la page à elle-même, la FAQ balisée est la FAQ affichée", () => {
    const [page, fil] = noeuds;
    expect(String(page!.url)).toMatch(/\/fr\/apporteur-affaires$/);
    expect(page!.name).toBe(TUNNEL_FACEBOOK_META.title);
    expect(page!.breadcrumb).toEqual({ "@id": fil!["@id"] });
    expect(faqVisible(d).length).toBeGreaterThanOrEqual(5);
    expect(faqVisible(d)).toEqual(faqBalisee(noeuds));
    for (const s of (page!.speakable as { cssSelector: string[] }).cssSelector)
      expect(d.querySelectorAll(s)).toHaveLength(1);
  });

  it("l'annexe en noindex n'en porte aucune", () => {
    const autre = renderToStaticMarkup(
      PageAnnexeApporteurs2027({ locale: "fr", annexe: "independant", Mesure: () => null }),
    );
    expect(autre).not.toContain("application/ld+json");
  });

  it("la page Facebook hors français (noindex) n'en porte aucune", () => {
    const en = renderToStaticMarkup(
      PageAnnexeApporteurs2027({
        locale: "en",
        annexe: "facebook",
        Mesure: () => null,
        Coquille: TunnelFacebookShell,
      }),
    );
    expect(en).not.toContain("application/ld+json");
  });
});
