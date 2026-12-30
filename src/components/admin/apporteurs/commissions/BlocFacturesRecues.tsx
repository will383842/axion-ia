// Console « Commissions » : les primes à payer sur la facture de la personne (lot 4-F1). Rendu serveur.

import {
  FichiersAControler,
  lireFichiersMarques,
} from "@/components/admin/securite/FichiersAControler";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { challengesAvecAccordADonner } from "@/features/apporteurs-reseau/accord-facture-prime";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { versementMensuelActif } from "@/features/apporteurs-reseau/interrupteur-versement-mensuel";
import {
  lireFacturesRecues,
  lirePrimesAttendues,
} from "@/features/apporteurs-reseau/facture-recue";
import {
  CASES_CONTROLE,
  joursOuvresAvant,
  MOTIFS_REFUS_FACTURE,
  texteDetail,
  virerAuPlusTard,
} from "@/features/apporteurs-reseau/facture-recue-regles";
import { regleFactureRecue } from "@/features/apporteurs-reseau/echeance-contrat";
import type { RegleEcheance } from "@/features/apporteurs-reseau/echeance-contrat-regles";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { euros } from "@/features/apporteurs-reseau/regles";
import { regimeApplicableAu } from "@/features/apporteurs-reseau/tva-pieces";
import { ADRESSE_CONTACT } from "@/lib/email/enveloppe";
import { prisma } from "@/lib/prisma";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";

import { ControlerFacture, DetailAEnvoyer, EnregistrerFacture } from "./FacturesRecues";

const PETIT = "text-[length:var(--text-admin-sm)]";
const jour = (j: string) => j.split("-").reverse().join("/");

async function lire() {
  const [primes, factures, societe] = await Promise.all([
    lirePrimesAttendues(),
    lireFacturesRecues(),
    getOrganismeIdentite(),
  ]);
  const envoyes = new Set(
    (
      await prisma.activityLog.findMany({
        where: {
          action: "prime.detail_envoye",
          targetId: { in: primes.map((p) => p.commissionId) },
        },
        select: { targetId: true },
      })
    ).map((l) => l.targetId),
  );
  const aujourdhui = jourParis(new Date());
  const regimes = new Map<string, "assujetti" | "franchise_293b" | null>();
  for (const id of new Set(primes.map((p) => p.apporteurId)))
    regimes.set(id, (await regimeApplicableAu(id, aujourdhui)).regimeTva);
  // La règle de chaque contrat au jour de l'envoi : elle écrit le délai du détail à envoyer.
  const regles = new Map<string, RegleEcheance>();
  for (const id of new Set(primes.map((p) => p.apporteurId)))
    regles.set(id, await regleFactureRecue(id, aujourdhui));
  const marquees = await lireFichiersMarques(
    "ApporteurFactureRecue",
    factures.map((f) => ({ id: f.id, libelle: `Facture n° ${f.numero} (${f.personne})` })),
  );
  // Réglage « accord de facturation » éteint : rien n'est lu.
  const accords = new Map<string, Set<string>>();
  for (const id of new Set(primes.map((p) => p.apporteurId)))
    accords.set(id, await challengesAvecAccordADonner(id));
  return { primes, factures, societe, envoyes, regimes, regles, accords, marquees };
}

export async function BlocFacturesRecues({
  base,
  peutFacturer,
}: {
  base: string;
  peutFacturer: boolean;
}) {
  if (!peutFacturer) return null;
  const acteurId = (await auth())?.user?.id;
  const donnees = await lire().catch((err: unknown) => {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "commissions-factures-recues" },
    });
    return null;
  });
  const titre = "Primes à payer sur facture de la personne";
  if (!donnees)
    return (
      <AdminBloc teinte="terracotta" titre={titre}>
        <p role="alert" className={PETIT}>
          Les factures reçues n&apos;ont pas pu être lues. Rien n&apos;a été modifié. Rechargez la
          page.
        </p>
      </AdminBloc>
    );
  const { primes, factures, societe, envoyes, regimes, regles, accords, marquees } = donnees;
  const enControle = new Set(
    factures.filter((f) => f.statut === "a_controler").flatMap((f) => f.commissionIds),
  );
  const attendues = primes.filter((p) => !enControle.has(p.commissionId));
  const parPersonne = new Map<string, typeof attendues>();
  for (const p of attendues)
    parPersonne.set(p.apporteurId, [...(parPersonne.get(p.apporteurId) ?? []), p]);

  return (
    <AdminBloc teinte="terracotta" titre={titre}>
      <FichiersAControler fichiers={marquees} />
      {parPersonne.size === 0 && factures.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucune prime n&apos;attend de facture.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-[color:var(--color-admin-border)]">
          {[...parPersonne].map(([apporteurId, ses]) => (
            <li
              key={apporteurId}
              className="flex flex-col gap-[var(--space-admin-3)] py-[var(--space-admin-3)]"
            >
              <p className="font-medium">{ses[0]!.personne}</p>
              {ses.map((p) => (
                <div key={p.commissionId} className="flex flex-col gap-[var(--space-admin-2)]">
                  <p className={PETIT}>
                    « {p.challengeTitre} »{p.complement ? " (complément)" : ""} :{" "}
                    {euros(p.montantCents)} HT
                    {p.statut === "en_attente_vigilance" ? " · pièces de vigilance attendues" : ""}
                  </p>
                  {p.litigeDepuis ? (
                    <p className={PETIT}>
                      Prime suspendue : ne demandez pas de facture tant que la suspension dure.
                    </p>
                  ) : p.datePromise ? (
                    <p className={PETIT}>
                      {envoyes.has(p.commissionId)
                        ? `Facture attendue. Reçue avant le ${jour(joursOuvresAvant(p.datePromise, 5))}, elle est payée au plus tard le ${jour(p.datePromise)}.`
                        : `Envoyez le détail du calcul avant le ${jour(joursOuvresAvant(p.datePromise, 10))}.`}
                    </p>
                  ) : (
                    <p className={PETIT} style={{ color: "var(--color-admin-warning)" }}>
                      Date à lire dans le règlement.
                    </p>
                  )}
                  {p.litigeDepuis ? null : regimes.get(apporteurId) ? (
                    <DetailAEnvoyer
                      commissionId={p.commissionId}
                      dejaEnvoye={envoyes.has(p.commissionId)}
                      texte={texteDetail({
                        prenom: p.personne.split(" ")[0] ?? "",
                        titre: p.challengeTitre,
                        complement: p.complement,
                        montantHtCents: p.montantCents,
                        nbJournees: p.nbJournees,
                        joursFacture: p.preuves.flatMap((x) =>
                          x.jourFacture ? [x.jourFacture] : [],
                        ),
                        atteintLe: p.atteintLe,
                        datePromise: p.datePromise,
                        regimeTva: regimes.get(apporteurId)!,
                        regle: regles.get(apporteurId),
                        accordPossible:
                          p.challengeId !== null && accords.get(apporteurId)?.has(p.challengeId),
                        societe: {
                          raisonSociale: societe.raisonSociale,
                          adresse: societe.adresseSiege,
                          siren: societe.siren ?? societe.siret.slice(0, 9),
                          // Identité non configurée : l'adresse de contact, comme l'e-mail.
                          email: societe.email || ADRESSE_CONTACT,
                          tvaIntracom: societe.tvaIntracom ?? null,
                        },
                      })}
                    />
                  ) : (
                    <p className={PETIT} role="alert">
                      Demandez d&apos;abord son régime de TVA à la personne.
                    </p>
                  )}
                </div>
              ))}
              <EnregistrerFacture
                apporteurId={apporteurId}
                primes={ses.map((p) => ({
                  commissionId: p.commissionId,
                  libelle: `« ${p.challengeTitre} »${p.complement ? " (complément)" : ""} : ${euros(p.montantCents)} HT`,
                }))}
              />
            </li>
          ))}
          {factures.map((f) => (
            <li
              key={f.id}
              className="flex flex-col gap-[var(--space-admin-2)] py-[var(--space-admin-3)]"
            >
              <p className="font-medium">{f.personne}</p>
              <p className={PETIT}>
                {f.statut === "a_controler"
                  ? `Facture n° ${f.numero} reçue le ${jour(f.recueLe)}, à contrôler.`
                  : `Facture conforme (${f.reference}). À virer avant le ${f.echeanceLe ? jour(virerAuPlusTard(f.echeanceLe)) : "?"} : voir ${versementMensuelActif() ? "le versement du mois" : "« Virements à faire »"}.`}
              </p>
              <p className={PETIT}>
                Datée du {jour(f.dateFacture)} · {euros(f.totalHtCents)} HT ·{" "}
                {euros(f.totalTvaCents)} de TVA · {euros(f.totalTtcCents)} TTC ·{" "}
                {f.regimeTva === "assujetti" ? "assujetti" : "franchise"} ·{" "}
                {f.fichierPresent ? (
                  <a
                    href={`${base}/facture-recue?id=${f.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    Ouvrir le PDF
                  </a>
                ) : (
                  "Fichier effacé"
                )}
              </p>
              {f.statut === "a_controler" ? (
                <>
                  <p className={PETIT}>
                    Attendu :{" "}
                    {euros(
                      primes
                        .filter((p) => f.commissionIds.includes(p.commissionId))
                        .reduce((t, p) => t + p.montantCents, 0),
                    )}{" "}
                    HT.
                  </p>
                  {f.saisiePar === acteurId ? (
                    <p className={PETIT}>
                      Vous avez aussi saisi cette facture. Si possible, faites-la contrôler par
                      quelqu&apos;un d&apos;autre.
                    </p>
                  ) : null}
                  <ControlerFacture
                    id={f.id}
                    fichierPresent={f.fichierPresent}
                    cases={Object.entries(CASES_CONTROLE)}
                    motifs={Object.entries(MOTIFS_REFUS_FACTURE)}
                  />
                </>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </AdminBloc>
  );
}
