// « Ce que vous touchez » (lot 5-F4) : côté qui présente, et côté présenté. Serveur, sans JavaScript.
// Aucune donnée d'une autre personne : ni nom, ni commande, ni date, ni montant tiré de ses ventes.
import { PARRAINAGE_BPS, PARRAINAGE_MOIS, euros } from "@/features/apporteurs-reseau/regles";
import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";

import { Carte } from "../blocs/Carte";
import { EtatErreur } from "../blocs/EtatErreur";
import { TEXTES_VERSEMENTS_V10 } from "../textes-v10/versements";
import type { GainsPresentation, MaPrimePresentation } from "./lecture-gains-presentation";

const TEXTE = "text-fg mt-3 text-[18px] leading-relaxed";
const TITRE = "text-fg text-[20px] font-extrabold";
const jourFr = (j: string): string => j.split("-").reverse().join("/");
const taux = `${PARRAINAGE_BPS / 100} %`;
const rang = (n: number): string => (n === 1 ? "1re" : `${n}e`);
const ETATS = { enregistree: "enregistrée, pas encore validée", validee: "validée" } as const;

function lignePrime(p: MaPrimePresentation): string {
  const montant = p.montantHtCents === null ? "" : ` de ${euros(p.montantHtCents)} HT`;
  return `Une prime${montant} : ${ETATS[p.etat]}.`;
}

export function CeQueVousTouchez({
  gains,
  hrefReessayer,
  hrefReglement,
}: {
  gains: GainsPresentation | "erreur";
  hrefReessayer: string;
  /** Page du règlement publié ; nul : pas de lien. */
  hrefReglement: string | null;
}): React.JSX.Element | null {
  if (!challengesCooptationActifs()) return null;
  if (gains === "erreur") return <EtatErreur href={hrefReessayer} />;
  const { offre } = gains;
  return (
    <>
      <Carte>
        <h3 className={TITRE}>Ce que vous touchez</h3>
        <p className={TEXTE}>
          <strong>
            {taux} des commissions de la personne pendant {PARRAINAGE_MOIS} mois.
          </strong>{" "}
          Ce sont les commandes signées dans les {PARRAINAGE_MOIS} mois qui suivent la signature de
          son contrat. Cette somme est versée par Axion-IA.com et n’est jamais prélevée sur sa
          rémunération.
        </p>
        <p className={TEXTE}>
          Cette part demande que vous ayez communiqué à Axion-IA.com le nom et l’adresse e-mail de
          la personne, en disant que vous êtes son parrain, avant qu’elle signe son contrat (article
          4.6). Suivre votre lien ne suffit pas.
        </p>
        <p className={TEXTE}>{TEXTES_VERSEMENTS_V10.parrainContact}</p>
        {offre ? (
          <>
            <p className={TEXTE}>
              <strong>
                Une prime de {euros(offre.primeHtCents)} HT à sa {rang(offre.seuil)} Journée IA
                payée et comptée.
              </strong>{" "}
              La personne présentée reçoit la même. Les Journées comptent si elles sont commandées
              dans les {offre.fenetreMois} mois qui suivent la signature de son contrat. La prime
              attend au moins {offre.carenceJours} jours après la remise du rapport de chaque
              Journée. Au plus {offre.plafond} personnes présentées.
              {offre.ouverte
                ? null
                : ` Seules les personnes dont le contrat a été signé au plus tard le ${jourFr(offre.signatureAu)} sont concernées.`}
            </p>
            {hrefReglement ? (
              <a
                href={hrefReglement}
                className="text-terracotta-deep focus-visible:outline-terracotta mt-2 inline-flex min-h-[48px] items-center text-[18px] font-bold underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
              >
                Lire le règlement
              </a>
            ) : null}
          </>
        ) : (
          <p className={TEXTE}>Aucune prime de présentation n’est publiée pour le moment.</p>
        )}
        {gains.contratCouvre ? null : (
          <p className={TEXTE}>
            Votre contrat actuel ne prévoit pas encore ces primes : elles demandent l’avenant
            accepté par vous et par la personne présentée.
          </p>
        )}
        {gains.primesParrain.length > 0 ? (
          <ul className="mt-3" data-primes-parrain="">
            {gains.primesParrain.map((p, i) => (
              <li key={i} className="text-fg text-[18px] leading-relaxed">
                {lignePrime(p)}
              </li>
            ))}
          </ul>
        ) : null}
      </Carte>

      <Carte>
        <h3 className={TITRE}>Exemple de calcul</h3>
        <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">
          Pour des Journées IA au prix de référence, quand les conditions ci-dessus sont remplies.
          Ce n’est pas un gain annoncé.
        </p>
        <ul className="divide-border mt-2 divide-y">
          {gains.exemples.map((l) => (
            <li key={l.journees} className="py-3" data-exemple={l.journees}>
              <p className="text-fg text-[19px] font-bold">
                {l.journees} {l.journees > 1 ? "Journées payées" : "Journée payée"} : sa commission{" "}
                {euros(l.commissionCents)} HT
              </p>
              <p className="text-fg-soft text-[18px]">
                votre part de {taux} : {euros(l.partCents)} HT
                {l.primeCents > 0
                  ? ` · prime : ${euros(l.primeCents)} HT · en tout : ${euros(l.totalCents)} HT`
                  : ""}
              </p>
            </li>
          ))}
        </ul>
      </Carte>

      {gains.estPresente || gains.primePresente ? (
        <Carte>
          <h3 className={TITRE}>Vous avez été présenté</h3>
          <p className={TEXTE}>
            Un apporteur du réseau vous a présenté. Vos commissions ne changent pas : ce qui lui
            revient est versé par Axion-IA.com, jamais prélevé sur votre rémunération.
          </p>
          {gains.pourMoi ? (
            <p className={TEXTE}>
              Une prime de {euros(gains.pourMoi.primeHtCents)} HT est prévue pour vous à votre{" "}
              {rang(gains.pourMoi.seuil)} Journée IA payée et comptée, si le client l’a commandée au
              plus tard le {jourFr(gains.pourMoi.commandesJusquAu)}, aux conditions du règlement.
              Son versement peut laisser savoir à la personne qui vous a présenté que ce nombre est
              atteint, jamais un montant, un nom d’entreprise ou une date.
            </p>
          ) : null}
          {gains.primePresente ? (
            <p className={TEXTE} data-prime-presente="">
              {lignePrime(gains.primePresente)}
            </p>
          ) : null}
        </Carte>
      ) : null}
    </>
  );
}
