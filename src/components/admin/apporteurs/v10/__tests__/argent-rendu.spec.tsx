// DS-23 — rendu des composants serveur de l'écran « Argent » (console V10).
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CartesRelevesV10, DEFINITION_VIRE } from "../argent/CartesRelevesV10";
import { ComptesBancairesV10 } from "../argent/ComptesBancairesV10";
import { OngletsCommissions } from "../argent/OngletsCommissions";
import { TiroirVerse } from "../argent/TiroirVerse";

const comptes = {
  a_qualifier: 2,
  due: 4,
  en_attente_vigilance: 1,
  versee: 9,
  reprise: 2,
  annulee: 1,
  retenue: 3,
};
const onglets = (actif: Parameters<typeof OngletsCommissions>[0]["statutActif"]) =>
  renderToStaticMarkup(
    <OngletsCommissions
      base="/fr/x/apporteurs/commissions"
      comptes={comptes}
      statutActif={actif}
    />,
  );

describe("OngletsCommissions", () => {
  it("cinq onglets en liens ?statut=, l'actif porte aria-current", () => {
    const h = onglets("due");
    for (const s of ["a_qualifier", "due", "en_attente_vigilance", "versee", "autres"]) {
      expect(
        h.match(new RegExp(`href="/fr/x/apporteurs/commissions\\?statut=${s}"`, "g")),
        s,
      ).toHaveLength(1);
    }
    expect(h).toMatch(/<a[^>]*aria-current="page"[^>]*>[^]*?À verser \(Dues\)/);
    expect(h).toContain("Suspendues (Attente vigilance)");
  });

  it("« Autres » nomme Reprises, Annulées et Retenues, avec le compte de chacune", () => {
    const h = onglets("annulee");
    for (const [s, l] of [
      ["reprise", "Reprises"],
      ["annulee", "Annulées"],
      ["retenue", "Retenues"],
    ] as const) {
      expect(h, s).toContain(`?statut=${s}"`);
      expect(h, l).toContain(l);
    }
    expect(h).toContain('data-onglet="autres" data-compte="6"');
  });

  it("les sous-liens d'« Autres » n'apparaissent que sur cet onglet", () => {
    expect(onglets("due")).not.toContain("Reprises");
  });

  it("jamais « Origine des ventes », ni lien de challenge, ni couleur en dur, ni bleu", () => {
    const h = onglets("reprise");
    expect(h).not.toMatch(/Origine des ventes|challenge|prime/i);
    expect(h).not.toMatch(/#[0-9a-f]{3,8}\b|color-primary|blue|bleu/i);
  });
});

describe("TiroirVerse", () => {
  it("la confirmation est un <details> qui contient l'action existante", () => {
    const h = renderToStaticMarkup(
      <TiroirVerse montant="500,00 €">
        <form action="/x">
          <button type="submit">Virement fait</button>
        </form>
      </TiroirVerse>,
    );
    expect(h).toMatch(/<details/);
    expect(h).toContain("Marquer ce virement fait ?");
    expect(h).toContain("500,00 €");
    expect(h.indexOf("Marquer ce virement fait ?")).toBeLessThan(h.indexOf("<form"));
    expect(h).not.toMatch(/ open/);
  });
});

describe("CartesRelevesV10", () => {
  it("« Viré TTC » porte sa définition, une seule fois", () => {
    const h = renderToStaticMarkup(
      <CartesRelevesV10
        cartes={
          { ...cartes, source: "releves" } as Parameters<typeof CartesRelevesV10>[0]["cartes"]
        }
      />,
    );
    expect(h.split(DEFINITION_VIRE)).toHaveLength(2);
  });
  const cartes = {
    periode: "2026-11",
    apporteursSignes: 11,
    avecMouvement: 9,
    facturesHtCents: 950_000,
    viresTtcCents: 1_140_000,
    enAttenteHtCents: null,
    cumulAnneeHtCents: 9_000_000,
    source: "releves" as const,
  };
  it("rend les cinq repères, état en mot, « — » quand la valeur manque", () => {
    const h = renderToStaticMarkup(<CartesRelevesV10 cartes={cartes} />);
    for (const l of [
      "Apporteurs signés",
      "Facturé HT",
      "Viré TTC",
      "En attente HT",
      "Cumul de l'année HT",
    ]) {
      expect(h).toContain(l.replace("'", "&#x27;"));
    }
    expect(h).toContain("novembre 2026");
    expect(h).toContain("—");
    expect(h).not.toMatch(/#[0-9a-f]{3,8}\b|color-primary/i);
  });
  it("période non préparée : le dit en mots", () => {
    const h = renderToStaticMarkup(<CartesRelevesV10 cartes={{ ...cartes, source: "direct" }} />);
    expect(h).toContain("non préparé");
  });
});

describe("ComptesBancairesV10", () => {
  const lignes = [
    {
      id: "d1",
      apporteurId: "a1",
      statut: "a_confirmer",
      fin4: "1234",
      ancienFin4: null,
      origine: "apporteur",
      demandeeAt: new Date("2026-12-03T10:00:00Z"),
      confirmeeAt: null,
      decidable: true,
      motifRefus: null,
    },
  ];
  const rendre = (l = lignes, etat = { secretAbsent: false, interrupteurAllume: true }) =>
    renderToStaticMarkup(<ComptesBancairesV10 adminPrefix="x" lignes={l} etat={etat} />);

  it("table des demandes, lien vers chaque demande, jamais d'IBAN entier", () => {
    const h = rendre();
    expect(h).toContain('href="/fr/x/apporteurs/changements-de-compte/d1"');
    expect(h).toContain("se terminant par 1234");
    expect(h).toContain("À confirmer par l&#x27;apporteur");
    expect(h).toContain("À décider");
    expect(h).toContain("seules les empreintes sont comparées");
    expect(h).toContain('href="/fr/x/apporteurs/reprise-empreintes-iban"');
    expect(h).not.toMatch(/FR\d{2}\s?\d/);
  });
  it("état vide, secret absent et service éteint dits en mots", () => {
    expect(rendre([])).toContain("Aucune demande");
    expect(rendre([], { secretAbsent: true, interrupteurAllume: false })).toContain(
      "secret d&#x27;empreinte",
    );
    expect(rendre([], { secretAbsent: true, interrupteurAllume: false })).toContain(
      "Le service est éteint",
    );
  });
});

describe("hygiène du dossier v10/argent", () => {
  const dir = path.join(__dirname, "..", "argent");
  const fichiers = readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
  it('aucun "use client", aucune couleur en dur, aucun texte interdit', () => {
    expect(fichiers.length).toBeGreaterThan(0);
    for (const f of fichiers) {
      const src = readFileSync(path.join(dir, f), "utf8");
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, f).not.toMatch(/color-primary/);
      expect(src, f).not.toMatch(
        /depuis 2023|Grenoble|Aucun gain garanti|il vous reste|plus que|jours restants/i,
      );
      expect(src, f).not.toMatch(/Axion-IA(?!\.com)/);
      expect(src, f).not.toMatch(/Origine des ventes/);
    }
  });
});
