// Déclaration d'entreprise, côté navigateur : une coupure réseau ne perd pas la saisie,
// et la date du contact est plafonnée à « aujourd'hui » en heure de Paris.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  declarer: vi.fn(),
  rechercher: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("./actions-declaration", () => ({
  declarerEntrepriseAction: (...a: unknown[]) => h.declarer(...a),
  rechercherEntrepriseDeclarationAction: (...a: unknown[]) => h.rechercher(...a),
}));

import { DeclarationEntreprise } from "./DeclarationEntreprise";
import { TEXTES } from "./textes";
import { TEXTES_DECLARATION as TEXTES_DECL } from "./textes-declaration";
import { lignesComment } from "./textes-comment";

const ACTUEL = lignesComment(null, 6, 60);

const COMPLET: Record<string, string> = {
  siret: "73282932000074",
  denomination: "Boulangerie Martin",
  adresseRue: "12 rue des Fleurs",
  adresseCodePostal: "75001",
  adresseVille: "Paris",
  personnePrenom: "Claire",
  personneNomFamille: "Durand",
  personneFonction: "Gérante",
  personneEmail: "claire@exemple.fr",
  personneTelephone: "06 39 98 12 34",
  dateContact: "2026-10-01",
};

/** Remplit le formulaire comme le ferait l'apporteur ; `sauf` laisse un champ vide. */
function remplir(container: HTMLElement, surcharge: Record<string, string> = {}) {
  const valeurs = { ...COMPLET, ...surcharge };
  for (const [nom, valeur] of Object.entries(valeurs)) {
    const champ = container.querySelector(`input[name="${nom}"]`) as HTMLInputElement | null;
    if (champ) fireEvent.change(champ, { target: { value: valeur } });
  }
  // Lot 4 : la case « Je l'ai prévenue… » est obligatoire (cochée sauf demande contraire).
  const prevenue = container.querySelector('input[name="prevenue"]') as HTMLInputElement | null;
  if (prevenue && surcharge.prevenue !== "non") fireEvent.click(prevenue);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DeclarationEntreprise", () => {
  it("la case « prévenue » : une zone tactile d'au moins 44 px (la ligne entière est cliquable)", () => {
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    const etiquette = container.querySelector("label[data-case-prevenue]") as HTMLElement;
    expect(etiquette).not.toBeNull();
    expect(etiquette.className).toContain("min-h-[44px]");
    const caseCochee = etiquette.querySelector('input[name="prevenue"]') as HTMLInputElement;
    expect(caseCochee.className).toMatch(/\bh-6 w-6\b/);
  });

  it("« Comment ça se passe » : contact de notre part, durée reçue de la page, commission due quand la prestation est réalisée ET entièrement payée", () => {
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    const t = container.textContent ?? "";
    expect(t).toContain("Comment ça se passe");
    expect(t).toContain("nous prenons contact avec l'entreprise de votre part");
    expect(t).toContain("réservé 6 mois à compter de votre déclaration");
    // 2026-10-07 (a1) : la commission naît de la prestation RÉALISÉE et ENTIÈREMENT payée.
    expect(t).toContain(
      "dès que le client a payé l'intégralité, même si la prestation n'est pas encore livrée",
    );
    expect(t).not.toContain("une fois payée");
    expect(t).not.toMatch(/\d+\s*(jours|heures)/);
  });

  it("lot 7b : règle « rendez_vous » → texte 60 jours ; règle nulle → texte actuel inchangé", () => {
    const rdv = render(
      <DeclarationEntreprise
        id="i"
        jeton="j"
        lignesComment={lignesComment("rendez_vous", 6, 60)}
      />,
    );
    const t = rdv.container.textContent ?? "";
    expect(t).toContain("vous est gardée 60 jours à compter de votre déclaration");
    expect(t).toContain(
      "Une commission est due quand le client a payé la totalité de sa commande.",
    );
    expect(t).not.toContain("réservé 6 mois à compter de votre déclaration");
    cleanup();
    const nulle = render(
      <DeclarationEntreprise id="i" jeton="j" lignesComment={lignesComment(null, 6, 60)} />,
    );
    const actuel = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    expect(nulle.container.textContent).toBe(actuel.container.textContent);
    expect(actuel.container.textContent).toContain("réservé 6 mois à compter de votre déclaration");
  });

  it("lot 4 : la case « Je l'ai prévenue… » est obligatoire, rien n'est envoyé sans elle", async () => {
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    remplir(container, { prevenue: "non" });
    expect(container.textContent).toContain(
      "Je l'ai prévenue qu'Axion-IA.com va lui écrire de ma part",
    );
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    expect(await screen.findByText(/Cochez la case/)).toBeTruthy();
    expect(h.declarer).not.toHaveBeenCalled();
  });

  it("lot 4 : l'apporteur lit « Nous écrirons à {prénom}… » seulement si l'envoi automatique est programmé", async () => {
    h.declarer.mockResolvedValue({ ok: true, contactAuto: true });
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    remplir(container);
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    expect(
      await screen.findByText(/Nous écrirons à .+ dans les prochaines heures, de votre part\./),
    ).toBeTruthy();
    cleanup();
    h.declarer.mockResolvedValue({ ok: true });
    const autre = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    remplir(autre.container);
    fireEvent.submit(autre.container.querySelector("form") as HTMLFormElement);
    await screen.findByText(TEXTES_DECL.confirmationTitre);
    expect(autre.container.textContent).not.toContain("Nous écrirons");
  });

  it("coupure réseau : message « connexion perdue », saisie conservée", async () => {
    h.declarer.mockRejectedValue(new Error("Failed to fetch"));
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    remplir(container);
    const siren = container.querySelector('input[name="siret"]') as HTMLInputElement;
    const form = container.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);
    expect(await screen.findByText(TEXTES.connexionPerdue)).toBeTruthy();
    await waitFor(() => expect(siren.value).toBe("73282932000074"));
  });

  it("date du contact : plafond en heure de Paris (1er janvier 00 h 30 à Paris = 31/12 en UTC)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T23:30:00Z"));
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    const date = container.querySelector('input[type="date"]') as HTMLInputElement;
    expect(date.max).toBe("2027-01-01");
  });
});

describe("[E9c] DeclarationEntreprise pré-remplie depuis une demande", () => {
  const PREREMPLI = {
    demandeId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    siret: "73282932000074",
    denomination: "Boulangerie Martin",
    personneNom: "Claire Durand",
    personneEmail: "claire@exemple.fr",
    personneTelephone: "0612345678",
  };

  it("les champs de l'entreprise et de la personne sont remplis ; la date du contact reste VIDE", () => {
    const { container } = render(
      <DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} prerempli={PREREMPLI} />,
    );
    const val = (nom: string) =>
      (container.querySelector(`input[name="${nom}"]`) as HTMLInputElement).value;
    expect(val("siret")).toBe("73282932000074");
    expect(val("denomination")).toBe("Boulangerie Martin");
    // Un nom unique n'est jamais deviné en prénom + nom : l'apporteur écrit les deux.
    expect(val("personnePrenom")).toBe("");
    expect(val("personneNomFamille")).toBe("");
    expect(val("personneEmail")).toBe("claire@exemple.fr");
    expect(val("personneTelephone")).toBe("0612345678");
    expect(val("dateContact")).toBe("");
  });

  it("à l'envoi, `demandeId` part avec le formulaire", async () => {
    h.declarer.mockResolvedValue({ ok: true });
    const { container } = render(
      <DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} prerempli={PREREMPLI} />,
    );
    remplir(container);
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(h.declarer).toHaveBeenCalledTimes(1));
    const fd = h.declarer.mock.calls[0]![0] as FormData;
    expect(fd.get("demandeId")).toBe(PREREMPLI.demandeId);
  });

  it("sans pré-remplissage : aucun `demandeId` dans l'envoi", async () => {
    h.declarer.mockResolvedValue({ ok: true });
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    remplir(container);
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(h.declarer).toHaveBeenCalledTimes(1));
    expect((h.declarer.mock.calls[0]![0] as FormData).get("demandeId")).toBeNull();
  });
});

describe("champs obligatoires : prénom, nom, SIRET, adresse, poste, ligne directe ou portable", () => {
  const rendre = () =>
    render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />).container;

  it("chaque champ est présent, obligatoire, avec le bon libellé", () => {
    const c = rendre();
    for (const nom of [
      "siret",
      "adresseRue",
      "adresseCodePostal",
      "adresseVille",
      "personnePrenom",
      "personneNomFamille",
      "personneFonction",
      "personneEmail",
    ]) {
      const champ = c.querySelector(`input[name="${nom}"]`) as HTMLInputElement;
      expect(champ, nom).toBeTruthy();
      expect(champ.required, nom).toBe(true);
    }
    expect(c.querySelector('input[name="personneNom"]')).toBeNull();
    const tel = c.querySelector('input[name="personneTelephone"]') as HTMLInputElement;
    expect(tel.required).toBe(false);
    expect(c.textContent).toContain("Téléphone (facultatif)");
    expect(c.textContent).toContain("Prénom");
  });

  it("un champ manquant est refusé dans le navigateur : le serveur n'est pas appelé", async () => {
    const c = rendre();
    for (const [nom, message] of [
      ["adresseRue", /adresse de l'entreprise/],
      ["personnePrenom", /prénom/],
      ["personneNomFamille", /nom de famille/],
      ["personneFonction", /poste/],
      ["adresseCodePostal", /5 chiffres/],
    ] as const) {
      remplir(c, { [nom]: "" });
      fireEvent.submit(c.querySelector("form")!);
      expect((await screen.findByRole("alert")).textContent, nom).toMatch(message);
    }
    expect(h.declarer).not.toHaveBeenCalled();
  });

  it("un téléphone mal tapé est refusé dans le navigateur", async () => {
    const c = rendre();
    remplir(c, { personneTelephone: "06 39" });
    fireEvent.submit(c.querySelector("form")!);
    expect((await screen.findByRole("alert")).textContent).toMatch(/numéro n'est pas valide/);
    expect(h.declarer).not.toHaveBeenCalled();
  });

  it("déclaration complète : tout part au serveur, séparé, avec l'origine « saisie »", async () => {
    h.declarer.mockResolvedValue({ ok: true });
    const c = rendre();
    remplir(c, { dateContact: "2026-01-02" });
    fireEvent.submit(c.querySelector("form")!);
    await waitFor(() => expect(h.declarer).toHaveBeenCalledTimes(1));
    const fd = h.declarer.mock.calls[0]![0] as FormData;
    expect(fd.get("personnePrenom")).toBe("Claire");
    expect(fd.get("personneNomFamille")).toBe("Durand");
    expect(fd.get("adresseRue")).toBe("12 rue des Fleurs");
    expect(fd.get("adresseCodePostal")).toBe("75001");
    expect(fd.get("adresseOrigine")).toBe("saisie");
  });

  it("le SIRET pré-remplit l'adresse du registre (modifiable) : origine « registre », puis « modifiee »", async () => {
    h.rechercher.mockResolvedValue({
      ok: true,
      denomination: "BOULANGERIE MARTIN",
      adresse: { rue: "1 RUE DU REGISTRE", codePostal: "69001", ville: "LYON" },
    });
    h.declarer.mockResolvedValue({ ok: true });
    const c = rendre();
    const val = (nom: string) =>
      (c.querySelector(`input[name="${nom}"]`) as HTMLInputElement).value;
    const siret = c.querySelector('input[name="siret"]') as HTMLInputElement;
    fireEvent.change(siret, { target: { value: "73282932000074" } });
    fireEvent.blur(siret);
    await waitFor(() => expect(val("adresseRue")).toBe("1 RUE DU REGISTRE"));
    expect(val("adresseCodePostal")).toBe("69001");
    expect(val("adresseVille")).toBe("LYON");
    // Reprise telle quelle : « registre ».
    remplir(c, {
      adresseRue: "1 RUE DU REGISTRE",
      adresseCodePostal: "69001",
      adresseVille: "LYON",
    });
    fireEvent.submit(c.querySelector("form")!);
    await waitFor(() => expect(h.declarer).toHaveBeenCalledTimes(1));
    expect((h.declarer.mock.calls[0]![0] as FormData).get("adresseOrigine")).toBe("registre");
  });

  it("le SIRET change après le pré-remplissage : l'adresse n'est plus celle du registre, origine « saisie »", async () => {
    h.rechercher.mockResolvedValue({
      ok: true,
      denomination: "BOULANGERIE MARTIN",
      adresse: { rue: "1 RUE DU REGISTRE", codePostal: "69001", ville: "LYON" },
    });
    h.declarer.mockResolvedValue({ ok: true });
    const c = rendre();
    const val = (nom: string) =>
      (c.querySelector(`input[name="${nom}"]`) as HTMLInputElement).value;
    const siret = c.querySelector('input[name="siret"]') as HTMLInputElement;
    fireEvent.change(siret, { target: { value: "73282932000074" } });
    fireEvent.blur(siret);
    await waitFor(() => expect(val("adresseRue")).toBe("1 RUE DU REGISTRE"));
    fireEvent.change(siret, { target: { value: "73282932000082" } });
    remplir(c, {
      adresseRue: "1 RUE DU REGISTRE",
      adresseCodePostal: "69001",
      adresseVille: "LYON",
    });
    fireEvent.submit(c.querySelector("form")!);
    await waitFor(() => expect(h.declarer).toHaveBeenCalledTimes(1));
    expect((h.declarer.mock.calls[0]![0] as FormData).get("adresseOrigine")).toBe("saisie");
  });

  it("adresse du registre retouchée par l'apporteur : origine « modifiee »", async () => {
    h.rechercher.mockResolvedValue({
      ok: true,
      denomination: "BOULANGERIE MARTIN",
      adresse: { rue: "1 RUE DU REGISTRE", codePostal: "69001", ville: "LYON" },
    });
    h.declarer.mockResolvedValue({ ok: true });
    const c = rendre();
    const siret = c.querySelector('input[name="siret"]') as HTMLInputElement;
    fireEvent.change(siret, { target: { value: "73282932000074" } });
    fireEvent.blur(siret);
    await waitFor(() =>
      expect((c.querySelector('input[name="adresseRue"]') as HTMLInputElement).value).toBe(
        "1 RUE DU REGISTRE",
      ),
    );
    remplir(c, { adresseRue: "3 RUE CORRIGEE", adresseCodePostal: "69001", adresseVille: "LYON" });
    fireEvent.submit(c.querySelector("form")!);
    await waitFor(() => expect(h.declarer).toHaveBeenCalledTimes(1));
    expect((h.declarer.mock.calls[0]![0] as FormData).get("adresseOrigine")).toBe("modifiee");
  });

  it("registre muet : l'apporteur écrit l'adresse, la déclaration n'est jamais bloquée", async () => {
    h.rechercher.mockResolvedValue({ ok: false });
    h.declarer.mockResolvedValue({ ok: true });
    const c = rendre();
    const siret = c.querySelector('input[name="siret"]') as HTMLInputElement;
    fireEvent.change(siret, { target: { value: "73282932000074" } });
    fireEvent.blur(siret);
    await waitFor(() => expect(h.rechercher).toHaveBeenCalled());
    remplir(c);
    fireEvent.submit(c.querySelector("form")!);
    await waitFor(() => expect(h.declarer).toHaveBeenCalledTimes(1));
    expect((h.declarer.mock.calls[0]![0] as FormData).get("adresseOrigine")).toBe("saisie");
  });

  it("textes du formulaire à 18 px minimum, sans « ! » ni « garanti », jamais « Axion-IA » seul", async () => {
    const { readFileSync } = await import("node:fs");
    const dossier = "src/app/apporteur/dossier/[id]/[jeton]/";
    const code = readFileSync(`${dossier}DeclarationEntreprise.tsx`, "utf8");
    const tailles = [...code.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect(tailles.length).toBeGreaterThan(5);
    expect(Math.min(...tailles)).toBeGreaterThanOrEqual(18);
    expect(code).not.toMatch(/text-(?:xs|sm)\b/);
    const textes = readFileSync(`${dossier}textes-declaration.ts`, "utf8");
    expect(textes).not.toMatch(/garanti/i);
    expect(textes).not.toMatch(/!/);
    expect(textes).not.toMatch(/Axion-IA(?!\.com)/);
  });
});

describe("IMP-12 : case obligatoire bloquante", () => {
  it("sans la case : message à côté de la case, case en erreur, aucun envoi ; cocher efface l'erreur", async () => {
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    remplir(container, { prevenue: "non" });
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    const caseA = container.querySelector('input[name="prevenue"]') as HTMLInputElement;
    expect(await screen.findByText(/Cochez la case/)).toBeTruthy();
    expect(caseA.getAttribute("aria-invalid")).toBe("true");
    expect(h.declarer).not.toHaveBeenCalled();
    fireEvent.click(caseA);
    expect(caseA.getAttribute("aria-invalid")).toBe("false");
    expect(screen.queryByText(/Cochez la case/)).toBeNull();
  });
});

describe("confirmation selon la place de la liste", () => {
  async function envoyer(replie: boolean) {
    h.declarer.mockResolvedValue({ ok: true });
    const { container } = render(
      <DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} replie={replie} />,
    );
    remplir(container);
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(h.declarer).toHaveBeenCalledTimes(1));
    await screen.findByText(TEXTES_DECL.confirmationTitre);
    return container.textContent ?? "";
  }
  it("liste au-dessus (replie) : « plus haut, avec son état »", async () => {
    const t = await envoyer(true);
    expect(t).toContain(TEXTES_DECL.confirmationLigneListeDessus);
    expect(t).toContain("« Vos déclarations », plus haut");
    expect(t).not.toContain(TEXTES_DECL.confirmationLigne);
  });
  it("liste en dessous (sans déclaration) : « ci-dessous », texte inchangé", async () => {
    const t = await envoyer(false);
    expect(t).toContain(TEXTES_DECL.confirmationLigne);
    expect(t).not.toContain(TEXTES_DECL.confirmationLigneListeDessus);
  });
  it("sans déclaration : l'explication n'est pas repliée", () => {
    const { container } = render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} />);
    expect(container.querySelector("details")).toBeNull();
    expect(container.textContent).toContain("Comment ça se passe");
  });
});

describe("EN-B6 : « Déclarer » depuis le carnet, avec SIRET et ville", () => {
  const CARNET = { siret: "73282932000074", denomination: "Boulangerie Martin", ville: "Lyon" };
  const REGISTRE = {
    ok: true,
    denomination: "BOULANGERIE MARTIN",
    adresse: { rue: "12 rue des Fleurs", codePostal: "69002", ville: "LYON" },
  };
  const champDe = (c: HTMLElement, nom: string) =>
    c.querySelector(`input[name="${nom}"]`) as HTMLInputElement;
  const rendreCarnet = (carnet = CARNET) =>
    render(<DeclarationEntreprise id="i" jeton="j" lignesComment={ACTUEL} depuisCarnet={carnet} />)
      .container;

  it("la recherche part à l'ouverture et remplit l'adresse malgré la ville du carnet", async () => {
    h.rechercher.mockResolvedValue(REGISTRE);
    const c = rendreCarnet();
    await waitFor(() => expect(champDe(c, "adresseRue").value).toBe("12 rue des Fleurs"));
    expect(h.rechercher).toHaveBeenCalledWith("i", "j", CARNET.siret);
    expect(champDe(c, "adresseCodePostal").value).toBe("69002");
    expect(champDe(c, "adresseVille").value).toBe("LYON");
    expect(champDe(c, "denomination").value).toBe(CARNET.denomination);
  });

  it("une ville corrigée par l'apporteur n'est jamais écrasée", async () => {
    let repondre!: (r: unknown) => void;
    h.rechercher.mockReturnValue(new Promise((ok) => (repondre = ok)));
    const c = rendreCarnet();
    await waitFor(() => expect(h.rechercher).toHaveBeenCalledTimes(1));
    fireEvent.change(champDe(c, "adresseVille"), { target: { value: "Villeurbanne" } });
    await act(async () => repondre(REGISTRE));
    expect(champDe(c, "adresseVille").value).toBe("Villeurbanne");
    expect(champDe(c, "adresseRue").value).toBe("");
  });

  it("SIRET changé avant la réponse : l'adresse de l'ancien n'est pas posée", async () => {
    let repondre!: (r: unknown) => void;
    h.rechercher.mockReturnValue(new Promise((ok) => (repondre = ok)));
    const c = rendreCarnet();
    await waitFor(() => expect(h.rechercher).toHaveBeenCalledTimes(1));
    fireEvent.change(champDe(c, "siret"), { target: { value: "35600000000048" } });
    await act(async () => repondre(REGISTRE));
    expect(champDe(c, "adresseRue").value).toBe("");
    expect(champDe(c, "adresseVille").value).toBe("Lyon");
  });

  it("registre en panne à l'ouverture : la ville du carnet reste", async () => {
    h.rechercher.mockRejectedValue(new Error("coupure"));
    const c = rendreCarnet();
    await waitFor(() => expect(h.rechercher).toHaveBeenCalledTimes(1));
    expect(champDe(c, "adresseVille").value).toBe("Lyon");
  });

  it("sans SIRET au carnet : aucune recherche à l'ouverture", async () => {
    rendreCarnet({ ...CARNET, siret: "" });
    await act(() => new Promise((ok) => setTimeout(ok, 10)));
    expect(h.rechercher).not.toHaveBeenCalled();
  });
});
