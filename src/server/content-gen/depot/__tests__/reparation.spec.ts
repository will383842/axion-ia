import { describe, expect, it, vi } from "vitest";
import { lireArgumentsReparation } from "../reparer";
import { reparerJobDepose, type PortsReparation } from "../reparation";
import { lireApportsConserves } from "../../porte-qualite/apports";
import { SUJET, markdownValide } from "./outils";

const PLAN = [SUJET];
const APPORTS =
  "\n## Apports\n\n" +
  "<!--apport:B-->En 2024, 37 % des PME ont utilisé l'IA ([INSEE](https://www.insee.fr/fr/x), 2024).<!--/apport-->\n\n" +
  "<!--apport:C-->Pour une PME française, le RGPD et la CNIL imposent un registre des traitements.<!--/apport-->\n\n";
const MARKDOWN = markdownValide({ corps: APPORTS });

/** Job déposé AVANT le correctif : corps sans marqueur, aucune clé `apportsMarques`. */
function jobExistant(sortie: Record<string, unknown> = {}) {
  return {
    id: "job1",
    status: "needs_review",
    createdBy: "depot-manuel",
    contentType: "blog_from_title",
    articleExiste: false,
    sortie: {
      title: SUJET.question,
      primaryKeyword: SUJET.question,
      bodyHtml:
        '<h2>Apports</h2><p>En 2024, 37 % des PME ont utilisé l\'IA (<a href="https://www.insee.fr/fr/x">INSEE</a>, 2024).</p><p>Pour une PME française, le RGPD et la CNIL imposent un registre des traitements.</p>',
      ...sortie,
    },
  };
}

function ports(job = jobExistant() as ReturnType<typeof jobExistant> | null) {
  const poser = vi.fn(async () => undefined);
  const p: PortsReparation = {
    chargerJob: async () => job,
    poserApports: poser,
    declarer: vi.fn(async (_j, _m, ecrire) =>
      ecrire ? "intention déclarée" : "intention serait déclarée",
    ),
  };
  return { p, poser };
}

describe("reparerJobDepose (B07 + B05 sur un job déjà déposé)", () => {
  it("essai à blanc par défaut : calcule, n'écrit rien", async () => {
    const { p, poser } = ports();
    const r = await reparerJobDepose(p, PLAN, { id: "E01", markdown: MARKDOWN, ecrire: false });
    expect(r.issue).toBe("essai");
    expect(r.apports).toEqual(["B", "C"]);
    expect(poser).not.toHaveBeenCalled();
    expect(p.declarer).toHaveBeenCalledWith("job1", SUJET.question, false);
  });

  it("--ecrire : pose `apportsMarques` dans la sortie, sans toucher au corps", async () => {
    const { p, poser } = ports();
    const r = await reparerJobDepose(p, PLAN, { id: "E01", markdown: MARKDOWN, ecrire: true });
    expect(r.issue).toBe("repare");
    expect(poser).toHaveBeenCalledOnce();
    const posees = (poser.mock.calls[0] as unknown[])[1];
    expect(lireApportsConserves(posees).map((a) => a.type)).toEqual(["B", "C"]);
  });

  it("idempotent : relancée, elle ne réécrit rien", async () => {
    const deja = ports();
    await reparerJobDepose(deja.p, PLAN, { id: "E01", markdown: MARKDOWN, ecrire: true });
    const posees = (deja.poser.mock.calls[0] as unknown[])[1];
    const { p, poser } = ports(jobExistant({ apportsMarques: posees }) as never);
    const r = await reparerJobDepose(p, PLAN, { id: "E01", markdown: MARKDOWN, ecrire: true });
    expect(r.issue).toBe("deja_a_jour");
    expect(poser).not.toHaveBeenCalled();
  });

  it("un apport que le corps stocké ne contient pas n'est jamais posé", async () => {
    const { p, poser } = ports(jobExistant({ bodyHtml: "<p>Texte sans rapport.</p>" }) as never);
    const r = await reparerJobDepose(p, PLAN, { id: "E01", markdown: MARKDOWN, ecrire: true });
    expect(r.issue).toBe("refuse");
    expect(poser).not.toHaveBeenCalled();
  });

  it("refuse : job inconnu, sujet inconnu, article déjà publié", async () => {
    expect(
      (await reparerJobDepose(ports(null).p, PLAN, { id: "E01", markdown: MARKDOWN, ecrire: true }))
        .issue,
    ).toBe("refuse");
    expect(
      (await reparerJobDepose(ports().p, PLAN, { id: "E99", markdown: MARKDOWN, ecrire: true }))
        .issue,
    ).toBe("refuse");
    const pub = ports({ ...jobExistant(), articleExiste: true } as never);
    expect(
      (await reparerJobDepose(pub.p, PLAN, { id: "E01", markdown: MARKDOWN, ecrire: true })).issue,
    ).toBe("refuse");
  });

  it("sans markdown : seule l'intention est déclarée (B05)", async () => {
    const { p, poser } = ports();
    const r = await reparerJobDepose(p, PLAN, { id: "E01", markdown: "", ecrire: true });
    expect(poser).not.toHaveBeenCalled();
    expect(p.declarer).toHaveBeenCalledWith("job1", SUJET.question, true);
    expect(r.issue).toBe("repare");
  });
});

describe("lireArgumentsReparation", () => {
  it("--id obligatoire, --ecrire optionnel, argument inconnu refusé", () => {
    expect(lireArgumentsReparation(["--id", "E01"])).toEqual({ id: "E01", ecrire: false });
    expect(lireArgumentsReparation(["--id=E02", "--ecrire"])).toEqual({ id: "E02", ecrire: true });
    expect(typeof lireArgumentsReparation([])).toBe("string");
    expect(typeof lireArgumentsReparation(["--id", "E01", "--x"])).toBe("string");
  });
});
