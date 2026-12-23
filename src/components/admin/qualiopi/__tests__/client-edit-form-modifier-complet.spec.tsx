/**
 * Lot A2 — rendu du formulaire « Modifier la fiche » : libellés de la maquette,
 * cartes grises, un seul bouton « Enregistrer ».
 */

import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/clients", () => ({ updateClientAction: vi.fn() }));

import { updateClientAction } from "@/server/actions/qualiopi/clients";

import { ClientEditForm, type ClientEditLecture, type ClientEditValues } from "../ClientEditForm";

const INITIAL: ClientEditValues = {
  raisonSociale: "Acme",
  siret: "",
  tvaIntracom: "",
  nafCode: "",
  secteur: "",
  source: "",
  adresseRue: "",
  adresseCodePostal: "",
  adresseVille: "",
  contactNom: "",
  contactEmail: "",
  contactTelephone: "",
  contactFonction: "",
  contactCivilite: "",
  contactPrenom: "",
  contactNomFamille: "",
  delaiPaiementJours: "",
  tauxAcomptePct: "",
  modeFacturation: "",
};

const LECTURE: ClientEditLecture = {
  siren: "123456789",
  effectif: 12,
  estPublic: false,
  adresseHistorique: null,
  brancheHref: "/fr/x/qualiopi/clients/1?onglet=resume",
};

function rendre(estParticulier = false): string {
  return renderToStaticMarkup(
    <ClientEditForm
      clientId="1"
      estParticulier={estParticulier}
      initial={INITIAL}
      lecture={LECTURE}
      retourHref="/fr/x/qualiopi/clients"
    />,
  );
}

const actionSimulee = vi.mocked(updateClientAction);

beforeEach(() => {
  actionSimulee.mockReset();
  actionSimulee.mockResolvedValue({ data: {} } as never);
});
afterEach(cleanup);

function monter(initial: Partial<ClientEditValues>, lecture = LECTURE) {
  render(
    <ClientEditForm
      clientId="1"
      estParticulier={false}
      initial={{ ...INITIAL, ...initial }}
      lecture={lecture}
      retourHref="/fr/x/qualiopi/clients"
    />,
  );
}

async function enregistrer(): Promise<Record<string, unknown>> {
  fireEvent.click(screen.getByRole("button", { name: /Enregistrer/ }));
  await waitFor(() => expect(actionSimulee).toHaveBeenCalledTimes(1));
  return actionSimulee.mock.calls[0]![0] as Record<string, unknown>;
}

describe("ClientEditForm — formulaire complet (lot A2)", () => {
  it("montre tous les libellés de la maquette", () => {
    const html = rendre();
    for (const libelle of [
      "Entreprise",
      "SIREN",
      "SIRET",
      "Numéro de TVA",
      "Code NAF",
      "Secteur d&#x27;activité",
      "Nombre de salariés",
      "Secteur public",
      "Adresse",
      "Numéro et rue",
      "Code postal",
      "Ville",
      "Comment ce client est arrivé",
      "Contact principal",
      "Nom et prénom",
      "Fonction",
      "E-mail",
      "Téléphone",
      "Facturation",
      "Délai de paiement",
      "Acompte (%)",
      "Mode de facturation",
      "Acompte puis solde",
      "Solde unique",
      "Civilité",
      "Prénom",
      "Nom de famille",
      "Modifier dans Branche professionnelle",
    ]) {
      expect(html, libelle).toContain(libelle);
    }
  });

  it("n'a qu'un bouton d'envoi « Enregistrer » et des cartes grises", () => {
    const html = rendre();
    expect(html.match(/type="submit"/g)).toHaveLength(1);
    expect(html).toContain("Enregistrer");
    expect(html).toContain('data-teinte="gris"');
    expect(html).not.toContain("dark:");
  });

  it("masque les champs entreprise pour un particulier", () => {
    const html = rendre(true);
    expect(html).not.toContain("Numéro de TVA");
    expect(html).not.toContain("SIRET");
    expect(html).toContain("Numéro et rue");
  });

  it("ne change que la ville, rue vide : la charge n'a PAS de clé `adresse` (la rue d'origine est gardée)", async () => {
    monter({ adresseVille: "Lyon" }, { ...LECTURE, adresseHistorique: "12 rue des Lilas" });
    fireEvent.change(screen.getByLabelText("Ville"), { target: { value: "Villeurbanne" } });
    const charge = await enregistrer();
    expect(charge).toEqual({ id: "1", adresseVille: "Villeurbanne" });
    expect(charge).not.toHaveProperty("adresse");
  });

  it("rue saisie : l'ancienne adresse libre est recomposée avec la rue", async () => {
    monter({ adresseVille: "Lyon", adresseCodePostal: "69003" });
    fireEvent.change(screen.getByLabelText("Numéro et rue"), {
      target: { value: "12 rue des Lilas" },
    });
    const charge = await enregistrer();
    expect(charge).toMatchObject({
      adresseRue: "12 rue des Lilas",
      adresse: "12 rue des Lilas, 69003 Lyon",
    });
  });

  it('trois champs d\'adresse vidés : null partout, jamais `adresse: ""`', async () => {
    monter({ adresseRue: "1 rue A", adresseCodePostal: "69003", adresseVille: "Lyon" });
    fireEvent.change(screen.getByLabelText("Numéro et rue"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Code postal"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Ville"), { target: { value: "" } });
    const charge = await enregistrer();
    expect(charge).toEqual({
      id: "1",
      adresseRue: null,
      adresseCodePostal: null,
      adresseVille: null,
    });
  });

  it('un seul champ modifié : seul lui part ; un champ vidé part en null, pas en ""', async () => {
    monter({ secteur: "BTP", contactEmail: "a@b.fr", contactFonction: "Gérant" });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "" } });
    const charge = await enregistrer();
    expect(charge).toEqual({ id: "1", contactEmail: null });
  });

  it("modifier le délai n'envoie que le délai, en nombre", async () => {
    monter({ delaiPaiementJours: "30" });
    fireEvent.change(screen.getByLabelText(/Délai de paiement/), { target: { value: "45" } });
    expect(await enregistrer()).toEqual({ id: "1", delaiPaiementJours: 45 });
  });

  it("« Solde unique » : explique que l'acompte n'est pas appliqué", () => {
    monter({});
    expect(screen.queryByText(/l'acompte n'est pas appliqué/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Mode de facturation"), {
      target: { value: "solde_unique" },
    });
    expect(screen.getByText(/l'acompte n'est pas appliqué/)).toBeTruthy();
  });
});

describe("ClientEditForm — corriger le contact ne vide pas le téléphone", () => {
  it("T5 · nom modifié seul : ni téléphone ni fonction ne partent", async () => {
    monter({
      contactNom: "DUPONT Anne",
      contactTelephone: "01 02 03 04 05",
      contactFonction: "Gérante",
    });
    fireEvent.change(screen.getByLabelText("Nom et prénom"), { target: { value: "Anne Dupont" } });
    const charge = await enregistrer();
    expect(charge).toEqual({ id: "1", contactNom: "Anne Dupont" });
    expect(charge).not.toHaveProperty("contactTelephone");
    expect(charge).not.toHaveProperty("contactFonction");
  });

  it("T5 · e-mail modifié seul : ni téléphone ni fonction ne partent", async () => {
    monter({ contactEmail: "a@b.fr", contactTelephone: "01 02 03 04 05", contactFonction: "DAF" });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "c@d.fr" } });
    const charge = await enregistrer();
    expect(charge).toEqual({ id: "1", contactEmail: "c@d.fr" });
    expect(charge).not.toHaveProperty("contactTelephone");
    expect(charge).not.toHaveProperty("contactFonction");
  });

  it("nom seul modifié : la ligne d'aide annonce que la personne actuelle sera renommée", () => {
    monter({ contactNom: "DUPONT Anne", contactEmail: "a@b.fr" });
    expect(screen.queryByText("La personne actuelle sera renommée.")).toBeNull();
    fireEvent.change(screen.getByLabelText("Nom et prénom"), { target: { value: "Anne Dupont" } });
    expect(screen.getByText("La personne actuelle sera renommée.")).toBeTruthy();
    expect(screen.getByText(/non modifiés peuvent être vidés/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "c@d.fr" } });
    expect(screen.queryByText("La personne actuelle sera renommée.")).toBeNull();
    expect(screen.queryByText(/non modifiés peuvent être vidés/)).toBeNull();
  });

  it("nom ET adresse modifiés : la ligne d'aide annonce une nouvelle personne", () => {
    monter({ contactNom: "Anne Dupont", contactEmail: "a@b.fr" });
    expect(screen.queryByText(/Une nouvelle personne sera créée/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Nom et prénom"), { target: { value: "Bruno Fictif" } });
    expect(screen.queryByText(/Une nouvelle personne sera créée/)).toBeNull();
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "b@c.fr" } });
    expect(
      screen.getByText(
        "Une nouvelle personne sera créée ; l'ancienne reste dans l'onglet Personnes.",
      ),
    ).toBeTruthy();
  });
});

describe("ClientEditForm — salutation des e-mails (B4)", () => {
  it("la civilité est une liste « — », Madame, Monsieur ; l'aide dit à quoi elle sert", () => {
    const html = rendre();
    expect(html).toMatch(/<select[^>]*id="edit-contactCivilite"/);
    for (const o of ["—", "Madame", "Monsieur"]) expect(html).toContain(`>${o}</option>`);
    expect(html).toContain("Sert à écrire « Bonjour Madame Dupont, » en tête des e-mails.");
    expect(html).toContain("Laissez vide si vous n&#x27;êtes pas sûr.");
  });

  it("l'aide sous l'e-mail dit la vérité sur l'envoi sans adresse", () => {
    const html = rendre();
    expect(html).toContain(
      "Sans adresse, le devis ne peut pas être envoyé : utilisez « Remis en main propre » (devis classique) et faites-le signer sur papier.",
    );
    expect(html).not.toContain("part sans lien de signature");
  });

  it("le lien vers la branche n'emploie aucun mot réservé avant la certification", () => {
    const lien = /<a[^>]*>(Modifier dans [^<]*)<\/a>/.exec(rendre())?.[1] ?? "";
    expect(lien).toBe("Modifier dans Branche professionnelle");
    expect(lien).not.toMatch(/OPCO|Qualiopi|certification|financ|prise en charge/i);
  });

  it("transmet les trois champs modifiés, vides compris", async () => {
    monter({ contactCivilite: "madame", contactPrenom: "Léa", contactNomFamille: "Dupont" });
    fireEvent.change(screen.getByLabelText("Civilité"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Nom de famille"), { target: { value: " Martin " } });
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer/ }));
    await waitFor(() => expect(actionSimulee).toHaveBeenCalled());
    const envoye = actionSimulee.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(envoye).toMatchObject({ contactCivilite: "", contactNomFamille: "Martin" });
    expect(envoye).not.toHaveProperty("contactPrenom");
    expect(envoye).not.toHaveProperty("contactNom");
  });
});

describe("ClientEditForm — identité périmée après un renommage (CONTACT-1)", () => {
  const AVANT = {
    contactNom: "Claire Martin",
    contactCivilite: "madame",
    contactPrenom: "Claire",
    contactNomFamille: "Martin",
  };
  const form = (initial: Partial<ClientEditValues>) => (
    <ClientEditForm
      clientId="1"
      estParticulier={false}
      initial={{ ...INITIAL, ...initial }}
      lecture={LECTURE}
      retourHref="/fr/x/qualiopi/clients"
    />
  );
  const saisir = (libelle: string, value: string) =>
    fireEvent.change(document.getElementById(libelle)!, { target: { value } });

  it("renommer n'envoie pas l'identité affichée, ni au premier ni au second enregistrement", async () => {
    const { rerender } = render(form(AVANT));
    saisir("edit-contactNom", "Paul Durand");
    const premier = await enregistrer();
    expect(Object.keys(premier).sort()).toEqual(["contactNom", "id"]);

    // router.refresh() : la page renvoie la fiche, identité vidée par le serveur.
    rerender(form({ contactNom: "Paul Durand" }));
    saisir("edit-contactTelephone", "01");
    actionSimulee.mockClear();
    const second = await enregistrer();
    expect(Object.keys(second).sort()).toEqual(["contactTelephone", "id"]);
  });

  it("une identité retouchée par la personne survit au rafraîchissement", async () => {
    const { rerender } = render(form(AVANT));
    saisir("edit-contactPrenom", "Paul");
    rerender(form({ contactNom: "Paul Durand" }));
    const envoi = await enregistrer();
    expect(envoi["contactPrenom"]).toBe("Paul");
    expect(envoi).not.toHaveProperty("contactNomFamille");
    expect(envoi).not.toHaveProperty("contactCivilite");
  });
});
