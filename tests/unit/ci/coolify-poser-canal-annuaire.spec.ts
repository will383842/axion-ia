// Les trois réglages de l'annuaire des entreprises se posent par `coolify-poser-variable.yml`, sur le SITE
// (lus par `src/features/apporteurs-reseau/annuaire/format.ts`). Les poser n'allume rien :
// l'annuaire reste fermé tant que APPORTEUR_ANNUAIRE_ENABLED n'est pas à true.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/coolify-poser-variable.yml", "utf8");
const lecture = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const format = readFileSync("src/features/apporteurs-reseau/annuaire/format.ts", "utf8");

function etape(nom: string): string {
  const debut = workflow.indexOf(`- name: ${nom}`);
  expect(debut, nom).toBeGreaterThan(-1);
  const fin = workflow.indexOf("\n      - name:", debut + 1);
  return workflow.slice(debut, fin === -1 ? undefined : fin);
}

describe.each(["CRM_ESPACE_URL", "CRM_ESPACE_KID", "CRM_ESPACE_SECRET"])("%s", (cle) => {
  it("est le nom que lit l'annuaire, dans la liste fermée une seule fois", () => {
    expect(format).toContain(`process.env.${cle}`);
    expect(workflow.match(new RegExp(`^\\s+- ${cle}\\r?$`, "gm"))?.length).toBe(1);
  });

  it("vient du secret GitHub du même nom, posé sur le site et jamais réservé au worker", () => {
    const corps = etape("Poser la variable");
    expect(corps).toContain(`${cle}: \${{ secrets.${cle} }}`);
    const garde = corps.match(/^ +(PANEL_GEO_OPENAI_API_KEY[^\n)]*)\)/m);
    expect(garde?.[1]?.split("|")).not.toContain(cle);
  });

  it("n'est montré que « présent » ou « absent » à la lecture", () => {
    const listes = lecture.split("\n").filter((ligne) => ligne.includes(`"${cle}"`));
    expect(listes).toHaveLength(2);
    expect(
      listes.some((ligne) =>
        ligne.includes('"APPORTEUR_PAIEMENT_TELEGRAM_ADMINS","TELEGRAM_CHAT_ID'),
      ),
    ).toBe(true);
  });
});
