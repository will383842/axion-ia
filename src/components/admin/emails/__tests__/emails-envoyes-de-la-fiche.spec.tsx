/**
 * Le tableau des e-mails d'une personne — rendu partagé par toutes ses fiches.
 *
 * Composant SERVEUR : rendu par `renderToStaticMarkup`, comme il part dans la
 * page. On vérifie ce qui doit s'y lire, et surtout ce qui doit rester lisible
 * quand la ligne est ancienne (pas de copie : ni objet, ni pièces jointes, ni
 * destinataire enregistré).
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EmailsEnvoyesDeLaFiche } from "../EmailsEnvoyesDeLaFiche";
import type { EmailDeLaFiche } from "@/features/admin-emails/emails-de-la-personne";

const BASE = "/fr/console";
const ID = "8a1c2f3e-1111-4222-8333-444455556666";
const ADRESSE = "camille@exemple.test";

const ligne = (extra: Partial<EmailDeLaFiche> = {}): EmailDeLaFiche => ({
  id: ID,
  template: "apporteur-lien-espace",
  objet: "Votre espace apporteur",
  destinataire: ADRESSE,
  piecesJointes: [],
  status: "sent",
  bounceType: null,
  date: new Date("2026-10-02T09:30:00Z"),
  dueAt: null,
  error: null,
  entityType: null,
  entityId: null,
  ...extra,
});

const rendre = (props: Partial<Parameters<typeof EmailsEnvoyesDeLaFiche>[0]> = {}): string =>
  renderToStaticMarkup(
    <EmailsEnvoyesDeLaFiche
      titre="Historique des e-mails"
      emails={[ligne()]}
      base={BASE}
      {...props}
    />,
  );

describe("EmailsEnvoyesDeLaFiche", () => {
  it("titre et compteur, avec un « + » quand la liste est tronquée", () => {
    expect(rendre()).toContain("Historique des e-mails (1)");
    expect(rendre({ tronque: true })).toContain("Historique des e-mails (1+)");
    expect(rendre({ emails: [ligne(), ligne({ id: "b" })] })).toContain(
      "Historique des e-mails (2)",
    );
  });

  it("range un événement de la fiche (contrat demandé) dans la chronologie, sans le compter comme e-mail", () => {
    const html = rendre({
      emails: [
        ligne({ id: "ancien", objet: "Premier e-mail", date: new Date("2026-12-08T09:00:00Z") }),
        ligne({ id: "recent", objet: "Rappel", date: new Date("2026-12-11T09:00:00Z") }),
      ],
      evenements: [
        {
          date: new Date("2026-12-09T13:05:00Z"),
          libelle: "Contrat demandé par le candidat (bouton de l'e-mail)",
        },
      ],
    });
    expect(html).toContain("Historique des e-mails (2)");
    expect(html).toContain("Contrat demandé par le candidat (bouton de l&#x27;e-mail)");
    // Du plus récent au plus ancien : le rappel, puis le clic, puis le premier e-mail.
    expect(html.indexOf("Rappel")).toBeLessThan(html.indexOf("Contrat demandé par le candidat"));
    expect(html.indexOf("Contrat demandé par le candidat")).toBeLessThan(
      html.indexOf("Premier e-mail"),
    );
  });

  it("un événement seul suffit à montrer le tableau (aucun e-mail dans le journal)", () => {
    const html = rendre({
      emails: [],
      evenements: [
        {
          date: new Date("2026-12-09T13:05:00Z"),
          libelle: "Contrat demandé par le candidat (bouton de l'e-mail)",
        },
      ],
    });
    expect(html).not.toContain("Aucun e-mail envoyé à cette personne");
    expect(html).toContain("Contrat demandé par le candidat");
    expect(html).toContain("Historique des e-mails (0)");
  });

  it("sans événement, rien ne change : même rendu que l'attribut absent", () => {
    expect(rendre({ evenements: [] })).toBe(rendre());
  });

  it("dit à quelles adresses ces e-mails ont été envoyés", () => {
    const html = rendre({ adresses: [ADRESSE] });
    expect(html).toContain(`E-mails adressés à : ${ADRESSE}`);
    // Sans adresses connues, la phrase n'a rien à dire : elle disparaît.
    expect(rendre()).not.toContain("E-mails adressés à");
  });

  it("montre l'objet, le gabarit sous l'objet, le destinataire et l'heure de Paris", () => {
    const html = rendre();
    expect(html).toContain("Votre espace apporteur");
    expect(html).toContain("apporteur-lien-espace");
    expect(html).toContain(ADRESSE);
    expect(html).toContain("2 oct. 2026, 11:30"); // Europe/Paris (UTC+2)
    expect(html).toContain("Envoyé");
    expect(html).toContain("Date et heure");
  });

  it("sans objet : libellé déduit du gabarit, sinon le nom technique (jamais une case vide)", () => {
    expect(
      rendre({ emails: [ligne({ objet: null })], libelleGabarit: () => "Lien espace" }),
    ).toContain("Lien espace");
    expect(rendre({ emails: [ligne({ objet: null })] })).toContain("apporteur-lien-espace");
  });

  it("liste les noms des pièces jointes, et un tiret quand il n'y en a pas", () => {
    const html = rendre({
      emails: [ligne({ piecesJointes: ["contrat-apporteur.pdf", "annexe-1.pdf"] })],
    });
    expect(html).toContain("contrat-apporteur.pdf, annexe-1.pdf");
    expect(html).toContain("Pièces jointes");
    // Rattachement et destinataire renseignés : le seul tiret possible est celui des pièces jointes.
    const sansPieces = rendre({
      emails: [ligne({ piecesJointes: [], entityType: "Submission", entityId: ID })],
    });
    expect(sansPieces).toContain("—");
  });

  it("un statut de rebond se lit en français, et l'erreur est bornée à 200 caractères", () => {
    const html = rendre({
      emails: [ligne({ status: "bounced", bounceType: "hard", error: "x".repeat(500) })],
    });
    expect(html).toContain("Rebond définitif");
    expect(html).not.toContain("x".repeat(201));
  });

  it("une ligne en attente dit son échéance quand elle est à venir, sinon sa date", () => {
    const dansUneHeure = new Date(Date.now() + 3600_000);
    const ilYUneaHeure = new Date(Date.now() - 3600_000);
    const enAttente = rendre({
      emails: [ligne({ status: "pending", date: ilYUneaHeure, dueAt: dansUneHeure })],
    });
    expect(enAttente).toContain("prévu le ");
    const echue = rendre({
      emails: [ligne({ status: "pending", date: ilYUneaHeure, dueAt: ilYUneaHeure })],
    });
    expect(echue).not.toContain("prévu le ");
    // Une ligne partie n'a plus d'échéance à annoncer, même si la colonne en porte une.
    expect(rendre({ emails: [ligne({ dueAt: dansUneHeure })] })).not.toContain("prévu le ");
  });

  it("rattache la ligne à sa fiche et ouvre la copie exacte", () => {
    const html = rendre({
      emails: [ligne({ entityType: "Submission", entityId: ID })],
    });
    expect(html).toContain("Fiche contact / candidat");
    expect(html).toContain(`${BASE}/contacts/messages/${ID}`);
    expect(html).toContain("Voir la copie exacte");
    expect(html).toContain(`${BASE}/emails-envoyes/${ID}`);
  });

  it("rattache aussi le dossier apporteur et le rendez-vous ; famille inconnue : pas de lien", () => {
    expect(rendre({ emails: [ligne({ entityType: "ApporteurReseau", entityId: ID })] })).toContain(
      `${BASE}/apporteurs/${ID}`,
    );
    expect(rendre({ emails: [ligne({ entityType: "Rencontre", entityId: ID })] })).toContain(
      `${BASE}/rendez-vous/rencontres/${ID}`,
    );
    const inconnue = rendre({ emails: [ligne({ entityType: "Enrollment", entityId: ID })] });
    expect(inconnue).toContain("Enrollment");
    expect(inconnue).not.toContain(`/Enrollment`);
  });

  it("une ligne sans rattachement affiche un tiret, jamais un UUID nu", () => {
    const html = rendre({
      emails: [ligne({ entityType: null, entityId: null, piecesJointes: ["contrat.pdf"] })],
    });
    expect(html).toContain("—");
    // L'identifiant de la ligne ne paraît que dans le lien de la copie exacte.
    expect(html.split(ID)).toHaveLength(2);
  });

  it("forme ancienne : sans pièces jointes, sans destinataire, sans entité — la ligne reste lisible", () => {
    const ancienne: EmailDeLaFiche = {
      id: ID,
      template: "apporteur-lien-espace",
      objet: "Votre espace apporteur",
      status: "sent",
      date: new Date("2026-10-02T09:30:00Z"),
      error: null,
    };
    const html = rendre({ emails: [ancienne] });
    expect(html).toContain("Historique des e-mails (1)");
    expect(html).toContain("Votre espace apporteur");
    expect(html).toContain("2 oct. 2026, 11:30");
    expect(html).toContain("—");
    expect(html).toContain(`${BASE}/emails-envoyes/${ID}`);
  });

  it("liste vide : le dit sans inventer d'absence d'envoi", () => {
    const html = rendre({ emails: [] });
    expect(html).toContain("Historique des e-mails (0)");
    expect(html).toContain("Aucun e-mail envoyé à cette personne");
    expect(html).not.toContain("<table");
  });

  it("journal illisible : le dit, et ne fait pas croire à une boîte vide", () => {
    const html = rendre({ emails: [], panne: true });
    expect(html).toContain("Le journal des e-mails est illisible");
    expect(html).not.toContain("Aucun e-mail envoyé");
  });

  it("liste tronquée : renvoie au journal entier, filtré sur chaque adresse", () => {
    const html = rendre({ tronque: true, adresses: [ADRESSE, "ancienne@exemple.test"] });
    expect(html).toContain(
      `${BASE}/emails-envoyes?fenetre=0&amp;destinataire=camille%40exemple.test`,
    );
    expect(html).toContain("destinataire=ancienne%40exemple.test");
    expect(html).toContain("D&#x27;autres e-mails existent au-delà de cette liste");
  });
});

describe("🔴 ligne écrite à la main dans Zoho (2026-12)", () => {
  const zoho = ligne({
    id: "zoho:abc",
    template: "zoho-manuel",
    origine: "zoho-manuel",
    lienZoho: "https://mail.zoho.eu/zm/#mail/folder/sent/p/123",
    objet: "Suite à notre échange",
  });

  it("badge « envoyé à la main (Zoho) », lien « Ouvrir dans Zoho » vers le dossier sent, pas de lien du journal", () => {
    const html = rendre({ emails: [zoho] });
    expect(html).toContain("envoyé à la main (Zoho)");
    expect(html).toContain("Suite à notre échange");
    expect(html).toContain("Ouvrir dans Zoho");
    expect(html).toContain('href="https://mail.zoho.eu/zm/#mail/folder/sent/p/123"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("Voir la copie exacte");
    expect(html).not.toContain("/emails-envoyes/zoho");
    // Le nom de gabarit technique n'est pas montré.
    expect(html).not.toContain("zoho-manuel");
  });

  it("objet vide (effacé RGPD) : « (effacé) »", () => {
    expect(rendre({ emails: [{ ...zoho, objet: null }] })).toContain("(effacé)");
  });

  it("les lignes du site restent inchangées, à côté", () => {
    const html = rendre({ emails: [zoho, ligne()] });
    expect(html).toContain(`/emails-envoyes/${ID}`);
    expect(html).toContain("Voir la copie exacte");
  });
});
