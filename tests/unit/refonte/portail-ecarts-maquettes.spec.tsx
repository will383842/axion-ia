/**
 * Portail 2027 et espace ressources, derniers écarts avec les maquettes (27/12/2026). Un bloc par point, puis la preuve
 * que rien ne change sans l'habillage 2027.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  enquete: vi.fn(),
  acces: vi.fn(),
  lien: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/enquete-public", () => ({
  soumettreEnqueteEntrepriseAction: m.enquete,
}));
vi.mock("@/server/actions/qualiopi/portail", () => ({ demanderAccesPortailAction: m.acces }));
vi.mock("@/server/actions/ressources/auth.actions", () => ({
  sendRessourcesMagicLinkAction: m.lien,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { Connexion2027 } from "@/app/[locale]/espace-ressources/connexion/_v2027/Connexion";
import { RessourcesLoginForm } from "@/components/espace-ressources/RessourcesLoginForm";
import { DemanderAccesForm } from "@/components/portail/DemanderAccesForm";
import { EmargementForm, type CreneauAffiche } from "@/components/portail/EmargementForm";
import { etiqueter2027 } from "@/components/portail/EtiquetteEmargement2027";
import { EnqueteEntrepriseForm } from "@/components/portail/EnqueteEntrepriseForm";
import { REFONTE } from "@/lib/refonte/pages";

const lire = (f: string) => readFileSync(resolve(process.cwd(), f), "utf8");
const css = (f: string) =>
  lire(`public/refonte/${f}.css`)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

const creneau = (id: string, etat: CreneauAffiche["etat"]): CreneauAffiche => ({
  id,
  jourLisible: `jour ${id}`,
  demiJourneeLisible: "la matinée",
  horaires: "9h00-17h00",
  formateurNom: "Formateur Exemple",
  etat,
  mentions: [`Mention entière du créneau ${id}.`, "Seconde mention."],
  mentionVersion: "v3",
});
const CRENEAUX = [
  creneau("a", "deja_signe"),
  creneau("b", "clos"),
  creneau("c", "signable"),
  creneau("d", "signable"),
  creneau("e", "pas_encore_commence"),
];
const signer = vi.fn();
const UNE_SEULE = CRENEAUX.filter((c) => c.id !== "d");
const emargement = (v2027?: boolean, creneaux = CRENEAUX) =>
  render(
    <EmargementForm
      token="t"
      stagiaireNom="Prénom Nom"
      formationIntitule="Formation IA"
      organisme="Organisme Exemple"
      creneaux={v2027 ? creneaux.map(etiqueter2027) : creneaux}
      signerAction={signer}
      {...(v2027 === undefined ? {} : { v2027 })}
    />,
  );
const lignes = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>("li")];

beforeEach(() => {
  vi.clearAllMocks();
  signer.mockResolvedValue({ ok: true, signatureId: "s" });
  m.enquete.mockResolvedValue({ ok: true });
  m.acces.mockResolvedValue({ ok: true });
  // Un objet neuf à chaque réponse, comme une vraie action serveur.
  m.lien.mockImplementation(async () => ({
    ok: true,
    message: "Si un accès correspond à cette adresse…",
  }));
});

describe("1. D8 : ni en-tête public ni élément public collant sur le portail 2027", () => {
  const nav = css("nav-2027");
  const regle =
    /body:has\(\.p27\[data-page="portail"\]\) :is\(([^{]*)\) \{ display: none !important; \}/.exec(
      nav,
    )?.[1] ?? "";

  it("tout ce qui se colle à l'écran est masqué, avec le repère propre au portail 2027", () => {
    for (const s of [
      '[data-chrome="entete-public"]',
      ".nv-drawer",
      ".nv-scrim",
      "[data-cookies-2027]",
      "[data-bulle-discussion]",
      ".barre-mobile",
    ])
      expect(regle, s).toContain(s);
    // Jamais le crochet commun : l'ancien portail le porte aussi et garde son en-tête.
    expect(nav).not.toMatch(/\.portail-layout\)[^{]*(entete-public|nv-|cookies|bulle)/);
  });

  it("chaque sélecteur vise un élément qui existe, et le repère est posé par le cadre 2027", () => {
    expect(lire("src/components/nav/v2027/HeaderV2027.tsx")).toContain(
      'data-chrome="entete-public"',
    );
    const tiroir = lire("src/components/nav/v2027/MobileNavTiroir.tsx");
    expect(tiroir).toContain('className="nv-scrim"');
    expect(tiroir).toContain('className="nv-drawer"');
    expect(lire("src/components/equipe/BarreContact.tsx")).toMatch(
      /className="[^"]*\bbarre-mobile\b/,
    );
    expect(lire("src/components/analytics/CookieConsent.tsx")).toContain("data-cookies-2027");
    expect(lire("src/components/chatbot/ChatWidget.tsx")).toContain("data-bulle-discussion");
    expect(lire("src/components/pages-2027/socle/CadrePage2027.tsx")).toContain("data-page={cle}");
    const pieces = lire("src/app/[locale]/portail/_v2027/pieces.tsx");
    expect(pieces.match(/<CadrePage2027 cle="portail">/g)).toHaveLength(2);
  });

  it("chaque châssis garde le retour au site et le lien d'évitement", () => {
    const pieces = lire("src/app/[locale]/portail/_v2027/pieces.tsx");
    expect(pieces).toMatch(/className="logo" href="\/fr"/);
    expect(pieces.match(/<Logo \/>/g)).toHaveLength(2);
    expect(pieces.match(/className="skip" href="#contenu"/g)).toHaveLength(2);
    expect(regle).not.toMatch(/skip/);
  });
});

describe("2. émargement : étiquettes d'état et demi-journée ouverte d'avance", () => {
  it("chaque demi-journée porte l'étiquette de son état", () => {
    const { container } = emargement(true);
    expect(lignes(container).map((l) => l.querySelector(".tag")?.textContent)).toEqual([
      "Signée",
      "Fermée",
      "À signer",
      "À signer",
      "Pas encore commencé",
    ]);
  });

  it("une seule à signer : elle est ouverte, avec ses mentions entières", () => {
    const { container } = emargement(true, UNE_SEULE);
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
    const ouverte = lignes(container)[2]!;
    expect(ouverte.hasAttribute("data-ouvert")).toBe(true);
    expect(within(ouverte).getByText("Mention entière du créneau c.")).toBeTruthy();
    expect(within(ouverte).getByText("Seconde mention.")).toBeTruthy();
    // Ouvrir n'est pas signer : rien n'est envoyé, le bouton reste inactif.
    expect(signer).not.toHaveBeenCalled();
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Valider ma signature" }).disabled,
    ).toBe(true);
  });

  it("🔴 plusieurs à signer : aucune ne s'ouvre seule, la personne choisit sa demi-journée", () => {
    const { container } = emargement(true);
    expect(container.querySelector("[data-ouvert],canvas")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Signer" })).toHaveLength(2);
    fireEvent.click(within(lignes(container)[3]!).getByRole("button", { name: "Signer" }));
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
    expect(lignes(container)[3]!.hasAttribute("data-ouvert")).toBe(true);
  });

  it("aucune à signer : rien ne s'ouvre", () => {
    const { container } = render(
      <EmargementForm
        token="t"
        stagiaireNom="P"
        formationIntitule="F"
        organisme="O"
        creneaux={[creneau("a", "deja_signe"), creneau("b", "clos")]}
        signerAction={signer}
        v2027
      />,
    );
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("🔴 ce qui est envoyé est identique avec et sans l'habillage 2027", async () => {
    for (const v2027 of [true, false]) {
      const { container, unmount } = emargement(v2027);
      const ligne = lignes(container)[2]!;
      fireEvent.click(within(ligne).getByRole("button", { name: "Signer" }));
      fireEvent.click(within(ligne).getByRole("button", { name: /sans tracer/ }));
      fireEvent.click(within(ligne).getByRole("checkbox"));
      fireEvent.change(within(ligne).getByRole("textbox"), { target: { value: "Prénom Nom" } });
      fireEvent.click(within(ligne).getByRole("button", { name: "Valider ma signature" }));
      await waitFor(() => expect(container.querySelector("[data-ouvert],canvas")).toBeNull());
      unmount();
    }
    expect(signer).toHaveBeenCalledTimes(2);
    expect(signer.mock.calls[0]).toEqual(signer.mock.calls[1]);
    expect(signer.mock.calls[0]![0]).toEqual({
      token: "t",
      creneauId: "c",
      methode: "confirmation_accessible",
      nomConfirme: "Prénom Nom",
      mentionVersionAffichee: "v3",
    });
  });
});

describe("3. enquête : cinq cases côte à côte", () => {
  it("mêmes champs, mêmes noms lus, même valeur envoyée", async () => {
    const { container } = render(<EnqueteEntrepriseForm token="t" v2027 />);
    const cases = [...container.querySelectorAll<HTMLInputElement>(".note-r input[name=note]")];
    expect(cases.map((c) => [c.type, c.value])).toEqual(
      ["1", "2", "3", "4", "5"].map((v) => ["radio", v]),
    );
    expect(container.querySelector(".note-r")?.nextElementSibling?.textContent).toBe(
      "Pas du tout satisfaitTrès satisfait",
    );
    fireEvent.click(screen.getByRole("radio", { name: "4 : Satisfait" }));
    fireEvent.click(screen.getByRole("button", { name: "Envoyer notre avis" }));
    await waitFor(() => expect(m.enquete).toHaveBeenCalledWith({ token: "t", noteGlobale: 4 }));
  });

  it("la feuille du portail pose les cases sur une ligne, avec la note choisie et le focus visibles", () => {
    const f = css("pages/portail");
    expect(f).toContain("grid-template-columns:repeat(5,minmax(0,1fr))");
    expect(f).toMatch(/\.note-r>label:has\(:checked\)\{background:var\(--tc\)/);
    expect(f).toMatch(/\.note-r>label:has\(:focus-visible\)\{outline:3px/);
    // La case doit rester le repère de son bouton radio invisible : sinon les cinq radios couvrent la page.
    // La règle suit directement la fin d'une autre : un texte parasite devant elle la rendrait invalide.
    expect(f).toMatch(/\} ?\.esp \.reprise \.note-r>label:has\(>input\)\{position:relative;/);
  });

  it("aucune marque de fusion Git ne reste dans les feuilles touchées", () => {
    for (const f of ["nav-2027", "pages/portail", "pages/ressources-attestation"])
      expect(lire(`public/refonte/${f}.css`), f).not.toMatch(/^(<{7}|={7}|>{7})/m);
  });
});

describe("4. demander un accès : « Saisir une autre adresse »", () => {
  it("revient à un champ vide qui prend le focus ; le message ne dit rien de l'adresse", async () => {
    render(<DemanderAccesForm v2027 />);
    const envoyer = async (email: string) => {
      fireEvent.change(screen.getByLabelText("Votre adresse e-mail"), { target: { value: email } });
      fireEvent.click(screen.getByRole("button", { name: /Recevoir/ }));
      const statut = await screen.findByRole("status");
      await waitFor(() => expect(document.activeElement).toBe(statut));
      const texte = statut.textContent;
      fireEvent.click(screen.getByRole("button", { name: "Saisir une autre adresse" }));
      const champ = screen.getByLabelText<HTMLInputElement>("Votre adresse e-mail");
      expect(champ.value).toBe("");
      await waitFor(() => expect(document.activeElement).toBe(champ));
      return texte;
    };
    const connue = await envoyer("a@example.test");
    m.acces.mockRejectedValueOnce(new Error("panne"));
    const inconnue = await envoyer("b@example.test");
    expect(inconnue).toBe(connue);
    expect(connue).toContain("Si un espace est associé à cette adresse");
    expect(connue).not.toContain("example.test");
  });
});

describe("5. connexion à l'espace ressources : « Votre lien est parti »", () => {
  const demander = (email: string) => {
    fireEvent.change(screen.getByLabelText("Votre adresse e-mail"), { target: { value: email } });
    fireEvent.click(screen.getByRole("button", { name: "Recevoir mon lien" }));
  };

  it("un seul écran, un seul titre, le message de l'action ; puis une autre adresse", async () => {
    render(<Connexion2027 lienInvalide />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Accéder à mes ressources");
    demander("a@example.test");
    const titre = await screen.findByRole("heading", { level: 1, name: "Votre lien est parti" });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(titre));
    const suite = screen.getByText("Si un accès correspond à cette adresse…");
    expect(titre.getAttribute("aria-describedby")).toBe(suite.id);
    expect(document.body.textContent).not.toContain("a@example.test");

    fireEvent.click(screen.getByRole("button", { name: "Saisir une autre adresse" }));
    const champ = screen.getByLabelText<HTMLInputElement>("Votre adresse e-mail");
    expect(champ.value).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(champ));
    expect(screen.queryByRole("alert")).toBeNull();

    // Un second envoi rouvre bien l'écran.
    demander("b@example.test");
    await screen.findByRole("heading", { level: 1, name: "Votre lien est parti" });
  });

  it("le titre qui prend le focus ne passe pas sous l'en-tête collant du site", () => {
    expect(css("pages/ressources-attestation")).toMatch(
      /\.et-t\[tabindex\]\{scroll-margin-top:calc\(var\(--header-total-h/,
    );
  });

  it("un refus reste sous le formulaire", async () => {
    m.lien.mockResolvedValue({ ok: false, message: "Adresse e-mail invalide." });
    render(<Connexion2027 lienInvalide={false} />);
    demander("a@example.test");
    expect((await screen.findByRole("alert")).textContent).toBe("Adresse e-mail invalide.");
    expect(screen.queryByText("Votre lien est parti")).toBeNull();
  });
});

describe("🔴 sans l'habillage 2027, rien ne change", () => {
  it("la clé du portail est allumée (lot 13) : l'ancien rendu ne sert plus qu'au retour en arrière", () => {
    expect(REFONTE.pages.portail).toBe("nouvelle");
  });

  it("émargement : rien d'ouvert, anciens libellés, aucune étiquette", () => {
    const { container } = emargement();
    expect(container.querySelector("canvas,.tag,[data-ouvert]")).toBeNull();
    expect(screen.getByText("Signé")).toBeTruthy();
    expect(screen.getByText("Terminée, signature fermée. Prévenez votre organisme.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Signer" })).toHaveLength(2);
    expect(container.textContent).not.toMatch(/À signer|Fermée|régulariser/);
    expect(lire("src/app/[locale]/portail/emarger/[token]/page.tsx")).toContain(
      "creneaux={habillage2027 ? creneaux.map(etiqueter2027) : creneaux}",
    );
  });

  it("enquête : cinq lignes avec leur libellé", () => {
    const { container } = render(<EnqueteEntrepriseForm token="t" />);
    expect(container.querySelector(".note-r,.rate-e")).toBeNull();
    expect(screen.getByText("5 : Très satisfait")).toBeTruthy();
  });

  it("demande d'accès et connexion : message seul, aucun bouton, aucun focus déplacé", async () => {
    const { unmount } = render(<DemanderAccesForm />);
    fireEvent.change(screen.getByLabelText("Votre adresse e-mail"), {
      target: { value: "a@example.test" },
    });
    fireEvent.click(screen.getByRole("button"));
    const statut = await screen.findByRole("status");
    expect(statut.hasAttribute("tabindex")).toBe(false);
    expect(screen.queryByRole("button")).toBeNull();
    unmount();

    render(<RessourcesLoginForm />);
    fireEvent.change(screen.getByLabelText("Votre adresse e-mail professionnelle"), {
      target: { value: "a@example.test" },
    });
    fireEvent.click(screen.getByRole("button"));
    await screen.findByText("Si un accès correspond à cette adresse…");
    expect(screen.queryByText("Votre lien est parti")).toBeNull();
    expect(screen.getByRole("button", { name: "Recevoir mon lien de connexion" })).toBeTruthy();
  });

  it("l'habillage n'est demandé aux formulaires que sous la clé", () => {
    const P = "src/app/[locale]/portail";
    expect(lire(`${P}/emarger/[token]/page.tsx`)).toMatch(
      /habillage2027 = await pageNouvelle\("portail", "fr"\)[\s\S]*v2027=\{habillage2027\}/,
    );
    const enquete = lire(`${P}/enquete/[token]/page.tsx`);
    expect(enquete.match(/<EnqueteEntrepriseForm[^>]*>/g)).toEqual([
      "<EnqueteEntrepriseForm token={token} v2027 />",
      "<EnqueteEntrepriseForm token={token} />",
    ]);
    expect(lire(`${P}/demander-acces/page.tsx`).match(/<DemanderAccesForm[^>]*>/g)).toEqual([
      "<DemanderAccesForm v2027 />",
      "<DemanderAccesForm />",
    ]);
  });
});
