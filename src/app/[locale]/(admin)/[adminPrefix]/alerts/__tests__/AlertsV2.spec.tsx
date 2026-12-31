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

describe("Alertes ops dont une partie n'a pas été lue", () => {
  const html = renderToStaticMarkup(
    <AlertsV2
      adminPrefix="x"
      allAlerts={[
        {
          source: "miseenligne",
          severity: "critical",
          title: "Mise en ligne en échec",
          detail: "d",
          url: null,
          createdAt: null,
        },
      ]}
      counts={{ critical: 1, warning: 0, info: 0 }}
      unconfigured={[]}
      sansReponse={[]}
      limite="Seuls les 10 derniers passages en échec sont lus."
    />,
  );

  it("le dit et nomme la source", () => {
    expect(html).toContain("Seuls les 10 derniers passages en échec sont lus.");
    expect(html).toContain("Mise en ligne");
  });
});
