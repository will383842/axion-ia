// Suites du test à l'écran de la console « Visibilité » (fiche 389).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const deposer = vi.fn();
vi.mock("@/server/actions/content-gen/pilotage-lecture-mensuelle", () => ({
  deposerLectureMensuelleSeo: (...a: unknown[]) => deposer(...a),
}));
vi.mock("@/server/actions/content-gen/pilotage-decider", () => ({
  validerPropositionSeo: async () => {},
  refuserPropositionSeo: async () => {},
}));

import { ChampFichierBorne } from "../_v2/ChampFichierBorne";
import { FormulaireLecture } from "../_v2/FormulaireLecture";
import {
  CLES_LIGNES,
  LIBELLES_LIGNES,
  QUESTIONS_COPILOT,
} from "@/server/seo-pilotage/ecran/lecture-manuelle";
import { Propositions } from "../_v2/Propositions";
import { ResultatsEnrichis } from "../_v2/ResultatsEnrichis";

afterEach(cleanup);

const fichier = (octets: number): File => {
  const f = new File(["x"], "export.csv", { type: "text/csv" });
  Object.defineProperty(f, "size", { value: octets });
  return f;
};

describe("dépôt de fichier : la taille est refusée dans le navigateur, avant l'envoi", () => {
  it("trop lourd : message à l'écran et envoi bloqué ; un fichier correct lève le blocage", () => {
    render(<ChampFichierBorne id="f" maxOctets={2_000_000} aria-label="Fichier" />);
    const champ = screen.getByLabelText("Fichier") as HTMLInputElement;
    fireEvent.change(champ, { target: { files: [fichier(30_000_000)] } });
    expect(screen.getByRole("alert").textContent).toContain("2 Mo au plus");
    expect(champ.validity.customError).toBe(true);
    fireEvent.change(champ, { target: { files: [fichier(1_000)] } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(champ.validity.customError).toBe(false);
  });
});

describe("lecture mensuelle refusée : la saisie reste à l'écran", () => {
  it("les réponses reviennent dans les champs, avec le motif du refus", async () => {
    deposer.mockImplementation(async (_p: unknown, f: FormData) => ({
      essai: 1,
      refus: "lecture_refusee",
      saisie: Object.fromEntries(f.entries()),
    }));
    const { container } = render(
      <FormulaireLecture
        aujourdhui="2026-12-23"
        lignes={CLES_LIGNES.map((cle) => ({ cle, libelle: LIBELLES_LIGNES[cle] }))}
        questions={QUESTIONS_COPILOT}
      />,
    );
    const champ = (n: string) => container.querySelector(`[name="${n}"]`) as HTMLInputElement;
    fireEvent.change(champ("copilot_0"), { target: { value: "réponse tapée" } });
    fireEvent.change(champ("note_securite"), { target: { value: "ma note" } });
    fireEvent.change(champ("statut_securite"), { target: { value: "a_signaler" } });
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    expect((await screen.findByRole("alert")).textContent).toContain("Lecture refusée");
    expect(champ("copilot_0").value).toBe("réponse tapée");
    expect(champ("note_securite").value).toBe("ma note");
    expect(champ("statut_securite").value).toBe("a_signaler");
  });
});

const proposition = {
  id: "p1",
  page: "/fr/blog/x",
  champ: "metaTitle",
  ancien: "Ancien",
  propose: "Proposé",
  raison: "Peu de clics",
  proposeeLe: "2026-12-01",
};

describe("« Valider » en mode observation", () => {
  it("bouton inactif, explication, aucun formulaire de publication", () => {
    const h = renderToStaticMarkup(<Propositions lignes={[proposition]} observation />);
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Valider<\/button>/);
    expect(h).toContain("Mode observation");
    expect(h).not.toContain("Oui, publier sur le site");
    expect(h).toContain("Refuser");
  });
  it("hors observation : la confirmation reste proposée", () => {
    const h = renderToStaticMarkup(<Propositions lignes={[proposition]} />);
    expect(h).toContain("Oui, publier sur le site");
    expect(h).not.toContain("disabled");
  });
});

describe("résultats enrichis : libellés français", () => {
  it("aucun code brut, aucune coupure lettre par lettre", () => {
    const type = (t: string) => ({
      type: t,
      impressions28: 10,
      clics28: 1,
      reference28: 1,
      moyenne3: 1,
      jours: [],
    });
    const h = renderToStaticMarkup(
      <ResultatsEnrichis
        donnees={{
          dernierJour: null,
          types: ["FAQ_RICH_RESULT", "REVIEW_SNIPPET", "CODE_JAMAIS_VU"].map(type),
        }}
      />,
    );
    expect(h).toContain("Questions fréquentes");
    expect(h).toContain("Avis et étoiles");
    expect(h).not.toMatch(/[A-Z]{3,}_[A-Z]/);
    expect(h).not.toContain("break-all");
  });
});
