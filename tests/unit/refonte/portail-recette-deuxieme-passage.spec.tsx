/**
 * Portail 2027, deuxième passage de la recette à l'écran (26/12/2026) : défauts N1 à N5 et tirets longs de D7.
 * Les mentions versionnées de l'émargement, de la convention et du devis ne sont pas concernées.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/qualiopi/enquete-public", () => ({
  soumettreEnqueteEntrepriseAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { Documents2027 } from "@/app/[locale]/portail/_v2027/Espace";
import { DeclarationBesoinAdaptationForm } from "@/components/portail/DeclarationBesoinAdaptationForm";
import DeclarationStructureePortail from "@/components/portail/DeclarationStructureePortail";
import { EmargementForm } from "@/components/portail/EmargementForm";
import { EnqueteEntrepriseForm } from "@/components/portail/EnqueteEntrepriseForm";
import { SatisfactionPortailForm } from "@/components/portail/SatisfactionPortailForm";
import { SatisfactionV2PortailForm } from "@/components/portail/SatisfactionV2PortailForm";

const lire = (f: string) => readFileSync(resolve(process.cwd(), f), "utf8");
const sansCommentaires = (f: string) => lire(f).replace(/\/\*[\s\S]*?\*\//g, "");
const css = sansCommentaires("public/refonte/pages/espaces-connectes.css");
// REFONTE-516 : les règles de l'en-tête stagiaire vivent dans `portail.css` (cadre à barre latérale).
const cssPortail = sansCommentaires("public/refonte/pages/portail.css");

/** Règles posées dans `@media (max-width:<px>)`, tous blocs confondus. */
const sous = (px: number) =>
  [
    ...cssPortail.matchAll(
      new RegExp(`@media \\(max-width:${px}px\\)\\{\\n([\\s\\S]*?)\\n\\}`, "g"),
    ),
  ]
    .map((m) => m[1])
    .join("\n");

const emargement = () =>
  render(
    <EmargementForm
      token="t"
      stagiaireNom="Prénom Nom"
      formationIntitule="Formation IA"
      organisme="Organisme Exemple"
      creneaux={[
        {
          id: "a",
          jourLisible: "11 mars 2027",
          demiJourneeLisible: "la matinée",
          horaires: "9h00-17h00",
          formateurNom: "Formateur Exemple",
          etat: "signable",
          mentions: ["Mention."],
          mentionVersion: "v3",
        },
      ]}
      signerAction={vi.fn()}
    />,
  );

const declaration = (consentement: boolean) =>
  render(
    <DeclarationStructureePortail
      catalogue={
        {
          types: [{ code: "rythme", libelle: "Rythme" }],
          mesures: [],
          commentaireMax: 500,
        } as unknown as Parameters<typeof DeclarationStructureePortail>[0]["catalogue"]
      }
      types={[]}
      setTypes={vi.fn()}
      mesures={[]}
      setMesures={vi.fn()}
      commentaire=""
      setCommentaire={vi.fn()}
      consentement={consentement}
      setConsentement={vi.fn()}
      choix={null}
      setChoix={vi.fn()}
      disabled={false}
      champ=""
    />,
  );

describe("portail 2027, deuxième passage de la recette", () => {
  it("N1 : l'en-tête stagiaire se resserre sous 390 px, son étiquette n'est plus que lue sous 360 px", () => {
    expect(sous(389)).toContain(".esp .sh-stag .hd{gap:8px;padding:8px 12px}");
    // Sans cette règle, c'est le bloc « Se déconnecter » qui rétrécit, et son bouton sort de l'écran.
    expect(sous(860)).toContain(".esp .sh-stag .hd-user{flex:none}");
    expect(sous(359)).toMatch(/\.esp \.sh-stag \.lab\{position:absolute;width:1px;height:1px/);
    expect(sous(359)).not.toMatch(/\.lab\{[^}]*display:none/);
  });

  it("N2 : aucune étoile vide en gris clair, dans les deux avis", () => {
    render(
      <>
        <SatisfactionPortailForm questionnaireId="q1" soumettreSatisfactionAction={vi.fn()} />
        <SatisfactionV2PortailForm
          questionnaireId="q2"
          type="satisfaction_chaud"
          objectifs={[]}
          soumettreAction={vi.fn()}
        />
      </>,
    );
    const etoiles = screen.getAllByRole("button", { name: /sur 5$/ });
    expect(etoiles.length).toBeGreaterThanOrEqual(10);
    for (const e of etoiles) {
      expect(e.className).toMatch(/(?:^|\s)text-border-field(?:\s|$)/);
      expect(e.className).not.toMatch(/(?:^|\s)text-gray-[1-4]00(?:\s|$)/);
    }
  });

  it("N2 : la couleur des étoiles vides a un contraste d'au moins 3 sur blanc", () => {
    const hex = /--color-border-field:\s*#([0-9a-f]{6})/i.exec(lire("src/app/globals.css"))![1]!;
    const [r, v, b] = [0, 2, 4].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    expect(1.05 / (0.2126 * r! + 0.7152 * v! + 0.0722 * b! + 0.05)).toBeGreaterThanOrEqual(3);
  });

  it("N3 : « Valider ma signature » grisé dit ce qui manque, au tracé comme au clavier", () => {
    emargement();
    fireEvent.click(screen.getByRole("button", { name: "Signer" }));
    const valider = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Valider/ });
    expect(valider().disabled).toBe(true);
    const aide = screen.getByText("Pour valider, tracez votre signature dans le cadre.");
    expect(valider().getAttribute("aria-describedby")).toBe(aide.id);
    expect(aide.id).not.toBe("");

    fireEvent.click(screen.getByRole("button", { name: /sans tracer/ }));
    const clavier = "Pour valider, cochez la case et saisissez vos prénom et nom.";
    expect(valider().getAttribute("aria-describedby")).toBe(screen.getByText(clavier).id);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(screen.getByLabelText("Saisissez vos prénom et nom"), {
      target: { value: "Prénom Nom" },
    });
    expect(valider().disabled).toBe(false);
    expect(screen.queryByText(/^Pour valider/)).toBeNull();
    expect(valider().hasAttribute("aria-describedby")).toBe(false);
  });

  it("N4 : chaque formation de « Mes documents » est un groupe, écarté du précédent", () => {
    const piece = (numero: string, sessionTitre: string) => ({
      numero,
      type: "programme",
      sessionTitre,
      remiseLe: new Date("2027-03-01"),
      pdfUrl: "/p",
    });
    const { container } = render(
      <Documents2027
        espace={
          {
            attestations: [],
            pieces: [piece("P-1", "Formation A"), piece("P-2", "Formation B")],
          } as unknown as Parameters<typeof Documents2027>[0]["espace"]
        }
        locale="fr"
        supportsOuverts={false}
        lienPiece={() => "/p"}
      />,
    );
    expect(container.querySelectorAll(".gr-doc + .gr-doc > h3")).toHaveLength(1);
    expect(css).toMatch(/\.esp \.gr-doc\+\.gr-doc\{margin-top:\d{2}px\}/);
  });

  it("N5 : les cases inertes disent qu'il faut d'abord cocher l'accord, et se taisent ensuite", () => {
    const phrase = /^Pour choisir un type de besoin.*cochez d'abord l'accord ci-dessus\.$/;
    const { unmount } = declaration(false);
    expect(screen.getByText(phrase)).toBeTruthy();
    expect(screen.getByLabelText("Rythme").matches(":disabled")).toBe(true);
    unmount();
    declaration(true);
    expect(screen.queryByText(phrase)).toBeNull();
    expect(screen.getByLabelText("Rythme").matches(":disabled")).toBe(false);
  });

  it("D7 : plus de tiret long dans les formulaires (texte, choix vides, aides de saisie)", () => {
    const { container } = render(
      <>
        <EnqueteEntrepriseForm token="t" />
        <DeclarationBesoinAdaptationForm
          situationDeclaree={false}
          declarerHandicapAction={vi.fn()}
          declarerBesoinAmenagementAction={vi.fn()}
        />
        <SatisfactionV2PortailForm
          questionnaireId="q"
          type="satisfaction_froid"
          objectifs={[]}
          soumettreAction={vi.fn()}
        />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Signaler un besoin/ }));
    expect(container.textContent).toContain("1 : Très insatisfait");
    expect(container.textContent).toContain("aménagement pratique : matériel");
    expect(container.innerHTML).not.toContain("—");
    // Dans les sources : hors commentaires, aucun tiret long affiché.
    for (const f of [
      "DeclarationStructureePortail",
      "PositionnementPortailForm",
      "EmargementForm",
    ]) {
      const code = lire(`src/components/portail/${f}.tsx`)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|\s)\/\/.*$/gm, "");
      expect(code, f).not.toContain("—");
    }
  });
});
