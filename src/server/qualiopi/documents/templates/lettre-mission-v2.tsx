/**
 * Qualiopi — Lettre de mission, VERSION 3 (étape 3 du C4 ; v2 = lot S5, texte
 * ARRÊTÉ par Will le 10/10/2026).
 *
 * v3 — 14/10/2026, décisions de Will : la section 4 dit que la facture est établie dès
 * que tout est complet (feuilles signées et, pour le dernier mois, bilan de fin de
 * formation remis s'il revient au formateur), que le virement part au plus tard 30 jours
 * après la date de cette facture, et que, au seuil de 5 000 € HT, le règlement attend
 * l'attestation URSSAF, délai suspendu (art. 18.2 du contrat-cadre). Elle ne porte plus de
 * date de paiement : la date de la facture n'est pas connue à l'émission. La v2 est figée,
 * mot pour mot, dans `archives/lettre-mission-v2.v2.tsx`. Le fichier garde son nom :
 * ses types (`LettreMissionV2Data`) sont ceux du calcul.
 *
 * Une page : la lettre ne dit que ce qui change d'une formation à l'autre (la
 * formation, les dates, le lieu, les journées, les honoraires) ; le reste vit
 * dans le contrat-cadre de sous-traitance, qui l'emporte en cas de
 * contradiction. Une lettre couvre 1 à N jours, consécutifs ou non.
 *
 * Réservée aux formateurs INDÉPENDANTS et aux ORGANISMES sous-traitants. La v1
 * (`lettre-mission.tsx`) reste la version émise par défaut et celle de toute
 * pièce déjà émise ; cette v2 est une version ARRÊTÉE (`versions-arretees.ts`).
 *
 * Données entièrement CALCULÉES avant le rendu (`lettre-mission-v2-calcul.ts`) :
 * le gabarit n'additionne rien, il imprime. Montants en centimes entiers.
 *
 * Rendu serveur exclusif — NE PAS "use client".
 */

import React from "react";
import { Document, Text, View } from "@react-pdf/renderer";
import { SignatureZone, type PreuvesParPartie } from "@/server/qualiopi/documents/base-layout";
import { Tableau } from "@/server/qualiopi/documents/charte/v3/composants";
import { CarteSignatures, PageContrat, sc } from "@/server/qualiopi/documents/charte/v3/contrat";
import { CHARTE3_COULEURS as C3 } from "@/server/qualiopi/documents/charte/v3/couleurs";
import { mm } from "@/server/qualiopi/documents/charte/v3/typo";
import { LettreMissionV2Pdf as LettreMissionPremierDessin } from "./archives/lettre-mission-v2.v3-premier-dessin";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { formaterEurosCents } from "@/server/qualiopi/formateurs-independants/lettre-mission-v2-calcul";

export interface JourLettreV2 {
  /** jj/mm/aaaa */
  readonly date: string;
  /** « 09:00-17:00 » */
  readonly horaires: string;
  readonly demiJournees: 1 | 2;
  /** Adresse, ou « à distance ». */
  readonly lieu: string;
}

export interface LettreMissionV2Data {
  numero: string;
  /** Injectés par `generateDocument` : filigrane « COPIE » et marquage « SPÉCIMEN ». */
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  /** Formateur indépendant, ou organisme sous-traitant (intervenant désigné). */
  partie:
    | {
        forme: "independant";
        nomPrenom: string;
        /** Société du formateur, le cas échéant (représentée par `nomPrenom`). */
        denomination?: string;
        siret: string;
        nda: string;
      }
    | {
        forme: "organisme";
        denomination: string;
        siret: string;
        nda: string;
        intervenant: string;
      };
  contratCadre: { version: number; signeLe: string };
  /** « 12/10/2026 à 09:41 » — le « J'accepte » horodaté. */
  accordLe: string;
  formation: {
    intitule: string;
    reference: string;
    client: string;
    stagiaires: number;
    /** Adaptation signalée pour une personne en situation de handicap. */
    adaptationHandicap?: string;
  };
  jours: ReadonlyArray<JourLettreV2>;
  journees: number;
  demiJournees: number;
  tarifJourneeHtCents: number;
  honorairesHtCents: number;
  /** `null` = déplacement compris dans les honoraires. */
  deplacement: {
    forfaitParJourHtCents: number;
    joursDeplacement: number;
    totalHtCents: number;
  } | null;
  totalHtCents: number;
  mentionTva: string;
  /** jj/mm/aaaa — dernière journée + 30 jours, jour ouvré précédent. */
  echeancePaiement: string;
  /** Plusieurs mois : un virement par mois (jj/mm/aaaa chacun). */
  echeancesParMois?: ReadonlyArray<string>;
  /** Mandat d'autofacturation en vigueur (sinon : « vous adressez votre facture »). */
  autofacturation: boolean;
  /** La formation attend l'accord de son financeur. */
  financeurEnAttente: boolean;
  /** « Aucune » par défaut : jamais un engagement ajouté sans accord écrit distinct. */
  mentionExpresse: string | null;
  dateMission: string;
  /**
   * REFONTE-486 — posé à l'ÉMISSION : `3` = dessin accepté (charte v3). Absent : lettre émise avant,
   * rejouée avec `archives/lettre-mission-v2.v3-premier-dessin.tsx`. Le numéro de version reste 3.
   */
  dessin?: 3;
  signatures?: PreuvesParPartie;
}

function pluriel(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

/** Corps de 10,5 pt (charte) ; l'air va ENTRE les blocs, l'interligne reste serré. */
const texte = { fontSize: 10.5, lineHeight: 1.12, marginBottom: 3.2 };
/** Exemplaire SIGNÉ : les cadres portent tracé et empreinte ; un corps de 10 pt le garde sur une page. */
const texteSigne = { fontSize: 10, lineHeight: 1.1, marginBottom: 2 };
const fort = { fontWeight: 800 as const };

/** Une section : son titre ouvre la première ligne, aucune ligne perdue. */
function Section({
  titre,
  style,
  children,
}: {
  titre: string;
  style: typeof texte;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Text style={style}>
      <Text style={[fort, { color: C3.brique }]}>{titre}. </Text>
      {children}
    </Text>
  );
}

/** Les parties : une carte par partie, deux par rangée. */
function Partie({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <View style={{ width: "50%", paddingRight: mm(2), paddingBottom: mm(1.2) }}>
      <View
        style={{
          flexGrow: 1,
          backgroundColor: C3.pecheClaire,
          borderRadius: mm(2.5),
          paddingVertical: mm(0.8),
          paddingHorizontal: mm(2.5),
        }}
      >
        <Text style={{ fontSize: 8, fontWeight: 700, color: C3.doux, lineHeight: 1.25 }}>
          {label}
        </Text>
        <Text style={{ fontSize: 10.5, lineHeight: 1.2 }}>{value}</Text>
      </View>
    </View>
  );
}

export function LettreMissionV2Pdf({
  data,
  identite,
}: {
  data: LettreMissionV2Data;
  identite: OrganismeIdentite;
}): React.ReactElement {
  // Lettre émise avant le dessin accepté : elle se rejoue et se signe avec SON gabarit.
  if (data.dessin !== 3) return <LettreMissionPremierDessin data={data} identite={identite} />;
  const p = data.partie;
  const tarifDemi = data.tarifJourneeHtCents / 2;
  const corps = Object.values(data.signatures ?? {}).some(Boolean) ? texteSigne : texte;
  const nomSignataire = p.forme === "organisme" ? p.denomination : p.nomPrenom;
  return (
    <Document>
      <PageContrat
        titre="Lettre de"
        mot="mission"
        motEnLigne
        compact
        tailleTitre={22}
        hauteur={32}
        sousTitres={[
          `N° ${data.numero}`,
          "Conditions particulières du contrat-cadre de sous-traitance de formation",
        ]}
        rappel={["Lettre de mission", `N° ${data.numero}`]}
        docNumber={data.numero}
        identite={identite}
        {...(data.estCopie ? { estCopie: true as const } : {})}
        {...(data.estSpecimen ? { estSpecimen: true as const } : {})}
        {...(data.specimenMotif ? { specimenMotif: data.specimenMotif } : {})}
      >
        <Text style={[fort, corps]}>Les parties</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          <Partie
            label="Axion"
            value={`${identite.raisonSociale || "Axion-IA SAS"} · SIRET ${identite.siret} · Numéro de déclaration d'activité ${identite.nda ?? "—"}`}
          />
          {p.forme === "independant" ? (
            <Partie
              label="Formateur indépendant"
              value={`${p.denomination ? `${p.denomination}, représentée par ${p.nomPrenom}` : p.nomPrenom} · SIRET ${p.siret} · Numéro de déclaration d'activité ${p.nda}`}
            />
          ) : (
            <Partie
              label="Organisme sous-traitant"
              value={`${p.denomination} · SIRET ${p.siret} · Numéro de déclaration d'activité ${p.nda} · Intervenant désigné : ${p.intervenant}`}
            />
          )}
          <Partie
            label="Contrat-cadre"
            value={`Version ${data.contratCadre.version}, signé le ${data.contratCadre.signeLe}, en vigueur`}
          />
          <Partie
            label="Votre accord"
            value={`Mission acceptée dans votre espace le ${data.accordLe}`}
          />
        </View>

        <Section style={corps} titre="1. La formation">
          {data.formation.intitule} · référence {data.formation.reference} · client :{" "}
          {data.formation.client} · {pluriel(data.formation.stagiaires, "stagiaire")} prévu
          {data.formation.stagiaires > 1 ? "s" : ""}. Le programme et les compétences visées sont
          joints à cette lettre.
          {data.formation.adaptationHandicap
            ? ` Adaptations signalées pour une personne en situation de handicap : ${data.formation.adaptationHandicap}.`
            : ""}
        </Section>

        <Text style={[corps, fort, { color: C3.brique }]}>2. Dates et lieu</Text>
        <View style={{ marginBottom: 2 }}>
          <Tableau
            columns={[
              { key: "date", header: "Date", flex: 1 },
              { key: "horaires", header: "Horaires", flex: 1 },
              { key: "demi", header: "Demi-journées", flex: 1 },
              { key: "lieu", header: "Lieu", flex: 2 },
            ]}
            rows={data.jours.map((j) => ({
              date: j.date,
              horaires: j.horaires,
              demi: String(j.demiJournees),
              lieu: j.lieu,
            }))}
          />
          <Text style={corps}>
            Total : {pluriel(data.journees, "journée")} et{" "}
            {pluriel(data.demiJournees, "demi-journée")}.
          </Text>
        </View>

        <View>
          <Section style={corps} titre="3. Honoraires">
            {formaterEurosCents(data.tarifJourneeHtCents)} HT par journée × {data.journees} +{" "}
            {formaterEurosCents(tarifDemi)} HT par demi-journée × {data.demiJournees} ={" "}
            {formaterEurosCents(data.honorairesHtCents)} HT.
          </Section>
          <Text style={corps}>
            Déplacement :{" "}
            {data.deplacement === null
              ? "compris dans les honoraires."
              : `forfait de ${formaterEurosCents(data.deplacement.forfaitParJourHtCents)} HT par journée de déplacement × ${data.deplacement.joursDeplacement} = ${formaterEurosCents(data.deplacement.totalHtCents)} HT.`}
          </Text>
          <Text style={corps}>
            Total de la mission : {formaterEurosCents(data.totalHtCents)} HT. TVA :{" "}
            {data.mentionTva}.
          </Text>
        </View>

        <View>
          {/* REFONTE-507 — le titre vaut pour les DEUX branches : sans mandat, il disparaissait. */}
          <Section style={corps} titre="4. Facture et paiement">
            {data.autofacturation ? (
              <>
                Axion établit la facture à votre nom (autofacture) dès que tout est complet : les
                feuilles de présence signées et, pour le dernier mois de la mission, le bilan de fin
                de formation remis s&apos;il vous revient. Vous la recevez dans votre espace et par
                e-mail, et vous pouvez la contester dans les 8 jours.
              </>
            ) : (
              <>
                Vous adressez votre facture à Axion dès que tout est complet : les feuilles de
                présence signées et, pour le dernier mois de la mission, le bilan de fin de
                formation remis s&apos;il vous revient.
              </>
            )}
          </Section>
          <Text style={corps}>
            <Text style={{ fontWeight: "bold" }}>
              Le virement part au plus tard 30 jours après la date de la facture
            </Text>
            , que le client ait réglé ou non. Si une pièce arrive en retard, la facture est
            simplement établie plus tard, et le virement suit dans les 30 jours.
            {data.echeancesParMois && data.echeancesParMois.length > 1
              ? " Une facture et un virement par mois de journées réalisées."
              : ""}
          </Text>
          <Text style={corps}>
            À partir de 5 000 € hors taxes d&apos;honoraires avec nous, le règlement attend aussi
            votre attestation de vigilance URSSAF : le délai de paiement est suspendu tant
            qu&apos;elle manque (article 18.2 du contrat-cadre).
          </Text>
        </View>

        <Section style={corps} titre="5. Feuilles de présence">
          Elles sont signées par demi-journée, dans l&apos;outil d&apos;Axion ou sur papier, puis
          remises à Axion.
        </Section>

        <View>
          <Section style={corps} titre="6. Annulation">
            Si Axion annule moins de 72 heures avant la première journée annulée, la moitié des
            honoraires des journées annulées vous est due, hors forfait de déplacement. Rien
            n&apos;est dû pour une annulation à 72 heures ou plus.
          </Section>
          {data.financeurEnAttente ? (
            <Text style={corps}>
              Cette formation attend l&apos;accord de son financeur. Un refus notifié avant votre
              acceptation n&apos;ouvre aucun droit. Un refus notifié après votre acceptation est
              traité comme une annulation par Axion.
            </Text>
          ) : null}
        </View>

        <Section style={corps} titre="7. Si vous êtes empêché">
          Prévenez Axion dès que possible, depuis votre espace. Aucune pénalité n&apos;est due. Vous
          pouvez proposer une personne de qualification équivalente pour vous remplacer ; Axion
          accepte ou non.
          {p.forme === "organisme"
            ? " Le remplacement de l'intervenant désigné suppose l'accord écrit d'Axion."
            : ""}
        </Section>

        {/* La fin de la lettre reste d'un bloc : jamais une page qui ne porte que les cadres. Sauf
            mention expresse très longue : un bloc plus haut que la page serait rogné. */}
        <View wrap={(data.mentionExpresse ?? "").length > 1_000}>
          <Section style={corps} titre="8. Tout le reste est dans le contrat-cadre">
            Vous animez la formation avec vos propres méthodes, dans le respect du programme joint.
            La confidentialité, les données personnelles, les prises de vue, la propriété de vos
            supports, la non-sollicitation, la responsabilité et la fin des relations suivent le
            contrat-cadre. Cette lettre ne vous impose aucun engagement supplémentaire.
          </Section>

          <View>
            <Section style={corps} titre="9. Ordre des documents">
              En cas de contradiction entre cette lettre et le contrat-cadre, le contrat-cadre
              l&apos;emporte, sauf mention expresse ci-dessous. Les données propres à la mission
              (formation, dates, lieu, journées et demi-journées, honoraires, forfait de
              déplacement) sont celles de cette lettre.
            </Section>
            <Text style={corps}>Mention expresse : {data.mentionExpresse ?? "Aucune"}.</Text>
          </View>

          {/* « Fait à <ville>, le … » si la ville est connue ; sinon « Le … » seul. */}
          <CarteSignatures
            titre="Signatures"
            hauteurCadre={15}
            compact
            aCote={
              identite.rcsVille
                ? `Fait à ${identite.rcsVille}, le ${data.dateMission}`
                : `Le ${data.dateMission}`
            }
          >
            <SignatureZone
              parties={[
                {
                  titre: p.forme === "organisme" ? "Pour l'organisme" : "Pour le formateur",
                  signature: data.signatures?.formateur ?? null,
                  nom: nomSignataire,
                  mention: "Signé dans son espace",
                },
                {
                  titre: "Pour Axion-IA SAS",
                  signature: data.signatures?.axionia ?? null,
                  nom: identite.raisonSociale || "Axion-IA SAS",
                },
              ]}
            />
            <Text style={[sc.mention, { marginTop: 2, marginBottom: 0 }]}>
              La contresignature d&apos;Axion n&apos;est pas nécessaire pour que la formation ait
              lieu.
            </Text>
          </CarteSignatures>
        </View>
      </PageContrat>
    </Document>
  );
}
