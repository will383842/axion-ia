// Lot 7 de la refonte de la console des apporteurs : chaque bouton des entreprises présentées est
// relié à SA action serveur. On clique, puis on vérifie que l'action (mockée) reçoit les bons
// arguments. Données fictives. Aucune règle métier n'est testée ici : seulement le câblage.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ok: { etat: "ok", message: "Fait." } as const,
  confirmerPresentation: vi.fn(),
  dementir: vi.fn(),
  rendreDispo: vi.fn(),
  manquement: vi.fn(),
  noter: vi.fn(),
  apercuReponse: vi.fn(),
  repondre: vi.fn(),
  confirmerAttribution: vi.fn(),
  apercuExtension: vi.fn(),
  etendre: vi.fn(),
  prendreEnCharge: vi.fn(),
  rdvPris: vi.fn(),
  rdvTenu: vi.fn(),
  rdvAnnule: vi.fn(),
  qualifier: vi.fn(),
  lierReport: vi.fn(),
  valider: vi.fn(),
  ecarter: vi.fn(),
  saisir: vi.fn(),
}));

vi.mock("@/features/apporteurs-reseau/actions-presentations", () => ({
  confirmerPresentationAction: (...a: unknown[]) => h.confirmerPresentation(...a),
  dementirPresentationAction: (...a: unknown[]) => h.dementir(...a),
  constaterManquementAction: (...a: unknown[]) => h.manquement(...a),
  noterPresentationAction: (...a: unknown[]) => h.noter(...a),
  rendreDisponibleAction: (...a: unknown[]) => h.rendreDispo(...a),
  apercuReponseAction: (...a: unknown[]) => h.apercuReponse(...a),
  repondreAction: (...a: unknown[]) => h.repondre(...a),
  validerPropositionAction: (...a: unknown[]) => h.valider(...a),
  ecarterPropositionAction: (...a: unknown[]) => h.ecarter(...a),
  saisirRendezVousAction: (...a: unknown[]) => h.saisir(...a),
  creerPresentationAction: vi.fn(),
  verifierSirenAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/actions-attribution", () => ({
  confirmerAttributionMaintenantAction: (...a: unknown[]) => h.confirmerAttribution(...a),
}));
vi.mock("@/features/apporteurs-reseau/actions-etablissement", () => ({
  apercuExtensionAction: (...a: unknown[]) => h.apercuExtension(...a),
  etendreALEntrepriseAction: (...a: unknown[]) => h.etendre(...a),
}));
vi.mock("@/features/apporteurs-reseau/actions-prise-en-charge-societe", () => ({
  prendreEnChargeAction: (...a: unknown[]) => h.prendreEnCharge(...a),
  rendezVousPrisPriseEnChargeAction: (...a: unknown[]) => h.rdvPris(...a),
  rendezVousTenuPriseEnChargeAction: (...a: unknown[]) => h.rdvTenu(...a),
  rendezVousAnnulePriseEnChargeAction: (...a: unknown[]) => h.rdvAnnule(...a),
}));
vi.mock("@/features/apporteurs-reseau/actions-annulations", () => ({
  qualifierAnnulationAction: (...a: unknown[]) => h.qualifier(...a),
  lierReportAction: (...a: unknown[]) => h.lierReport(...a),
}));
// Le lecteur d'e-mail ouvre une iframe : inutile ici.
vi.mock("@/components/admin/ui/LecteurEmail", () => ({
  LecteurEmail: ({ titre }: { titre: string }) => <div>{titre}</div>,
}));

import { ActionsPresentation } from "./ActionsPresentation";
import { LierReport, QualifierAnnulation } from "./AnnulationRendezVous";
import { ConfirmerAttribution } from "./ConfirmerAttribution";
import { EtendreALEntreprise } from "./EtendreALEntreprise";
import { PriseEnChargeSociete } from "./PriseEnChargeSociete";
import { RendezVousPriseEnCharge } from "./RendezVousPriseEnCharge";
import { ReponsePresentation } from "./ReponsePresentation";
import { ActionsProposition, SaisirRendezVous } from "./ValidationRendezVous";

beforeEach(() => {
  vi.clearAllMocks();
  for (const f of [
    h.confirmerPresentation,
    h.dementir,
    h.rendreDispo,
    h.manquement,
    h.noter,
    h.confirmerAttribution,
    h.etendre,
    h.prendreEnCharge,
    h.rdvPris,
    h.rdvTenu,
    h.rdvAnnule,
    h.qualifier,
    h.lierReport,
    h.valider,
    h.ecarter,
    h.saisir,
  ])
    f.mockResolvedValue(h.ok);
});
afterEach(cleanup);

/** Les champs qu'une action de formulaire a reçus (second argument : le `FormData`). */
function champs(f: ReturnType<typeof vi.fn>): Record<string, string> {
  const fd = f.mock.calls[0]![1] as FormData;
  return Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
}

describe("ActionsPresentation", () => {
  const rendre = () =>
    render(
      <ActionsPresentation
        id="p1"
        peutConfirmer
        peutDementir
        note="une note"
        aujourdhui="2026-12-04"
      />,
    );

  it("« Confirmer la présentation » : confirmerPresentationAction, avec la date de réponse", async () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: /^Confirmer la présentation/ }));
    await waitFor(() => expect(h.confirmerPresentation).toHaveBeenCalledTimes(1));
    expect(champs(h.confirmerPresentation)).toMatchObject({
      id: "p1",
      confirmeeLe: "2026-12-04",
    });
  });

  it("« Rendre disponible » : rendreDisponibleAction, seulement si la déclaration est « Déjà connue »", async () => {
    const { unmount } = rendre();
    expect(screen.queryByRole("button", { name: "Rendre disponible" })).toBeNull();
    unmount();
    render(
      <ActionsPresentation
        id="p1"
        peutConfirmer={false}
        peutDementir={false}
        peutRendreDisponible
        note={null}
        aujourdhui="2026-12-04"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Rendre disponible" }));
    await waitFor(() => expect(h.rendreDispo).toHaveBeenCalledTimes(1));
    expect(champs(h.rendreDispo)).toMatchObject({ id: "p1" });
  });

  it("B4 : le bouton « Rendre disponible » est masqué quand la page ne le permet pas", () => {
    render(
      <ActionsPresentation
        id="p1"
        peutConfirmer={false}
        peutDementir={false}
        peutRendreDisponible={false}
        note={null}
        aujourdhui="2026-12-04"
      />,
    );
    expect(screen.queryByRole("button", { name: "Rendre disponible" })).toBeNull();
  });

  it("« Noter le démenti » : dementirPresentationAction", async () => {
    rendre();
    fireEvent.click(screen.getByLabelText("L'entreprise"));
    fireEvent.click(screen.getByLabelText(/ne pas connaître l.apporteur/));
    fireEvent.click(screen.getByRole("button", { name: "Noter le démenti" }));
    await waitFor(() => expect(h.dementir).toHaveBeenCalledTimes(1));
    expect(champs(h.dementir)).toMatchObject({
      id: "p1",
      confirmer: "oui",
      dementiPar: "entreprise",
    });
  });

  it("« Noter le démenti » : « La personne contactée » part avec `dementiPar`", async () => {
    rendre();
    fireEvent.click(screen.getByLabelText("La personne contactée"));
    fireEvent.click(screen.getByLabelText(/ne pas connaître l.apporteur/));
    fireEvent.click(screen.getByRole("button", { name: "Noter le démenti" }));
    await waitFor(() => expect(h.dementir).toHaveBeenCalledTimes(1));
    expect(champs(h.dementir)).toMatchObject({ dementiPar: "personne" });
  });

  it("« Qui le dit ? » : aucun choix par défaut, et rien ne part sans choix", () => {
    rendre();
    const groupe = screen.getByRole("group", { name: "Qui le dit ?" });
    const radios = within(groupe).getAllByRole("radio") as HTMLInputElement[];
    expect(radios.map((r) => [r.value, r.checked, r.required])).toEqual([
      ["entreprise", false, true],
      ["personne", false, true],
    ]);
    fireEvent.click(screen.getByLabelText(/ne pas connaître l.apporteur/));
    fireEvent.click(screen.getByRole("button", { name: "Noter le démenti" }));
    expect(h.dementir).not.toHaveBeenCalled();
  });

  it("« Qui le dit ? » : deux fiches à l'écran gardent chacune leur choix, sans id en double", () => {
    const { container } = render(
      <>
        {["p1", "p2"].map((id) => (
          <ActionsPresentation
            key={id}
            id={id}
            peutConfirmer={false}
            peutDementir
            note={null}
            aujourdhui="2026-12-04"
          />
        ))}
      </>,
    );
    const [a, b] = screen.getAllByLabelText("L'entreprise") as HTMLInputElement[];
    fireEvent.click(a!);
    fireEvent.click(screen.getAllByLabelText("La personne contactée")[1]!);
    expect(a!.checked).toBe(true);
    expect(b!.checked).toBe(false);
    const ids = [...container.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("« Constater le manquement » : constaterManquementAction, avec les faits", async () => {
    rendre();
    fireEvent.change(screen.getByLabelText(/^Les faits/), {
      target: { value: "Déclaration non sincère constatée." },
    });
    const boite = screen
      .getByText(/Je confirme : rien n.est supprimé/)
      .closest("label")!
      .querySelector("input")!;
    fireEvent.click(boite);
    fireEvent.click(screen.getByRole("button", { name: "Constater le manquement" }));
    await waitFor(() => expect(h.manquement).toHaveBeenCalledTimes(1));
    expect(champs(h.manquement)).toMatchObject({
      id: "p1",
      faits: "Déclaration non sincère constatée.",
      confirmer: "oui",
    });
  });

  it("« Enregistrer » la note : noterPresentationAction", async () => {
    rendre();
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "Rappeler lundi" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(h.noter).toHaveBeenCalledTimes(1));
    expect(champs(h.noter)).toMatchObject({ id: "p1", note: "Rappeler lundi" });
  });
});

describe("ConfirmerAttribution", () => {
  it("« Confirmer l'attribution maintenant » puis « Oui, confirmer » : confirmerAttributionMaintenantAction", async () => {
    render(<ConfirmerAttribution id="p1" />);
    expect(h.confirmerAttribution).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'attribution maintenant" }));
    expect(h.confirmerAttribution).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Oui, confirmer" }));
    await waitFor(() => expect(h.confirmerAttribution).toHaveBeenCalledTimes(1));
    expect(champs(h.confirmerAttribution)).toMatchObject({ id: "p1" });
  });
});

describe("EtendreALEntreprise", () => {
  it("aperçu des exclusions (apercuExtensionAction), puis « Oui, étendre » (etendreALEntrepriseAction)", async () => {
    h.apercuExtension.mockResolvedValue({
      ok: true,
      exclusions: [{ siret: "12345678900011", raison: "déjà attribué" }],
    });
    render(<EtendreALEntreprise id="p1" />);
    fireEvent.click(screen.getByRole("button", { name: "Étendre à toute l'entreprise" }));
    await waitFor(() => expect(h.apercuExtension).toHaveBeenCalledWith("p1"));
    expect(await screen.findByText(/12345678900011/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Oui, étendre" }));
    await waitFor(() => expect(h.etendre).toHaveBeenCalledTimes(1));
    expect(champs(h.etendre)).toMatchObject({ id: "p1" });
  });
});

describe("PriseEnChargeSociete", () => {
  it("« Prise en charge par Axion-IA.com » puis « Oui, prendre en charge » : prendreEnChargeAction", async () => {
    render(<PriseEnChargeSociete />);
    fireEvent.click(screen.getByRole("button", { name: "Prise en charge par Axion-IA.com" }));
    fireEvent.change(screen.getByLabelText(/^SIREN/), { target: { value: "123456789" } });
    fireEvent.click(screen.getByRole("button", { name: "Oui, prendre en charge" }));
    await waitFor(() => expect(h.prendreEnCharge).toHaveBeenCalledTimes(1));
    expect(champs(h.prendreEnCharge)).toMatchObject({ siren: "123456789" });
  });
});

describe("RendezVousPriseEnCharge", () => {
  it("rendez-vous non pris : « Rendez-vous pris » appelle rendezVousPrisPriseEnChargeAction", async () => {
    render(<RendezVousPriseEnCharge id="c1" pris={false} aujourdhuiLocal="2026-12-04T10:00" />);
    const bouton = screen.getAllByRole("button")[0]!;
    fireEvent.click(bouton);
    await waitFor(() => expect(h.rdvPris).toHaveBeenCalledTimes(1));
    expect(champs(h.rdvPris)).toMatchObject({ id: "c1" });
  });

  it("rendez-vous pris : « tenu » et « annulé » appellent chacun la leur", async () => {
    render(<RendezVousPriseEnCharge id="c1" pris aujourdhuiLocal="2026-12-04T10:00" />);
    fireEvent.click(screen.getByRole("button", { name: "Rendez-vous tenu" }));
    await waitFor(() => expect(h.rdvTenu).toHaveBeenCalledTimes(1));
    const annule = screen.getByRole("button", { name: "Rendez-vous annulé ou non tenu" });
    await waitFor(() => expect((annule as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(annule);
    await waitFor(() => expect(h.rdvAnnule).toHaveBeenCalledTimes(1));
    expect(champs(h.rdvTenu)).toMatchObject({ id: "c1" });
    expect(champs(h.rdvAnnule)).toMatchObject({ id: "c1" });
  });
});

describe("AnnulationRendezVous", () => {
  it("les deux auteurs possibles partent avec qualifierAnnulationAction", async () => {
    render(<QualifierAnnulation id="a1" />);
    fireEvent.click(screen.getByRole("button", { name: "Annulé ou manqué par l'entreprise" }));
    await waitFor(() => expect(h.qualifier).toHaveBeenCalledTimes(1));
    expect(champs(h.qualifier)).toMatchObject({ id: "a1" });
    // Les boutons sont désactivés pendant l'envoi : le second clic attend la fin du premier.
    const second = screen.getByRole("button", { name: "Annulé par Axion-IA.com" });
    await waitFor(() => expect((second as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(second);
    await waitFor(() => expect(h.qualifier).toHaveBeenCalledTimes(2));
  });

  it("« Lier le report » : lierReportAction avec le rendez-vous choisi", async () => {
    render(<LierReport id="a1" options={[{ cle: "ev:1", libelle: "Le 12 décembre" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Lier le report" }));
    await waitFor(() => expect(h.lierReport).toHaveBeenCalledTimes(1));
    expect(champs(h.lierReport)).toMatchObject({ id: "a1", reportCle: "ev:1" });
  });
});

describe("ValidationRendezVous", () => {
  it("« Il a eu lieu » puis « Oui, il a eu lieu » : validerPropositionAction", async () => {
    render(<ActionsProposition id="r1" dateTenueConnue aujourdhuiLocal="2026-12-04T10:00" />);
    fireEvent.click(screen.getByRole("button", { name: "Il a eu lieu" }));
    fireEvent.click(screen.getByRole("button", { name: "Oui, il a eu lieu" }));
    await waitFor(() => expect(h.valider).toHaveBeenCalledTimes(1));
    expect(champs(h.valider)).toMatchObject({ id: "r1", confirmer: "oui" });
  });

  it("« Ce n'est pas lui » : ecarterPropositionAction, avec le motif", async () => {
    render(<ActionsProposition id="r1" dateTenueConnue aujourdhuiLocal="2026-12-04T10:00" />);
    fireEvent.click(screen.getByRole("button", { name: "Ce n'est pas lui" }));
    fireEvent.change(screen.getByLabelText(/^Motif de l.écartement/), {
      target: { value: "Mauvaise personne" },
    });
    const confirmer = screen
      .getAllByRole("button")
      .find(
        (b) => /écarter/i.test(b.textContent ?? "") && (b as HTMLButtonElement).type === "submit",
      );
    fireEvent.click(confirmer!);
    await waitFor(() => expect(h.ecarter).toHaveBeenCalledTimes(1));
    expect(champs(h.ecarter)).toMatchObject({ id: "r1", motif: "Mauvaise personne" });
  });

  it("« Enregistrer : il a eu lieu » (saisie à la main) : saisirRendezVousAction", async () => {
    render(
      <SaisirRendezVous
        entreprises={[{ id: "e1", libelle: "ACME (essai)" }]}
        aujourdhuiLocal="2026-12-04T10:00"
      />,
    );
    fireEvent.change(screen.getByLabelText("Entreprise"), { target: { value: "e1" } });
    fireEvent.change(screen.getByLabelText("Pris (convenu) le"), {
      target: { value: "2026-12-01T09:00" },
    });
    fireEvent.change(screen.getByLabelText("Motif de la saisie"), {
      target: { value: "appel noté" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer : il a eu lieu" }));
    fireEvent.click(screen.getByRole("button", { name: "Oui, enregistrer : il a eu lieu" }));
    await waitFor(() => expect(h.saisir).toHaveBeenCalledTimes(1));
    expect(champs(h.saisir)).toMatchObject({ presentationId: "e1", motif: "appel noté" });
  });
});

describe("ReponsePresentation : les quatre réponses, sans émoji", () => {
  const apercu = {
    etat: "apercu",
    emails: [{ destinataire: "x@exemple.invalid", sujet: "Sujet", apercu: {} }],
  };

  it("les libellés des choix sont en toutes lettres, sans émoji", () => {
    render(<ReponsePresentation id="p1" nomFamilleSuggere="Dupont" />);
    const groupe = screen.getByRole("group", { name: "Réponse" });
    const noms = within(groupe)
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(noms).toEqual(["Bien reçu", "Déjà connue", "Pas disponible", "Hors champ"]);
  });

  it.each([
    ["Bien reçu", "bien_recu"],
    ["Déjà connue", "deja_connue"],
    ["Pas disponible", "pas_disponible"],
    ["Hors champ", "hors_champ"],
  ])(
    "« %s » : aperçu (apercuReponseAction) puis « Envoyer » (repondreAction)",
    async (nom, valeur) => {
      h.apercuReponse.mockResolvedValue(apercu);
      h.repondre.mockResolvedValue(h.ok);
      render(<ReponsePresentation id="p1" nomFamilleSuggere="Dupont" />);
      fireEvent.click(screen.getByRole("button", { name: nom }));
      fireEvent.click(screen.getByRole("button", { name: "Voir les e-mails avant envoi" }));
      await waitFor(() =>
        expect(h.apercuReponse).toHaveBeenCalledWith(
          expect.objectContaining({ id: "p1", reponse: valeur }),
        ),
      );
      fireEvent.click(await screen.findByRole("button", { name: "Envoyer" }));
      await waitFor(() =>
        expect(h.repondre).toHaveBeenCalledWith(
          expect.objectContaining({ id: "p1", reponse: valeur, confirmer: true }),
        ),
      );
      expect(await screen.findByText("Fait.")).toBeTruthy();
    },
  );
});
