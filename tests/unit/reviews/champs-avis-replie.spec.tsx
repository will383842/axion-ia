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
