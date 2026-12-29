// « Mes outils » et l'écran d'un réseau, nouvel espace : rien n'est perdu par rapport à l'écran actuel.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// Le chargement à la demande ne se résout pas dans un rendu statique : on rend l'écran lui-même.
vi.mock("../../outils/OutilsCommunicationV10Differe", async () => ({
  OutilsCommunicationV10Differe: (await import("../../outils/OutilsCommunicationV10"))
    .OutilsCommunicationV10,
}));

import {
  bioInstagram,
  MODE_EMPLOI,
  textesPublication,
  titreLinkedin,
  VISUELS,
} from "@/features/apporteurs-reseau/outils-communication";
import { insecable } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { kitDe } from "@/features/apporteurs-reseau/supports/reseaux";

import { EcranReseauKitV10 } from "../EcranReseauKitV10";
import { VueOutilsV10 } from "../VueOutilsV10";

const texte = (html: string) =>
  html
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

const outils = (textePage: string | null = null) =>
  texte(
    renderToStaticMarkup(
      <VueOutilsV10
        nomComplet="Lea Marchand"
        lienCharte="/base/charte"
        textePage={textePage}
        lienPage="/base/ma-page"
      />,
    ),
  );

describe("mes outils, nouvel espace", () => {
  it("garde chaque pièce, chaque mode d'emploi et chaque geste", () => {
    const html = outils();
    for (const v of [...VISUELS.map((x) => x.libelle), "Story", "Bannière LinkedIn"])
      expect(html).toContain(`aria-label="Télécharger : ${v}"`);
    expect(html).toContain('aria-label="Télécharger : Couverture Facebook"');
    for (const phrase of Object.values(MODE_EMPLOI)) expect(html).toContain(phrase);
    for (const t of textesPublication("m")) expect(html).toContain(t.texte);
    expect(html).toContain(bioInstagram("m"));
    expect(html).toContain(titreLinkedin("m"));
    expect(html).toContain("Lea Marchand");
    expect(html).toContain("Copier ma signature");
    expect(html).toContain("Tout télécharger");
    expect(html).toContain('href="/base/charte"');
    expect(html).toContain('download="axion-ia-logo.svg"');
    expect(html).toContain("Télécharger (PNG)");
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    // Chaque repli porte son signe d'ouverture.
    const resumes = html.match(/<summary[\s\S]*?<\/summary>/g) ?? [];
    expect(resumes.length).toBeGreaterThanOrEqual(5);
    for (const r of resumes) expect(r).toContain("data-chevron");
  });

  it("page en ligne : le texte prêt à publier ; sinon rien", () => {
    expect(outils()).not.toContain("Ma page web");
    const html = outils("Texte de ma page");
    expect(html).toContain("Texte de ma page</textarea>");
    expect(html).toContain('href="/base/ma-page"');
  });

  it("visuels : l'icône n'est jamais écrasée ; chaque « Copier » dit ce qu'il copie", () => {
    const html = outils("Texte de ma page");
    const boutons = html.match(
      /<button[^>]*aria-label="Télécharger : (?:Conférences|Story)"[^>]*>/g,
    );
    expect(boutons).toHaveLength(2);
    for (const b of boutons ?? []) expect(b).toContain("svg]:shrink-0");
    const noms = [...html.matchAll(/aria-label="Copier : ([^"]+)"/g)].map((m) => m[1]);
    expect(noms).toHaveLength(textesPublication("m").length + 3);
    expect(new Set(noms).size).toBe(noms.length);
  });

  it("aucun texte sous 18 px", () => {
    for (const m of outils("x").matchAll(/text-\[(\d+)px\]/g))
      expect(Number(m[1])).toBeGreaterThanOrEqual(18);
  });
});

const kit = kitDe({
  dossierId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  prenom: "Lea",
  nomAffiche: "Lea Marchand",
  accord: "f",
  slug: "lea-m",
  jetonPhoto: null,
  palette: "collaboratrice",
  secteurs: [],
  lieu: null,
  lieuCourt: null,
  intitule: null,
  nom: "Lea",
  url: "https://axion-ia.com/fr/equipe/lea-m",
  urlCourte: "axion-ia.com/fr/equipe/lea-m",
} as Parameters<typeof kitDe>[0]);

describe("écran d'un réseau, nouvel espace", () => {
  it.each(kit.reseaux.map((r) => [r.cle, r] as const))(
    "%s : chaque étape en entier, un bouton « Copier » par texte",
    (_cle, reseau) => {
      const html = texte(
        renderToStaticMarkup(<EcranReseauKitV10 reseau={reseau} kit={kit} afficher={insecable} />),
      );
      for (const e of reseau.etapesAdaptees) {
        expect(html).toContain(insecable(e.titre));
        expect(html).toContain(insecable(e.texte));
      }
      expect(html.match(/<button/g)).toHaveLength(reseau.champs.length + 1);
      expect(html).toContain("data-lien-page");
      if (reseau.etapesAdaptees.length > 0) expect(html).toContain("data-chevron");
    },
  );
});
