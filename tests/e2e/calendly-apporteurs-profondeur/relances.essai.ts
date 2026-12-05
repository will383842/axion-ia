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
  dormir,
  remettreLimiteurAZero,
  brancherFauxCalendly,
  creerRdv,
  webhook,
  LIEN_APPORTEUR,
  J,
} from "./socle";
import { envoyerInvitationApporteur } from "@/features/commercial-application/invitation-apporteur";
import { passerRelancesInvitation } from "@/features/commercial-application/relances-invitation-apporteur";
import { hashEmailForLookup } from "@/lib/security/email-hash";

beforeAll(async () => {
  brancherFauxCalendly();
  await remettreLimiteurAZero();
});

/** Invite par le bouton, attend le départ réel (journal « sent »), puis date l'invitation. */
async function inviteEtDate(e: string, ageInvitation: number): Promise<string> {
  const id = await creerFiche({
    email: e,
    age: 10 * J,
    details: { source: "/apporteur-affaires", etape: 1 },
  });
  const r = await envoyerInvitationApporteur({
    submissionId: id,
    calendlyUrl: LIEN_APPORTEUR,
    adminId: null,
  });
  if (!r.ok) throw new Error("invitation refusée : " + JSON.stringify(r));
  await attendreMails(e, 1);
  for (let i = 0; i < 20; i++) {
    const n = await prisma.emailLog.count({
      where: { entityId: id, template: "apporteur-invitation-appel", status: "sent" },
    });
    if (n) break;
    await dormir(500);
  }
  await prisma.emailLog.updateMany({
    where: { entityId: id, template: "apporteur-invitation-appel" },
    data: { createdAt: new Date(Date.now() - ageInvitation) },
  });
  return id;
}
const lienSite = (h: string) => liens(h).some((l) => /\/fr\/appel\/apporteur\?/.test(l));

describe("relances J+3 / J+7", () => {
  it("REL-01 J+2 rien ; J+3 ; J+7 ; puis plus rien", async () => {
    await scenario(
      "REL-01",
      "Relances J+3 puis J+7 puis silence",
      "rien à J+2 ; « rappel » à J+3 ; dernier à J+7 ; rien après ; pas de doublon",
      async ({ verifier, preuve }) => {
        const e = adresse("rel01");
        const id = await inviteEtDate(e, 2 * J);
        await passerRelancesInvitation(new Date());
        verifier((await attendreMails(e, 2, 3000)).length === 1, "relance à J+2");
        await prisma.emailLog.updateMany({
          where: { entityId: id, template: "apporteur-invitation-appel" },
          data: { createdAt: new Date(Date.now() - 3 * J - 3600_000) },
        });
        const c3 = await passerRelancesInvitation(new Date());
        preuve(`J+3 : ${JSON.stringify(c3.envoyees)}`);
        await passerRelancesInvitation(new Date());
        const ms3 = await attendreMails(e, 2);
        preuve(resume(ms3));
        verifier(ms3.length === 2, `J+3 : ${ms3.length} e-mails (invitation + 1 relance)`);
        if (ms3[1]) {
          const h = await htmlDe(ms3[1].n);
          verifier(lienSite(h), "relance J+3 sans lien de réservation");
        }
        for (let i = 0; i < 20; i++) {
          const n = await prisma.emailLog.count({
            where: { entityId: id, template: "apporteur-invitation-relance", status: "sent" },
          });
          if (n) break;
          await dormir(500);
        }
        await prisma.emailLog.updateMany({
          where: { entityId: id, template: "apporteur-invitation-appel" },
          data: { createdAt: new Date(Date.now() - 7 * J - 3600_000) },
        });
        await prisma.emailLog.updateMany({
          where: { entityId: id, template: "apporteur-invitation-relance" },
          data: { createdAt: new Date(Date.now() - 4 * J) },
        });
        const c7 = await passerRelancesInvitation(new Date());
        preuve(`J+7 : ${JSON.stringify(c7.envoyees)}`);
        const ms7 = await attendreMails(e, 3);
        preuve(resume(ms7));
        verifier(ms7.length === 3, `J+7 : ${ms7.length} e-mails`);
        for (let i = 0; i < 20; i++) {
          const n = await prisma.emailLog.count({
            where: { entityId: id, template: "apporteur-invitation-relance", status: "sent" },
          });
          if (n >= 2) break;
          await dormir(500);
        }
        await passerRelancesInvitation(new Date());
        await passerRelancesInvitation(new Date(Date.now() + 8 * J));
        verifier((await silence(e, 3000)).length === 3, "une 3e relance est partie");
      },
    );
  });
  it("REL-02 réservé (même annulé) / opposition : pas de relance", async () => {
    await scenario(
      "REL-02",
      "Pas de relance si réservé, annulé ou opposé",
      "aucune relance dans les trois cas",
      async ({ verifier, preuve }) => {
        const r = adresse("rel02r");
        const c = adresse("rel02c");
        const o = adresse("rel02o");
        const ir = await inviteEtDate(r, 3 * J + 3600_000);
        const ic = await inviteEtDate(c, 3 * J + 3600_000);
        await inviteEtDate(o, 3 * J + 3600_000);
        const rr = creerRdv(r, 2 * J);
        const rc = creerRdv(c, 2 * J);
        await webhook("invitee.created", rr);
        await webhook("invitee.created", rc);
        rc.statut = "canceled";
        await webhook("invitee.canceled", rc);
        await prisma.emailOpposition.create({
          data: { emailHash: hashEmailForLookup(o)!, template: "apporteur-lien-espace" },
        });
        const cr = await passerRelancesInvitation(new Date());
        preuve(JSON.stringify(cr.ecartees));
        void ir;
        void ic;
        const base = {
          r: (await attendreMails(r, 1)).length,
          c: (await attendreMails(c, 1)).length,
          o: (await attendreMails(o, 1)).length,
        };
        await dormir(3000);
        const filtre = async (e: string) =>
          (await silence(e, 100)).filter((m) => /vous attend|Dernier rappel/i.test(m.objet));
        for (const [n, e] of [
          ["réservé", r],
          ["annulé", c],
          ["opposé", o],
        ] as const) {
          const x = await filtre(e);
          verifier(x.length === 0, `${n} : relance partie (${resume(x)})`);
        }
        void base;
      },
    );
  });
});
