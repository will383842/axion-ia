// Les textes d'argent disent la règle du contrat de CHAQUE personne (audit d'argent n° 1, 8, 10, 12, 13, 14
// et 19). Aucun calcul n'est touché ici : seulement ce qui est écrit.
import { readFileSync } from "node:fs";
import path from "node:path";
import { render } from "@react-email/components";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fonctionnementSelon,
  COPY_ISSUE_ECHANGE,
} from "@/lib/email/templates/apporteur-issue-echange";
import {
  ApporteurContratSigneEmail,
  ApporteurNonCommissionneEmail,
  COPY_DEMARRAGE,
} from "@/lib/email/templates/apporteur-demarrage";
import { ApporteurPresentationRecueRendezVousEmail } from "@/lib/email/templates/apporteur-presentation-recue-rendez-vous";

import { articleProduitsNouveaux } from "../article-produits-nouveaux";
import { departDepuisDossier, departPropose } from "../depart-six-mois";
import { FICHE_COMMENT_CA_SE_PASSE, FICHE_DEVENIR_APPORTEUR } from "../fiches-rejoindre-textes";
import { grilleDeReference } from "../grille-reference";
import { ficheAideMemoire } from "../supports/fiches/aide-memoire";

const texte = async (el: React.ReactElement) =>
  (await render(el, { plainText: true })).replace(/\s+/g, " ");

afterEach(() => vi.unstubAllEnvs());

describe("n° 1 : le point de départ des 6 mois suit le contrat", () => {
  it("2.11 et suivants : réservation ; 2.8 et 2.9 : rendez-vous ; sinon : le contrat", () => {
    expect(departDepuisDossier({ contratSigne2_11: true, contratDepuis2_8: true })).toBe(
      "reservation",
    );
    expect(departDepuisDossier({ contratDepuis2_8: true })).toBe("rendez_vous");
    expect(departDepuisDossier({})).toBe("contrat");
  });

  it("sans contrat : la règle de celui qu'on ferait signer", () => {
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "false");
    expect(departPropose()).toBe("rendez_vous");
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "true");
    expect(departPropose()).toBe("reservation");
  });

  const mail = (departSixMois?: string) =>
    texte(
      <ApporteurContratSigneEmail
        locale="fr"
        payload={{ regleRendezVous: true, ...(departSixMois ? { departSixMois } : {}) }}
      />,
    );

  it("e-mail « contrat signé »", async () => {
    const reservation = await mail("reservation");
    expect(reservation).toContain("qui suivent cette réservation ou cette commande");
    expect(reservation).not.toContain("compte comme tenu");
    expect(await mail("rendez_vous")).toContain("qui suivent ce rendez-vous ou cette commande");
    const inconnu = await mail();
    expect(inconnu).toContain("la durée écrite dans votre contrat");
    expect(inconnu).not.toContain("qui suivent ce");
    expect(inconnu).not.toContain("qui suivent cette");
  });

  it("e-mail « entreprise bien reçue »", async () => {
    const rendre = (departSixMois: string) =>
      texte(<ApporteurPresentationRecueRendezVousEmail locale="fr" payload={{ departSixMois }} />);
    const reservation = await rendre("reservation");
    expect(reservation).toContain("partent du jour de la réservation");
    expect(reservation).not.toContain("compte comme tenu");
    expect(await rendre("rendez_vous")).toContain("partent alors du jour de ce rendez-vous");
    const inconnu = await rendre("contrat");
    expect(inconnu).toContain("la durée écrite dans votre contrat");
    expect(inconnu).not.toContain("compte comme tenu");
  });

  it("e-mail « retenu » et aide-mémoire", () => {
    const lignes = COPY_ISSUE_ECHANGE.fr.retenu.fonctionnement;
    expect(fonctionnementSelon(lignes, "reservation", "fr")[1]).toContain("cette réservation");
    expect(fonctionnementSelon(lignes, "rendez_vous", "fr")).toBe(lignes);
    const pas = (d?: "reservation" | "rendez_vous") =>
      ficheAideMemoire("30/12/2026", d).parcours.pas[2]!.texte;
    expect(pas("reservation")).toContain("Dès sa réservation");
    expect(pas("rendez_vous")).toContain("Dès qu’il a eu lieu");
    expect(pas()).toContain("la durée écrite dans votre contrat");
  });

  it("fiches « Rejoindre » : suivent le contrat proposé", () => {
    const lire = () => JSON.stringify([FICHE_DEVENIR_APPORTEUR.verso, FICHE_COMMENT_CA_SE_PASSE]);
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "true");
    expect(lire()).toContain("à compter de la réservation du rendez-vous");
    expect(lire()).toContain("ce premier rendez-vous est réservé");
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "false");
    expect(lire()).not.toContain("réservation du rendez-vous");
  });
});

describe("n° 8, 10, 12, 14 : la grille et les fiches disent ce que dit le contrat", () => {
  it("audits vendus seuls, mise en service, sommes non commissionnées", () => {
    const grille = JSON.stringify(grilleDeReference());
    expect(grille).toContain("d'un audit vendu seul");
    expect(grille).toContain("des frais de mise en service et des ventes en une fois");
    for (const nom of ["Abonnements", "Hébergement", "Licences"])
      expect(grille).toContain(`["${nom}","Aucune"]`);
    expect(grille).not.toContain("A1.5 ci-dessous");
  });

  it("« toute commande » est limitée à la grille ; prix et parrainage exacts", () => {
    const fiches = JSON.stringify([FICHE_DEVENIR_APPORTEUR, FICHE_COMMENT_CA_SE_PASSE]);
    expect(fiches).toContain("toute commande d'une prestation de votre grille");
    expect(fiches).toContain("prix ferme en France métropolitaine");
    expect(fiches).not.toContain("le même pour toutes les entreprises");
    expect(fiches).toContain("mois qui suivent la signature de son contrat");
    expect(COPY_DEMARRAGE.contratSigne.ensuiteSilence.join(" ")).not.toContain("outes ses");
  });
});

describe("n° 13 : le bon article", () => {
  it("A1.8 depuis la 2.8, A1.7 avant, aucun numéro si le contrat est illisible", async () => {
    expect(articleProduitsNouveaux({ version: "2.11" })).toBe("annexe 1, A1.8");
    expect(articleProduitsNouveaux({ version: "2.6" })).toBe("annexe 1, A1.7");
    expect(articleProduitsNouveaux(null)).toBe("annexe 1");
    const t = await texte(<ApporteurNonCommissionneEmail locale="fr" payload={{}} />);
    expect(t).toContain("votre contrat (annexe 1)");
  });
});

describe("n° 19 : la trame d'échange", () => {
  it("dit la réservation et ne promet plus de confirmation par l'entreprise", () => {
    const trame = readFileSync(
      path.join(process.cwd(), "docs/imprimes/trame-echange-apporteur.html"),
      "utf8",
    );
    expect(trame).toContain("à compter de cette réservation");
    expect(trame).not.toMatch(/confirme (toujours la mise en relation|qu'elle a échangé)/);
  });
});
