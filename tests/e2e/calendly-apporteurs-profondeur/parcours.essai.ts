import { beforeAll, describe, it, vi } from "vitest";

// Seuls le contexte de requête Next (en-têtes, cookies, IP) est simulé : base, Redis, files, worker et SMTP sont réels.
let ipN = 10;
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest-essai" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/client-ip", async (orig) => ({
  ...(await orig<object>()),
  getClientIp: async () => `203.0.113.${ipN++ % 250}`,
}));
vi.mock("next/cache", () => ({
  revalidatePath: () => undefined,
  revalidateTag: () => undefined,
  unstable_cache: (f: unknown) => f,
}));

import {
  prisma,
  scenario,
  adresse,
  attendreMails,
  htmlDe,
  liens,
  resume,
  dormir,
  silence,
  remettreLimiteurAZero,
  brancherFauxCalendly,
  creerRdv,
  webhook,
  H,
} from "./socle";
import { passerInvitationsAuto } from "@/features/commercial-application/invitation-auto";
import { hashEmailForLookup } from "@/lib/security/email-hash";

beforeAll(async () => {
  brancherFauxCalendly();
  await remettreLimiteurAZero();
});
const lienSite = (h: string) => liens(h).filter((l) => /\/fr\/appel\/apporteur/.test(l));

function dossier(email: string) {
  return {
    prenom: "Camille",
    nom: "Essai",
    email,
    telephone: "0612345678",
    ville: "Grenoble",
    codePostal: "38000",
    b2bDejaVendu: true,
    b2bAnnees: "5-10",
    experiences: [
      {
        entreprise: "Exemple SAS",
        ville: "Grenoble",
        poste: "Chargée d'affaires",
        debut: "2019-03",
        posteActuel: true,
      },
    ],
    iaUtilise: false,
    informatiqueUtilise: false,
    zoneMobile: true,
    deplacement: "oui",
    pitch: "Je connais bien le tissu des PME de l'Isère et je sais les écouter. ".repeat(3),
    disponibilite: "2027-01",
    permisVehicule: true,
    consent: true,
  };
}

describe("parcours d'entrée", () => {
  it("PARC-01 dossier complet : accusé, puis invitation à +15 min", async () => {
    await scenario(
      "PARC-01",
      "Accusé du dossier complet (vraie action serveur)",
      "fiche créée ; accusé avec bouton de réservation du site ; 15 min plus tard l'invitation « retenue »",
      async ({ verifier, preuve }) => {
        const { submitCommercialApplicationAction } =
          await import("@/features/commercial-application/actions");
        const e = adresse("parc01");
        const fd = new FormData();
        fd.set("payload", JSON.stringify(dossier(e)));
        fd.set("locale", "fr");
        const r = await submitCommercialApplicationAction({ ok: false } as never, fd);
        preuve(`action : ${JSON.stringify(r)}`);
        verifier(r.ok === true, "dossier refusé : " + JSON.stringify(r));
        const f = await prisma.submission.findFirst({
          where: { contactEmailHash: hashEmailForLookup(e) },
        });
        verifier(!!f, "fiche absente");
        const ms = await attendreMails(e, 1);
        preuve(resume(ms));
        verifier(ms.length === 1, `${ms.length} accusé(s)`);
        if (ms[0]) {
          const h = await htmlDe(ms[0].n);
          const l = lienSite(h);
          preuve(`liens de réservation : ${l.join(" , ")}`);
          verifier(l.length > 0, "accusé sans bouton « Réserver votre échange »");
          verifier(/Camille/.test(h), "salutation absente");
        }
        await passerInvitationsAuto(new Date());
        verifier((await silence(e, 3000)).length === 1, "invitation partie avant 15 min");
        await prisma.submission.update({
          where: { id: f!.id },
          data: { submittedAt: new Date(Date.now() - 20 * 60_000) },
        });
        await passerInvitationsAuto(new Date());
        const apres = await attendreMails(e, 2);
        preuve(resume(apres));
        verifier(apres.length === 2, `${apres.length} e-mails après +15 min (accusé + invitation)`);
        // Une personne qui a réservé dans l'intervalle ne reçoit pas l'invitation (règle du 11/11).
        const e2 = adresse("parc01b");
        const fd2 = new FormData();
        fd2.set("payload", JSON.stringify(dossier(e2)));
        fd2.set("locale", "fr");
        await submitCommercialApplicationAction({ ok: false } as never, fd2);
        await attendreMails(e2, 1);
        const rdv = creerRdv(e2, 3 * 24 * H);
        await webhook("invitee.created", rdv);
        const f2 = await prisma.submission.findFirst({
          where: { contactEmailHash: hashEmailForLookup(e2) },
        });
        await prisma.submission.update({
          where: { id: f2!.id },
          data: { submittedAt: new Date(Date.now() - 20 * 60_000) },
        });
        await passerInvitationsAuto(new Date());
        verifier(
          (await silence(e2, 3000)).filter((m) => /retenue|réservez|étape suivante/i.test(m.objet))
            .length === 0,
          "invitation envoyée à une personne qui a réservé",
        );
      },
    );
  });
  it("PARC-02 tunnel vidéo étape 2 puis filet à 24 h", async () => {
    await scenario(
      "PARC-02",
      "Tunnel vidéo étape 2 → B1 → filet 24 h",
      "B1 avec bouton de réservation ; à 24 h sans réservation : invitation ; réservé : rien",
      async ({ verifier, preuve }) => {
        const { capturerLeadVsl, completerLeadVsl } =
          await import("@/features/commercial-application/lead-vsl-actions");
        const e = adresse("parc02");
        const e2 = adresse("parc02b");
        const ids: string[] = [];
        for (const mail of [e, e2]) {
          const c = await capturerLeadVsl({
            prenom: "Camille",
            email: mail,
            consent: true,
            ctx: { query: "", renderedAt: Date.now() - 20_000 },
          });
          if (!c.ok) {
            verifier(false, "capture refusée " + JSON.stringify(c));
            return;
          }
          await dormir(2600);
          const f = await completerLeadVsl({
            jeton: c.jeton,
            telephone: "0612345678",
            reponseId: "5-20",
            consent: true,
          });
          preuve(`étape 2 (${mail.slice(0, 7)}) : ${JSON.stringify(f)}`);
          verifier(f.ok === true, "étape 2 refusée");
          ids.push(c.leadId);
        }
        // B1 part avec 15 min de retard (job différé BullMQ) : on avance l'horloge en le promouvant.
        const { emailsQueue } = await import("@/server/queue/queues");
        const { jobIdVslEtape2 } =
          await import("@/features/commercial-application/relances-lead-apporteur");
        const promouvoir = async (m: string) => {
          const j = await emailsQueue!.getJob(jobIdVslEtape2(hashEmailForLookup(m)!));
          if (j) await j.promote();
          return !!j;
        };
        verifier(await promouvoir(e), "job B1 différé absent");
        const rdvAvant = creerRdv(e2, 3 * 24 * H);
        await webhook("invitee.created", rdvAvant);
        const b1e2 = await promouvoir(e2);
        preuve(`B1 de la personne qui a réservé dans les 15 min : job présent=${b1e2}`);
        verifier(!b1e2, "B1 toujours en file alors que la personne a réservé");
        const b1 = await attendreMails(e, 1);
        preuve(resume(b1));
        verifier(b1.length === 1, `B1 : ${b1.length}`);
        if (b1[0]) {
          const h = await htmlDe(b1[0].n);
          const l = liens(h).filter((x) => /appel|calendly/.test(x));
          preuve(`liens B1 : ${l.join(" , ")}`);
          verifier(l.length > 0, "B1 sans bouton de réservation");
        }
        const fiche = async (m: string) =>
          prisma.submission.findFirst({ where: { contactEmailHash: hashEmailForLookup(m) } });
        for (const m of [e, e2]) {
          const f = await fiche(m);
          if (!f) {
            verifier(false, "fiche absente");
            continue;
          }
          const d = f.details as { vsl?: { atteinte?: { e2?: string } } };
          const t = new Date(Date.now() - 25 * H).toISOString();
          await prisma.submission.update({
            where: { id: f.id },
            data: {
              submittedAt: new Date(Date.now() - 25 * H),
              details: {
                ...(f.details as object),
                vsl: {
                  ...(f.details as { vsl: object }).vsl,
                  atteinte: { ...(d.vsl?.atteinte ?? {}), e2: t },
                },
              },
            },
          });
        }
        await passerInvitationsAuto(new Date());
        const apres = await attendreMails(e, 2);
        preuve(`non réservé : ${resume(apres)}`);
        verifier(apres.length === 2, `filet : ${apres.length} e-mails`);
        verifier(
          (await silence(e2, 3000)).filter((m) => /retenue|étape suivante|réservez/i.test(m.objet))
            .length === 0,
          "filet envoyé à une personne qui a réservé",
        );
      },
    );
  });
});
