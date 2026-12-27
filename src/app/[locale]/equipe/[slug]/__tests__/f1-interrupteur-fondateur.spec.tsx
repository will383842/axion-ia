// @vitest-environment node
/**
 * F1 (lot L3) — interrupteur `equipe.page_fondateur_v2` sur la route `/fr/equipe/williams`.
 *
 *  - ÉTEINT (défaut) : le rendu est OCTET POUR OCTET celui d'avant le lot (même arbre que
 *    l'ancienne branche williams, reconstruite ici), et les métadonnées ne bougent pas ;
 *  - ALLUMÉ : gabarit collaborateur (données de Williams), un seul `@graph` (Person, ProfilePage, Organization,
 *    BreadcrumbList, FAQPage), titre et description v8.
 */
import { PhotosFondateurDeLaFiche } from "@/components/equipe/PhotosFondateurIndexables";
import type { ReactNode } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Base stub (contrat ADR 0026) : aucun composant de la fiche n'interroge une vraie base.
const etat = vi.hoisted(() => {
  process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
  return { actif: false };
});

vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: vi.fn(async () => etat.actif),
}));

vi.mock("@/lib/equipe/fondateur/contenu-provisoire", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/fondateur/contenu-provisoire")>()),
  lireContenuFondateur: vi.fn(async () => ({ contenu: {}, majLe: null })),
}));

vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({
  InfographiesDeLaPage: ({ chemin }: { chemin: string }) => <div data-stub-infographies={chemin} />,
}));

vi.mock("next-intl/server", async (orig) => ({
  ...(await orig<typeof import("next-intl/server")>()),
  setRequestLocale: () => undefined,
  getLocale: async () => "fr",
  getTranslations: async () => (cle: string) => `t:${cle}`,
}));

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) => (
    <a href={href} {...(props as object)}>
      {children}
    </a>
  ),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: ReactNode }) => (
    <a href={href} {...(props as object)}>
      {children}
    </a>
  ),
  usePathname: () => "/equipe/williams",
}));

// Refonte 2027 : la clé « equipe-williams » reste éteinte ; la route ne charge pas l'aperçu admin (auth) ici.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import Page, { generateMetadata } from "../page";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import { TransparenceIaAuteur } from "@/components/equipe/TransparenceIaAuteur";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { estIndexable, ficheDepuisWilliams, fichePublique } from "@/lib/equipe";
import { WILLIAMS_TITRE_SEO } from "@/content/equipe/williams";

const params = Promise.resolve({ locale: "fr", slug: "williams" });

/** Rendu complet (les composants asynchrones de la fiche actuelle sont attendus). */
async function enHtml(arbre: ReactNode): Promise<string> {
  const { prelude } = await prerenderToNodeStream(arbre);
  let html = "";
  for await (const morceau of prelude) html += String(morceau);
  return html;
}

async function rendreRoute(): Promise<string> {
  return enHtml(await Page({ params }));
}

/** L'ancienne branche williams, recopiée telle qu'elle était avant le lot L3. */
function rendreAvantLeLot(): Promise<string> {
  // Les deux drapeaux Qualiopi sont éteints dans ce test (aucune variable posée) : la
  // page calcule donc `false`. On le fixe ici pour ne pas importer le domaine qualiopi.
  const { fiche, contenu } = ficheDepuisWilliams({ financementPublic: false });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  return enHtml(
    <>
      <JsonLdGraph
        schemas={buildGrapheCollaborateur(publique, contenu, { indexable: estIndexable(fiche) })}
      />
      <Container className="border-border border-b py-3">
        <Breadcrumbs
          emitJsonLd={false}
          items={[
            { href: "/equipe", label: "Équipe" },
            { href: `/equipe/williams`, label: publique.nom },
          ]}
        />
      </Container>
      <ProfilCollaborateur fiche={publique} contenu={contenu} indexable={estIndexable(fiche)} />
      <TransparenceIaAuteur />
      <InfographiesDeLaPage chemin="/fr/equipe/williams" locale="fr" />
      <PhotosFondateurDeLaFiche />
    </>,
  );
}

function graphe(html: string): Array<Record<string, unknown>> {
  const m = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g) ?? [];
  return m.flatMap((s) => {
    const json = JSON.parse(s.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "")) as {
      "@graph"?: Array<Record<string, unknown>>;
    };
    return json["@graph"] ?? [json as Record<string, unknown>];
  });
}

beforeEach(() => {
  etat.actif = false;
});

describe("interrupteur ÉTEINT : comportement actuel inchangé", () => {
  it("le rendu est identique à l'arbre d'avant le lot", async () => {
    const html = await rendreRoute();
    expect(html).toBe(await rendreAvantLeLot());
    expect(html).not.toContain('data-gabarit="collaborateur"');
  });

  it("les métadonnées gardent le titre actuel", async () => {
    const meta = await generateMetadata({ params });
    expect(meta.title).toEqual({ absolute: WILLIAMS_TITRE_SEO });
  });
});

describe("interrupteur ALLUMÉ : page fondateur sur le gabarit collaborateur", () => {
  it("gabarit collaborateur, un seul @graph aux cinq nœuds, transparence et infographies gardées", async () => {
    etat.actif = true;
    const html = await rendreRoute();
    expect(html).toContain('data-gabarit="collaborateur"');
    expect(html).toContain("Williams Jullin, fondateur d’Axion-IA.com");
    expect(html.match(/application\/ld\+json/g)).toHaveLength(1);
    expect(graphe(html).map((n) => n["@type"])).toEqual([
      "Person",
      "ProfilePage",
      "Organization",
      "BreadcrumbList",
      "FAQPage",
    ]);
    expect(html).toContain('data-stub-infographies="/fr/equipe/williams"');
  });

  it("titre et description du fondateur, canonique inchangée, indexable", async () => {
    etat.actif = true;
    const meta = await generateMetadata({ params });
    expect(meta.title).toEqual({
      absolute: "Williams Jullin : parcours et contact · Axion-IA.com",
    });
    expect(String(meta.description)).toMatch(/^Williams Jullin, fondateur d’Axion-IA\.com/);
    expect(String(meta.alternates?.canonical)).toMatch(/\/fr\/equipe\/williams$/);
    expect(JSON.stringify(meta.robots ?? {})).not.toMatch(/noindex|"index":false/);
  });
});
