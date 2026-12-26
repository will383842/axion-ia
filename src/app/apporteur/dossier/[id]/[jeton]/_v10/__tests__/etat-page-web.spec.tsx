import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EtatPageWeb } from "../accueil/EtatPageWeb";
import {
  ETAPES_PAGE_WEB,
  TEXTES_ETAT_PAGE_WEB,
  etapeDePage,
  libelleEtapePage,
} from "../accueil/etat-page-web";
import { INTERDITS_V10_TEXTES } from "./interdits";

describe("état de ma page web : libellé par état", () => {
  it.each([
    ["aucune", "En préparation"],
    ["photo_a_refaire", "En préparation"],
    ["retiree", null],
    ["refusee", null],
    ["brouillon", "En préparation"],
    ["apercu_pret", "À valider"],
    ["en_relecture", "À valider"],
    ["en_ligne", "En ligne"],
  ] as const)("%s → %s", (etat, libelle) => {
    expect(libelleEtapePage(etat)).toBe(libelle);
  });

  it("trois étapes, dans l'ordre", () => {
    expect(ETAPES_PAGE_WEB).toEqual(["preparation", "a_valider", "en_ligne"]);
    expect(etapeDePage("en_ligne")).toBe("en_ligne");
  });

  it.each(INTERDITS_V10_TEXTES)("aucun texte ne contient %s", (_nom, motif) => {
    const tout = JSON.stringify([TEXTES_ETAT_PAGE_WEB, TEXTES_ETAT_PAGE_WEB.numeroEtape(1)]);
    expect(motif.test(tout)).toBe(false);
  });
});

describe("état de ma page web : rendu", () => {
  const rendre = (etat: Parameters<typeof EtatPageWeb>[0]["etat"], href: string | null) =>
    renderToStaticMarkup(<EtatPageWeb etat={etat} href={href} />);

  it("montre les trois étapes et marque l'étape courante", () => {
    const h = rendre("en_relecture", "/x/ma-page");
    for (const l of Object.values(TEXTES_ETAT_PAGE_WEB.etapes)) expect(h).toContain(l);
    expect(h.match(/aria-current="step"/g)).toHaveLength(1);
    expect(h).toContain('data-etat-page-web="a_valider"');
  });

  it("la phrase sous les étapes garde sa marge et sa taille", () => {
    expect(rendre("en_relecture", "/x/ma-page")).toContain(
      'class="mt-4 text-[18px] leading-relaxed"',
    );
  });

  it("en relecture : un lien « Voir ma demande » vers « Ma page web »", () => {
    const h = rendre("en_relecture", "/x/ma-page");
    expect(h).toContain('href="/x/ma-page"');
    expect(h).toContain("Voir ma demande");
  });

  it.each(["refusee", "retiree"] as const)("%s : aucune étape, la phrase et le lien", (etat) => {
    const h = rendre(etat, "/x/ma-page");
    expect(h).not.toContain("<ol");
    expect(h).not.toContain("En préparation");
    expect(h).toContain(TEXTES_ETAT_PAGE_WEB.phrases[etat].split(".")[0]!.replace(/'/g, "&#x27;"));
    expect(h).toContain(TEXTES_ETAT_PAGE_WEB.liens[etat]);
  });

  it("en préparation : lien « préparer », pas « voir »", () => {
    const h = rendre("aucune", "/x/ma-page");
    expect(h).toContain(TEXTES_ETAT_PAGE_WEB.liens.aucune);
    expect(h).not.toContain(TEXTES_ETAT_PAGE_WEB.liens.en_ligne);
  });

  it.each(["aucune", "photo_a_refaire", "retiree", "en_relecture", "en_ligne"] as const)(
    "%s : le HTML rendu ne contient aucun terme interdit",
    (etat) => {
      const h = rendre(etat, "/x/ma-page");
      for (const [, motif] of INTERDITS_V10_TEXTES) expect(motif.test(h)).toBe(false);
    },
  );

  it("la vue d'accueil branche bien <EtatPageWeb", () => {
    const src = readFileSync(join(__dirname, "..", "VueAccueilV10.tsx"), "utf8");
    expect(src).toContain("<EtatPageWeb");
  });

  it("en ligne : lien vers la page", () => {
    const h = rendre("en_ligne", "/x/ma-page");
    expect(h).toContain('href="/x/ma-page"');
    expect(h).toContain(TEXTES_ETAT_PAGE_WEB.liens.en_ligne);
  });

  it("aucune fiche : « En préparation », corps 18 px, pas de texte sous 18 px", () => {
    const h = rendre("aucune", "/x/ma-page");
    expect(h).toContain('data-etat-page-web="preparation"');
    expect(h).toContain("text-[18px]");
    expect(h).not.toMatch(/text-\[(1[0-7]|[0-9])px\]/);
  });

  it("vue administrateur : aucun lien", () => {
    expect(rendre("en_ligne", null)).not.toContain("<a ");
  });
});
