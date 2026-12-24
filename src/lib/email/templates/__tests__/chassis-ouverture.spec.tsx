// @vitest-environment node
// Fiche L8-6 : la prop `ouverture` des deux châssis (ancien et 2027).
import { render } from "@react-email/render";
import { describe, expect, it } from "vitest";

import { ChassisV2027 } from "@/lib/email/v2027/ChassisV2027";
import { EmailLayout, type EmailLayoutProps } from "../_layout";
import { blocsPresents, fauteOrdre, ouvertureParagraphes } from "./regles-chassis";

const PROPS: EmailLayoutProps = {
  famille: "B",
  preview: "Un pré-en-tête neutre.",
  title: "Titre",
  locale: "fr",
  children: <p>Le corps.</p>,
};

const CHASSIS = {
  ancien: (p: EmailLayoutProps) => <EmailLayout {...p} />,
  v2027: (p: EmailLayoutProps) => (
    <ChassisV2027
      {...p}
      contexte={{
        nom: "avis-publie",
        famille2027: "transactionnel",
        payload: {},
        donnees: { oppositionHref: null, lienEspace: null },
        habillage: { avantCorps: () => <p data-bloc="pas-vous">Avant le corps.</p> },
      }}
    />
  ),
};

describe.each(Object.entries(CHASSIS))("châssis %s", (_nom, rendre) => {
  it("rend l'ouverture après le titre et avant le corps, sans rien changer d'autre", async () => {
    const sans = await render(rendre(PROPS));
    const avec = await render(rendre({ ...PROPS, ouverture: "Bonjour Camille, merci." }));

    expect(sans).not.toContain('data-bloc="ouverture"');
    expect(ouvertureParagraphes(avec)).toEqual(["Bonjour Camille, merci."]);
    const blocs = blocsPresents(avec);
    expect(blocs.slice(blocs.indexOf("titre"), blocs.indexOf("titre") + 2)).toEqual([
      "titre",
      "ouverture",
    ]);
    expect(blocs.indexOf("ouverture")).toBeLessThan(blocs.indexOf("debut-corps"));
    // Retirer le seul paragraphe d'ouverture redonne le rendu sans la prop, au caractère près.
    expect(avec.replace(/<p\b[^>]*data-bloc="ouverture"[^>]*>[\s\S]*?<\/p>/, "")).toBe(sans);
  });
});

it("l'ordre imposé des blocs reste tenu avec une ouverture (châssis actuel)", async () => {
  const html = await render(<EmailLayout {...PROPS} ouverture="Bonjour, merci." />);
  expect(fauteOrdre(html)).toBeNull();
});
