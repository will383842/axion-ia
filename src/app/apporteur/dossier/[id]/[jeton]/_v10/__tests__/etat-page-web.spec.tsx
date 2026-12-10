// « Ma page web » : l'état de la page dans « Pour démarrer » et dans l'entrée, un test par état. Une seule lecture.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EtatPageWeb } from "@/server/equipe/chef/etat-page-web";

const h = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("@/server/equipe/chef/etat-page-web", () => ({ lireEtatPageWeb: h.lire }));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => false,
}));

import { LIBELLES_ETAT_PAGE_WEB } from "../textes-v10/page-web";
import { CartePageWeb } from "../ma-page-web/CartePageWeb";
import { BlocPourDemarrerV10 } from "../pour-demarrer/BlocPourDemarrerV10";
import { chargerPourDemarrerV10 } from "../pour-demarrer/chargerPourDemarrerV10";

const BASE = "/apporteur/dossier/id/jeton";
const CAS: ReadonlyArray<[EtatPageWeb, string]> = [
  ["a_remplir", "À remplir"],
  ["agents_preparent", "Notre équipe prépare votre page"],
  ["validation_axion", "En cours de validation par Axion-IA.com"],
  ["en_ligne", "En ligne"],
  ["retiree", "Retirée"],
];

beforeEach(() => h.lire.mockReset());

describe.each(CAS)("état %s", (etat, libelle) => {
  it("le libellé est le bon", () => expect(LIBELLES_ETAT_PAGE_WEB[etat]).toBe(libelle));

  it("Pour démarrer : libellé sous l'étape, coche seulement si en ligne, une seule lecture", async () => {
    h.lire.mockResolvedValue(etat);
    const { etatPage, etapes } = await chargerPourDemarrerV10("d1", BASE);
    expect(h.lire).toHaveBeenCalledTimes(1);
    expect(etapes.find((e) => e.cle === "page")?.fait).toBe(etat === "en_ligne");
    const html = renderToStaticMarkup(<BlocPourDemarrerV10 etapes={etapes} etatPage={etatPage} />);
    expect(html).toContain(`data-etat-page="${etat}"`);
    expect(html).toContain(libelle);
    expect(html).toMatch(
      new RegExp(`data-etape="page" data-fait="${etat === "en_ligne" ? "oui" : "non"}"`),
    );
  });

  it("l'entrée Ma page web : sous-titre et même libellé, texte ≥ 18 px", () => {
    const html = renderToStaticMarkup(<CartePageWeb base={BASE} etatPage={etat} />);
    expect(html).toContain("Ma page web");
    expect(html).toContain("pour booster votre visibilité");
    expect(html).toContain(libelle);
    expect(html).toContain(`href="${BASE}/ma-page"`);
    expect(html).not.toMatch(/text-\[(1[0-7]|[0-9])px\]/);
  });
});

describe("garde-fous", () => {
  it("aucun libellé interdit ni validation demandée à l'apporteur", () => {
    const tout = Object.values(LIBELLES_ETAT_PAGE_WEB).join(" ");
    expect(tout).not.toMatch(
      /[!]|Axion-IA(?!\.com)|depuis 2023|Grenoble|indépendant|il vous reste/i,
    );
    expect(tout).not.toMatch(/valider votre|validez/i);
  });

  it("sentinelle : interrupteur V10 éteint = ancien rendu de main, aucun lien depuis l'ancien code vers ces fichiers", () => {
    const D = "src/app/apporteur/dossier/[id]/[jeton]";
    for (const f of [
      `${D}/_communs/BlocPourDemarrer.tsx`,
      `${D}/_vues/VueAccueil.tsx`,
      "src/features/apporteurs-reseau/pour-demarrer/etat.ts",
    ]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/_v10|etat-page-web/);
    }
  });
});
