/** Sans alerte, la page ne conclut que sur les sources branchées. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AlertsV2 } from "../_v2/AlertsV2";

describe("Alertes ops sans alerte", () => {
  const html = renderToStaticMarkup(
    <AlertsV2
      adminPrefix="x"
      allAlerts={[]}
      counts={{ critical: 0, warning: 0, info: 0 }}
      unconfigured={[{ name: "Sentry", err: "non configurée" }]}
      sansReponse={[]}
    />,
  );

  it("dit « Aucun problème dans les sources branchées », jamais « Tout va bien »", () => {
    expect(html).toContain("Aucun problème dans les sources branchées");
    expect(html).not.toContain("Tout va bien");
  });
});

describe("Alertes ops avec une source branchée en erreur", () => {
  const html = renderToStaticMarkup(
    <AlertsV2
      adminPrefix="x"
      allAlerts={[]}
      counts={{ critical: 0, warning: 0, info: 0 }}
      unconfigured={[]}
      sansReponse={["Coolify"]}
    />,
  );

  it("la nomme et ne conclut pas pour les sources branchées", () => {
    expect(html).toContain("Coolify n&#x27;a pas répondu");
    expect(html).toContain("Aucun problème dans les sources qui ont répondu");
    expect(html).not.toContain("Aucun problème dans les sources branchées");
  });
});
