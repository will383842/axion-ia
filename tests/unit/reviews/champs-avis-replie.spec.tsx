import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ChampsAvisClient } from "@/components/reviews/ChampsAvisClient";

const FACULTATIFS = [
  "companyName",
  "entrepriseAffichee",
  "authorRole",
  "companySize",
  "clientSector",
  "city",
];

describe("ChampsAvisClient : repli des champs facultatifs", () => {
  it("clé éteinte (replie absent) : aucun <details>, tous les champs présents", () => {
    const html = renderToStaticMarkup(<ChampsAvisClient avecEmail />);
    expect(html).not.toContain("<details");
    for (const n of FACULTATIFS) expect(html).toContain(`name="${n}"`);
  });

  it("replie=false équivaut à l'absence de propriété", () => {
    expect(renderToStaticMarkup(<ChampsAvisClient avecEmail replie={false} />)).toBe(
      renderToStaticMarkup(<ChampsAvisClient avecEmail />),
    );
  });

  it("clé allumée (replie) : un seul <details> qui contient tous les champs facultatifs, une seule fois", () => {
    const html = renderToStaticMarkup(<ChampsAvisClient avecEmail replie />);
    expect(html.match(/<details/g)).toHaveLength(1);
    const dans = html.slice(html.indexOf("<details"), html.indexOf("</details>"));
    for (const n of FACULTATIFS) {
      expect(dans).toContain(`name="${n}"`);
      expect(html.match(new RegExp(`name="${n}"`, "g"))).toHaveLength(1);
    }
  });
});

describe("ChampsAvisClient : saisie rendue après un refus", () => {
  const saisie = {
    comment: "Mon avis <b>complet</b>",
    lastName: "Durand",
    firstName: "",
    rating: "4",
    offre: "audit",
    companySize: "",
    photoKind: "logo",
    consent: "on",
  };
  const html = renderToStaticMarkup(
    <ChampsAvisClient
      avecEmail={false}
      replie
      valeurs={{ prenom: "Camille", offre: "journee_ia" }}
      saisie={saisie}
    />,
  );
  it("texte, listes, note et cases reviennent comme la personne les a laissés", () => {
    expect(html).toContain("Mon avis &lt;b&gt;complet&lt;/b&gt;</textarea>");
    expect(html).toContain('value="Durand"');
    expect(html).not.toContain("Camille"); // effacé par la personne : on ne le remet pas
    expect(html).toMatch(/<option value="audit" selected="">/);
    expect(html).toMatch(/<option value="logo" selected="">/);
    expect(html).toMatch(/id="note-4"[^>]*checked=""/);
    expect(html).toMatch(/name="consent"[^>]*checked=""|checked=""[^>]*name="consent"/);
    expect(html).not.toMatch(/<input[^>]*name="entrepriseAffichee"[^>]*checked/);
  });
  it("sans saisie : rien n'est coché d'avance, les valeurs connues sont proposées", () => {
    const neuf = renderToStaticMarkup(
      <ChampsAvisClient avecEmail={false} valeurs={{ prenom: "Camille" }} />,
    );
    expect(neuf).toContain('value="Camille"');
    expect(neuf).not.toContain('checked=""');
  });
  it("aucun émoji ni bleu du site d'avant (charte § 11)", () => {
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(html).not.toContain("text-primary");
    expect(html.match(/<svg[^>]*text-terracotta/g)).toHaveLength(3);
  });
});
