/** L8-2 : e-mails aux formateurs (lien personnel, salutation, textes corrigés). */
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "@/lib/email/templates";
import { TEXTES_FORMATEUR } from "@/lib/email/templates/formateur-independant-textes";
import {
  avecPreavis,
  MOTIFS_FIN,
} from "@/server/qualiopi/formateurs-independants/fin-collaboration";
import { texteFinCollaboration } from "@/server/qualiopi/formateurs-independants/fin-collaboration-texte";

const LIEN = "https://axion-ia.com/fr/espace-formateur/connexion/JETON-ESSAI-123";

/** Le texte brut SANS les adresses de liens : ce qui est écrit sous les yeux. */
function visible(html: string): string {
  return html.replace(/<[^>]*>/g, " ");
}

describe("lien personnel non recopié sous le bouton", () => {
  it("lien de connexion formateur : le jeton reste dans le bouton seul", async () => {
    const r = await renderEmailTemplate("formateur-magic-link", "fr", { magicLink: LIEN });
    expect(r.html).toContain(LIEN);
    expect(visible(r.html)).not.toContain("JETON-ESSAI-123");
  });

  it.each(["formateur-dossier-lien", "formateur-dossier-relance"] as const)(
    "%s (famille B) : le lien du dossier n'est pas recopié",
    async (gabarit) => {
      const r = await renderEmailTemplate(gabarit, "fr", { prenom: "Camille", lien: LIEN });
      expect(r.html).toContain(LIEN);
      expect(visible(r.html)).not.toContain("JETON-ESSAI-123");
    },
  );
});

const texteDe = async (gabarit: Parameters<typeof renderEmailTemplate>[0], charge: object) =>
  (await renderEmailTemplate(gabarit, "fr", charge as Record<string, unknown>)).text.replace(
    /\s+/g,
    " ",
  );

describe("lien de connexion formateur : demande ou envoi par l'équipe", () => {
  const demande = "Si vous n'êtes pas à l'origine de cette demande";
  const organisme = "Nous vous envoyons ce lien pour ouvrir votre espace.";

  it("envoi depuis la console : plus de « si vous n'êtes pas à l'origine »", async () => {
    const t = await texteDe("formateur-magic-link", { magicLink: LIEN, ouvertParOrganisme: true });
    expect(t).toContain(organisme);
    expect(t).not.toContain(demande);
  });

  it("ancienne charge en file (demande du formateur) : phrase d'origine", async () => {
    const t = await texteDe("formateur-magic-link", { magicLink: LIEN, formateurNom: "Camille" });
    expect(t).toContain(demande);
    expect(t).not.toContain(organisme);
  });

  it("la salutation est en tête, « Bonjour, » sans prénom", async () => {
    const t = await texteDe("formateur-magic-link", { magicLink: LIEN, prenom: "Camille" });
    expect(t.indexOf("Bonjour Camille,")).toBeGreaterThanOrEqual(0);
    expect(t.indexOf("Bonjour Camille,")).toBeLessThan(t.indexOf("Votre lien de connexion à"));
    const sans = await texteDe("formateur-magic-link", { magicLink: LIEN });
    expect(sans.indexOf("Bonjour,")).toBeLessThan(sans.indexOf("Votre lien de connexion à"));
  });
});

describe("textes corrigés", () => {
  it("chaque code F désigne un seul e-mail ; l'adresse modifiée est F62", () => {
    const codes = Object.values(TEXTES_FORMATEUR).map((t) => t.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(TEXTES_FORMATEUR["formateur-email-modifie"].code).toBe("F62");
    expect(TEXTES_FORMATEUR["formateur-bilan-fin-formation"].code).toBe("F61");
  });

  it("F10 : le contreseing n'est plus annoncé comme acquis", async () => {
    const t = await texteDe("formateur-dossier-recu", {});
    expect(t).toContain("Si tout est en ordre, vous recevrez ensuite");
  });

  it("descriptions lues en console : aucun astérisque de mise en forme", () => {
    // F43 excepté : sa fiche ne bouge pas tant que la règle des virements n'est pas tranchée.
    for (const [g, fiche] of Object.entries(TEXTES_FORMATEUR)) {
      if (g !== "formateur-iban-changement") expect(fiche.quand).not.toContain("**");
    }
  });

  const lettre = (N: string, M: string, debut: string, fin: string) =>
    texteDe("formateur-lettre-a-signer", {
      valeurs: { N, M, "date de début": debut, "date de fin": fin, lieu: "Lyon 69002" },
    });

  it.each([
    ["1", "0", "3 mars 2027", "3 mars 2027", "Elle couvre 1 journée, le 3 mars 2027, à Lyon"],
    ["0", "1", "3 mars 2027", "3 mars 2027", "Elle couvre 1 demi-journée, le 3 mars 2027,"],
    [
      "2",
      "1",
      "3 mars 2027",
      "5 mars 2027",
      "Elle couvre 2 journées et 1 demi-journée, du 3 mars 2027 au 5 mars 2027,",
    ],
  ])("F26 accordé (N=%s, M=%s)", async (N, M, debut, fin, attendu) => {
    const t = await lettre(N, M, debut, fin);
    expect(t).toContain(attendu);
    expect(t).not.toContain("(s)");
    expect(t).not.toContain("[journées]");
    expect(t).not.toContain("[période]");
  });
});

describe("F47 : le texte envoyé est celui soumis à la validation", () => {
  const variantes = TEXTES_FORMATEUR["formateur-fin-collaboration"].variantes;
  const gabaritDe = (p: string) =>
    new RegExp(
      `^${p
        .replace(/[.*+?^${}()|\\]/g, "\\$&")
        .replace(/\[motif[^\]]*\]/, ".+")
        .replace("[date]", ".+")}$`,
    );

  it.each(MOTIFS_FIN.filter((m) => m !== "deces"))("motif %s", (motif) => {
    const envoye = texteFinCollaboration(motif, new Date("2027-03-03T00:00:00Z"), 60)!.split(
      "\n\n",
    );
    const v = variantes[avecPreavis(motif) ? 0 : 1]!;
    expect(envoye).toHaveLength(v.paragraphes.length);
    envoye.forEach((p, i) => expect(p).toMatch(gabaritDe(v.paragraphes[i]!)));
  });

  it("parti de lui-même : l'e-mail ne dit pas que nous mettons fin", () => {
    const t = texteFinCollaboration("initiative_formateur", new Date("2027-03-03T00:00:00Z"), 30)!;
    expect(t).not.toContain("Nous mettons fin");
    expect(t).toContain("Notre collaboration prend fin à compter du 3 mars 2027, à votre demande.");
    expect(t).not.toMatch(/\[/);
  });
});
