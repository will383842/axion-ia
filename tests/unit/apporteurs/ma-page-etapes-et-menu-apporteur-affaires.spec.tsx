// « Ma page web » guidée en 4 étapes visibles avec son état (espace et console), et la landing `/apporteur-affaires`
// qui montre désormais le menu complet du site (l'en-tête du layout n'est plus masqué ; aucune autre landing ne
// change). Données fictives.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import {
  EtapesMaPage,
  etapeCourante,
  etatAffiche,
} from "@/app/apporteur/dossier/[id]/[jeton]/ma-page/EtapesMaPage";
import { etatConsoleVersAffiche } from "@/components/admin/apporteurs/espace/VueMaPageConsole";
import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("Ma page web : 4 étapes visibles et l'état", () => {
  it("1 photo, 2 prénom et quelques lignes, 3 aperçu, 4 envoyer", () => {
    const t = texte(renderToStaticMarkup(<EtapesMaPage etat="a-faire" />));
    expect(t).toMatch(/1 Votre photo.*2 Votre prénom et quelques lignes.*3 L'aperçu.*4 Envoyer/);
    expect(t).toContain("À faire");
  });

  it.each([
    ["preparation", "En préparation", 3],
    ["apercu_pret", "Aperçu prêt", 3],
  ] as const)("état %s : « %s », étape %i en cours", (etat, libelle, n) => {
    const e = etatAffiche(etat, false);
    const html = renderToStaticMarkup(<EtapesMaPage etat={e} />);
    expect(texte(html)).toContain(libelle);
    expect(etapeCourante(e)).toBe(n);
    expect(html).toMatch(new RegExp(`aria-current="step"[^>]*data-etape="${n}"`));
  });

  it("en relecture (page envoyée) : « En relecture », les 4 étapes cochées, aucune en cours", () => {
    const e = etatAffiche("en_relecture", false);
    const html = renderToStaticMarkup(<EtapesMaPage etat={e} />);
    expect(texte(html)).toContain("En relecture");
    expect(html.match(/data-etape-etat="fait"/g)?.length).toBe(4);
    expect(html).not.toContain('aria-current="step"');
  });

  it("en ligne : toutes les étapes faites, pastille « En ligne »", () => {
    const html = renderToStaticMarkup(<EtapesMaPage etat={etatAffiche("brouillon", true)} />);
    expect(texte(html)).toContain("En ligne");
    expect(html.match(/data-etape-etat="fait"/g)?.length).toBe(4);
    expect(html).not.toContain('aria-current="step"');
  });

  it("console : l'état de la fiche est ramené aux mêmes états", () => {
    expect(etatConsoleVersAffiche("en_ligne")).toBe("en-ligne");
    expect(etatConsoleVersAffiche("en_relecture")).toBe("relecture");
    expect(etatConsoleVersAffiche("apercu_personne")).toBe("apercu");
    expect(etatConsoleVersAffiche("brouillon")).toBe("a-faire");
  });
});

describe("/apporteur-affaires : le menu complet du site", () => {
  it("avec le menu : l'en-tête du site n'est plus masqué, la barre « nom seul » disparaît", () => {
    const html = renderToStaticMarkup(
      <TunnelFacebookShell sousTitre="Apporteurs d'affaires" avecMenuDuSite>
        <p>CONTENU</p>
      </TunnelFacebookShell>,
    );
    expect(html).not.toContain('header[data-chrome="entete-public"]');
    expect(html).toContain('footer[data-chrome="pied-public"]');
    expect(html).not.toContain("tracking-[0.12em]");
  });

  it("les autres landings (sans le drapeau) gardent leur coquille sans menu", () => {
    const html = renderToStaticMarkup(
      <TunnelFacebookShell sousTitre="Apporteurs d'affaires">
        <p>CONTENU</p>
      </TunnelFacebookShell>,
    );
    expect(html).toContain('header[data-chrome="entete-public"]');
    // Charte § 0 : « Axion-IA » seul n'est jamais écrit au public.
    expect(html.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, "")).toMatch(/^\s*Axion-IA\.com/);
  });
});
