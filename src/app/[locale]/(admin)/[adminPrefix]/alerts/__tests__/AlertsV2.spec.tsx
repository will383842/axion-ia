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
    />,
  );

  it("dit « Aucun problème dans les sources branchées », jamais « Tout va bien »", () => {
    expect(html).toContain("Aucun problème dans les sources branchées");
    expect(html).not.toContain("Tout va bien");
  });
});
