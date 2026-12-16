// @vitest-environment node
/**
 * Les pages du parcours apporteur ne promettent que ce que l'e-mail contient.
 *
 * Constaté en production (2026-12) : la page de candidature annonçait un e-mail
 * « avec la Journée IA en une page et la phrase à dire ». L'e-mail reçu
 * (« Nous avons bien reçu votre candidature ») n'a ni l'un ni l'autre : il porte
 * le bouton de réservation de l'échange de 15 minutes et le lien vers nos
 * formations et prestations. L'historique git (`git log -S`) montre que ces deux
 * éléments n'y ont JAMAIS figuré : la promesse est née avec la page (PR 2874), ce
 * n'est pas une pièce jointe perdue. On corrige donc la page, pas l'e-mail.
 *
 * Même verrou pour le formulaire de la page Facebook, qui promettait « la fiche
 * à transmettre et la phrase à dire » alors que l'e-mail d'accueil donne nos
 * formations et prestations.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@react-email/render";
import * as React from "react";
import { describe, expect, it } from "vitest";

import { CandidatureCommercialConfirmeeEmail } from "@/lib/email/templates/candidature-commercial-confirmee";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const PROMESSES_FAUSSES = [/en une page/i, /phrase à dire/i, /fiche à transmettre/i];

describe("l'e-mail de confirmation du dossier", () => {
  it("contient le bouton de réservation et le lien des formations, et rien de la fiche ni de la phrase", async () => {
    const html = await render(
      React.createElement(CandidatureCommercialConfirmeeEmail, {
        locale: "fr",
        payload: { contactName: "Test" },
      }),
    );
    expect(html).toContain("Réserver votre échange de 15 minutes");
    expect(html).toContain("/fr/formations");
    for (const re of PROMESSES_FAUSSES) expect(html).not.toMatch(re);
  });
});

describe("aucune page ne promet ce que l'e-mail ne contient pas", () => {
  const FICHIERS = [
    "src/components/recrutement/landings/SectionsDossier.tsx",
    "src/components/recrutement/landings/faq-pages.tsx",
    "src/content/recrutement/tunnel-facebook.ts",
    "src/content/recrutement/en-bref-apporteurs.ts",
    "src/app/[locale]/devenir-commercial-ia/candidature/page.tsx",
  ];
  for (const f of FICHIERS) {
    it(`${f} ne promet ni la fiche « en une page » ni « la phrase à dire » par e-mail`, () => {
      const src = lire(f);
      for (const re of PROMESSES_FAUSSES) expect(src).not.toMatch(re);
    });
  }
  it("l'échange de 15 minutes est annoncé comme réservable depuis l'e-mail, pas « sur invitation »", () => {
    const src = lire("src/components/recrutement/landings/SectionsDossier.tsx");
    expect(src).not.toContain("sur invitation");
    expect(src).toContain("e-mail de confirmation");
  });
});
