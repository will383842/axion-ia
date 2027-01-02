/**
 * DÉPÔT D'UN DOCUMENT JOINT AUX E-MAILS DES APPORTEURS — un PDF local vers sa clé R2 fixe.
 *
 * Les documents annexes (fiche des commissions, livret, guide de démarrage, fiche Loi IA) partent
 * avec l'e-mail « contrat signé » dès qu'ils existent sur R2. Ils ne sont pas dans le dépôt : ce
 * script les dépose, APRÈS relecture par le dirigeant.
 *
 * ⚠️ La FICHE LOI IA n'est pas encore acceptée par le registre des versions (`CHECK` figé de la
 * migration `20261128110000_apporteurs_annexes_versionnees`) : elle est déposée à sa SEULE clé
 * fixe, sans version enregistrée ni remise tracée. Le reste du script ne change pas.
 *
 * DÉPOSER = ENREGISTRER UNE NOUVELLE VERSION. Avec `--appliquer`, le script appelle
 * `deposerVersionAnnexe` (`src/features/apporteurs-reseau/annexes-versions.ts`) : le PDF est écrit
 * sous une clé versionnée dérivée de son sha256, une ligne est insérée dans
 * `documents_annexes_versions` (registre append-only), et l'ancienne clé fixe est aussi réécrite
 * (fenêtre app/worker). Redéposer le fichier actuellement en ligne est le moyen d'enregistrer sa
 * première version : rien n'est court-circuité sur « même sha256 », la fonction est idempotente.
 * Attention : redéposer une ANCIENNE version déjà enregistrée (A, puis B, puis A) rend « déjà
 * enregistrée » et la version courante reste B ; pour revenir à A, retirer B (`retiree_at`).
 * La version remplacée est d'abord copiée sous `documents-apporteurs/archives/` (clé datée).
 * PREMIÈRE VERSION : si le registre du document est vide, le PDF en place est enregistré AVANT le nouveau.
 * Sans cela, le nouveau deviendrait la première version, et les contrats déjà signés montreraient une fiche
 * que leurs signataires n'ont pas signée (`avenant/fiche-du-dossier.ts`).
 * Le journal de chaque e-mail « contrat signé » note les 16 premiers caractères du sha256 de
 * chaque annexe jointe, et la remise est tracée (`ApporteurDocumentRemis`).
 *
 * 🔒 Ces PDF portent des montants et le dépôt GitHub est PUBLIC : ils ne sont PAS dans le dépôt
 * (garde : `garde-pdf-apporteurs.spec.ts`). Le stockage R2 est leur SEULE source : l'application
 * ne les dépose jamais elle-même. Absent de R2 : les routes de l'espace rendent 404 et les
 * e-mails partent sans la pièce, avec une alerte.
 *
 * Usage :
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts                 # liste les documents et leur état
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts fiche-commissions ./fiche.pdf            # essai à blanc
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts fiche-commissions ./fiche.pdf --appliquer
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts livret ./livret.pdf --appliquer
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts fiche-loi-ia ./loi-ia.pdf --appliquer
 *
 *
 * LE CATALOGUE 2027 (48 pages) n'est pas une annexe d'e-mail : deux fichiers à clé fixe, sans version
 * enregistrée ; le fichier remplacé est copié sous `documents-apporteurs/archives/`.
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts catalogue-2027 ./fond.pdf --appliquer
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts catalogue-2027 ./imprimeur.pdf --imprimeur --appliquer
 * Pour le retirer : supprimer l'objet R2 (la carte et la route disparaissent).
 *
 * LES FLYERS À REMPLIR : un fichier à clé fixe par flyer (`<clé>-fond.pdf`), fond perdu de 3 mm compris
 * (154 × 216 mm, 2 pages ; dépliant 303 × 216 mm). Même règle d'archive que le catalogue.
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts flyer-a5 tresorerie ./fond.pdf --appliquer
 * et leurs deux aperçus (`<clé>-recto.webp`, `<clé>-verso.webp`) : WebP, zone de contact vide, au format
 * FINI, sans fond perdu : 640 × 908 px (dépliant 1280 × 905), à 2 px près. L'écran ne montre un flyer que si les TROIS fichiers sont là.
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts flyer-a5 tresorerie ./recto.webp --recto --appliquer
 *   pnpm tsx scripts/apporteurs/deposer-document-joint.ts flyer-a5 tresorerie ./verso.webp --verso --appliquer
 *
 * Sans `--appliquer` (essai à blanc), RIEN n'est écrit et il n'y a aucun accès à la base ni à R2.
 * Avec `--appliquer` : `DATABASE_URL` et les variables R2 de l'application (`R2_ACCOUNT_ID`,
 * `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, compartiment). Se lance depuis un clone du dépôt, pas depuis le conteneur de production
 * (l'image n'embarque pas `scripts/`).
 *
 * Pour RETIRER un document : supprimer l'objet R2 ne retire RIEN dès qu'une version est
 * enregistrée, car `versionCourante` sert la clé versionnée. La procédure correcte est de marquer
 * la ligne de la version : `UPDATE documents_annexes_versions SET retiree_at = now() WHERE
 * document_id = '<id>' AND sha256 = '<sha>'` (le déclencheur n'autorise que NULL → date ; une
 * version retirée ne peut pas être redéposée telle quelle). Ce script ne retire rien. Un e-mail
 * déjà en file part alors sans ce document (pièce facultative : journalisé et signalé).
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import {
  deposerVersionAnnexe,
  listerVersions,
} from "@/features/apporteurs-reseau/annexes-versions";
import {
  DOCUMENTS_ANNEXES,
  PREFIXE_DOCUMENTS_APPORTEURS,
  TAILLE_MAX_PIECES_OCTETS,
} from "@/features/apporteurs-reseau/documents-joints";
import {
  CLE_R2_CATALOGUE_2027,
  cleApercuFlyerA5,
  cleFondFlyerA5,
  FACES_APERCU_A5,
  type FaceApercuA5,
} from "@/features/apporteurs-reseau/documents-prives";
import {
  CLE_R2_CATALOGUE_2027_IMPRIMEUR,
  PAGES_CATALOGUE,
} from "@/features/apporteurs-reseau/supports/catalogue-2027/modele";
import {
  FLYERS_A5,
  flyerA5,
  FOND_PERDU_MM,
} from "@/features/apporteurs-reseau/supports/flyers-a5/modele";
import { enteteObjetR2, getObjectBufferR2, isR2Configured, uploadToR2 } from "@/lib/r2-storage";

/** Place laissée au contrat lui-même (quelques centaines de Ko) dans le plafond de l'e-mail. */
const RESERVE_CONTRAT_OCTETS = 1_048_576;

const ID_CATALOGUE = "catalogue-2027";
const ID_FLYER_A5 = "flyer-a5";

const mo = (n: number): string => `${(n / 1_048_576).toFixed(2)} Mo`;

async function etat(): Promise<{ id: string; taille: number | null }[]> {
  const lignes: { id: string; taille: number | null }[] = [];
  for (const d of DOCUMENTS_ANNEXES) {
    const entete = await enteteObjetR2(d.cleR2);
    lignes.push({ id: d.id, taille: entete?.taille ?? null });
  }
  return lignes;
}

function exigerR2(): void {
  if (!isR2Configured()) {
    console.error("R2 n'est pas configuré (variables R2_* absentes) : rien n'est fait.");
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const appliquer = args.includes("--appliquer");
  const [id, chemin, troisieme] = args.filter((a) => !a.startsWith("--"));

  if (!id) {
    exigerR2();
    for (const d of DOCUMENTS_ANNEXES) {
      const entete = await enteteObjetR2(d.cleR2);
      console.log(
        `${d.id.padEnd(20)} ${d.cleR2.padEnd(55)} ${entete ? `déposé (${mo(entete.taille)})` : "absent (non joint)"}`,
      );
      if (d.versionnee === false) continue;
      const versions = await listerVersions(d.id);
      if (versions.length === 0) console.log("    aucune version enregistrée");
      for (const v of versions)
        console.log(
          `    ${v.sha256.slice(0, 16)} déposée le ${v.deposeAt.toISOString()}${v.retireeAt ? " (retirée)" : ""}`,
        );
    }
    for (const cle of [CLE_R2_CATALOGUE_2027, CLE_R2_CATALOGUE_2027_IMPRIMEUR]) {
      const entete = await enteteObjetR2(cle);
      console.log(
        `${ID_CATALOGUE.padEnd(20)} ${cle.padEnd(55)} ${entete ? `déposé (${mo(entete.taille)})` : "absent"}`,
      );
    }
    for (const f of FLYERS_A5) {
      for (const cle of [
        cleFondFlyerA5(f.cle),
        ...FACES_APERCU_A5.map((face) => cleApercuFlyerA5(f.cle, face)),
      ]) {
        const entete = await enteteObjetR2(cle);
        console.log(
          `${ID_FLYER_A5.padEnd(20)} ${cle.padEnd(55)} ${entete ? `déposé (${mo(entete.taille)})` : "absent"}`,
        );
      }
    }
    return;
  }

  if (id === ID_FLYER_A5) {
    // `chemin` est ici la clé du flyer, le fichier vient après.
    const face = FACES_APERCU_A5.find((f) => args.includes(`--${f}`));
    if (face) await deposerApercuA5(chemin, troisieme, face, appliquer);
    else await deposerFlyerA5(chemin, troisieme, appliquer);
    return;
  }

  if (id === ID_CATALOGUE) {
    await deposerCatalogue(chemin, appliquer, args.includes("--imprimeur"));
    return;
  }

  const doc = DOCUMENTS_ANNEXES.find((d) => d.id === id);
  if (!doc) {
    console.error(
      `Document inconnu : « ${id} ». Connus : ${[...DOCUMENTS_ANNEXES.map((d) => d.id), ID_CATALOGUE, ID_FLYER_A5].join(", ")}.`,
    );
    process.exit(1);
  }
  if (!chemin || !existsSync(chemin)) {
    console.error(`Fichier introuvable : ${chemin ?? "(aucun chemin donné)"}.`);
    process.exit(1);
  }
  const pdf = readFileSync(chemin);
  if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    console.error("Ce fichier n'est pas un PDF (il ne commence pas par « %PDF- ») : refusé.");
    process.exit(1);
  }

  const sha256 = createHash("sha256").update(pdf).digest("hex");
  console.log(`Document  : ${doc.id} (montré comme « ${doc.nomFichier} »)`);
  console.log(`Clé R2    : ${doc.cleR2}`);
  console.log(`Fichier   : ${chemin} — ${mo(pdf.byteLength)} — sha256 ${sha256}`);
  if (!appliquer) {
    console.log("Essai à blanc : rien n'est écrit. Ajoutez --appliquer pour déposer.");
    return;
  }
  exigerR2();
  // Le worker refuse TOUT l'e-mail au-delà de son plafond : on vérifie le cumul avant de déposer.
  const autres = (await etat()).filter((l) => l.id !== doc.id);
  const cumul = autres.reduce((s, l) => s + (l.taille ?? 0), pdf.byteLength);
  if (cumul + RESERVE_CONTRAT_OCTETS > TAILLE_MAX_PIECES_OCTETS) {
    console.error(
      `Trop lourd : ${mo(cumul)} pour l'ensemble des documents, plafond ${mo(TAILLE_MAX_PIECES_OCTETS - RESERVE_CONTRAT_OCTETS)} ` +
        "(le contrat doit tenir dans le même e-mail). Allégez le PDF.",
    );
    process.exit(1);
  }

  // La version en place est gardée sous une clé datée AVANT d'être remplacée.
  const ancien = await getObjectBufferR2(doc.cleR2);
  // La lecture rend null aussi sur une panne : seul l'en-tête (null sur 404, sinon erreur) prouve l'absence.
  if (!ancien?.byteLength && (await enteteObjetR2(doc.cleR2))) {
    console.error("PDF en place présent mais illisible : rien n'est déposé. Relancez plus tard.");
    process.exit(1);
  }
  if (ancien && ancien.byteLength > 0) {
    const shaAncien = createHash("sha256").update(ancien).digest("hex");
    if (shaAncien !== sha256) {
      const cleArchive = `${PREFIXE_DOCUMENTS_APPORTEURS}archives/${doc.id}-${new Date().toISOString().replace(/[:.]/g, "-")}-${shaAncien.slice(0, 16)}.pdf`;
      await uploadToR2(cleArchive, ancien, "application/pdf", { sha256: shaAncien });
      console.log(`Version remplacée gardée : ${cleArchive} (sha256 ${shaAncien})`);
      if (doc.versionnee !== false) {
        const connues = await listerVersions(doc.id);
        if (connues.length === 0) {
          await deposerVersionAnnexe(doc, ancien, {
            deposePar: "script-deposer-document-joint (version en place)",
          });
          console.log(`Registre vide : version en place enregistrée d'abord (sha256 ${shaAncien})`);
        } else if (!connues.some((v) => v.sha256 === shaAncien)) {
          console.error(
            "Le PDF en place n'est pas dans le registre, qui n'est pas vide : rien n'est déposé. Une personne doit regarder quelle fiche a été signée.",
          );
          process.exit(1);
        }
      }
    }
  }
  // Pas de retour anticipé « même sha256 » : redéposer le document en ligne enregistre sa première version.
  const depot = await deposerVersionAnnexe(doc, pdf, {
    deposePar: "script-deposer-document-joint",
  });
  // Document non versionné (registre fermé à son identifiant) : seule la clé fixe a été écrite.
  if (doc.versionnee === false) {
    console.log(`Clé fixe : ${depot.cleR2} (sha256 ${depot.sha256})`);
    console.log(
      "Ce document n'est pas accepté par le registre des versions : il est déposé à sa clé fixe seule, sans version enregistrée ni remise tracée. Il partira avec le prochain e-mail « contrat signé ».",
    );
    return;
  }
  console.log(`Clé versionnée : ${depot.cleR2} (sha256 ${depot.sha256})`);
  if (depot.dejaDeposee) {
    console.log(
      "Cette version était déjà enregistrée : rien de nouveau n'a été écrit (la version courante n'a pas changé ; pour revenir à une ancienne version, retirer la plus récente par retiree_at).",
    );
    return;
  }
  console.log(
    "Version enregistrée et clé fixe réécrite. Elle partira avec le prochain e-mail « contrat signé ».",
  );
}

/** Le catalogue : clé fixe, jamais joint aux e-mails, jamais au registre des versions. */
async function deposerCatalogue(
  chemin: string | undefined,
  appliquer: boolean,
  imprimeur: boolean,
): Promise<void> {
  if (!chemin || !existsSync(chemin)) {
    console.error(`Fichier introuvable : ${chemin ?? "(aucun chemin donné)"}.`);
    process.exit(1);
  }
  const pdf = readFileSync(chemin);
  if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    console.error("Ce fichier n'est pas un PDF (il ne commence pas par « %PDF- ») : refusé.");
    process.exit(1);
  }
  const { PDFDocument } = await import("pdf-lib");
  const pages = (await PDFDocument.load(pdf, { updateMetadata: false })).getPages();
  const [l, h] = imprimeur ? [216, 303] : [210, 297];
  const auFormat = pages.every((p) => {
    const { width, height } = p.getMediaBox();
    return Math.abs((width * 25.4) / 72 - l) < 0.5 && Math.abs((height * 25.4) / 72 - h) < 0.5;
  });
  if (pages.length !== PAGES_CATALOGUE || !auFormat) {
    console.error(`Refusé : il faut ${PAGES_CATALOGUE} pages de ${l} × ${h} mm.`);
    process.exit(1);
  }
  const cle = imprimeur ? CLE_R2_CATALOGUE_2027_IMPRIMEUR : CLE_R2_CATALOGUE_2027;
  await remplacerFond(
    cle,
    chemin,
    pdf,
    `${ID_CATALOGUE}${imprimeur ? "-imprimeur" : ""}`,
    appliquer,
  );
}

/** Un fond de flyer à remplir : nombre de pages et format vérifiés avant tout dépôt. */
async function deposerFlyerA5(
  cleFlyer: string | undefined,
  chemin: string | undefined,
  appliquer: boolean,
): Promise<void> {
  const flyer = flyerA5(cleFlyer ?? "");
  if (!flyer) {
    console.error(`Flyer inconnu. Connus : ${FLYERS_A5.map((f) => f.cle).join(", ")}.`);
    process.exit(1);
  }
  if (!chemin || !existsSync(chemin)) {
    console.error(`Fichier introuvable : ${chemin ?? "(aucun chemin donné)"}.`);
    process.exit(1);
  }
  const pdf = readFileSync(chemin);
  if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    console.error("Ce fichier n'est pas un PDF (il ne commence pas par « %PDF- ») : refusé.");
    process.exit(1);
  }
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const mm = (v: number) => (v * 25.4) / 72;
  const auFormat = doc.getPages().every((p) => {
    const { width, height } = p.getMediaBox();
    return (
      p.getRotation().angle % 360 === 0 &&
      Math.abs(mm(width) - flyer.page.largeur) < 0.5 &&
      Math.abs(mm(height) - flyer.page.hauteur) < 0.5
    );
  });
  if (doc.getPageCount() !== flyer.faces.length || !auFormat) {
    console.error(
      `Refusé : il faut ${flyer.faces.length} pages de ${flyer.page.largeur} × ${flyer.page.hauteur} mm.`,
    );
    process.exit(1);
  }
  await remplacerFond(cleFondFlyerA5(flyer.cle), chemin, pdf, `${flyer.cle}-fond`, appliquer);
}

/** Un aperçu de flyer à remplir : WebP au format fini (la page après la coupe), vérifié avant dépôt. */
async function deposerApercuA5(
  cleFlyer: string | undefined,
  chemin: string | undefined,
  face: FaceApercuA5,
  appliquer: boolean,
): Promise<void> {
  const flyer = flyerA5(cleFlyer ?? "");
  if (!flyer) {
    console.error(`Flyer inconnu. Connus : ${FLYERS_A5.map((f) => f.cle).join(", ")}.`);
    process.exit(1);
  }
  if (!chemin || !existsSync(chemin)) {
    console.error(`Fichier introuvable : ${chemin ?? "(aucun chemin donné)"}.`);
    process.exit(1);
  }
  const image = readFileSync(chemin);
  const { default: sharp } = await import("sharp");
  const meta = await sharp(image).metadata();
  const largeur = flyer.format === "depliant" ? 1280 : 640;
  const hauteur = Math.round(
    (largeur * (flyer.page.hauteur - 2 * FOND_PERDU_MM)) / (flyer.page.largeur - 2 * FOND_PERDU_MM),
  );
  // La zone de contact est dessinée par-dessus en mm : un autre cadrage la décalerait.
  if (
    meta.format !== "webp" ||
    meta.width !== largeur ||
    Math.abs((meta.height ?? 0) - hauteur) > 2
  ) {
    console.error(`Refusé : il faut un WebP de ${largeur} × ${hauteur} px (sans fond perdu).`);
    process.exit(1);
  }
  await remplacerFond(
    cleApercuFlyerA5(flyer.cle, face),
    chemin,
    image,
    `${flyer.cle}-${face}`,
    appliquer,
    { type: "image/webp", extension: "webp" },
  );
}

/** Écrit un fond à sa clé fixe ; le fichier remplacé est d'abord copié sous `archives/`. */
async function remplacerFond(
  cle: string,
  chemin: string,
  pdf: Buffer,
  nomArchive: string,
  appliquer: boolean,
  { type, extension } = { type: "application/pdf", extension: "pdf" },
): Promise<void> {
  const sha256 = createHash("sha256").update(pdf).digest("hex");
  console.log(`Clé R2    : ${cle}`);
  console.log(`Fichier   : ${chemin} — ${mo(pdf.byteLength)} — sha256 ${sha256}`);
  if (!appliquer) {
    console.log("Essai à blanc : rien n'est écrit. Ajoutez --appliquer pour déposer.");
    return;
  }
  exigerR2();
  const ancien = await getObjectBufferR2(cle);
  if (!ancien?.byteLength && (await enteteObjetR2(cle))) {
    console.error(
      "Fichier en place présent mais illisible : rien n'est déposé. Relancez plus tard.",
    );
    process.exit(1);
  }
  if (ancien?.byteLength) {
    const shaAncien = createHash("sha256").update(ancien).digest("hex");
    const cleArchive = `${PREFIXE_DOCUMENTS_APPORTEURS}archives/${nomArchive}-${shaAncien.slice(0, 16)}.${extension}`;
    await uploadToR2(cleArchive, ancien, type, { sha256: shaAncien });
    console.log(`Version remplacée gardée : ${cleArchive}`);
  }
  await uploadToR2(cle, pdf, type, { sha256 });
  console.log("Déposé.");
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
