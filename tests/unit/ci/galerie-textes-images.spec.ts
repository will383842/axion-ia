// @vitest-environment node
/**
 * Verrou statique du workflow `galerie-textes-images.yml` (transcriptions des images et crédit
 * XMP des WebP). Il écrit en production : ses garde-fous sont des chaînes dans un YAML, qu'un
 * retouche « anodine » peut retirer sans que rien ne rougisse.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const WF = readFileSync(join(RACINE, ".github/workflows/galerie-textes-images.yml"), "utf8");
const REF = readFileSync(join(RACINE, ".github/workflows/galerie-reecriture.yml"), "utf8");
const ACTIF = WF.split("\n")
  .filter((l) => !/^\s*#/.test(l))
  .join("\n");

describe("galerie-textes-images : déclenchement et accès", () => {
  it("manuel seulement : aucun autre déclencheur", () => {
    const on = /^on:\n([\s\S]*?)^permissions:/m.exec(ACTIF)?.[1] ?? "";
    expect(on).toContain("workflow_dispatch:");
    expect(on).not.toMatch(/^\s{2}(push|pull_request|schedule|workflow_run|repository_dispatch):/m);
  });

  it("job réservé au propriétaire du dépôt, sur main", () => {
    expect(ACTIF).toContain(
      "github.ref == 'refs/heads/main' && github.actor == github.repository_owner && github.triggering_actor == github.repository_owner",
    );
  });

  it("essai par défaut ; appliquer exige la phrase exacte de chaque script", () => {
    expect(ACTIF).toMatch(/etape:[\s\S]*?options: \[essai, appliquer\]\s*\n\s*default: essai/);
    expect(ACTIF).toContain('ATTENDUE="ECRIRE LES TRANSCRIPTIONS"');
    expect(ACTIF).toContain('ATTENDUE="ECRIRE LE CREDIT XMP"');
    expect(ACTIF).toMatch(/\[ "\$CONFIRMATION" = "\$ATTENDUE" \]/);
  });

  it("aucun secret nouveau : seuls les trois secrets de galerie-reecriture.yml", () => {
    const secrets = new Set([...ACTIF.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]));
    expect([...secrets].sort()).toEqual(["COOLIFY_APP_UUID", "HETZNER_HOST", "HETZNER_SSH_KEY"]);
    for (const s of secrets) expect(REF, s).toContain(`secrets.${s}`);
  });

  it("accès au serveur et au conteneur identiques à la référence", () => {
    for (const ligne of [
      "printf '%s\\n' \"$HETZNER_SSH_KEY\" > ~/.ssh/id_rsa",
      "chmod 600 ~/.ssh/id_rsa",
      "BatchMode yes",
      "index($1, u) == 1",
      '[[ "$NOM" =~ ^[A-Za-z0-9_.-]+$ ]]',
    ]) {
      expect(WF, ligne).toContain(ligne);
      expect(REF, ligne).toContain(ligne);
    }
  });

  it("dépôt public : aucune valeur de secret, aucune saisie recopiée dans un script", () => {
    // Toute entrée passe par une variable d'environnement, jamais interpolée dans `run:`.
    const runs = [...ACTIF.matchAll(/^\s+run: \|\n((?:\s{12,}.*\n?)+)/gm)]
      .map((m) => m[1])
      .join("\n");
    expect(runs).not.toMatch(/\$\{\{/);
    expect(ACTIF).not.toMatch(/set -x|--debug|\bprintenv\b|\benv \|/);
    expect(ACTIF).not.toMatch(/echo\s+"[^"\n]*\$\{?(HETZNER_SSH_KEY|COOLIFY_APP_UUID)\b/);
    expect(ACTIF).toMatch(/permissions:\s*\n\s+contents: read\s*\n/);
  });
});

describe("galerie-textes-images : transcriptions", () => {
  it("sauvegarde produite sans écrire, puis en ARTEFACT, AVANT l'étape d'écriture", () => {
    const sauve = ACTIF.indexOf("--sauvegarder-seulement");
    const artefact = ACTIF.indexOf("name: galerie-textes-images-avant");
    const ecrit = ACTIF.indexOf("--appliquer --sauvegarde /tmp/avant-ecriture");
    expect(sauve).toBeGreaterThan(0);
    expect(artefact).toBeGreaterThan(sauve);
    expect(ecrit).toBeGreaterThan(artefact);
  });

  it("l'essai tourne toujours et son rapport est dans les logs, le résumé et un artefact", () => {
    expect(ACTIF).toContain("tee rapport/essai-transcriptions.log");
    expect(ACTIF).toContain('>> "$GITHUB_STEP_SUMMARY"');
    expect(ACTIF).toMatch(/Artefact du rapport[\s\S]*?if: always\(\)[\s\S]*?path: rapport\//);
  });
});

describe("galerie-textes-images : crédit XMP", () => {
  it("vérifie le volume de production avant toute copie ou écriture", () => {
    const verif = ACTIF.indexOf("Vérifier le volume de production");
    expect(verif).toBeGreaterThan(0);
    expect(verif).toBeLessThan(ACTIF.indexOf("Copier le paquet"));
    expect(ACTIF).toContain('"${COOLIFY_APP_UUID}-image-bank"');
    expect(ACTIF).toContain('= "volume"');
    expect(ACTIF).toContain('= "true"');
    expect(ACTIF).toContain("IMAGE_BANK_STORAGE_PATH:-/var/data/image-bank");
  });

  it("le volume visé est celui que la sauvegarde des fichiers lit", () => {
    const sauv = readFileSync(join(RACINE, "scripts/vps/run-files-backup.sh"), "utf8");
    expect(sauv).toMatch(/-v [a-z0-9]+-image-bank:\/data\/image-bank/);
  });

  it("année obligatoire pour appliquer ; écriture sans root ; inventaire avant en artefact", () => {
    expect(ACTIF).toContain("annee (AAAA, 2024 ou plus) obligatoire");
    expect(ACTIF).toContain("--appliquer --annee=$ANNEE");
    const ecrit = ACTIF.slice(ACTIF.indexOf("name: Écrire le crédit XMP"));
    expect(ecrit.split("\n      - ")[0] ?? "").not.toMatch(/docker exec -u 0/);
    expect(ACTIF.indexOf("name: galerie-textes-images-inventaire-avant")).toBeLessThan(
      ACTIF.indexOf("name: Écrire le crédit XMP"),
    );
  });

  it("n'écrit que lorsque etape=appliquer", () => {
    for (const nom of ["Écrire le crédit XMP", "Écrire les transcriptions"]) {
      const bloc = ACTIF.slice(ACTIF.indexOf(`name: ${nom}`)).split("\n      - ")[0] ?? "";
      expect(bloc, nom).toContain("inputs.etape == 'appliquer'");
    }
  });

  it("l'embarquement n'ajoute aucune dépendance (esbuild résolu depuis tsx)", () => {
    expect(ACTIF).toContain("require.resolve('tsx/package.json')");
    expect(ACTIF).not.toMatch(/pnpm (add|dlx)|(^|[^p])npm install|npx /);
  });
});

describe("scripts visés", () => {
  const XMP = readFileSync(join(RACINE, "scripts/image-bank/ecrire-xmp.mts"), "utf8");
  it("ecrire-xmp reste en essai sans --appliquer et écrit via fichier temporaire + renommage", () => {
    expect(XMP).toContain('args.get("appliquer") === "true"');
    expect(XMP).toContain("renameSync(tmp, chemin)");
  });

  it("ecrire-xmp conserve le mode du fichier remplacé et fsync avant le renommage", () => {
    expect(XMP).toContain("chmodSync(tmp, modeOrigine)");
    expect(XMP.indexOf("fsyncSync(fd)")).toBeGreaterThan(-1);
    expect(XMP.indexOf("fsyncSync(fd)")).toBeLessThan(XMP.indexOf("renameSync(tmp, chemin)"));
  });
});

describe("galerie-textes-images : sauvegardes restaurables", () => {
  // L'exécution réelle (BusyBox, écriture XMP, retour) est dans galerie-archive-webp.spec.ts.
  const bloc = (nom: string) =>
    ACTIF.slice(ACTIF.indexOf(`name: ${nom}`)).split("\n      - ")[0] ?? "";

  it("credit-xmp : aucune option GNU que le tar BusyBox du conteneur refuse", () => {
    expect(ACTIF).not.toMatch(/--null|-print0|sort -z|xargs -0/);
    expect(ACTIF).toContain("archive-webp.sh archiver");
  });

  it("credit-xmp : la preuve d'archive tourne AUSSI en essai et n'écrit rien", () => {
    const b = bloc("Liste, espace disque et preuve d'archive (aucune écriture)");
    expect(b).toContain("if: inputs.script == 'credit-xmp'\n");
    expect(b).not.toContain("inputs.etape == 'appliquer'");
    expect(b).toContain("archive-webp.sh archiver '$RACINE_VOLUME' $G-liste.txt | tar -tf -");
    expect(b).not.toMatch(/mkdir|umask|touch|> '\$DEST/);
  });

  it("credit-xmp : espace vérifié AVANT de créer la sauvegarde, refus si insuffisant", () => {
    const b = bloc("Inventaire avant écriture");
    expect(b.indexOf("df -Pk /root")).toBeGreaterThan(-1);
    expect(b.indexOf("df -Pk /root")).toBeLessThan(b.indexOf("mkdir '$DEST'"));
    expect(b).toContain('[ "$LIBRE_KO" -ge $((TAILLE_KO + MARGE_KO)) ] || {');
    expect(ACTIF).toMatch(/MARGE_KO: "\d{7,}"/);
  });

  it("credit-xmp : archive relue, comparée à la liste, inventaire refait ; tout écart la SUPPRIME", () => {
    const i = ACTIF.indexOf("name: Archive restaurable des WebP visés");
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThan(ACTIF.indexOf("name: Écrire le crédit XMP"));
    const b = bloc("Archive restaurable des WebP visés");
    expect(b).toContain("inputs.etape == 'appliquer'");
    expect(b).toContain("archive-webp.sh verifier '$DEST/webp-avant.tar' '$DEST/liste.txt'");
    expect(b).toContain("cmp -s - sauvegarde/inventaire-avant.sha256");
    expect(b).toContain("rm -f '$DEST/webp-avant.tar' '$DEST/ARCHIVE-VERIFIEE'");
    // Le témoin n'est posé qu'après toutes les vérifications.
    expect(b.lastIndexOf("touch '$DEST/ARCHIVE-VERIFIEE'")).toBeGreaterThan(
      b.lastIndexOf("refuser"),
    );
    expect(ACTIF).toContain('scripts/image-bank/archive-webp.sh "serveur:/tmp/gti-$HORODATAGE/"');
  });

  it("transcriptions : la sauvegarde propre à l'écriture est copiée hors /tmp", () => {
    expect(ACTIF).toContain("$HORODATAGE.avant-ecriture.json");
  });

  it("transcriptions : la commande de retour documentée écrit vraiment (--appliquer, sans --sauvegarde)", () => {
    const retour = [...WF.matchAll(/^#\s+serveur\$ (.*--retablir.*)$/gm)].map(
      (m) => m[1] as string,
    );
    expect(retour).toHaveLength(2);
    expect(retour[0]).not.toContain("--appliquer");
    expect(retour[1]).toMatch(/--retablir "[^"]+" --appliquer$/);
    for (const l of retour) expect(l).not.toContain("--sauvegarde");
    // La disposition lue par le script (__dirname) est recopiée.
    for (const f of [
      "scripts/image-bank/transcrire-texte-images.cjs",
      "scripts/regles-fiche-images.cjs",
      "docs/image-bank/transcriptions.json",
    ])
      expect(WF).toMatch(new RegExp(`poste\\$ scp ${f.replaceAll(".", "\\.")} `));
  });
});
