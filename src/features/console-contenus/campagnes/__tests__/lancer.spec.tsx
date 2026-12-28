// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../lancer-actions", () => ({ confirmerLancement: vi.fn() }));
vi.mock("../titres-actions", () => ({
  creerBrouillonTitres: vi.fn(),
  enregistrerTitres: vi.fn(),
}));

import { Lancer } from "../Lancer";
import { TitresCampagne, TitresNouvelle } from "../Titres";
import type { PlanLancement, RecapLancement } from "../lancer-pure";

afterEach(cleanup);

const RECAP: RecapLancement = {
  id: "cabc0000000000000000000001",
  nom: "Comptabilité",
  statut: "draft",
  restant: 6,
  coutEstimeUsd: 9,
  coutMaxUsd: 18,
  coutMaxParContenuUsd: 3,
  rythmeDemande: 10,
  rythmeReel: 5,
  plafond: 20,
  autres: 1,
  departImmediat: true,
  debutJour: "2026-12-20",
  finEstimeeJour: "2026-12-21",
  relectureObligatoire: true,
  titresEmpreinte: null,
  pauseDepuis: "",
  avertissement: null,
};

function rendre(plan: PlanLancement, peutLancer = true, erreur?: string) {
  return render(
    <Lancer adminPrefix="pfx-essai" plan={plan} peutLancer={peutLancer} erreur={erreur} />,
  );
}
const ok = (extra: Partial<RecapLancement> = {}): PlanLancement => ({
  ok: true,
  recap: { ...RECAP, ...extra },
});

describe("bloc « Lancer »", () => {
  it("titre, chiffres, rythme réduit, champs cachés et bouton", () => {
    const { container } = rendre(ok());
    const titre = screen.getByRole("heading", { name: "Lancer « Comptabilité »" });
    expect(titre.getAttribute("tabindex")).toBe("-1");
    const texte = container.textContent ?? "";
    expect(texte).toContain("6 articles à écrire.");
    expect(texte).toContain("9 $");
    expect(texte).toContain("18 $ (6 × 3 $)");
    expect(texte).toContain("Le coût d'écriture est payé même si vous refusez l'article ensuite.");
    expect(texte).toContain(
      "Rythme réel : 5 par jour (plafond commun 20 par jour, déjà 1 utilisé par les autres campagnes).",
    );
    expect(texte).toContain("Rythme demandé : 10 par jour. Il sera réduit à 5 par jour.");
    expect(texte).toContain("Début : tout de suite.");
    expect(texte).toContain("Rien n'est publié sans votre approbation.");
    const champs = new FormData(container.querySelector("form")!);
    expect(champs.get("id")).toBe(RECAP.id);
    expect(champs.get("statut")).toBe("draft");
    expect(champs.get("rythmeAffiche")).toBe("5");
    expect(champs.get("restantAffiche")).toBe("6");
    expect(champs.get("maxAffiche")).toBe("18");
    expect(
      ["coutAffiche", "relectureAffiche", "departAffiche", "debutAffiche", "pauseAffiche"].map(
        (c) => champs.get(c),
      ),
    ).toEqual(["3", "1", "1", "2026-12-20", ""]);
    expect(texte).toContain("Maximum possible, hors reprises d'articles en échec");
    expect(String(champs.get("jeton"))).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByRole("button", { name: "Confirmer et lancer" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Annuler" })).toBeTruthy();
  });

  it("reprise et campagne sans limite", () => {
    const { container } = rendre(
      ok({ statut: "paused", restant: null, coutEstimeUsd: null, coutMaxUsd: null }),
    );
    expect(screen.getByRole("heading", { name: "Reprendre « Comptabilité »" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirmer et reprendre" })).toBeTruthy();
    expect(container.textContent).toContain("Dépense au plus 15 $ par jour.");
    const champs = new FormData(container.querySelector("form")!);
    expect([champs.get("restantAffiche"), champs.get("maxAffiche")]).toEqual(["", ""]);
  });

  it("refus : alerte, aucun bouton de confirmation", () => {
    const { container } = rendre({ ok: false, message: "Budget du jour trop petit." });
    expect(screen.getByRole("alert").textContent).toContain(
      "Lancement impossible. Budget du jour trop petit.",
    );
    expect(container.querySelector("form")).toBeNull();
  });

  it("refus d'une reprise : textes de reprise", () => {
    const { container } = rendre({ ok: false, reprise: true, message: "Budget trop petit." });
    expect(screen.getByRole("heading", { name: "Reprendre la campagne" })).toBeTruthy();
    expect(container.textContent).toContain(
      "Reprise impossible. Budget trop petit. Elle reste en pause.",
    );
  });

  it("confirmation refusée et lancement impossible : un seul message", () => {
    rendre({ ok: false, message: "Budget trop petit." }, true, "Budget trop petit.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("M8 : plan non lançable et erreur différente du motif : les deux sont dits", () => {
    const { container } = rendre(
      { ok: false, message: "Budget trop petit." },
      true,
      "Les chiffres ont changé.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(container.textContent).toContain("Action non faite. Les chiffres ont changé.");
  });

  it("rôle qui ne lance pas : aucun formulaire ; erreur d'action annoncée", () => {
    const { container } = rendre(ok(), false, "Les chiffres ont changé.");
    expect(container.querySelector("form")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Les chiffres ont changé.");
  });
});

describe("campagne à titres", () => {
  const vue = {
    id: RECAP.id,
    titres: ["Un premier sujet assez long pour être un titre", "court"],
    problemes: [{ ligne: 2, titre: "court", message: "Trop court." }],
    modifiable: true,
    coutEstimeUsd: 3,
  };

  it("problème : liste, ligne désignée, zone modifiable, aucun bouton de confirmation", () => {
    const { container } = rendre({ ok: false, message: "Liste non valide.", titres: vue });
    expect(container.querySelectorAll("ol li")).toHaveLength(2);
    expect(container.textContent).toContain("Ligne 2 : Trop court.");
    expect(container.textContent).toContain("Coût estimé : 3 $ pour 2 articles.");
    expect(screen.getByLabelText("Sujets des articles, un titre par ligne")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enregistrer les titres" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmer et lancer" })).toBeNull();
  });

  it("lancement refusé : une erreur d'enregistrement des titres reste écrite", () => {
    const { container } = rendre(
      { ok: false, message: "Liste non valide.", titres: vue },
      true,
      "Liste trop longue.",
    );
    expect(container.textContent).toContain("Action non faite. Liste trop longue.");
  });

  it("liste valide : empreinte envoyée avec la confirmation", () => {
    const plan = ok({ titresEmpreinte: "0123456789abcdef" });
    const { container } = rendre({ ...plan, titres: { ...vue, problemes: [] } });
    expect(container.querySelector<HTMLInputElement>('input[name="titresEmpreinte"]')?.value).toBe(
      "0123456789abcdef",
    );
  });

  it("après un refus : la zone reprend les titres tapés, pas la liste enregistrée", () => {
    render(<TitresCampagne vue={vue} peutLancer saisie={"Mon titre tapé\nUn autre"} />);
    const zone = screen.getByLabelText<HTMLTextAreaElement>(
      "Sujets des articles, un titre par ligne",
    );
    expect(zone.value).toBe("Mon titre tapé\nUn autre");
  });

  it("brouillon à titres : un seul formulaire, la zone part avec « Confirmer et lancer »", () => {
    const plan = ok({ titresEmpreinte: "0123456789abcdef" });
    const { container } = rendre({ ...plan, titres: { ...vue, problemes: [] } });
    expect(container.querySelectorAll("form")).toHaveLength(1);
    const lancer = screen.getByRole<HTMLButtonElement>("button", { name: "Confirmer et lancer" });
    expect(new FormData(lancer.form!).has("titres")).toBe(true);
    const garder = screen.getByRole<HTMLButtonElement>("button", {
      name: "Enregistrer les titres",
    });
    expect(garder.form).toBe(lancer.form);
    expect(garder.formNoValidate).toBe(true);
  });

  it("rôle en lecture : ni zone ni bouton d'enregistrement", () => {
    rendre({ ...ok(), titres: { ...vue, problemes: [] } }, false);
    render(
      <TitresNouvelle
        entrees={{
          theme: "offre:journee-ia",
          familles: ["guides" as const],
          region: null,
          nombre: 20,
          rythme: 1 as const,
          debut: "2027-01-04",
        }}
        peutLancer={false}
      />,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Enregistrer/ })).toBeNull();
  });

  it("nouvelle campagne : sujets préremplis, dix au plus, bouton brouillon", () => {
    const entrees = {
      theme: "offre:journee-ia",
      familles: ["guides" as const],
      region: null,
      nombre: 20,
      rythme: 1 as const,
      debut: "2027-01-04",
    };
    render(<TitresNouvelle entrees={entrees} peutLancer />);
    const zone = screen.getByLabelText<HTMLTextAreaElement>(
      "Sujets des articles, un titre par ligne",
    );
    expect(zone.value.split("\n")).toHaveLength(10);
    expect(document.body.textContent).toContain("sinon la campagne aura 10 articles.");
    expect(screen.getByRole("button", { name: "Enregistrer en brouillon" })).toBeTruthy();
  });
});

describe("bloc « Lancer » : dépense au-dessus du budget", () => {
  const avertissement = {
    estimeUsd: 9,
    maxUsd: 18,
    resteJourUsd: 5,
    resteMoisUsd: 100,
    montants: "9.00|18.00|5.00|100.00",
    phrases: ["Montant estimé : 9 $.", "Budget restant aujourd'hui : 5 $."],
  };

  it("montants, case obligatoire non cochée et montants montrés dans le formulaire", () => {
    const { container } = rendre(ok({ avertissement }));
    expect(container.textContent).toContain("Budget restant aujourd'hui : 5 $.");
    const boite = screen.getByRole("checkbox", { name: "Je confirme cette dépense" });
    expect((boite as HTMLInputElement).required).toBe(true);
    expect((boite as HTMLInputElement).checked).toBe(false);
    const champs = new FormData(container.querySelector("form")!);
    expect(champs.get("montantsAffiches")).toBe(avertissement.montants);
    expect(champs.get("confirmeDepense")).toBeNull();
  });

  it("dans le budget : aucune case", () => {
    rendre(ok());
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
