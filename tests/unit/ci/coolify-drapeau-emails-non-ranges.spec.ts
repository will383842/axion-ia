// EMAILS_NON_RANGES_ENABLED : posable par `coolify-drapeau.yml`, sur « worker » seulement, avec les valeurs
// true, false et essai. Documenté, et vide (éteint) dans `.env.example`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lienZoho } from "@/lib/commercial-application/reponse-entrante";

const workflow = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");

describe("EMAILS_NON_RANGES_ENABLED", () => {
  it("est dans la liste fermée et dans le contrôle des clés", () => {
    expect(workflow).toMatch(/^\s+- "EMAILS_NON_RANGES_ENABLED"$/m);
    expect(workflow).toMatch(/\|EMAILS_NON_RANGES_ENABLED\|.*\) ;;$/m);
  });
  it("exige la cible worker", () => {
    expect(workflow).toMatch(
      /\[ "\$CLE" = "EMAILS_NON_RANGES_ENABLED" \] && \[ "\$CIBLE" != "worker" \]/,
    );
  });
  it("accepte true, false ou essai", () => {
    expect(workflow).toMatch(
      /"\$CLE" =~ \^\([^)]*\|EMAILS_NON_RANGES_ENABLED\|[^)]*\)\$ \]\]; then\s+\[\[ "\$VALEUR" =~ \^\(true\|false\|essai\)\$ \]\]/,
    );
  });
  it("est documenté, et vide dans .env.example", () => {
    expect(readFileSync("docs/guides-reseau-interrupteurs.md", "utf8")).toContain(
      "## `EMAILS_NON_RANGES_ENABLED`",
    );
    expect(readFileSync(".env.example", "utf8")).toMatch(/^EMAILS_NON_RANGES_ENABLED=$/m);
  });
  it("le lien « Ouvrir dans Zoho » sait viser le dossier Spam", () => {
    expect(lienZoho("eu", "12", "spam")).toBe("https://mail.zoho.eu/zm/#mail/folder/spam/p/12");
  });
});
