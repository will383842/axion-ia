/**
 * @vitest-environment node
 * RGPD C4, C5, C6, C8 : la fiche du registre existe et dit la mise à l'écart sans purge ; le branchement futur des
 * e-mails client est gardé ; la notice reste un brouillon débranché. Rougit si l'un des quatre disparaît.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const lire = (p: string): string => readFileSync(join(RACINE, p), "utf8");

function fichiers(dir: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(join(RACINE, dir))) {
    const rel = `${dir}/${nom}`;
    if (statSync(join(RACINE, rel)).isDirectory()) {
      if (nom !== "node_modules" && nom !== "__tests__") fichiers(rel, sortie);
    } else if (/\.(ts|tsx)$/.test(nom)) sortie.push(rel);
  }
  return sortie;
}

describe("fiche du registre : demandes et garde (C4, C5)", () => {
  const fiche = (): string => lire("docs/rgpd/demandes-garde.md");

  it("existe et couvre finalité, base légale, destinataires, durées, effacement, export", () => {
    const t = fiche();
    for (const rubrique of [
      "Finalité",
      "Base légale",
      "Destinataires",
      "Durées",
      "Effacement",
      "Export",
    ]) {
      expect(t).toContain(`| ${rubrique}`);
    }
  });

  it("C5 : durée du blocage et absence de purge automatique, revue sur décision de Will", () => {
    const t = fiche();
    expect(t).toContain("fin du blocage + 3 ans");
    expect(t).toMatch(/Aucune purge automatique/);
    expect(t).toContain("décision de Will");
  });

  it("dit la minimisation (C1, C7) et ce que l'export ne contient jamais (C2, C3)", () => {
    const t = fiche();
    expect(t).toMatch(/bloqué ou absent .*sans nom, e-mail, téléphone ni message/);
    expect(t).toMatch(/Telegram : lien vers la console seulement/);
    expect(t).toMatch(/Jamais `verification`, `derogation_\*`/);
  });
});

describe("mise à l'écart sans purge (C5)", () => {
  it("aucun delete / deleteMany sur les tables du régime dans le code de production", () => {
    const motif =
      /\b(?:teamMemberDemande|apporteurBlocageDeclaration|apporteurIndisponibilite)\s*\.\s*(?:delete|deleteMany)\b|DELETE\s+FROM\s+"?(?:team_member_demandes|apporteur_blocages_declaration|apporteur_indisponibilites)/i;
    const fautifs = [
      ...fichiers("src/server"),
      ...fichiers("src/lib"),
      ...fichiers("src/app"),
    ].filter((f) => motif.test(lire(f)));
    expect(fautifs).toEqual([]);
  });

  it("l'effacement d'un client met l'empreinte du blocage à NULL sans supprimer la ligne", () => {
    const src = lire("src/lib/rgpd-erase.ts");
    expect(src).toMatch(/apporteurBlocageDeclaration\s*\.\s*updateMany/);
    expect(src).toMatch(/empreinteEmail:\s*null/);
  });
});

describe("branchement des e-mails du client (C6)", () => {
  it("tout appelant de envoyerEmailClientGarde garde l'effacement et l'opposition", () => {
    const appelants = [
      ...fichiers("src/server"),
      ...fichiers("src/lib"),
      ...fichiers("src/app"),
    ].filter(
      (f) =>
        !f.endsWith("demandes/emails-garde.ts") && /\benvoyerEmailClientGarde\s*\(/.test(lire(f)),
    );
    // Un commentaire ne compte pas : on retire les commentaires avant de chercher les garde-fous.
    for (const f of appelants) {
      const t = lire(f)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      expect(t, `${f} : demande anonymisée`).toMatch(/anonymis/i);
      expect(t, `${f} : opposition ou liste de suppression`).toMatch(/opposition|suppression/i);
    }
  });
});

describe("fiche C6 : les conditions restent écrites", () => {
  it("la fiche exige effacement, opposition et le test « client effacé, aucun e-mail témoin »", () => {
    const t = lire("docs/rgpd/demandes-garde.md");
    expect(t).toMatch(/anonymisée/);
    expect(t).toMatch(/opposition/);
    expect(t).toMatch(/client effacé, aucun e-mail témoin, `client_temoin_envoye_at` reste NULL/);
  });
  // À écrire dans la PR qui branchera l'appel : ce test seul, avec la garde ci-dessus, ne prouve rien tant qu'il n'y a aucun appelant.
  it.todo("client effacé : aucun e-mail témoin envoyé, client_temoin_envoye_at reste NULL");
});

describe("notice (C8)", () => {
  it("le brouillon existe, FR et EN, et n'est branché à aucun fichier du site", () => {
    const t = lire("docs/rgpd/demandes-garde-notice-brouillon.md");
    expect(t).toContain("Brouillon, non branché");
    expect(t).toContain("Après l'appel du collaborateur");
    expect(t).toContain("After the network member's call");
    expect(t).not.toMatch(/vérifier que vous avez été recontacté/);
    const legal = lire("src/content/legal.ts");
    expect(legal).not.toContain("Après l'appel du collaborateur");
    expect(legal).not.toContain("After the network member's call");
    expect(existsSync(join(RACINE, "docs/rgpd/demandes-garde-notice-brouillon.md"))).toBe(true);
  });
});
