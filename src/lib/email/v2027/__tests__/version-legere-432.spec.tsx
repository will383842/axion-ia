/**
 * Version légère des e-mails (REFONTE-432) : fond blanc, ni carte ni barre, une information en grand.
 *
 * Verrouillé ici : aucun fond ni bordure de carte ou de bloc ; la vedette est là pour le devis, la facture,
 * le rendez-vous et la convocation, avec une valeur DÉJÀ présente dans le récapitulatif ; elle n'ajoute rien au
 * texte brut.
 */
import { render } from "@react-email/render";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { renderEmailTemplate } from "../../templates";

type EmailTemplateName = Parameters<typeof renderEmailTemplate>[0];
import { Bandeau, Etapes, NoteSecurite, Pastille, Recapitulatif } from "../blocs";

const rendre = (nom: EmailTemplateName, charge: Record<string, unknown> = {}) =>
  renderEmailTemplate(
    nom,
    "fr",
    { ...PAYLOAD_EXEMPLE, ...charge },
    { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
  );

const CAS: ReadonlyArray<readonly [EmailTemplateName, Record<string, unknown>]> = [
  ["devis-envoi", {}],
  ["facture-envoi", {}],
  ["appel-rappel-j1", { moment: "j1", heure: "11:00", dureeMinutes: 45 }],
  ["qualiopi-convocation", {}],
];

const HABILLAGE_DE_CARTE =
  /(background(-color|-image)?|border(-top|-left|-radius)?|box-shadow)\s*:/;

describe("REFONTE-432 : version légère", () => {
  it.each(CAS)("%s : une vedette, reprise d'une ligne du récapitulatif", async (nom, charge) => {
    const { html, text } = await rendre(nom, charge);
    const bloc = /<div data-ax="vedette" data-skip-in-text="true"[^>]*>([\s\S]*?)<\/div>/.exec(
      html,
    )?.[1];
    expect(bloc, "vedette absente").toBeDefined();
    const [cle, valeur] = [...(bloc ?? "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
    expect(bloc).toContain('class="ax-vedette"');
    expect(bloc).toContain("font-size:36px");
    // La ligne d'origine reste dans la page (texte brut), avec la même clé et la même valeur.
    expect(html).toContain(`>${valeur}</span>`);
    expect(html).toContain(`class="rk ax-muted">${cle}`);
    const lignes = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim());
    expect(lignes.filter((l) => l.startsWith(`${cle} : `))).toHaveLength(1);
  });

  it.each(CAS)("%s : ni carte, ni barre, ni fond ivoire", async (nom, charge) => {
    const { html } = await rendre(nom, charge);
    const carte = /<td[^>]*class="ax-card"[^>]*style="([^"]*)"/.exec(html)?.[1];
    expect(carte).toBeDefined();
    expect(carte).not.toMatch(HABILLAGE_DE_CARTE);
    const corps = /<body[^>]*style="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(corps).toContain("background-color:#ffffff");
    expect(html).not.toContain("height:4px");
  });

  it("les blocs du châssis n'ont ni fond, ni cadre, ni trait latéral", async () => {
    const html = await render(
      <div>
        <Pastille>Étiquette</Pastille>
        <Recapitulatif lignes={[{ cle: "Montant", valeur: "1 450,00 €" }]} vedette="Montant" />
        <Etapes titre="Ensuite" etapes={[{ titre: "Première" }]} />
        <Bandeau>Bandeau</Bandeau>
        <NoteSecurite>Note</NoteSecurite>
      </div>,
      { pretty: false },
    );
    expect(html).not.toMatch(HABILLAGE_DE_CARTE);
  });

  it("mettre en vedette ne change pas le texte brut", async () => {
    const lignes = [
      { cle: "Numéro", valeur: "D-1" },
      { cle: "Montant", valeur: "1 450,00 €" },
    ];
    const brut = (vedette?: string) =>
      render(<Recapitulatif lignes={lignes} vedette={vedette} />, { plainText: true });
    expect(await brut("Montant")).toBe(await brut());
  });
});

describe("REFONTE-450 : « : » jamais seul à la ligne", () => {
  const bloc = (locale: "fr" | "en") =>
    renderToStaticMarkup(
      <Recapitulatif locale={locale} lignes={[{ cle: "Libellé", valeur: "valeur" }]} />,
    );

  it("français : espace insécable à l'écran, espace ordinaire réservée au texte brut", () => {
    expect(bloc("fr")).toContain('Libellé<span data-skip-in-text="true">\u00a0</span><span');
    expect(bloc("fr")).not.toContain("Libellé : ");
  });

  it("anglais : aucune espace à l'écran avant les deux-points", () => {
    expect(bloc("en")).not.toContain("\u00a0");
  });
});
