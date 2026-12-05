import { beforeAll, describe, it } from "vitest";
import {
  prisma,
  scenario,
  creerFiche,
  adresse,
  vsl,
  attendreMails,
  silence,
  htmlDe,
  liens,
  resume,
  remettreLimiteurAZero,
  LIEN_APPORTEUR,
  H,
  J,
  brancherFauxCalendly,
} from "./socle";
import { passerInvitationsAuto } from "@/features/commercial-application/invitation-auto";
import { envoyerInvitationApporteur } from "@/features/commercial-application/invitation-apporteur";
import { hashEmailForLookup } from "@/lib/security/email-hash";

beforeAll(async () => {
  brancherFauxCalendly();
  await remettreLimiteurAZero();
});

async function balayer() {
  return passerInvitationsAuto(new Date());
}
async function reserver(ficheId: string, email: string, statut = "scheduled") {
  await prisma.calendlyEvent.create({
    data: {
      eventTypeName: "Échange apporteur d'affaires (15 min)",
      eventTypeSlug: "echange-apporteur",
      status: statut as never,
      source: "api_poll",
      eventUri: `https://api.calendly.com/scheduled_events/${ficheId}`,
      inviteeUri: `https://api.calendly.com/scheduled_events/${ficheId}/invitees/x`,
      inviteeEmail: email,
      linkedSubmissionId: ficheId,
      startTime: new Date(Date.now() + J),
      rawPayload: {} as never,
    } as never,
  });
}
// Le lien du corps est la page de réservation du SITE (qui embarque le lien Calendly), jamais le lien Calendly nu.
function lienOk(html: string) {
  return liens(html).some((l) =>
    /\/fr\/appel\/apporteur\?depuis=email-invitation-apporteur$/.test(l),
  );
}

describe("invitation automatique", () => {
  it("INV-01 dossier complet : pas avant 15 min, puis oui", async () => {
    await scenario(
      "INV-01",
      "Invitation auto du dossier complet (+15 min)",
      "Rien à 10 min ; à 20 min : « Ta candidature est retenue » + lien Calendly valide",
      async ({ verifier, preuve }) => {
        const e = adresse("inv01");
        const id = await creerFiche({ email: e, age: 10 * 60_000 });
        await balayer();
        verifier((await silence(e, 3000)).length === 0, "un e-mail est parti avant 15 minutes");
        await prisma.submission.update({
          where: { id },
          data: { submittedAt: new Date(Date.now() - 20 * 60_000) },
        });
        const cr = await balayer();
        preuve(`compte rendu ${JSON.stringify(cr)}`);
        const ms = await attendreMails(e, 1);
        preuve(resume(ms));
        verifier(ms.length === 1, `attendu 1 invitation, obtenu ${ms.length}`);
        if (ms[0]) {
          const h = await htmlDe(ms[0].n);
          verifier(/candidature|apporteur/i.test(ms[0].objet), `objet inattendu : ${ms[0].objet}`);
          verifier(lienOk(h), "le lien Calendly de l'échange n'est pas dans le corps");
          verifier(/Bonjour Camille/.test(h), "salutation absente");
          preuve(
            `liens : ${liens(h)
              .filter((l) => /calendly|devenir|apporteur/.test(l))
              .join(" , ")}`,
          );
        }
      },
    );
  });
  it("INV-02 fenêtre de 72 h", async () => {
    await scenario(
      "INV-02",
      "Fenêtre de 72 h",
      "À 80 h : aucune invitation ; à 70 h : une invitation",
      async ({ verifier, preuve }) => {
        const vieux = adresse("inv02v");
        const frais = adresse("inv02f");
        await creerFiche({ email: vieux, age: 80 * H });
        await creerFiche({ email: frais, age: 70 * H });
        await balayer();
        const a = await silence(vieux, 4000);
        const b = await attendreMails(frais, 1);
        preuve(`80 h : ${resume(a)} ; 70 h : ${resume(b)}`);
        verifier(a.length === 0, "invitation envoyée au-delà de 72 h");
        verifier(b.length === 1, "pas d'invitation à 70 h");
      },
    );
  });
  it("INV-03 déjà réservé (même annulé) : pas d'invitation", async () => {
    await scenario(
      "INV-03",
      "Pas d'invitation si réservé (même annulé)",
      "aucun e-mail dans les deux cas",
      async ({ verifier, preuve }) => {
        const r = adresse("inv03r");
        const c = adresse("inv03c");
        const ir = await creerFiche({ email: r, age: 30 * 60_000 });
        const ic = await creerFiche({ email: c, age: 30 * 60_000 });
        await reserver(ir, r, "scheduled");
        await reserver(ic, c, "canceled");
        const cr = await balayer();
        preuve(JSON.stringify(cr.ecartees));
        verifier((await silence(r, 3000)).length === 0, "invitée alors que réservée");
        verifier(
          (await silence(c, 100)).length === 0,
          "invitée alors que sa réservation (annulée) existe — règle du code : même annulée",
        );
      },
    );
  });
  it("INV-04 opposition, adresse en erreur, fiche archivée", async () => {
    await scenario(
      "INV-04",
      "Gardes : opposition / rebond dur / archivée",
      "aucun e-mail pour les trois",
      async ({ verifier, preuve }) => {
        const o = adresse("inv04o");
        const b = adresse("inv04b");
        const a = adresse("inv04a");
        await creerFiche({ email: o, age: 30 * 60_000 });
        await creerFiche({ email: b, age: 30 * 60_000 });
        await creerFiche({ email: a, age: 30 * 60_000, archivee: true });
        await prisma.emailOpposition.create({
          data: { emailHash: hashEmailForLookup(o)!, template: "apporteur-lien-espace" },
        });
        await prisma.emailLog.create({
          data: {
            template: "apporteur-lien-espace",
            recipient: b,
            status: "bounced",
            bounceType: "hard",
            bounceReason: "550 simulation",
            bouncedAt: new Date(),
          },
        });
        const cr = await balayer();
        preuve(JSON.stringify(cr));
        for (const [n, e] of [
          ["opposition", o],
          ["rebond dur", b],
          ["archivée", a],
        ] as const) {
          const ms = await silence(e, n === "opposition" ? 5000 : 200);
          verifier(ms.length === 0, `${n} : ${resume(ms)} est parti`);
        }
      },
    );
  });
  it("INV-05 filet du tunnel vidéo (24 h)", async () => {
    await scenario(
      "INV-05",
      "Filet vidéo : étape 2 + 24 h",
      "23 h : rien ; 25 h : invitation ; 25 h + réservé : rien ; 100 h : rien",
      async ({ verifier, preuve }) => {
        const e23 = adresse("inv05a");
        const e25 = adresse("inv05b");
        const eR = adresse("inv05c");
        const e100 = adresse("inv05d");
        const m = { source: "/apporteur-affaires/video" };
        for (const [e, ago] of [
          [e23, 23 * H],
          [e25, 25 * H],
          [eR, 25 * H],
          [e100, 100 * H],
        ] as const) {
          const id = await creerFiche({
            email: e,
            age: ago,
            details: { ...vsl(ago), source: m.source },
          });
          if (e === eR) await reserver(id, e);
        }
        const cr = await balayer();
        preuve(JSON.stringify(cr));
        verifier((await silence(e23, 2500)).length === 0, "invité à 23 h");
        const ms = await attendreMails(e25, 1);
        verifier(ms.length === 1, `25 h : ${ms.length} e-mail(s)`);
        if (ms[0]) verifier(lienOk(await htmlDe(ms[0].n)), "lien Calendly absent (filet)");
        verifier((await silence(eR, 200)).length === 0, "invité alors que réservé");
        verifier(
          (await silence(e100, 200)).length === 0,
          "invité à 100 h (hors fenêtre 24 h + 72 h)",
        );
      },
    );
  });
  it("INV-06 aucune double invitation (balayage x2 puis bouton console)", async () => {
    await scenario(
      "INV-06",
      "Pas de double invitation",
      "1 seul e-mail ; bouton console → « déjà invitée » ; « renvoyer » → 2e e-mail",
      async ({ verifier, preuve }) => {
        const e = adresse("inv06");
        const id = await creerFiche({ email: e, age: 30 * 60_000 });
        await balayer();
        await balayer();
        const un = await attendreMails(e, 1);
        await silence(e, 3000);
        const apres = await attendreMails(e, 1, 1000);
        verifier(apres.length === 1, `balayage x2 : ${apres.length} e-mails`);
        const r = await envoyerInvitationApporteur({
          submissionId: id,
          calendlyUrl: LIEN_APPORTEUR,
          adminId: null,
        });
        preuve(`bouton après auto : ${JSON.stringify(r)}`);
        verifier(
          !r.ok && r.erreur === "deja-invitee",
          "le bouton ne refuse pas une seconde invitation",
        );
        verifier(
          (await silence(e, 3000)).length === un.length,
          "un e-mail est parti malgré le refus",
        );
        const r2 = await envoyerInvitationApporteur({
          submissionId: id,
          calendlyUrl: LIEN_APPORTEUR,
          adminId: null,
          renvoyer: true,
        });
        verifier(r2.ok, "« renvoyer quand même » refusé");
        const ms = await attendreMails(e, 2);
        verifier(ms.length === 2, `après renvoi : ${ms.length}`);
      },
    );
  });
  it("INV-07 bouton console sur fiche fraîche", async () => {
    await scenario(
      "INV-07",
      "Invitation par le bouton de la console",
      "1 e-mail avec lien Calendly ; 2e clic refusé",
      async ({ verifier, preuve }) => {
        const e = adresse("inv07");
        const id = await creerFiche({
          email: e,
          age: 2 * 60_000,
          details: { source: "/apporteur-affaires", etape: 1 },
        });
        const r = await envoyerInvitationApporteur({
          submissionId: id,
          calendlyUrl: LIEN_APPORTEUR,
          adminId: null,
        });
        verifier(r.ok, `refus : ${JSON.stringify(r)}`);
        const ms = await attendreMails(e, 1);
        preuve(resume(ms));
        verifier(ms.length === 1, `${ms.length} e-mail(s)`);
        if (ms[0]) verifier(lienOk(await htmlDe(ms[0].n)), "lien Calendly absent");
        const r2 = await envoyerInvitationApporteur({
          submissionId: id,
          calendlyUrl: LIEN_APPORTEUR,
          adminId: null,
        });
        verifier(!r2.ok && r2.erreur === "deja-invitee", "second clic non refusé");
      },
    );
  });
  it("INV-06b bouton console d'abord, balayage ensuite", async () => {
    await scenario(
      "INV-06b",
      "Bouton console puis balayage automatique",
      "1 seul e-mail au total",
      async ({ verifier, preuve }) => {
        const e = adresse("inv06b");
        const id = await creerFiche({ email: e, age: 30 * 60_000 });
        const r = await envoyerInvitationApporteur({
          submissionId: id,
          calendlyUrl: LIEN_APPORTEUR,
          adminId: null,
        });
        verifier(r.ok, "bouton refusé");
        await attendreMails(e, 1);
        const cr = await balayer();
        await balayer();
        preuve(JSON.stringify(cr.ecartees));
        verifier(
          (await silence(e, 3500)).length === 1,
          "le balayage a renvoyé une invitation après le bouton",
        );
      },
    );
  });
  it("INV-04b fiche effacée (RGPD)", async () => {
    await scenario(
      "INV-04b",
      "Fiche effacée (art. 17) : rien ne part",
      "aucun e-mail",
      async ({ verifier }) => {
        const e = adresse("inv04e");
        const id = await creerFiche({ email: e, age: 30 * 60_000 });
        await prisma.submission.update({ where: { id }, data: { deletedAt: new Date() } });
        const e2 = adresse("inv04f");
        await creerFiche({ email: e2, age: 30 * 60_000, nom: "[erased-rgpd-art17]" });
        await balayer();
        verifier((await silence(e, 3000)).length === 0, "fiche supprimée invitée");
        verifier((await silence(e2, 100)).length === 0, "fiche au nom effacé invitée");
      },
    );
  });
});
