/**
 * Pages annexes de la landing apporteurs v2027 (`/apporteur-affaires`, `/apporteur-affaires-independant-…`) : clé
 * éteinte = ancienne page, même corps que la landing sans fil d'Ariane visible, données structurées sur la seule page
 * indexable (`tests/unit/refonte/rejoindre-apporteurs-riche.spec.tsx`), mesure conservée (`landing`, `?depuis=`), aucune valeur interdite, interrupteur en import dynamique dans les deux routes.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { atteints, estClient } from "../../../../../../tests/unit/refonte/outils/imports";
import { REFONTE } from "@/lib/refonte/pages";
import { lireDepuis } from "@/server/calendly/choix-rendez-vous";

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
const Mesure = ({ landing }: { landing: string }) => <i data-vue={landing} />;

import { ANNEXES, CLE_ANNEXES, type Annexe } from "../annexes-2027";
import { DESCRIPTION_META, FAQ, FAQ_FACEBOOK, TITRE_META } from "../contenu-2027";
import { jsonLdAnnexeFacebook2027, jsonLdLandingApporteurs2027 } from "../jsonld-2027";
import { FAQ_REJOINDRE } from "@/components/recrutement/rejoindre/contenu";
import { metaAnnexeApporteurs2027 } from "../meta-2027";
import { PageAnnexeApporteurs2027 } from "../PageAnnexe";
import robots from "@/app/robots";
import { isNoindexStubRoute } from "@/lib/seo-noindex-routes";
import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";
import { TUNNEL_FACEBOOK_META } from "@/content/recrutement/tunnel-facebook";

const APP = resolve(__dirname, "../../..");
const ROUTES: Record<Annexe, string> = {
  facebook: "apporteur-affaires/page.tsx",
  independant: "apporteur-affaires-independant-formation-ia-entreprise/page.tsx",
};
const NOMS = Object.keys(ANNEXES) as Annexe[];
// Comme les routes : la coquille du tunnel est passée par la page Facebook seulement.
const rendu = (annexe: Annexe) =>
  renderToStaticMarkup(
    PageAnnexeApporteurs2027({
      locale: "fr",
      annexe,
      Mesure,
      ...(ANNEXES[annexe].tunnel ? { Coquille: TunnelFacebookShell } : {}),
    }),
  );
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

describe("interrupteur", () => {
  it("la clé lue est allumée (lot 5) : les annexes 2027 sont servies", () => {
    expect(CLE_ANNEXES).toBe("landing-annonce");
    expect(REFONTE.pages[CLE_ANNEXES]).toBe("nouvelle");
  });

  it.each(NOMS)("%s : la route lit la clé, en import dynamique, et garde l'ancien rendu", (a) => {
    const src = sansCommentaires(readFileSync(resolve(APP, ROUTES[a]), "utf8"));
    expect(src.match(new RegExp(`pageNouvelle\\("${CLE_ANNEXES}", locale\\)`, "g"))).toHaveLength(
      2,
    );
    expect(src).toContain(`avecApercu("${CLE_ANNEXES}"`);
    expect(src).not.toContain('"landing-apporteurs"');
    expect(src).toContain('await import("../devenir-commercial-ia/_v2027/PageAnnexe")');
    expect(src).toContain('await import("../devenir-commercial-ia/_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    const appel = src.match(/PageAnnexeApporteurs2027\(\{([\s\S]*?)\}\)/)![1]!.replace(/\s+/g, " ");
    expect(appel).toContain(`annexe: "${a}", Mesure: LandingViewTracker`);
    expect(appel.includes("Coquille: TunnelFacebookShell")).toBe(a === "facebook");
    expect(src).toMatch(a === "facebook" ? /FacebookLandingPage\(\{ params \}\)/ : /<ShellLanding/);
    expect(src).toContain("export const revalidate = 3600");
  });

  it("les adresses des réglages sont celles des dossiers de route", () => {
    for (const a of NOMS) expect(ROUTES[a]).toBe(`${ANNEXES[a].chemin.slice(1)}/page.tsx`);
  });

  it("aucun « use client » dans les fichiers ajoutés", () => {
    for (const f of ["annexes-2027.ts", "PageAnnexe.tsx"]) {
      expect(readFileSync(resolve(__dirname, "..", f), "utf8")).not.toMatch(/["']use client["']/);
    }
  });
});

describe.each(NOMS)("rendu de l'annexe %s", (a) => {
  const html = rendu(a);

  it("un seul H1 de la maquette, marqueur data-refonte, feuille de la landing, aucun repère « main »", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])).toContain(
      // La page des apporteurs a son propre h1 (`deux-entrees-2027.spec.tsx`).
      a === "facebook" ? "Apporteur d’affaires : présentez un dirigeant" : "Présentez. Soyez payé.",
    );
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/landing-apporteurs.css");
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelectorAll("h1")).toHaveLength(1); // le rendu est bien analysé
    expect(doc.querySelectorAll('main, [role="main"]')).toHaveLength(0);
  });

  it("pas de fil d'Ariane visible ; données structurées sur la page indexable seulement, jamais de JobPosting", () => {
    expect(html).not.toContain("Fil d&#x27;Ariane");
    expect(html).not.toContain("JobPosting");
    if (a === "facebook") {
      for (const t of ["WebPage", "BreadcrumbList", "FAQPage"])
        expect(html.split(`"@type":"${t}"`)).toHaveLength(2);
    } else {
      expect(html).not.toContain("application/ld+json");
      expect(html).not.toMatch(/BreadcrumbList|FAQPage/);
    }
  });

  it("trois boutons de réservation, avec les valeurs de mesure de l'ancienne page", () => {
    const depuis = [...html.matchAll(/href="\/fr\/appel\/apporteur\?depuis=([^"]+)"/g)].map(
      (m) => m[1]!,
    );
    expect([...depuis].sort()).toEqual(Object.values(ANNEXES[a].depuis).sort());
    for (const d of depuis) expect(lireDepuis(d)).toBe(d);
    expect(html).not.toMatch(/href="[^"]*candidature/);
  });

  it("la vue est mesurée sous l'identifiant de l'ancienne page", () => {
    expect(html.match(/data-vue="/g)).toHaveLength(1);
    expect(html).toContain(`data-vue="${ANNEXES[a].landing}"`);
  });

  it("le texte rendu ne porte aucune valeur interdite", () => {
    const t = texteDe(html);
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(/Qualiopi|certifi|Aucun gain|AXION IA SAS|récente/i);
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });
});

describe("poids des lots JavaScript publics (Gate B, somme des page chunks publics)", () => {
  // Un `import()` à la demande n'isole pas les modules client : tout ce que `PageAnnexe` atteint entre dans les deux
  // routes. `next/script` (par `JsonLd`, `Faq`, `FilAriane`) et le lien next-intl (par la coquille du tunnel) n'étaient
  // pas atteints par l'ancienne page « indépendant » : les importer faisait redécouper les lots partagés par webpack
  // (314,42 kB mesurés contre 298,46 kB sur `main`, plafond 304 kB).
  const importsDe = (f: string) =>
    [
      ...sansCommentaires(readFileSync(resolve(__dirname, "..", f), "utf8")).matchAll(
        /from\s*["']([^"']+)["']/g,
      ),
    ].map((m) => m[1]!);

  it.each(["PageAnnexe.tsx", "CorpsCommun.tsx"])(
    "%s n'importe ni composant de données structurées ni coquille",
    (f) => {
      const imports = importsDe(f);
      expect(imports.length).toBeGreaterThan(3);
      for (const i of imports) {
        // Fonctions de données pures, sans module client (test suivant) : permises dans `PageAnnexe` seulement.
        if (f === "PageAnnexe.tsx" && i === "./jsonld-2027") continue;
        expect(i).not.toMatch(
          /JsonLd|jsonld|socle\/Faq$|FilAriane|next\/script|TunnelFacebookShell/,
        );
        expect(i).not.toMatch(/^\.\/Corps$/);
      }
    },
  );

  it("jsonld-2027.ts n'atteint ni module client ni next/script", () => {
    const racine = resolve(APP, "../../..");
    const fichiers = [...atteints(racine, [resolve(__dirname, "../jsonld-2027.ts")])];
    expect(fichiers.length).toBeGreaterThan(3);
    for (const f of fichiers) {
      expect(estClient(f), f).toBe(false);
      expect(sansCommentaires(readFileSync(f, "utf8")), f).not.toMatch(/["']next\/script["']/);
    }
  });

  it("la liste de FAQ du socle n'atteint aucun module", () => {
    const src = readFileSync(
      resolve(APP, "../../components/pages-2027/socle/FaqListe.tsx"),
      "utf8",
    );
    expect(sansCommentaires(src)).not.toMatch(/\bimport\b/);
  });

  it("une annexe à coquille sans coquille (ou l'inverse) est refusée", () => {
    expect(() => PageAnnexeApporteurs2027({ locale: "fr", annexe: "facebook", Mesure })).toThrow(
      /manquante/,
    );
    expect(() =>
      PageAnnexeApporteurs2027({
        locale: "fr",
        annexe: "independant",
        Mesure,
        Coquille: TunnelFacebookShell,
      }),
    ).toThrow(/en trop/);
  });
});

describe("questions des deux pages indexables", () => {
  const cle = (q: string) =>
    q
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();

  it("aucune question ni réponse commune entre la page des apporteurs et la page principale", () => {
    const principale = [
      ...FAQ.flatMap((f) => [f.q, f.r]),
      ...FAQ_REJOINDRE.flatMap((f) => [f.question, f.reponse]),
    ].map(cle);
    const facebook = FAQ_FACEBOOK.flatMap((f) => [f.q, f.r]).map(cle);
    expect(FAQ_FACEBOOK.length).toBeGreaterThanOrEqual(6);
    expect(FAQ_FACEBOOK.length).toBeLessThanOrEqual(8);
    expect(new Set(facebook).size).toBe(facebook.length);
    expect(facebook.filter((t) => principale.includes(t))).toEqual([]);
  });

  it("chaque page affiche ses propres questions, et le balisage dit la même chose", () => {
    const facebook = texteDe(rendu("facebook"));
    const independant = texteDe(rendu("independant"));
    const balise = JSON.stringify(jsonLdAnnexeFacebook2027());
    for (const f of FAQ_FACEBOOK) {
      expect(facebook).toContain(f.q);
      expect(balise).toContain(f.q);
      expect(independant).not.toContain(f.q);
    }
    for (const f of FAQ) {
      expect(facebook).not.toContain(f.q);
      expect(balise).not.toContain(f.q);
      expect(independant).toContain(f.q);
    }
  });

  it("aucune page ne parle de commission réduite, reprise ou annulée (dirigeant, 27/12/2026)", () => {
    const textes = [
      ...NOMS.map((a) => texteDe(rendu(a))),
      JSON.stringify(jsonLdLandingApporteurs2027()),
      JSON.stringify(jsonLdAnnexeFacebook2027()),
      JSON.stringify(FAQ_REJOINDRE),
    ];
    for (const t of textes)
      expect(t).not.toMatch(/prorata|réduite|en cas d’avoir|en cas de remise/i);
  });
});

describe("coquille", () => {
  it("la page Facebook garde la coquille de tunnel avec le menu du site ; la page indépendant n'en a pas", () => {
    expect(rendu("facebook")).toMatch(/class="tunnel-facebook" data-avec-menu=""/);
    expect(rendu("independant")).not.toContain("tunnel-facebook");
  });

  it("les valeurs de mesure sont celles de l'ancien code", () => {
    expect(ANNEXES.facebook.landing).toBe("apporteur-court");
    expect(ANNEXES.independant.landing).toBe("apporteur-independant");
    const pub = readFileSync(
      resolve(APP, "../../components/recrutement/landings/SectionsPub.tsx"),
      "utf8",
    );
    for (const d of [ANNEXES.facebook.depuis.haut, ANNEXES.facebook.depuis.bas]) {
      expect(pub).toContain(`/fr/appel/apporteur?depuis=${d}`);
    }
  });
});

describe("métadonnées", () => {
  it.each(NOMS)("%s : description courte, sans mot interdit", async (a) => {
    const m = await metaAnnexeApporteurs2027(a);
    expect(String(m.description).length).toBeLessThanOrEqual(160);
    expect(trouverInterdits(String(m.description))).toEqual([]);
  });

  it("la page des apporteurs, indexable, n'a ni le titre ni la description de la page principale", async () => {
    const m = await metaAnnexeApporteurs2027("facebook");
    expect(m.title).toEqual({ absolute: TUNNEL_FACEBOOK_META.title });
    expect(m.description).toBe(TUNNEL_FACEBOOK_META.description);
    expect(TUNNEL_FACEBOOK_META.title).not.toBe(TITRE_META);
    expect(TUNNEL_FACEBOOK_META.description).not.toBe(DESCRIPTION_META);
    expect((await metaAnnexeApporteurs2027("independant")).title).toEqual({
      absolute: "Apporteur d’affaires indépendant IA · Axion-IA.com",
    });
  });

  it("la page des apporteurs est indexable, la page indépendant reste en noindex", async () => {
    expect((await metaAnnexeApporteurs2027("facebook")).robots).toMatchObject({
      index: true,
      follow: true,
    });
    expect((await metaAnnexeApporteurs2027("independant")).robots).toEqual({
      index: false,
      follow: true,
    });
  });

  it.each(NOMS)(
    "%s : hors français, noindex et follow ; en français, rien ne change",
    async (a) => {
      expect((await metaAnnexeApporteurs2027(a, "en")).robots).toEqual({
        index: false,
        follow: true,
      });
      expect(await metaAnnexeApporteurs2027(a, "fr")).toEqual(await metaAnnexeApporteurs2027(a));
    },
  );

  it.each(NOMS)("%s : canonique vers elle-même", async (a) => {
    const { alternates } = await metaAnnexeApporteurs2027(a);
    expect(alternates?.canonical).toBe(`/fr${ANNEXES[a].chemin}`);
    expect(JSON.stringify(alternates)).not.toContain("devenir-commercial-ia");
  });

  it("ni robots.txt ni en-tête X-Robots-Tag ne ferment la page des apporteurs", () => {
    const chemin = `/fr${ANNEXES.facebook.chemin}`;
    expect(isNoindexStubRoute(chemin)).toBe(false);
    const regles = [robots().rules].flat().find((r) => r.userAgent === "*")!;
    const motifs = [regles.disallow ?? []].flat();
    const ferme = (c: string) =>
      motifs.some((m) =>
        new RegExp(
          `^${m
            .split("*")
            .map((x) => x.replace(/[.?+^$()[\]{}|\\]/g, "\\$&"))
            .join(".*")}`,
        ).test(c),
      );
    expect(ferme("/fr/appel/reporter")).toBe(true); // témoin : la lecture des motifs marche
    expect(ferme(chemin)).toBe(false);
  });
});
