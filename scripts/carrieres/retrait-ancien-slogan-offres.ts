/**
 * Retrait d'un ancien slogan dans 10 offres d'emploi (périmètre figé dans `plan.ts`).
 *
 *   --dry-run (DÉFAUT)           lit, affiche le plan et PLAN_SHA, n'écrit rien.
 *   --apply --plan-sha=<sha>     écrit les 10 `bodyFr` en une transaction, tout ou rien.
 *   --restore --plan-sha=<sha>   remet les textes d'origine de ce passage, tout ou rien.
 *   --rapport=<fichier>          rapport (textes publiés, états, empreintes).
 *
 * `updatedAt` est réécrit à sa propre valeur : retirer deux mots n'est pas une mise à jour.
 */
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { PrismaClient, type Prisma } from "../../prisma/generated/client";
import {
  ACTION_APPLY,
  ACTION_RETOUR,
  type Depot,
  type LigneJournal,
  type Offre,
  appliquer,
  essaiABlanc,
  restaurer,
} from "../../src/server/careers/retrait-ancien-slogan/ecriture";
import {
  PHRASES,
  SLOGAN,
  SLUGS,
  sha256,
} from "../../src/server/careers/retrait-ancien-slogan/plan";

const ACTEUR = "script:retrait-slogan-offres";
const prisma = new PrismaClient();

function lecture(db: Prisma.TransactionClient) {
  return {
    lireOffres: async (slugs: string[]) =>
      (await db.jobOffer.findMany({ where: { slug: { in: slugs } } })) as unknown as Offre[],
    lireJournal: async (action: string, description: string) =>
      (await db.contentGenAuditLog.findMany({
        where: { action, description },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })) as unknown as LigneJournal[],
  };
}

const depot: Depot = {
  ...lecture(prisma),
  transaction: (f) =>
    prisma.$transaction(
      (tx) =>
        f({
          ...lecture(tx),
          ecrire: async ({ id, avant, apres, updatedAt }) =>
            (
              await tx.jobOffer.updateMany({
                where: { id, bodyFr: avant, updatedAt },
                data: { bodyFr: apres, updatedAt },
              })
            ).count,
          journaliser: async (l) => {
            await tx.contentGenAuditLog.create({
              data: {
                action: l.action,
                settingKey: l.settingKey,
                oldValue: l.oldValue,
                newValue: l.newValue,
                description: l.description,
                actorEmail: ACTEUR,
              },
            });
          },
        }),
      { timeout: 60_000 },
    ),
};

function lireArguments(argv: string[]) {
  let mode: "dry-run" | "apply" | "restore" = "dry-run";
  let planSha = "";
  let rapport = "";
  const modes: string[] = [];
  for (const a of argv) {
    if (a === "--dry-run" || a === "--apply" || a === "--restore") {
      mode = a.slice(2) as typeof mode;
      modes.push(a);
    } else if (/^--plan-sha=[0-9a-f]{64}$/.test(a)) planSha = a.slice("--plan-sha=".length);
    else if (a.startsWith("--rapport=")) rapport = a.slice("--rapport=".length);
    else throw new Error(`Argument refusé : ${a}`);
  }
  if (modes.length > 1) throw new Error("Un seul mode à la fois.");
  if (mode !== "dry-run" && !planSha)
    throw new Error(`--${mode} exige --plan-sha=<64 caractères hexadécimaux>.`);
  return { mode, planSha, rapport };
}

const sortie: string[] = [];
function dire(ligne: string) {
  sortie.push(ligne);
  console.log(ligne);
}

/** Le texte réellement en base, autour de l'endroit où la phrase est attendue. */
function extraitLu(bodyFr: string, apresAttendu: string): string {
  const i = [SLOGAN, apresAttendu, "cabinet", "Axion-IA"]
    .map((repere) => bodyFr.indexOf(repere))
    .find((position) => position >= 0);
  const debut = Math.max(0, (i ?? 0) - 60);
  return `« ${bodyFr.slice(debut, debut + 260).replace(/\s+/g, " ")} »`;
}

async function essai() {
  const plan = await essaiABlanc(depot);
  for (const l of plan.lignes) {
    const phrase = PHRASES.find((p) => p.slug === l.slug)!;
    dire(`\n### ${l.slug} : ${l.retrait.etat}`);
    if (l.retrait.etat === "refus") dire(`motif : ${l.retrait.motif}`);
    if (l.retrait.etat === "a-ecrire") {
      dire(`avant : ${phrase.avant}`);
      dire(`après : ${phrase.apres}`);
    } else dire(`lu en base : ${extraitLu(l.avant, phrase.apres)}`);
    dire(
      `statut ${String(l.offre.status)} · updatedAt ${l.updatedAt.toISOString()} · publishedAt ${
        l.offre.publishedAt instanceof Date ? l.offre.publishedAt.toISOString() : "aucun"
      }`,
    );
    dire(`empreintes du corps : ${sha256(l.avant)} -> ${sha256(l.apres)}`);
    if (l.autresChamps.length > 0)
      dire(`⚠ ancien slogan aussi dans (non écrit) : ${l.autresChamps.join(", ")}`);
  }
  dire(`\nÉTATS a-ecrire=${plan.aEcrire} deja-fait=${plan.dejaFait} refus=${plan.refus}`);
  dire(`PLAN_SHA=${plan.sha}`);
  if (plan.refus > 0) process.exitCode = 1;
}

/** Après commit, hors transaction : seul `bodyFr` a changé et le journal est là. */
async function verifier(initiales: Offre[], action: string, planSha: string, ecrits: number) {
  const relues = await depot.lireOffres([...SLUGS]);
  const journal = (await depot.lireJournal(action, `plan-sha=${planSha}`)).slice(0, ecrits);
  const ecarts = initiales.flatMap((avant) => {
    const apres = relues.find((o) => o.id === avant.id);
    const ligne = journal.find((l) => l.settingKey === `job_offer:${avant.id}`);
    if (!apres || !ligne) return [`${avant.slug} : offre ou ligne de journal introuvable`];
    if (apres.bodyFr !== ligne.newValue.bodyFr) return [`${avant.slug} : corps différent`];
    const champs = Object.keys(avant).filter(
      (c) => c !== "bodyFr" && !isDeepStrictEqual(avant[c], apres[c]),
    );
    return champs.length > 0 ? [`${avant.slug} : champs modifiés : ${champs.join(", ")}`] : [];
  });
  if (ecarts.length > 0)
    throw new Error(
      `ÉCRITURE FAITE mais contrôle en écart, à regarder avant toute suite : ${ecarts.join(" ; ")}`,
    );
  dire("Contrôle après écriture : seul bodyFr a changé, journal présent.");
}

async function main() {
  const { mode, planSha, rapport } = lireArguments(process.argv.slice(2));
  dire(`── Retrait de l'ancien slogan des offres : ${mode} ──`);
  try {
    if (mode === "dry-run") {
      await essai();
      dire("Essai à blanc : RIEN n'a été écrit en base.");
      return;
    }
    const initiales = await depot.lireOffres([...SLUGS]);
    const n =
      mode === "apply"
        ? (await appliquer(depot, planSha)).ecrits
        : (await restaurer(depot, planSha)).restaures;
    dire(`Offres écrites : ${n}`);
    if (n > 0)
      await verifier(initiales, mode === "apply" ? ACTION_APPLY : ACTION_RETOUR, planSha, n);
  } finally {
    if (rapport) fs.writeFileSync(rapport, `${sortie.join("\n")}\n`);
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
