/** Les challenges au nouveau dessin (lot 6-H10) : mêmes droits, mêmes liens, rien ne disparaît. */
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-challenges-console", () => ({
  creerChallengePaliersAction: vi.fn(async () => ({ etat: "initial" })),
  modifierChallengePublieAction: vi.fn(),
}));

import { barresDe, CalendrierDessin, type BarreCalendrier } from "../dessin/CalendrierDessin";
import { ListeDessin, type ChallengeDeListe } from "../dessin/ListeDessin";
import { momentDe } from "../dessin/mots";
import { FormulaireChallengePaliers } from "../FormulaireChallengePaliers";

const challenge = (p: Partial<ChallengeDeListe>): ChallengeDeListe => ({
  id: "a",
  titre: "Challenge fictif",
  produit: "Journée IA",
  statut: "publie",
  suspendu: false,
  debutLe: "2099-01-01",
  finLe: "2099-01-31",
  niveaux: [{ seuil: 2, montantHtCents: 11_100 }],
  primes: undefined,
  ...p,
});

const liste = (p: Partial<React.ComponentProps<typeof ListeDessin>>) =>
  renderToStaticMarkup(
    <ListeDessin
      base="/b"
      challenges={[]}
      aujourdhui="2099-01-10"
      peutEcrire={false}
      peutPublier={false}
      liens={[]}
      retour={null}
      erreur={null}
      moisSansChallenge={null}
      primesIndisponibles={false}
      {...p}
    />,
  );

describe("la liste au nouveau dessin", () => {
  it("chaque challenge est montré une fois, chacun sous son état", () => {
    const html = liste({
      challenges: [
        challenge({ id: "cours", titre: "En cours" }),
        challenge({ id: "brouillon", statut: "brouillon" }),
        challenge({ id: "passe", debutLe: "2098-01-01", finLe: "2098-01-31" }),
        challenge({ id: "archive", statut: "archive" }),
      ],
    });
    for (const id of ["cours", "brouillon", "passe", "archive"])
      expect(html.split(`href="/b/${id}"`)).toHaveLength(2);
    expect(html).toContain("Brouillons");
    expect(html).toContain("Archivés (1)");
  });

  it("sans les droits : ni création, ni geste de publication", () => {
    const html = liste({ challenges: [challenge({ statut: "brouillon" })] });
    expect(html).not.toContain("/b/nouveau");
    expect(html).not.toContain("publier");
    const plein = liste({
      challenges: [challenge({ statut: "brouillon" })],
      peutEcrire: true,
      peutPublier: true,
    });
    expect(plein).toContain('href="/b/nouveau"');
    expect(plein).toContain("Ouvrir pour publier");
  });

  it("primes à valider dites en tête ; une panne n'est pas un zéro", () => {
    const html = liste({ challenges: [challenge({ primes: 3 })] });
    expect(html).toContain("3 primes à valider");
    expect(html).toContain('href="/b/a/primes"');
    expect(liste({ primesIndisponibles: true })).toContain("indisponible");
  });
});

describe("les états et le calendrier", () => {
  it("le moment d'un challenge", () => {
    const c = { statut: "publie" as const, debutLe: "2099-02-01", finLe: "2099-02-28" };
    expect(momentDe(c, "2099-01-31")).toBe("a_venir");
    expect(momentDe(c, "2099-02-28")).toBe("en_cours");
    expect(momentDe(c, "2099-03-01")).toBe("termine");
    expect(momentDe({ ...c, suspendu: true }, "2099-02-10")).toBe("suspendu");
  });

  it("une année ne montre que les challenges qui la touchent", () => {
    const barre = (id: string, debutLe: string, finLe: string): BarreCalendrier => ({
      id,
      titre: id,
      debutLe,
      finLe,
      etat: "brouillon",
    });
    const barres = [
      barre("avant", "2098-01-01", "2098-01-31"),
      barre("cheval", "2098-12-01", "2099-01-05"),
      barre("dedans", "2099-03-01", "2099-03-02"),
    ];
    expect(barresDe(barres, 2099).map((b) => b.id)).toEqual(["cheval", "dedans"]);
    const html = renderToStaticMarkup(
      <CalendrierDessin barres={barres} annee={2099} base="/b" adresse="/b/calendrier" />,
    );
    expect(html).toContain('href="/b/dedans"');
    expect(html).not.toContain('href="/b/avant"');
    expect(html).toContain("/b/calendrier?annee=2100");
  });
});

const formulaire = {
  initial: { textes: {}, marches: [{ seuil: "", montant: "", type: "argent", libelle: "" }] },
  niveaux: [
    { value: "mensuel", label: "Mensuel" },
    { value: "demarrage", label: "Premiers pas" },
  ],
  types: [{ value: "argent", label: "Prime en argent" }],
  marchesMax: 3,
};

describe("le nouveau challenge en trois étapes", () => {
  it("sans le dessin : une liste déroulante, aucune étape", () => {
    const html = renderToStaticMarkup(<FormulaireChallengePaliers {...formulaire} />);
    expect(html).not.toContain("data-etape");
    expect(html).toContain("<select");
  });

  it("on n'avance pas sur un champ vide ; la saisie des étapes cachées est gardée", async () => {
    const { container } = render(<FormulaireChallengePaliers {...formulaire} dessin />);
    const etape = () => container.querySelector('[aria-current="step"]')?.textContent;
    await userEvent.click(screen.getByRole("button", { name: "Continuer" }));
    expect(etape()).toBe("Quand");
    await userEvent.type(screen.getByLabelText(/^Titre/), "Essai");
    for (const nom of [/Premier jour/, /Dernier jour \(heure/])
      await userEvent.type(screen.getByLabelText(nom), "2099-01-01");
    await userEvent.type(screen.getByLabelText(/^Titre/), "{Enter}");
    expect(etape()).toBe("Quoi");
    const envoi = new FormData(container.querySelector("form")!);
    expect(envoi.get("titre")).toBe("Essai");
    expect(envoi.get("niveau")).toBe("mensuel");
  });

  it("« Premiers pas » garde le formulaire d'un seul tenant", async () => {
    render(<FormulaireChallengePaliers {...formulaire} dessin />);
    await userEvent.click(screen.getByRole("radio", { name: "Premiers pas" }));
    expect(screen.queryByRole("button", { name: "Continuer" })).toBeNull();
    expect(screen.getByLabelText(/Durée pour chacun/)).toBeTruthy();
  });
});
