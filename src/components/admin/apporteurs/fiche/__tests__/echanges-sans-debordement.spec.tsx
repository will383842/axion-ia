/** Onglet « Échanges » à 390 px : une adresse ou un lien long coupe au lieu d'élargir la page. Données INVENTÉES. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EmailsEnvoyesDeLaFiche } from "@/components/admin/emails/EmailsEnvoyesDeLaFiche";

import { MessagesRecus } from "../MessagesRecus";

const ADRESSE = "prenomnomdefamilleinventee1798@exemple.invalid";

describe("Échanges : textes insécables", () => {
  it("la ligne des adresses lues se coupe", () => {
    const html = renderToStaticMarkup(
      <EmailsEnvoyesDeLaFiche titre="E-mails" emails={[]} base="/x" adresses={[ADRESSE]} />,
    );
    expect(html).toMatch(/<p class="[^"]*\[overflow-wrap:anywhere\][^"]*">E-mails adressés à/);
  });

  it("un message reçu avec un lien long se coupe", () => {
    const html = renderToStaticMarkup(
      <MessagesRecus
        messages={[
          {
            id: "m1",
            source: "email",
            recuLe: new Date("2026-12-30T10:00:00Z"),
            objet: "Question",
            extrait: `https://exemple.invalid/${"a".repeat(80)}`,
            automatique: false,
            traiteLe: null,
          },
        ]}
      />,
    );
    expect(html).toMatch(/<li class="[^"]*\[overflow-wrap:anywhere\]/);
  });
});
