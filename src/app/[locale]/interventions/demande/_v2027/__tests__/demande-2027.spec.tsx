/**
 * /fr/interventions/demande v2027 : le formulaire existant (mocké ici) reste le seul formulaire de la page.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: () => <form data-formulaire-existant="oui" />,
}));

import { REFONTE } from "@/lib/refonte/pages";
import { trouverInterdits } from "../../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { lienResolu } from "../../../../../../../tests/unit/refonte/outils/liens";
import { CorpsDemande2027 } from "../CorpsDemande";
import { DEMANDE } from "../contenu-2027";
import { metaDemande2027 } from "../meta-2027";

const RACINE = resolve(__dirname, "../../../../../../..");
const html = renderToStaticMarkup(<CorpsDemande2027 formulaire={{ defaultType: "formation" }} />);
const texte = html
  .replace(/<script[\s\S]*?<\/script>/g, " ")
  .replace(/<\/(?:li|p|h\d|dt|dd|summary|div)>/g, ".")
  .replace(/<[^>]+>/g, " ")
  .replace(/&#x27;|&#39;/g, "’");

describe("demande v2027", () => {
  it("interrupteur allumé, page.tsx n'importe _v2027 qu'à la demande", () => {
    expect(REFONTE.pages["interventions-demande"]).toBe("nouvelle");
    const src = readFileSync(
      resolve(RACINE, "src/app/[locale]/interventions/demande/page.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/from\s+["'][^"']*_v2027/);
    expect(src).toMatch(/await import\(["'][^"']*_v2027/);
    expect(src).toContain('pageNouvelle("interventions-demande"');
  });

  it("un seul H1, un seul formulaire (l'existant), feuille statique, En bref, ContactPage", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("Votre besoin, ");
    expect(html.match(/<form/g)).toHaveLength(1);
    expect(html).toContain('data-formulaire-existant="oui"');
    expect(html).toContain("/refonte/pages/interventions.css");
    expect(html).toContain("data-en-bref");
    expect(html).toContain('"@type":"ContactPage"');
    expect(html).toContain('"@type":"FAQPage"');
    expect(html).not.toMatch(/"@type":"(?:Offer|HowTo|AggregateRating)"/);
  });

  it("aucun interdit, aucun prix, liens existants", () => {
    expect(trouverInterdits(texte)).toEqual([]);
    expect(texte).not.toMatch(/€|Qualiopi|\bAxion-IA\b(?!\.com)/);
    for (const h of new Set([...html.matchAll(/href="(\/fr[^"#?]*)/g)].map((m) => m[1] ?? ""))) {
      expect(lienResolu(h.replace(/^\/fr/, "") || "/"), h).toBe(true);
    }
  });

  it("métadonnées : titre gardé, canonique sur elle-même, description ≤ 155", async () => {
    const m = await metaDemande2027();
    const titre = String(
      m.title && typeof m.title === "object" && "absolute" in m.title ? m.title.absolute : m.title,
    );
    expect(titre).toBe(DEMANDE.titreMeta);
    expect(String(m.alternates?.canonical)).toContain("/fr/interventions/demande");
    expect(String(m.description).length).toBeLessThanOrEqual(155);
  });
});
