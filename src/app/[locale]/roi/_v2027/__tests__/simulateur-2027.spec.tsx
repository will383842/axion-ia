/**
 * Simulateur de gains v2027 : AUCUN chiffre de résultat, constantes du modèle lues, outil réel réutilisé,
 * garde des valeurs interdites, liens sur disque, un seul H1, FAQ visible = FAQPage, interrupteur, aucun JS client nouveau.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { PREMIER_CONTACT } from "@/content/offre";
import { AUTOMATABLE_TASKS } from "@/content/roi/model/tasks";
import { CAPACITY_GUARD_SHARE, ROI_MODEL_CONSTANTS } from "@/content/roi/model/types";

// Action serveur et Turnstile tirent Prisma, Redis et un script tiers ; `next-intl` ne résout pas `next/navigation`
// depuis son paquet en test (même contournement que `SimulatorFlow.spec.tsx`).
// Composant serveur asynchrone (lit la base d'épingles) : hors sujet ici, rendu vide.
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/features/roi-report/actions", () => ({
  submitRoiReportAction: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ token: null, widget: null, reset: vi.fn() }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={String(href)} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/fr/roi",
}));

import * as contenu from "../contenu-2027";
import { jsonLdSimulateur2027 } from "../jsonld-2027";
import { CorpsSimulateur2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

async function rendu(): Promise<string> {
  const corps = await CorpsSimulateur2027({ searchParams: Promise.resolve({}) });
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="fr" messages={{}}>
      {corps}
    </NextIntlClientProvider>,
  );
}
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(40);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("aucun montant en euros, aucun résultat, aucune durée tapés dans le nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)\b/);
      expect(src, f).not.toMatch(/\b\d+\s?(?:min(?:utes?)?|mois)\b/i);
      expect(src, f).not.toMatch(/6[\s\u00a0\u202f]?000|exemple fictif/i);
    }
  });

  it("les infographies reçues de /fr/roi restent rendues (route déclarée côté Studio)", () => {
    expect(sansCommentaires(lire("Corps.tsx"))).toContain('<InfographiesDeLaPage chemin="/fr/roi"');
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });

  it("titre et description : identiques à ceux de l'ancienne page (FICHE-SEO, conservés)", () => {
    const ancienne = readFileSync(PAGE, "utf8");
    expect(ancienne).toContain(contenu.TITRE_META);
    expect(ancienne).toContain(contenu.DESCRIPTION_META);
  });
});

describe("constantes du modèle : lues, jamais retapées", () => {
  it("24 tâches, 7 h, 218 jours, plafond 60 % : ceux du modèle", () => {
    const grands = Object.fromEntries(contenu.GRANDS_NOMBRES.map((g) => [g.legende, g.valeur]));
    expect(grands["tâches"]).toBe(String(AUTOMATABLE_TASKS.length));
    expect(grands["par jour"]).toBe(`${ROI_MODEL_CONSTANTS.hoursPerDay} h`);
    expect(grands["jours par an"]).toBe(String(ROI_MODEL_CONSTANTS.workingDaysPerYear));
    expect(grands["plafond"]).toBe(`${Math.round(CAPACITY_GUARD_SHARE * 100)} %`);
    expect(contenu.HYPOTHESES).toHaveLength(7);
    const toutes = contenu.HYPOTHESES.map((h) => h.q + h.r).join(" ");
    expect(toutes).toContain(`${ROI_MODEL_CONSTANTS.workingWeeksPerYear} semaines`);
    expect(toutes).toContain(ROI_MODEL_CONSTANTS.annualHoursPerFte.toLocaleString("fr-FR"));
  });
});

describe("rendu du corps", () => {
  it("un seul H1 de la fiche, marqueur data-refonte, aucun « main » imbriqué", async () => {
    const html = await rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
      .replace(/\s+/g, " ")
      .trim();
    expect(h1).toBe("Quelles tâches confier à l’IA en premier pour gagner le plus ?");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="simulateur"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/simulateur.css");
  });

  it("l'outil réel est là (SimulatorFlow, ancre #simulateur) ; l'aperçu de la maquette n'est que liens vers l'outil, sans faux calcul", async () => {
    const html = await rendu();
    expect(html).toContain('id="simulateur"');
    expect(html).toContain("sim-scope");
    expect(html).toContain("Aperçu : 1 sur 3");
    // chaque choix de l'aperçu est un lien vers l'outil : aucun bouton factice, aucune valeur calculée
    expect(html).toContain('<a href="#simulateur">Moins de 10</a>');
    expect(html.replace(/<style[\s\S]*?<\/style>/g, "")).not.toMatch(/data-ch=|aria-pressed=/);
    // mention sous l'aperçu + écran de fin de la maquette (masqué en CSS)
    expect(html).toContain("Une estimation : ni étude, ni engagement, ni devis.");
    expect(html).toContain("Une estimation de vos gains, à confirmer par un audit.");
  });

  it("un lien partagé (?r=) ouvre l'outil d'emblée, sans passer par l'aperçu", async () => {
    const corps = await CorpsSimulateur2027({ searchParams: Promise.resolve({ r: "zz" }) });
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="fr" messages={{}}>
        {corps}
      </NextIntlClientProvider>,
    ).replace(/<style[\s\S]*?<\/style>/g, "");
    // « zz » n'est pas décodable : repli sur l'aperçu ; la classe d'ouverture n'apparaît que pour des réponses valides
    expect(html).not.toContain("sm-outil--ouvert");
  });

  it("le texte rendu ne porte aucune valeur interdite ni exemple chiffré", async () => {
    const t = texteDe(await rendu()).replace(/\s+/g, " ");
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(/exemple fictif|mise en place\s*:\s*\d|30 j\b|3 mois|6 mois/i);
    // la vignette décorative du rapport ne porte que des « x » : jamais un résultat chiffré
    expect(JSON.stringify(contenu.VIGNETTE.lignes)).not.toMatch(/\d/);
  });

  it("la phrase « limites » borne la promesse : estimation pour orienter, la Journée IA mesure ensuite", async () => {
    const t = texteDe(await rendu()).replace(/[\s\u00a0\u202f]+/g, " ");
    expect(t).toContain(
      "Une estimation pour vous orienter ; la Journée IA mesure ensuite vos vrais chiffres.",
    );
    expect(t).toContain(
      "Ils ne constituent ni un engagement de résultat, ni un devis, ni un audit.",
    );
  });

  it("le premier échange est celui de offre.ts (aucune durée)", async () => {
    const t = texteDe(await rendu())
      .replace(/\s+/g, " ")
      .toLowerCase();
    expect(t).toContain(PREMIER_CONTACT.toLowerCase());
  });

  it("un seul bouton d'appel, vers /fr/appel nu ; l'emplacement part dans l'événement (H10)", async () => {
    const html = await rendu();
    const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]);
    expect(appels).toEqual(["/fr/appel"]);
    expect(html).toContain('plausible-event-name=Appel+clic plausible-event-depuis=simulateur"');
  });

  it("chaque lien interne est une page sur disque ou une redirection de next.config.ts", async () => {
    const hrefs = [...(await rendu()).matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes.length).toBeGreaterThan(8);
    for (const h of internes) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(lienResolu(sansLocale), h).toBe(true);
    }
  });

  it("la FAQ visible est exactement le FAQPage (7 questions, même texte)", async () => {
    const html = await rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toHaveLength(7);
    const faq = jsonLdSimulateur2027()[2] as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    const sansEspaces = (x: string) => x.replace(/\s+/g, "");
    expect(faq.mainEntity.map((q) => sansEspaces(q.name))).toEqual(visibles.map(sansEspaces));
    const reponses = [
      ...html.matchAll(/<div class="rep" data-faq-a="[^"]*"><p>([\s\S]*?)<\/p>/g),
    ].map((m) => texteDe(m[1]!));
    expect(reponses.map(sansEspaces)).toEqual(
      faq.mainEntity.map((q) => sansEspaces(q.acceptedAnswer.text)),
    );
  });

  it("JSON-LD : WebPage, WebApplication gratuite, FAQPage, fil d'Ariane ; aucun chiffre de résultat", async () => {
    const html = await rendu();
    const types = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1]!)
      .join(" ");
    for (const t of ["WebPage", "WebApplication", "FAQPage", "BreadcrumbList"]) {
      expect(types, t).toContain(`"@type":"${t}"`);
    }
    expect(types).toContain('"isAccessibleForFree":true');
    expect(types).toContain('"price":"0"');
    expect(types).not.toMatch(/aggregateRating|"review"|primaryImageOfPage/);
  });
});

describe("métadonnées et interrupteur", () => {
  it('page.tsx : deux blocs pageNouvelle("simulateur"…), import dynamique de _v2027, aucun import statique', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("simulateur"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("/fr/simulateur (variante tunnel noindex) : clé propre « simulateur-tunnel », jamais « simulateur », noindex gardé", () => {
    const src = readFileSync(resolve(DOSSIER, "../../simulateur/page.tsx"), "utf8");
    expect(src).toContain('pageNouvelle("simulateur-tunnel"');
    expect(src).not.toContain('pageNouvelle("simulateur"');
    expect(src).toContain("index: false");
  });
});
