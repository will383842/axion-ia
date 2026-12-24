// Les trois réglages du canal « photo des apporteurs » vers le CRM se posent par
// `coolify-poser-variable.yml`, sur le WORKER seulement (lus par `src/server/crm-sync/config.ts`).
// Les poser n'allume rien : l'envoi reste fermé tant que CRM_SYNC_RESEAU_ENABLED n'est pas à true.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/coolify-poser-variable.yml", "utf8");
const CLES = ["CRM_RESEAU_URL", "CRM_RESEAU_KID", "CRM_RESEAU_SECRET"];

function etape(nom: string): string {
  const debut = workflow.indexOf(`- name: ${nom}`);
  expect(debut, nom).toBeGreaterThan(-1);
  const fin = workflow.indexOf("\n      - name:", debut + 1);
  return workflow.slice(debut, fin === -1 ? undefined : fin);
}

describe.each(CLES)("%s dans coolify-poser-variable.yml", (cle) => {
  it("est dans la liste fermée, une seule fois", () => {
    expect(workflow.match(new RegExp(`^\\s+- ${cle}\\r?$`, "gm"))?.length).toBe(1);
  });

  it("n'entre dans aucune étape de l'application web : la garde sort avant tout appel", () => {
    for (const nom of ["Poser la variable", "Vérifier que la variable est bien là"]) {
      const corps = etape(nom);
      expect(corps).not.toContain(`${cle}: \${{`);
      const garde = corps.match(/^ +(PANEL_GEO_OPENAI_API_KEY[^\n)]*)\)/m);
      expect(garde?.[1]?.split("|")).toContain(cle);
      expect(corps.indexOf("Clé réservée au worker")).toBeLessThan(corps.indexOf("curl"));
      expect(corps).toMatch(/\)\s*\n\s*echo "Clé réservée au worker[^\n]*\n\s*exit 0 ;;/);
    }
  });

  it("vient du secret GitHub du même nom et se crée sur le worker si elle y est absente", () => {
    const corps = etape("Poser sur le worker");
    expect(corps).toContain(`${cle}: \${{ secrets.${cle} }}`);
    const creation = corps.match(/^ +(PANEL_GEO_OPENAI_API_KEY[^\n)]*)\) methode=POST/m);
    expect(creation?.[1]?.split("|")).toContain(cle);
    // Ni la valeur ni sa longueur dans le journal public.
    expect(corps).not.toMatch(/echo[^\n]*\$\{?#?valeur/);
  });
});
