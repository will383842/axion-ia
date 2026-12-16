import { render } from "@react-email/components";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  ApporteurDemandeAvisEmail,
  apporteurDemandeAvisSubject,
} from "@/lib/email/templates/apporteur-demande-avis";
import {
  AvisDemandeClientEmail,
  avisDemandeClientSubject,
} from "@/lib/email/templates/avis-demande-client";
import { AvisPublieEmail, avisPublieSubject } from "@/lib/email/templates/avis-publie";
import { AvisRefuseEmail, avisRefuseSubject } from "@/lib/email/templates/avis-refuse";
import { MOTIFS_REFUS } from "@/lib/reviews/motifs-refus";

const LIEN = "https://exemple.invalid/fr/avis/donner/abc/123.def";

async function rendre(C: typeof AvisPublieEmail, payload: Record<string, unknown>) {
  const el = <C locale="fr" payload={payload} />;
  return { html: await render(el, { pretty: false }), text: await render(el, { plainText: true }) };
}

describe("gabarits du chantier Avis (L8)", () => {
  it("apporteur-demande-avis : demande puis relance, vocabulaire « collaborateur », lien en bouton", async () => {
    const d = await rendre(ApporteurDemandeAvisEmail, {
      prenom: "Sam",
      lien: LIEN,
      etape: "demande",
    });
    const r = await rendre(ApporteurDemandeAvisEmail, {
      prenom: "Sam",
      lien: LIEN,
      etape: "relance",
    });
    expect(d.html).toContain(LIEN);
    expect(r.html).toContain(LIEN);
    expect(d.text).toContain("Sam");
    expect(d.text).toMatch(/aucun effet sur votre contrat/);
    expect(d.text).toMatch(/facultatif|Si vous le souhaitez/);
    expect(r.text).toMatch(/seul rappel/);
    expect(apporteurDemandeAvisSubject("fr", { etape: "demande" })).not.toBe(
      apporteurDemandeAvisSubject("fr", { etape: "relance" }),
    );
  });

  it("avis-demande-client : sans récompense ni condition de note", async () => {
    const d = await rendre(AvisDemandeClientEmail, {
      prenom: "Camille",
      lien: LIEN,
      prestation: "la Journée IA",
    });
    const r = await rendre(AvisDemandeClientEmail, { lien: LIEN, etape: "relance" });
    expect(d.html).toContain(LIEN);
    expect(d.text).toContain("la Journée IA");
    expect(d.text).toMatch(/quel qu'il soit/);
    expect(d.text).toMatch(/aucune contrepartie/);
    expect(d.text).not.toMatch(/remise|cadeau|offert|bon d'achat|5 étoiles/i);
    expect(r.text).toMatch(/seul rappel/);
    expect(avisDemandeClientSubject("fr", { etape: "relance" })).not.toBe(
      avisDemandeClientSubject("fr", {}),
    );
  });

  it("avis-refuse : le motif est dit en clair pour chaque code, jamais le code brut", async () => {
    for (const m of MOTIFS_REFUS) {
      const { text } = await rendre(AvisRefuseEmail, { prenom: "Camille", motif: m.code });
      expect(text).toContain(m.libelle);
      expect(text).not.toContain(m.code);
    }
    const inconnu = await rendre(AvisRefuseEmail, { motif: "code_inventé" });
    expect(inconnu.text).toContain("règles de publication");
    expect(inconnu.text).not.toContain("code_inventé");
    expect(avisRefuseSubject()).toBe("Votre avis n'a pas été publié");
  });

  it("avis-publie : bouton seulement avec une URL (un avis collaborateur n'en a pas)", async () => {
    const avec = await rendre(AvisPublieEmail, { prenom: "Camille", url: LIEN });
    const sans = await rendre(AvisPublieEmail, { prenom: "Sam" });
    expect(avec.html).toContain(LIEN);
    expect(sans.html).not.toContain("Voir mon avis");
    expect(avisPublieSubject()).toBe("Votre avis est publié");
  });

  it("aucun mot interdit dans les quatre fichiers (public, Grenoble, Qualiopi, OPCO, « apporteur d'affaires »)", () => {
    const dir = "src/lib/email/templates";
    const fichiers = [
      "apporteur-demande-avis",
      "avis-demande-client",
      "avis-refuse",
      "avis-publie",
    ];
    for (const f of fichiers) {
      const src = readFileSync(`${dir}/${f}.tsx`, "utf8");
      // Le texte visible vit dans les constantes COPY ; on vérifie tout le fichier, commentaires compris.
      expect(src, f).not.toMatch(/Grenoble|Qualiopi|OPCO|apporteur d'affaires/i);
    }
  });
});

describe("aucun envoi réel", () => {
  it("l'adaptateur d'envoi n'exige jamais la corbeille et ne sort que par la file", () => {
    const src = readFileSync("src/server/reviews/envoi-avis.ts", "utf8");
    expect(src).not.toMatch(/exigerValidation\s*:/);
    expect(src).not.toMatch(/nodemailer|zeptomail/i);
  });
});
