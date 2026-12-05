import { beforeAll, describe, it } from "vitest";
import {
  prisma,
  scenario,
  creerFiche,
  adresse,
  attendreMails,
  silence,
  htmlDe,
  liens,
  resume,
  mails,
  dormir,
  remettreLimiteurAZero,
  viderAgenda,
  panne,
  brancherFauxCalendly,
  creerRdv,
  webhook,
  uriEvt,
  rdvs,
  H,
  J,
  NonTestable,
} from "./socle";
import { PASSAGES, executerPassage } from "@/server/calendly/rappels-appel";
import { refreshUpcomingCalendlyEvents } from "@/server/calendly/refresh";

beforeAll(async () => {
  brancherFauxCalendly();
  await viderAgenda();
  await remettreLimiteurAZero();
});

const passage = (moment: string) =>
  PASSAGES.find((p) => p.destinataire === "apporteur" && p.moment === moment)!;
const ligne = (uuid: string) =>
  prisma.calendlyEvent.findFirst({ where: { eventUri: { endsWith: uuid } } });
async function tick() {
  for (const m of ["confirmation", "j1", "h1"]) await executerPassage(passage(m), Date.now());
}
const horsSite = (h: string, r: { uuid: string; invitee: string }) => ({
  annul: liens(h).some((l) => l.includes(r.invitee) && /cancel/i.test(l)),
  depl: liens(h).some((l) => l.includes(r.invitee) && /resched/i.test(l)),
});

describe("rendez-vous apporteur", () => {
  it("RDV-01 réservation : webhook signé puis confirmation", async () => {
    await scenario(
      "RDV-01",
      "Réservation (webhook signé) → confirmation",
      "ligne créée + liée à la fiche ; 1 e-mail de confirmation avec liens du BON rendez-vous",
      async ({ verifier, preuve }) => {
        const e = adresse("rdv01");
        const id = await creerFiche({ email: e, age: 10 * 60_000 });
        const r = creerRdv(e, 3 * J);
        const w = await webhook("invitee.created", r);
        preuve(`webhook ${w.status} ${w.corps}`);
        verifier(w.status === 200, `statut ${w.status}`);
        const l = await ligne(r.uuid);
        verifier(!!l, "ligne CalendlyEvent absente");
        preuve(
          `ligne : statut=${l?.status} type=${(l as { typeRendezVous?: string })?.typeRendezVous} lié=${l?.linkedSubmissionId === id}`,
        );
        verifier(
          l?.linkedSubmissionId === id,
          "réservation non rattachée à la fiche de la personne",
        );
        await tick();
        const ms = await attendreMails(e, 1);
        preuve(resume(ms));
        verifier(ms.length === 1, `${ms.length} confirmation(s)`);
        if (ms[0]) {
          const h = await htmlDe(ms[0].n);
          const t = horsSite(h, r);
          preuve(
            `liens : ${liens(h)
              .filter((x) => /calendly|meet\.google|appel/.test(x))
              .join(" , ")}`,
          );
          verifier(
            h.includes(r.uuid.slice(0, 8)) ||
              liens(h).some((x) => x.includes("essai-" + r.uuid.slice(0, 8))),
            "lien de visio du bon rendez-vous absent",
          );
          verifier(
            t.annul && t.depl,
            `liens annuler/déplacer du bon rendez-vous : annuler=${t.annul} déplacer=${t.depl}`,
          );
        }
        await tick();
        verifier(
          (await attendreMails(e, 1, 800)).length === 1,
          "seconde confirmation au tick suivant",
        );
      },
    );
  });
  it("RDV-02 signature fausse / périmée", async () => {
    await scenario(
      "RDV-02",
      "Webhook mal signé ou périmé",
      "401 et rien en base",
      async ({ verifier }) => {
        const e = adresse("rdv02");
        const r = creerRdv(e, 2 * J);
        const a = await webhook("invitee.created", r, "mauvaise-cle");
        const b = await webhook(
          "invitee.created",
          r,
          undefined,
          Math.floor(Date.now() / 1000) - 3600,
        );
        verifier(a.status === 401, `mauvaise clé : ${a.status}`);
        verifier(b.status === 401, `horodatage périmé : ${b.status}`);
        verifier(!(await ligne(r.uuid)), "une ligne a été créée par un webhook rejeté");
      },
    );
  });
  it("RDV-03 webhook en double", async () => {
    await scenario(
      "RDV-03",
      "Webhooks invitee.created en double",
      "1 ligne, 1 confirmation",
      async ({ verifier, preuve }) => {
        const e = adresse("rdv03");
        await creerFiche({ email: e, age: 60_000 });
        const r = creerRdv(e, 3 * J);
        await webhook("invitee.created", r);
        await webhook("invitee.created", r);
        const n = await prisma.calendlyEvent.count({ where: { eventUri: { endsWith: r.uuid } } });
        verifier(n === 1, `${n} lignes`);
        await tick();
        await tick();
        await attendreMails(e, 1);
        await dormir(2500);
        const fin = (await mails()).filter((m) => m.a === e);
        preuve(resume(fin));
        verifier(fin.length === 1, `${fin.length} e-mails`);
      },
    );
  });
  it("RDV-04 rappel de la veille", async () => {
    await scenario(
      "RDV-04",
      "Rappel J-1",
      "pas à 30 h ; 1 rappel à 24 h 05 ; pas de doublon",
      async ({ verifier, preuve }) => {
        const loin = adresse("rdv04a");
        const e = adresse("rdv04b");
        await creerFiche({ email: loin, age: 60_000 });
        await creerFiche({ email: e, age: 60_000 });
        const r1 = creerRdv(loin, 30 * H);
        const r2 = creerRdv(e, 24 * H + 5 * 60_000);
        await webhook("invitee.created", r1);
        await webhook("invitee.created", r2);
        await executerPassage(passage("confirmation"), Date.now());
        await attendreMails(e, 1); // la confirmation d'abord
        await executerPassage(passage("j1"), Date.now());
        await executerPassage(passage("j1"), Date.now());
        const ms = await attendreMails(e, 2);
        preuve(`à 24 h 05 : ${resume(ms)}`);
        verifier(ms.length === 2, `confirmation + rappel attendus, obtenu ${ms.length}`);
        const lo = await silence(loin, 2500);
        verifier(lo.length === 1, `à 30 h : ${resume(lo)} (seule la confirmation attendue)`);
        const rappel = ms.find((m) => m !== ms[0]);
        if (rappel) {
          const h = await htmlDe(rappel.n);
          verifier(
            horsSite(h, r2).annul || horsSite(h, r2).depl,
            "rappel sans lien du bon rendez-vous",
          );
        }
      },
    );
  });
  it("RDV-05 rappel d'une heure", async () => {
    await scenario(
      "RDV-05",
      "Rappel H-1",
      "1 rappel à 65 min, aucun à 3 h",
      async ({ verifier, preuve }) => {
        const e = adresse("rdv05a");
        const t = adresse("rdv05b");
        await creerFiche({ email: e, age: 60_000 });
        await creerFiche({ email: t, age: 60_000 });
        const r = creerRdv(e, 65 * 60_000);
        const r3 = creerRdv(t, 3 * H);
        await webhook("invitee.created", r);
        await webhook("invitee.created", r3);
        await executerPassage(passage("confirmation"), Date.now());
        await attendreMails(e, 1);
        await executerPassage(passage("h1"), Date.now());
        await executerPassage(passage("h1"), Date.now());
        const ms = await attendreMails(e, 2);
        preuve(resume(ms));
        verifier(ms.length === 2, `${ms.length} e-mails (confirmation + H-1)`);
        verifier((await silence(t, 2000)).length === 1, "rappel H-1 envoyé 3 h avant");
      },
    );
  });
  it("RDV-06 déplacement", async () => {
    await scenario(
      "RDV-06",
      "Déplacement (reschedule)",
      "ancienne ligne annulée, nouvelle confirmation pour le nouveau créneau, aucun rappel de l'ancien",
      async ({ verifier, preuve }) => {
        const e = adresse("rdv06");
        await creerFiche({ email: e, age: 60_000 });
        const a = creerRdv(e, 3 * J);
        await webhook("invitee.created", a);
        await tick();
        await attendreMails(e, 1);
        a.statut = "canceled";
        a.annule = { par: "Camille Essai", type: "invitee", motif: "Rescheduled" };
        const b = creerRdv(e, 5 * J);
        b.ancien = `${uriEvt(a)}/invitees/${a.invitee}`;
        // Calendly émet DEUX webhooks : invitee.canceled (ancien créneau) puis invitee.created (nouveau).
        const w0 = await webhook("invitee.canceled", a);
        const w = await webhook("invitee.created", b);
        preuve(`webhooks ${w0.status}/${w.status}`);
        const la = await ligne(a.uuid);
        const lb = await ligne(b.uuid);
        preuve(`ancienne=${la?.status} nouvelle=${lb?.status}`);
        verifier(la?.status === "canceled", `ancienne ligne : ${la?.status}`);
        verifier(lb?.status === "scheduled", `nouvelle ligne : ${lb?.status}`);
        await tick();
        const ms = await attendreMails(e, 2);
        preuve(resume(ms));
        verifier(ms.length === 2, `${ms.length} e-mails (1 par créneau attendus)`);
        if (ms[1]) {
          const h = await htmlDe(ms[1].n);
          verifier(
            liens(h).some((x) => x.includes(b.invitee)),
            "confirmation du nouveau créneau sans les liens du nouveau rendez-vous",
          );
          verifier(
            !liens(h).some((x) => x.includes(a.invitee)),
            "confirmation du nouveau créneau avec les liens de l'ANCIEN",
          );
        }
      },
    );
  });
  it("RDV-06b déplacement : seul invitee.created reçu", async () => {
    await scenario(
      "RDV-06b",
      "Déplacement : seul le webhook de création arrive",
      "l'ancienne ligne est annulée au plus tard par le sondage (refresh) ; aucun rappel de l'ancien créneau",
      async ({ verifier, preuve }) => {
        const e = adresse("rdv06b");
        await creerFiche({ email: e, age: 60_000 });
        const a = creerRdv(e, 24 * H + 5 * 60_000);
        await webhook("invitee.created", a);
        await executerPassage(passage("confirmation"), Date.now());
        await attendreMails(e, 1);
        a.statut = "canceled";
        const b = creerRdv(e, 5 * J);
        b.ancien = `${uriEvt(a)}/invitees/${a.invitee}`;
        await webhook("invitee.created", b);
        const avant = (await ligne(a.uuid))?.status;
        preuve(`juste après le webhook : ancienne=${avant}`);
        await refreshUpcomingCalendlyEvents();
        const apres = (await ligne(a.uuid))?.status;
        preuve(`après le sondage : ancienne=${apres}`);
        verifier(apres === "canceled", `ancienne ligne toujours ${apres} après le sondage`);
        await executerPassage(passage("j1"), Date.now());
        await executerPassage(passage("confirmation"), Date.now());
        const ms = await attendreMails(e, 2);
        await dormir(2500);
        const fin = (await mails()).filter((m) => m.a === e);
        preuve(resume(fin));
        verifier(
          fin.length === 2,
          `${fin.length} e-mails : confirmation de l'ancien + du nouveau attendues, aucun rappel`,
        );
        void ms;
      },
    );
  });
  it("RDV-07/08 annulation par la personne et par l'hôte", async () => {
    for (const [id, par, type] of [
      ["RDV-07", "Camille Essai", "invitee"],
      ["RDV-08", "Will", "host"],
    ] as const) {
      await scenario(
        id,
        `Annulation par ${type === "host" ? "l'hôte" : "la personne"}`,
        "ligne annulée, motif lu, aucun rappel ensuite",
        async ({ verifier, preuve }) => {
          const e = adresse(id.toLowerCase().replace("-", ""));
          await creerFiche({ email: e, age: 60_000 });
          const r = creerRdv(e, 3 * J);
          await webhook("invitee.created", r);
          await executerPassage(passage("confirmation"), Date.now());
          await attendreMails(e, 1);
          r.statut = "canceled";
          r.annule = { par, type, motif: "Indisponible" };
          const w = await webhook("invitee.canceled", r);
          preuve(`webhook ${w.status}`);
          // On avance l'horloge : le créneau annulé entre dans la fenêtre du rappel J-1 (24 h) et H-1 (65 min).
          await prisma.calendlyEvent.updateMany({
            where: { eventUri: { endsWith: r.uuid } },
            data: { startTime: new Date(Date.now() + 24 * H + 5 * 60_000) },
          });
          const l = (await ligne(r.uuid)) as unknown as Record<string, unknown>;
          preuve(
            `ligne : statut=${l?.["status"]} (motif et auteur : portés par l'alerte interne seulement, non stockés)`,
          );
          verifier(l?.["status"] === "canceled", `statut ${l?.["status"]}`);
          await executerPassage(passage("j1"), Date.now());
          await executerPassage(passage("h1"), Date.now());
          verifier(
            (await silence(e, 3000)).length === 1,
            "rappel envoyé pour un rendez-vous annulé",
          );
        },
      );
    }
  });
  it("RDV-09 absence", async () => {
    await scenario(
      "RDV-09",
      "Absence (no-show)",
      "statut absent posé ; aucun e-mail à la personne",
      async ({ verifier, preuve }) => {
        const e = adresse("rdv09");
        await creerFiche({ email: e, age: 60_000 });
        const r = creerRdv(e, 3 * J);
        await webhook("invitee.created", r);
        await tick();
        await attendreMails(e, 1);
        await prisma.calendlyEvent.updateMany({
          where: { eventUri: { endsWith: r.uuid } },
          data: { startTime: new Date(Date.now() + 30 * 60_000) },
        });
        r.debut = new Date(Date.now() + 30 * 60_000);
        r.noShow = true;
        const w = await webhook("invitee_no_show.created", r);
        preuve(`webhook ${w.status}`);
        const l = await ligne(r.uuid);
        preuve(`statut=${l?.status}`);
        verifier(l?.status === ("no_show" as never), `statut ${l?.status}`);
        verifier((await silence(e, 2500)).length === 1, "e-mail à la personne après absence");
      },
    );
  });
  it("RDV-10 désordre : annulation avant création, annulation en double", async () => {
    await scenario(
      "RDV-10",
      "Webhooks dans le désordre",
      "annulation reçue avant la création : aucune confirmation ; doublon d'annulation : sans effet",
      async ({ verifier, preuve }) => {
        const e = adresse("rdv10");
        await creerFiche({ email: e, age: 60_000 });
        const r = creerRdv(e, 3 * J);
        r.statut = "canceled";
        r.annule = { par: "Camille Essai", type: "invitee", motif: "x" };
        const w1 = await webhook("invitee.canceled", r);
        const w2 = await webhook("invitee.created", r);
        const w3 = await webhook("invitee.canceled", r);
        const w4 = await webhook("invitee.canceled", r);
        preuve(`statuts ${w1.status}/${w2.status}/${w3.status}/${w4.status}`);
        verifier(
          [w1, w2, w3, w4].every((w) => w.status === 200),
          "un webhook n'a pas rendu 200",
        );
        const lignes = await prisma.calendlyEvent.findMany({
          where: { eventUri: { endsWith: r.uuid } },
        });
        preuve(`${lignes.length} ligne(s), statut ${lignes[0]?.status}`);
        verifier(lignes.length <= 1, `${lignes.length} lignes`);
        await tick();
        verifier(
          (await silence(e, 3000)).length === 0,
          "confirmation envoyée pour un rendez-vous déjà annulé",
        );
      },
    );
  });
  it("RDV-11 issue retenue / non retenue", async () => {
    await scenario(
      "RDV-11",
      "Issue de l'échange (retenue / non retenue)",
      "1 e-mail par issue, bon destinataire",
      async ({ verifier, preuve }) => {
        const { preparerIssueApporteur, envoyerIssue } =
          await import("@/features/admin-rendezvous/issue-apporteur-envoi");
        for (const issue of ["non_retenu", "retenu"] as const) {
          const e = adresse("rdv11" + issue[0]);
          await creerFiche({ email: e, age: 60_000 });
          const r = creerRdv(e, -2 * H);
          await webhook("invitee.created", r);
          const l = await ligne(r.uuid);
          if (!l) throw new NonTestable("ligne absente");
          const prep = await preparerIssueApporteur({
            calendlyEventId: l.id,
            issue,
            ouvrirDossier: issue === "retenu",
          });
          preuve(
            `${issue} : prep.ok=${prep.ok}${prep.ok ? "" : " " + (prep as { message: string }).message}`,
          );
          if (!prep.ok) {
            verifier(false, `préparation refusée : ${prep.message}`);
            continue;
          }
          const env = await envoyerIssue(prep);
          preuve(`${issue} : envoi=${JSON.stringify(env)}`);
          const ms = await attendreMails(e, 1);
          preuve(`${issue} : ${resume(ms)}`);
          verifier(ms.length === 1, `${issue} : ${ms.length} e-mail(s)`);
          if (ms[0]) {
            const h = await htmlDe(ms[0].n);
            preuve(
              `${issue} liens : ${[...new Set(liens(h))].filter((x) => !/unsubscribe|linkedin|mailto|formations/.test(x)).join(" , ")}`,
            );
          }
        }
      },
    );
  });
  it("RDV-12 agenda chargé : annulation d'un rendez-vous éloigné", async () => {
    await scenario(
      "RDV-12",
      "Agenda chargé (> 25 rendez-vous à venir) : annulation par webhook",
      "la ligne annulée passe « canceled » dès le webhook, et aucun rappel ne part ensuite",
      async ({ verifier, preuve }) => {
        await viderAgenda();
        rdvs.clear();
        // 30 rendez-vous plus proches (sans e-mail d'invité : le worker ne leur écrit pas).
        for (let i = 0; i < 30; i++)
          await prisma.calendlyEvent.create({
            data: {
              eventTypeName: "REMPLISSAGE-ESSAI",
              eventTypeSlug: "remplissage",
              inviteeName: "Rempli",
              status: "scheduled",
              source: "api_poll",
              eventUri: `https://api.calendly.com/scheduled_events/rempli-${i}`,
              inviteeUri: `https://api.calendly.com/scheduled_events/rempli-${i}/invitees/x`,
              startTime: new Date(Date.now() + (1 + i / 10) * J),
              rawPayload: {} as never,
            } as never,
          });
        const e = adresse("rdv12");
        await creerFiche({ email: e, age: 60_000 });
        const r = creerRdv(e, 6 * J); // éloigné : après les 30 autres
        await webhook("invitee.created", r);
        r.statut = "canceled";
        r.annule = { par: "Camille Essai", type: "invitee", motif: "x" };
        await prisma.calendlyEvent.updateMany({
          where: { eventUri: { endsWith: r.uuid } },
          data: { startTime: new Date(Date.now() + 6 * J) },
        });
        const w = await webhook("invitee.canceled", r);
        preuve(`webhook ${w.status}`);
        const l = await ligne(r.uuid);
        preuve(
          `statut après invitee.canceled : ${l?.status} ; ${await prisma.calendlyEvent.count({ where: { status: "scheduled" } })} lignes « scheduled » dont ${await prisma.calendlyEvent.count({ where: { eventTypeName: "REMPLISSAGE-ESSAI" } })} de remplissage`,
        );
        verifier(
          l?.status === "canceled",
          `la ligne reste « ${l?.status} » : la personne a annulé, le webhook l'a signalé, mais le sondage ne regarde que les 25 plus proches`,
        );
        await viderAgenda();
      },
    );
  });
  it("RDV-13 l'API Calendly hoquette au moment de la réservation", async () => {
    await scenario(
      "RDV-13",
      "Réservation non enrichie (hoquet de l'API) rattrapée par le sondage",
      "après le sondage de 10 min, la ligne porte nom et e-mail et la confirmation part",
      async ({ verifier, preuve }) => {
        await viderAgenda();
        rdvs.clear();
        const e = adresse("rdv13");
        await creerFiche({ email: e, age: 60_000 });
        const r = creerRdv(e, 3 * J);
        panne.invitee = 1; // la lecture de l'invitee échoue une fois : la ligne est créée, pas enrichie
        await webhook("invitee.created", r);
        const avant = await ligne(r.uuid);
        preuve(`après le webhook : nom=${avant?.inviteeName} e-mail=${avant?.inviteeEmail}`);
        verifier(
          !!avant && !avant.inviteeEmail,
          "précondition : la ligne devait rester non enrichie",
        );
        const cr = await refreshUpcomingCalendlyEvents();
        preuve(`sondage : ${JSON.stringify(cr)}`);
        const apres = await ligne(r.uuid);
        preuve(
          `après le sondage : nom=${apres?.inviteeName} e-mail=${apres?.inviteeEmail ? "présent" : "absent"}`,
        );
        verifier(
          !!apres?.inviteeEmail,
          "la ligne n'est JAMAIS enrichie : le sondage l'écarte (nom null exclu par NOT … = ERASED)",
        );
        await executerPassage(passage("confirmation"), Date.now());
        const ms = await attendreMails(e, 1, 8000);
        preuve(resume(ms));
        verifier(
          ms.length === 1,
          `${ms.length} confirmation(s) : la personne n'est jamais prévenue`,
        );
        await viderAgenda();
      },
    );
  });
});
