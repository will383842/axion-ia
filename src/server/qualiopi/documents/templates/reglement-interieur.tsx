/**
 * Qualiopi — Règlement intérieur des stagiaires.
 *
 * Conforme aux articles L6352-3 et R6352-1 à R6352-15 du code du travail :
 * hygiène et sécurité, échelle des sanctions, droits de la défense du stagiaire,
 * et représentation des stagiaires pour les formations de plus de 500 heures.
 * Rendu serveur exclusif — NE PAS "use client".
 */

import React from "react";
import * as V3 from "../charte/v3/formation";
import {
  Corps,
  Liste as BulletList,
  Note,
  PieceSession,
  Rubrique as DocSection,
} from "../charte/v3/session";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { TITRE_ARTICLE_VIOLENCES, VIOLENCES_PROCEDURE } from "@/content/prevention-violences";

// ============================================================
// Types
// ============================================================

export interface ReglementInterieurData {
  numero: string;
  estCopie?: boolean;
  // Personnalisation optionnelle
  dateVersion: string;
}

// ============================================================
// Composant
// ============================================================

export function ReglementInterieurPdf({
  data,
  identite,
}: {
  data: ReglementInterieurData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  // Renvoi vers la procédure de réclamation publiée (cf. article 8). Le règlement
  // intérieur PUBLIÉ porte déjà cette phrase (`src/content/legal.ts`) ; la pièce
  // remise ne la portait pas. `identite.site` peut être vide (config Qualiopi non
  // renseignée) : on énonce alors l'existence de la procédure plutôt que
  // d'imprimer une URL tronquée du type « /reclamations ».
  const siteBase = identite.site.replace(/\/+$/, "");

  return (
    <PieceSession
      docTitle="Règlement intérieur des stagiaires"
      titre={{ debut: "Règlement intérieur des", mot: "stagiaires" }}
      numero={data.numero}
      identite={identite}
      {...(data.estCopie ? { estCopie: true as const } : {})}
    >
      {/* Mention légale de tête */}
      <Note>
        {LEGAL_MENTIONS.reglementInterieur} — Version du {data.dateVersion}
      </Note>

      {/* Article 1 — Accès et identité */}
      <DocSection titre="Article 1 — Accès et identification">
        <Corps>
          Tout stagiaire doit se présenter en début de formation avec une pièce d'identité valide.
          Pour les formations en distanciel, le stagiaire doit accéder à la session via son compte
          personnel et s'assurer que son identité est vérifiable par le formateur.
        </Corps>
        <Corps>
          L'accès à la salle de formation (ou à l'espace numérique) est interdit à toute personne ne
          figurant pas sur la liste des stagiaires inscrits.
        </Corps>
      </DocSection>

      {/* Article 2 — Assiduité et ponctualité */}
      <DocSection titre="Article 2 — Assiduité et ponctualité">
        <Corps>
          Le stagiaire s'engage à être présent(e) et ponctuel(le) à toutes les sessions de
          formation. Toute absence ou retard doit être signalé le plus tôt possible à l'organisme de
          formation.
        </Corps>
        <Corps>
          En formation distancielle, la caméra doit rester activée pendant les séquences synchrones
          sauf autorisation explicite du formateur. L'absence de caméra non justifiée peut entraîner
          la non-validation de la présence pour la demi-journée concernée.
        </Corps>
        <Corps>
          La feuille d'émargement se signe pendant chaque demi-journée, en présentiel comme en
          distanciel ; le relevé de connexion ne la remplace pas.
        </Corps>
      </DocSection>

      {/* Article 3 — Discipline */}
      {/*
          🔴 2026-10-02 — numérotation alignée sur la page publique. Le PDF
          réunissait discipline et échelle des sanctions sous « Article 3 », la
          page les sépare (3 et 3 bis) : la procédure devenait « 3 bis » ici et
          « 3 ter » là-bas, et l'article sur les violences « 3 ter » ici et
          « 3 quater » là-bas. Un stagiaire, un auditeur ou le registre des
          signalements citait donc deux articles différents pour une même règle.
          Les textes ne changent pas : seuls les numéros et les renvois suivent,
          avec la phrase de renvoi que la page porte déjà à son article 3.
        */}
      <DocSection titre="Article 3 — Discipline et comportement">
        <BulletList
          intro={<Corps>Sont notamment interdits :</Corps>}
          items={[
            "Tout comportement irrespectueux envers le formateur ou les autres stagiaires.",
            "L'enregistrement audio ou vidéo des sessions sans accord écrit préalable de l'organisme.",
            "L'usage de téléphones portables ou appareils personnels à des fins non pédagogiques pendant les séquences synchrones.",
            "La consommation d'alcool ou de substances illicites.",
          ]}
        />
        <Corps>
          Tout manquement aux règles de discipline peut donner lieu à l&apos;une des sanctions de
          l&apos;article 3 bis, prononcée selon la procédure de l&apos;article 3 ter. L&apos;issue
          financière d&apos;une exclusion relève des seules conditions contractuelles convenues avec
          le financeur ou l&apos;entreprise — seules les prestations effectivement réalisées sont
          dues, au prorata — et non d&apos;une sanction disciplinaire.
        </Corps>
      </DocSection>

      {/* Article 3 bis — Échelle des sanctions (art. R6352-3) */}
      <DocSection titre="Article 3 bis — Échelle des sanctions">
        <Corps>
          Constitue une sanction toute mesure, autre que les observations verbales, prise à la suite
          d&apos;un agissement du stagiaire considéré comme fautif, qu&apos;elle affecte ou non
          immédiatement sa présence dans la formation (art. R6352-3 du code du travail).
        </Corps>
        <BulletList
          intro={
            <Corps>Échelle des sanctions applicables, par ordre de gravité croissante :</Corps>
          }
          items={[
            "L'avertissement écrit.",
            "Le blâme, notifié par écrit et versé au dossier du stagiaire.",
            "L'exclusion temporaire de la formation.",
            "L'exclusion définitive de la formation.",
          ]}
        />
        <Corps>Les amendes et autres sanctions pécuniaires sont interdites (art. R6352-3).</Corps>
      </DocSection>

      {/* Article 3 ter — Procédure disciplinaire (droits de la défense) */}
      {/*
          🔴 Audit certification 2026-07-26 (F31). Le règlement annonçait
          l'exclusion définitive sans énoncer ni l'échelle des sanctions
          (art. R6352-3) ni les droits de la défense (art. R6352-4 à R6352-8) —
          alors que ces deux contenus sont le cœur de ce que la loi exige d'un
          règlement intérieur d'organisme de formation. Un règlement qui prévoit
          la sanction sans la procédure est inopposable au stagiaire, et c'est
          l'une des premières pièces que lit un auditeur.
        */}
      <DocSection titre="Article 3 ter — Procédure disciplinaire et droits de la défense">
        <Corps>
          Aucune sanction ne peut être infligée au stagiaire sans qu&apos;il ait été informé au
          préalable des griefs retenus contre lui (art. R6352-4).
        </Corps>
        <BulletList
          intro={
            <Corps>
              Lorsqu&apos;une sanction susceptible d&apos;avoir une incidence, immédiate ou non, sur
              sa présence dans la formation est envisagée, la procédure suivante s&apos;applique :
            </Corps>
          }
          items={[
            // 🔴 2026-09-30 — R.6352-5 : la convocation précise la date, l'heure et le
            // lieu, et fait état de la faculté de se faire assister ; l'assistant est
            // « la personne de son choix » (le texte ne le restreint pas).
            "Le directeur de l'organisme ou son représentant convoque le stagiaire par écrit, par lettre recommandée ou remise contre décharge. La convocation indique son objet, précise la date, l'heure et le lieu de l'entretien, et fait état de la faculté de se faire assister (art. R6352-5).",
            "Au cours de l'entretien, le directeur ou son représentant indique le motif de la sanction envisagée et recueille les explications du stagiaire, qui peut se faire assister par la personne de son choix.",
            "La sanction ne peut intervenir moins d'un jour franc ni plus de quinze jours après l'entretien (art. R6352-6).",
            "Elle fait l'objet d'une décision écrite et motivée, notifiée au stagiaire par lettre recommandée ou remise contre récépissé (art. R6352-6).",
          ]}
        />
        <Corps>
          Lorsqu&apos;un agissement rend indispensable une mesure conservatoire d&apos;exclusion
          temporaire à effet immédiat, aucune sanction définitive ne peut être prise sans que cette
          procédure ait été observée (art. R6352-7).
        </Corps>
        <Corps>
          Lorsque le stagiaire est un salarié envoyé par son employeur ou que la formation est
          financée par un tiers, l&apos;organisme informe l&apos;employeur et, le cas échéant, le
          financeur de la sanction prise (art. R6352-8).
        </Corps>
      </DocSection>

      {/* Article 3 quater — Prévention des violences, du harcèlement et des discriminations */}
      {/*
          🔴 Décret n° 2026-728 du 1er août 2026, en vigueur au 1er novembre 2026.
          L'indicateur 12 du Référentiel national qualité (critère 3) exige
          désormais la prévention ET le traitement de toute situation de
          violence, dont les violences sexistes et sexuelles, de harcèlement ou
          de discrimination.

          2026-10-02 — numéro, procédure (signaler, traiter, suites, recours)
          et titre viennent de `src/content/prevention-violences.ts`, lu aussi
          par la page publique : les deux versions ne peuvent plus diverger.

          Mesuré le 2026-09-13, avant cet article : « harcèlement », « violence »,
          « discrimination », « sexiste », « sexuel » — ZÉRO occurrence, ni dans
          ce gabarit ni dans la page publique.

          ⚠️ Un organisme de formation n'est pas l'employeur du stagiaire : les
          obligations de l'art. L.1153-5 du code du travail ne s'y transposent pas
          telles quelles. Ce qui s'applique, et qui suffit à fonder l'article, ce
          sont les INFRACTIONS PÉNALES — elles valent quel que soit le cadre — et
          l'échelle de sanctions que ce règlement porte déjà (art. R6352-3).
          C'est pourquoi les citations sont pénales, et la sanction disciplinaire.
        */}
      <DocSection titre={TITRE_ARTICLE_VIOLENCES}>
        <Corps>
          L&apos;organisme ne tolère aucune violence, aucun harcèlement et aucune discrimination,
          qu&apos;ils émanent d&apos;un stagiaire, d&apos;un formateur, d&apos;un intervenant ou
          d&apos;un membre de l&apos;organisme, en présentiel comme à distance, y compris dans les
          échanges écrits liés à la formation.
        </Corps>
        <BulletList
          intro={<Corps>Sont notamment prohibés :</Corps>}
          items={[
            "Le harcèlement sexuel, défini comme le fait d'imposer à une personne, de façon répétée, des propos ou comportements à connotation sexuelle qui portent atteinte à sa dignité ou créent une situation intimidante, hostile ou offensante ; est assimilé au harcèlement sexuel le fait, même non répété, d'user d'une pression grave dans le but réel ou apparent d'obtenir un acte de nature sexuelle (art. 222-33 du code pénal).",
            "Les agissements sexistes et les outrages sexistes, c'est-à-dire tout propos ou comportement lié au sexe d'une personne ayant pour objet ou pour effet de porter atteinte à sa dignité ou de créer un environnement dégradant.",
            "Le harcèlement moral, soit les propos ou comportements répétés ayant pour objet ou pour effet une dégradation des conditions de vie de la personne, se traduisant par une altération de sa santé physique ou mentale (art. 222-33-2-2 du code pénal).",
            "Toute discrimination, c'est-à-dire toute distinction opérée entre les personnes à raison notamment de leur origine, leur sexe, leur situation de famille, leur apparence physique, leur état de santé, leur handicap, leurs moeurs, leur orientation sexuelle, leur identité de genre, leur âge, leurs opinions politiques, leurs activités syndicales ou leur appartenance, vraie ou supposée, à une ethnie, une nation ou une religion déterminée (art. 225-1 du code pénal).",
          ]}
        />
        {VIOLENCES_PROCEDURE.map((paragraphe) => (
          <Corps key={paragraphe.slice(0, 12)}>{paragraphe}</Corps>
        ))}
      </DocSection>

      {/* Article 4 — Propriété intellectuelle */}
      <DocSection titre="Article 4 — Propriété intellectuelle">
        <Corps>
          Les supports de formation (présentations, documents, exercices, outils numériques) remis
          ou présentés pendant la formation sont la propriété exclusive de l'organisme de formation
          et/ou de ses formateurs. Ils sont mis à disposition du stagiaire à titre personnel et
          strictement non-cessible.
        </Corps>
        <Corps>
          Toute reproduction, diffusion, revente ou exploitation commerciale des supports sans
          autorisation écrite est interdite et susceptible d'engager la responsabilité civile et
          pénale du stagiaire.
        </Corps>
      </DocSection>

      {/* Article 5 — Confidentialité */}
      <DocSection titre="Article 5 — Confidentialité">
        <Corps>
          Le stagiaire s'engage à traiter comme confidentiels tous les éléments relatifs aux autres
          stagiaires, aux formateurs, aux méthodes pédagogiques et aux contenus de formation
          auxquels il a accès dans le cadre du programme.
        </Corps>
      </DocSection>

      {/* Article 6 — Santé, hygiène et sécurité
            🔴 2026-09-30 — l'article était mince au regard de L.6352-3 et R.6352-1
            (« principales mesures applicables en matière de santé, de sécurité ») :
            ni hygiène, ni tabac/vapotage, ni consignes d'incendie, ni la règle de
            R.6352-1 pour une formation dans une entreprise dotée d'un règlement.
            Même texte sur la page publique (`src/content/legal.ts`) et, en
            substance, au livret ; cliquet :
            `reglement-interieur-sante-securite-et-procedure.spec.ts`. */}
      <DocSection titre="Article 6 — Santé, hygiène et sécurité">
        <Corps>
          Chaque stagiaire veille à sa sécurité et à celle des autres en respectant les consignes
          générales et particulières de santé, d&apos;hygiène et de sécurité en vigueur sur le lieu
          de formation. Il respecte la propreté des salles, des sanitaires et du matériel mis à sa
          disposition, et signale au formateur toute situation présentant un risque pour la santé ou
          la sécurité.
        </Corps>
        <Corps>
          Il est interdit de fumer et de vapoter dans les locaux de formation, conformément au Code
          de la santé publique.
        </Corps>
        <Corps>
          Les consignes d&apos;incendie et d&apos;évacuation, notamment le plan de localisation des
          extincteurs et des issues de secours et le point de rassemblement, sont affichées dans les
          locaux. Le stagiaire en prend connaissance et, en cas d&apos;alerte, suit sans délai les
          instructions du formateur ou du responsable des locaux.
        </Corps>
        <Corps>
          Tout accident ou incident survenu pendant la formation est signalé immédiatement au
          formateur ou au responsable des locaux.
        </Corps>
        <Corps>
          Lorsque la formation se déroule dans une entreprise ou un établissement déjà doté
          d&apos;un règlement intérieur, notamment dans les locaux du client, les mesures de santé
          et de sécurité applicables aux stagiaires sont celles de ce dernier règlement (art.
          R6352-1 du code du travail).
        </Corps>
        <Corps>
          En distanciel, le stagiaire est responsable de la sécurité de son environnement de travail
          (connexion sécurisée, confidentialité de son écran en espace partagé).
        </Corps>
      </DocSection>

      {/* Article 7 — Évaluation et attestation */}
      <DocSection titre="Article 7 — Évaluation et attestation de formation">
        <Corps>Des évaluations des acquis sont réalisées en cours et en fin de formation.</Corps>
        <Corps>
          À l'issue de la formation, une attestation de fin de formation est remise à tout
          stagiaire. Elle mentionne les objectifs, la nature et la durée de l'action, les heures
          effectivement suivies et les résultats de l'évaluation des acquis, ou l'absence
          d'évaluation.
        </Corps>
      </DocSection>

      {/* Article 8 — Réclamations */}
      {/*
          🔴 Audit blanc 2026-08-15. Cet article disposait que « toute réclamation
          DOIT être formulée [...] dans un délai de 10 jours ouvrés suivant la
          situation litigieuse ». C'était la formulation la plus contraignante des
          deux pièces remises au stagiaire (le livret d'accueil portait la même
          règle, en liste à puces), et ce délai ne figurait NI dans la procédure
          publiée sur /reclamations, NI dans le règlement intérieur publié
          (`src/content/legal.ts`, entrée « reglement-interieur », article 8).

          Le stagiaire recevait donc deux règles différentes sur le même droit, et
          celle qui éteignait son droit de réclamer au bout de dix jours était
          précisément celle qui n'était pas publiée. Devant un auditeur COFRAC,
          c'est une divergence entre la pièce remise et la procédure documentée ;
          devant un juge, une clause abrégeant le délai pour agir relève de la
          liste grise de l'article R.212-2 10° du Code de la consommation
          (présomption simple d'abus).

          Le paragraphe suivant est conservé tel quel : accusé de réception sous
          5 jours ouvrés et réponse circonstanciée sous 15 jours ouvrés sont des
          engagements DE L'ORGANISME, favorables au stagiaire, et identiques à
          ceux de la procédure publiée.
        */}
      <DocSection titre="Article 8 — Réclamations">
        <Corps>
          Toute réclamation relative au déroulement de la formation est formulée par écrit (courrier
          ou e-mail) auprès du référent pédagogique de l'organisme.
        </Corps>
        <Corps>
          L'organisme s'engage à accuser réception de la réclamation dans les 5 jours ouvrés et à y
          répondre de manière circonstanciée dans un délai maximum de 15 jours ouvrés à compter de
          sa réception.
        </Corps>
        <V3.Champ libelle="E-mail pour les réclamations" valeur={identite.email || "—"} />
        <Note>
          {siteBase
            ? `Les modalités détaillées de dépôt, de traitement et de recours figurent dans la procédure de réclamation publiée sur ${siteBase}/reclamations.`
            : "Les modalités détaillées de dépôt, de traitement et de recours figurent dans la procédure de réclamation publiée sur notre site, rubrique « Réclamations », et communiquée sur simple demande."}
        </Note>
      </DocSection>

      {/* Article 9 — Protection des données */}
      <DocSection titre="Article 9 — Protection des données personnelles (RGPD)">
        <Corps>{LEGAL_MENTIONS.rgpd}</Corps>
        <Corps>
          Les données personnelles du stagiaire (nom, prénom, coordonnées, données de connexion,
          évaluations) sont collectées aux fins de gestion administrative et pédagogique de la
          formation. Elles sont conservées pendant cinq (5) ans à compter de la fin de la formation,
          conformément aux obligations légales de l'organisme de formation.
        </Corps>
        <Corps>
          Le stagiaire dispose des droits d'accès, de rectification, d'effacement, de limitation et
          de portabilité de ses données, ainsi que du droit de s'opposer à leur traitement. Ces
          droits s'exercent auprès de l'organisme à l'adresse :{" "}
          {identite.dpoEmail || identite.email || "—"}.
        </Corps>
      </DocSection>

      {/* Article 10 — Représentation des stagiaires (R.6352-9 et suivants) */}
      <DocSection titre="Article 10 — Représentation des stagiaires">
        <Corps>
          Pour les actions de formation organisées en sessions d&apos;une durée totale supérieure à
          cinq cents heures, un délégué titulaire et un délégué suppléant sont élus par les
          stagiaires (art. R6352-9 et suivants du code du travail). Aucune action de formation
          dispensée par l&apos;organisme n&apos;atteignant cette durée, aucune élection n&apos;est
          organisée.
        </Corps>
      </DocSection>

      {/*
          ── Modalité de remise, et NON un cadre de signature manuscrite ────────
          🔴 Audit pré-visite 2026-08-03. Ce document portait un bloc « Engagement
          du stagiaire » avec « Nom et prénom : ____ », « Date : ____ » et un
          cadre « Signature du stagiaire — Lu et approuvé ».

          Or **aucun circuit de signature ne collecte le règlement intérieur** :
          `circuitPour("reglement_interieur")` rend `null` (cf.
          `signature/parties-requises.ts`). Le document invitait donc à une
          signature manuscrite que personne ne recueillait — et sur le premier
          dossier réel de l'organisme, le cadre est resté vide.

          Un cadre de signature vide sur une pièce du dossier d'audit est pire
          que pas de cadre : il donne à voir une obligation non tenue.

          Le droit n'exige pas la signature. L'article L.6352-3 et les articles
          R.6352-1 et suivants imposent que le règlement soit **porté à la
          connaissance** du stagiaire. C'est la REMISE qui se prouve, et elle
          l'est : la pièce est mise à disposition sur l'espace personnel du
          stagiaire, dont la convocation donne le lien.
        */}
      <DocSection titre="Portée et remise du règlement">
        <Note>
          Le présent règlement intérieur est porté à la connaissance de chaque stagiaire avant son
          entrée en formation, conformément aux articles L.6352-3 et R.6352-1 du Code du travail. Il
          est mis à disposition sur l&apos;espace personnel du stagiaire, dont l&apos;adresse figure
          sur sa convocation, et reste consultable pendant toute la durée de la formation.
        </Note>
        <Note>
          L&apos;inscription à une action de formation d&apos;AXION IA SAS vaut acceptation du
          présent règlement.
        </Note>
      </DocSection>
    </PieceSession>
  );
}
