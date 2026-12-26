/**
 * L5d, temps 1 : les deux e-mails « la session a changé » sont connus du worker, rangés, soumis à
 * validation. Seul le bouton « Prévenir les inscrits » les émet.
 */
import { describe, expect, it } from "vitest";

import { DORMANTS } from "@/server/email/apercu/catalogue";
import { EMAILS_A_VALIDER_PAR_DEFAUT, modeParDefaut } from "@/server/email/outbox-policy";
import { destinataireEmail } from "@/server/qualiopi/dossier-session/classement";

import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../index";

const STAGIAIRE = "session-changement-stagiaire";
const ENTREPRISE = "session-changement-entreprise";
const NOMS = [STAGIAIRE, ENTREPRISE] as const;

const CHARGE = {
  titreFormation: "Atelier IA",
  dateDebut: "10/11/2026",
  dateFin: "11/11/2026",
  ancienneDateDebut: "03/11/2026",
  ancienneDateFin: "04/11/2026",
  lieu: "Salle des Lilas",
  formateurNom: "Alex Martin",
  prenom: "camille",
  stagiaires: ["Dana Petit", "Lou Roux", "Sam Faure"],
};

const rendre = async (nom: (typeof NOMS)[number], charge: Record<string, unknown>) => {
  const r = await renderEmailTemplate(nom, "fr", { ...CHARGE, ...charge });
  return {
    subject: r.subject,
    text: r.text.replace(/\s+/g, " "),
    tout: `${r.subject}\n${r.text}\n${r.html}`,
  };
};

describe("changement de session : les registres", () => {
  it.each(NOMS)("%s : connu, toujours à valider, émis par le bouton (plus dormant)", (nom) => {
    expect(EMAIL_TEMPLATE_NAMES).toContain(nom);
    expect(EMAILS_A_VALIDER_PAR_DEFAUT).toContain(nom);
    expect(modeParDefaut(nom)).toBe("validation");
    expect(DORMANTS).not.toContain(nom);
  });

  it("chacun se range chez son destinataire", () => {
    const ranger = (template: string) =>
      destinataireEmail({ template, entityType: null, typePiece: null });
    expect(ranger(STAGIAIRE)).toBe("stagiaire");
    expect(ranger(ENTREPRISE)).toBe("entreprise");
  });
});

describe("changement de session : le rendu", () => {
  it.each(NOMS)("%s : sans « cas » connu, le rendu échoue", async (nom) => {
    await expect(rendre(nom, {})).rejects.toThrow(/cas/);
    await expect(rendre(nom, { cas: "suppression" })).rejects.toThrow(/cas/);
  });

  it.each(NOMS)("%s : une modification sans changement connu échoue", async (nom) => {
    await expect(rendre(nom, { cas: "modification" })).rejects.toThrow(/changements/);
    await expect(rendre(nom, { cas: "modification", changements: [] })).rejects.toThrow();
    await expect(
      rendre(nom, { cas: "modification", changements: ["dates", "prix"] }),
    ).rejects.toThrow(/changements/);
  });

  it.each([
    [
      "annulation",
      "Formation annulée — Atelier IA",
      "La formation est annulée",
      "Votre session n'aura pas lieu.",
      "est annulée",
    ],
    [
      "report",
      "Formation reportée — Atelier IA",
      "La formation est reportée",
      "Votre session change de dates.",
      "est reportée",
    ],
    [
      "modification",
      "Formation modifiée — Atelier IA",
      "La formation a changé",
      "Des informations sur votre session ont été mises à jour.",
      "a changé",
    ],
  ])("%s : objet, titre, aperçu et ouverture exacts", async (cas, objet, titre, apercu, etat) => {
    for (const nom of NOMS) {
      const r = await renderEmailTemplate(nom, "fr", { ...CHARGE, cas, changements: ["dates"] });
      expect(r.subject).toBe(objet);
      const html = r.html.replace(/&#x27;/g, "'");
      expect(html).toContain(`>${titre}<`);
      expect(html).toContain(`>${apercu}<`);
      expect(r.text.replace(/\s+/g, " ")).toContain(
        `Bonjour Camille, la formation « Atelier IA » ${etat}.`,
      );
    }
  });

  it("modification de dates : les nouvelles et les anciennes", async () => {
    const r = await rendre(STAGIAIRE, { cas: "modification", changements: ["dates"] });
    expect(r.text).toContain("Elle aura lieu du 10/11/2026 au 11/11/2026.");
    expect(r.text).toContain("Elle était prévue du 03/11/2026 au 04/11/2026.");
  });

  it.each(["teams.microsoft.com/l/meetup-join/salle-42", "meet.google.com/salle-42"])(
    "une adresse sans « https:// » n'est pas affichée (%s)",
    async (lieu) => {
      const r = await rendre(STAGIAIRE, { cas: "modification", changements: ["lieu"], lieu });
      expect(r.text).toContain("Le lieu a changé.");
      expect(r.tout).not.toContain("salle-42");
    },
  );

  it("un lieu ou un nom fait d'espaces : phrases sans trou", async () => {
    const r = await rendre(STAGIAIRE, {
      cas: "modification",
      changements: ["lieu", "formateur"],
      lieu: "  ",
      formateurNom: " ",
    });
    expect(r.text).toContain("Le lieu a changé.");
    expect(r.text).toContain("La formation change de formateur.");
    expect(r.text).not.toContain("Nouveau lieu");
    expect(r.text).not.toContain("animée par");
  });

  it("un report sans nouvelle date échoue", async () => {
    await expect(rendre(STAGIAIRE, { cas: "report", dateDebut: undefined })).rejects.toThrow(
      /dateDebut/,
    );
  });

  it("un report aux mêmes dates ne les répète pas", async () => {
    const r = await rendre(STAGIAIRE, {
      cas: "report",
      ancienneDateDebut: "10/11/2026",
      ancienneDateFin: "11/11/2026",
    });
    expect(r.text).toContain("Elle a toujours lieu du 10/11/2026 au 11/11/2026.");
    expect(r.text).not.toContain("Elle était prévue");
  });

  it("annulation : les dates qui étaient prévues, et rien d'une nouvelle date", async () => {
    const r = await rendre(STAGIAIRE, { cas: "annulation" });
    expect(r.subject).toBe("Formation annulée — Atelier IA");
    expect(r.text).toContain("Bonjour Camille, la formation « Atelier IA » est annulée.");
    expect(r.text).toContain("Elle était prévue du 03/11/2026 au 04/11/2026.");
    expect(r.text).not.toContain("10/11/2026");
    expect(r.text).not.toContain("Salle des Lilas");
  });

  it("report : les dates d'avant et d'après", async () => {
    const r = await rendre(STAGIAIRE, { cas: "report" });
    expect(r.subject).toBe("Formation reportée — Atelier IA");
    expect(r.text).toContain("Elle était prévue du 03/11/2026 au 04/11/2026.");
    expect(r.text).toContain("Elle aura lieu du 10/11/2026 au 11/11/2026.");
  });

  it("modification : seuls les changements annoncés sont dits", async () => {
    const r = await rendre(STAGIAIRE, { cas: "modification", changements: ["lieu"] });
    expect(r.text).toContain("Nouveau lieu : Salle des Lilas.");
    expect(r.text).not.toContain("Alex Martin");
    expect(r.text).not.toContain("03/11/2026");
    const f = await rendre(STAGIAIRE, { cas: "modification", changements: ["formateur"] });
    expect(f.text).toContain("Elle sera animée par Alex Martin.");
    expect(f.text).not.toContain("Salle des Lilas");
  });

  it("mêmes dates, journées changées : on ne prétend pas que les dates ont bougé", async () => {
    const r = await rendre(STAGIAIRE, {
      cas: "modification",
      changements: ["dates"],
      ancienneDateDebut: "10/11/2026",
      ancienneDateFin: "11/11/2026",
    });
    expect(r.text).toContain("Les journées ou les horaires ont changé.");
    expect(r.text).not.toContain("Elle était prévue");
  });

  it("jamais de lien de visio, même glissé dans le lieu", async () => {
    const r = await rendre(STAGIAIRE, {
      cas: "modification",
      changements: ["lieu"],
      lieu: "https://visio.exemple.invalid/salle-42",
      lienVisio: "https://visio.exemple.invalid/salle-42",
    });
    expect(r.text).toContain("Le lieu a changé.");
    expect(r.tout).not.toContain("salle-42");
  });

  it.each(NOMS)("%s : le motif saisi n'est jamais présent", async (nom) => {
    for (const cas of ["annulation", "report", "modification"]) {
      const r = await rendre(nom, {
        cas,
        changements: ["dates", "lieu", "formateur"],
        motif: "MOTIF-SAISI-1",
        reason: "MOTIF-SAISI-2",
        motifAnnulation: "MOTIF-SAISI-3",
        sortieMotif: "MOTIF-SAISI-4",
      });
      expect(r.tout).not.toContain("MOTIF-SAISI");
      expect(r.tout).not.toMatch(/rembours|€|OPCO|financement|Qualiopi|certifi/i);
    }
  });

  it("l'entreprise lit ses stagiaires ; le stagiaire ne lit aucun autre nom", async () => {
    const e = await rendre(ENTREPRISE, { cas: "annulation" });
    expect(e.text).toContain("Participants concernés : Dana Petit, Lou Roux et Sam Faure.");
    const s = await rendre(STAGIAIRE, { cas: "annulation" });
    for (const nom of CHARGE.stagiaires) expect(s.tout).not.toContain(nom);
  });
});
