/**
 * Châssis e-mail 2027 (lot E0) : la mise en page de la refonte, à côté de l'ancienne.
 *
 * Il reçoit EXACTEMENT les propriétés de `EmailLayout` (`EmailLayoutProps`) : les 216 gabarits n'ont pas
 * à changer pour être rendus ici. Branché par un crochet de `_layout.tsx` (`chassisAlternatif`),
 * quand l'interrupteur de la famille ou l'aperçu de la console l'allume (`choix.ts`) : les huit familles
 * sont en service depuis le 28/12/2026. Une famille remise à « ancienne » n'exécute plus ce fichier.
 *
 * Maquette `31-emails/maquettes/00-chassis.html`, charte § 13.2 : 600 px, tableaux `role="presentation"`,
 * styles en ligne, fond ivoire, carte blanche arrondie, titre Manrope 800, bouton brique 52 px (VML pour
 * Outlook), liens brique (aucun bleu), logo officiel 180 px (`data-skip-in-text` : le texte brut commence
 * par le titre), LinkedIn de la société seul.
 *
 * Ce que le châssis ne change PAS : la logique de contenu de l'ancien (qui voit le bandeau d'avis, le bloc
 * de partage, la soupape, la signature), les textes (`textes.ts`, copie mot pour mot), les adresses et leurs
 * paramètres UTM. Il estampille `data-famille` à l'identique de la propriété `famille`, plus
 * `data-famille-2027` et `data-desabonnement`.
 *
 * Module sans `next`, `@/env` ni Prisma : il s'exécute dans le worker.
 */
import { Body, Head, Html, Img, Link, Preview } from "@react-email/components";
import type { CSSProperties, ReactElement } from "react";
import {
  BASE_URL,
  assertPreEnTeteDistinct,
  extraireSalutation,
  MENTION_LIEN_PERSONNEL,
  REGIME_FAMILLE,
  lireReviewStats,
  type DonneesRenduEmail,
  type EmailLayoutProps,
} from "../templates/_layout";
import { EMAIL_SIGNATURE } from "../legal-footer";
import { AGGREGATE_MIN_COUNT } from "@/lib/reviews/config";
import { Bandeau, Pastille } from "./blocs";
import { Bouton } from "./bouton";
import { CSS_CHASSIS } from "./css";
import type { ContexteHabillage, Habillage } from "./habillage";
import type { FamilleEmail2027 } from "./interrupteur";
import { COULEURS, LARGEUR, LOGO, POLICE_TEXTE, TAILLES } from "./jetons";
import { Pied } from "./pied";
import { decisionPied } from "./regles";
import { TEXTES, type TextesChassis } from "./textes";
import { avecUtm, APPEL_URL, LINKEDIN_SOCIETE, REVIEW_URL, SITE_URL_PARTAGE } from "./utm";

export interface ContexteChassis {
  readonly nom: string;
  readonly famille2027: FamilleEmail2027;
  /** Objet du message, repris dans `<title>` (D3). Absent : le titre. */
  readonly objet?: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly donnees: Pick<
    DonneesRenduEmail,
    "oppositionHref" | "lienEspace" | "espaceApporteur" | "habillageApporteur" | "sansSignature"
  >;
  readonly habillage: Habillage;
  /** Année du « © » du pied (injectée pour les tests ; défaut : l'année courante). */
  readonly annee?: number;
}

const texte = (extra: CSSProperties = {}): CSSProperties => ({
  margin: "14px 0 0 0",
  fontFamily: POLICE_TEXTE,
  fontSize: `${TAILLES.corps}px`,
  lineHeight: 1.6,
  color: COULEURS.texte,
  ...extra,
});

export function ChassisV2027(
  props: EmailLayoutProps & { contexte: ContexteChassis },
): ReactElement {
  const {
    famille,
    preview,
    title,
    ouverture,
    children,
    cta,
    ctaSecret,
    piedNeutre,
    interne,
    eyebrow,
    trust,
    snowball,
    signature,
    campagne,
    sansReseauxSociaux,
    habillageApporteur: habillageForce,
    unsubscribeHref,
    unsubscribeLabel,
    ctaNote,
    apresCta,
    locale,
    contexte,
  } = props;
  assertPreEnTeteDistinct(preview, title, famille);
  const t: TextesChassis = TEXTES[locale];
  const { donnees, habillage } = contexte;
  const regime = REGIME_FAMILLE[famille];
  const ctx: ContexteHabillage = {
    nom: contexte.nom,
    famille2027: contexte.famille2027,
    payload: contexte.payload,
    locale,
    layout: props,
  };

  const decision = decisionPied({
    nom: contexte.nom,
    famille2027: contexte.famille2027,
    familleAncienne: famille,
    reseauxAutorises: regime.reseauxSociaux === "complet",
    sansReseauxSociaux: sansReseauxSociaux === true,
    interne: interne === true,
    unsubscribeHref,
    oppositionHref: donnees.oppositionHref,
  });

  // Stats d'avis RÉELLES (masquées sous le seuil, comme le reste du site).
  const rs = lireReviewStats();
  const showReviews = rs.count >= AGGREGATE_MIN_COUNT && rs.avg > 0;
  const bandeau = regime.bandeauConfiance && trust === true && showReviews;
  const partage = regime.partage && snowball !== undefined;
  const avgFr = rs.avg.toFixed(1).replace(".", locale === "fr" ? "," : ".");
  const pleines = Math.min(5, Math.max(0, Math.round(rs.avg)));
  const etoiles = "★".repeat(pleines) + "☆".repeat(5 - pleines);
  const ligneAvis = `${etoiles}  ${avgFr}/5 (${rs.count} ${t.reviewsWord})`;

  const apporteur = habillageForce === true || donnees.habillageApporteur === true;
  const signatureVisible = apporteur
    ? donnees.sansSignature !== true
    : (signature === true ||
        signature === "fondateur" ||
        signature === "fondateur-court" ||
        signature === "equipe") &&
      (famille === "B" || famille === "D");
  const signatureEquipe = !apporteur && signature === "equipe";
  const signatureCourte = apporteur || signature === "fondateur-court";
  // Famille apporteur : la salutation est seule sur sa ligne, comme dans l'ancien châssis.
  const corps = apporteur ? extraireSalutation(children) : null;
  const noteSousBouton =
    ctaNote ?? (apporteur && ctaSecret === true ? MENTION_LIEN_PERSONNEL : undefined);
  const lienEspace = donnees.lienEspace;
  const pastille = habillage.pastille?.(ctx) ?? eyebrow;

  const logo = (
    <Img
      src={`${BASE_URL}${LOGO.chemin}`}
      width={LOGO.largeur}
      height={LOGO.hauteur}
      alt="Axion-IA.com"
      data-skip-in-text="true"
      style={{
        display: "block",
        width: `${LOGO.largeur}px`,
        height: "auto",
        maxWidth: "100%",
        margin: "0 auto",
        border: "0",
        textDecoration: "none",
      }}
    />
  );

  return (
    <Html lang={locale}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no" />
        <title>{contexte.objet ?? title}</title>
        <style dangerouslySetInnerHTML={{ __html: CSS_CHASSIS }} />
      </Head>
      <Preview>{preview}</Preview>
      <Body
        id="body"
        className="ax-body"
        data-famille={famille}
        data-famille-2027={contexte.famille2027}
        data-desabonnement={decision.lien ? "oui" : "non"}
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: COULEURS.page,
          fontFamily: POLICE_TEXTE,
          color: COULEURS.texte,
        }}
      >
        <table
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          border={0}
          className="bg-page"
          style={{ backgroundColor: COULEURS.page }}
        >
          <tbody>
            <tr>
              <td align="center" className="gutter" style={{ padding: "0 12px 32px 12px" }}>
                <table
                  role="presentation"
                  width="100%"
                  cellPadding={0}
                  cellSpacing={0}
                  border={0}
                  style={{ maxWidth: `${LARGEUR}px` }}
                >
                  <tbody>
                    <tr>
                      <td
                        style={{
                          height: "4px",
                          lineHeight: "4px",
                          fontSize: "1px",
                          backgroundColor: COULEURS.brique,
                          borderRadius: "0 0 4px 4px",
                        }}
                      >
                        &nbsp;
                      </td>
                    </tr>
                    <tr>
                      <td align="center" style={{ padding: "24px 0 20px 0" }} data-bloc="logo">
                        {regime.logoCliquable ? (
                          <Link
                            href={BASE_URL}
                            data-skip-in-text="true"
                            style={{ color: COULEURS.brique, textDecoration: "none" }}
                          >
                            {logo}
                          </Link>
                        ) : (
                          logo
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td
                        className="ax-card"
                        style={{
                          backgroundColor: COULEURS.carte,
                          border: `1px solid ${COULEURS.trait}`,
                          borderRadius: "24px",
                          padding: "28px 22px",
                          // Une longue adresse écrite dans le corps se coupe au lieu d'élargir la carte (320 px).
                          overflowWrap: "anywhere",
                          wordBreak: "break-word",
                        }}
                      >
                        {pastille ? <Pastille>{pastille}</Pastille> : null}
                        <h1
                          className="ax-title"
                          data-bloc="titre"
                          style={{
                            margin: "14px 0 0 0",
                            fontFamily: POLICE_TEXTE,
                            fontSize: `${TAILLES.titre}px`,
                            lineHeight: 1.2,
                            fontWeight: 800,
                            letterSpacing: "-0.02em",
                            color: COULEURS.texte,
                          }}
                        >
                          {title}
                        </h1>
                        {ouverture ? (
                          <p data-bloc="ouverture" style={texte()}>
                            {ouverture}
                          </p>
                        ) : null}
                        {habillage.avantCorps?.(ctx)}
                        <span data-bloc="debut-corps" data-skip-in-text="true" />
                        {corps ? (
                          <p data-ax="salutation" style={texte()}>
                            {corps.salut}
                          </p>
                        ) : null}
                        {corps ? corps.reste : children}
                        <span data-bloc="fin-corps" data-skip-in-text="true" />
                        {habillage.apresCorps?.(ctx)}
                        {cta ? (
                          <div
                            data-bloc="action"
                            style={{ margin: "26px 0 8px 0", textAlign: "center" }}
                          >
                            <Bouton href={cta.href} libelle={cta.label} />
                            {noteSousBouton ? (
                              <p
                                className="ax-muted"
                                data-ax="note-bouton"
                                style={texte({
                                  margin: "8px 0 0 0",
                                  fontSize: `${TAILLES.note}px`,
                                  lineHeight: 1.5,
                                  color: COULEURS.texteDoux,
                                })}
                              >
                                {noteSousBouton}
                              </p>
                            ) : null}
                            {ctaSecret !== true ? (
                              <p
                                className="ax-muted"
                                style={texte({
                                  margin: "14px 0 0 0",
                                  fontSize: `${TAILLES.note}px`,
                                  lineHeight: 1.5,
                                  color: COULEURS.texteDoux,
                                  overflowWrap: "anywhere",
                                  wordBreak: "normal",
                                })}
                              >
                                {t.ctaFallback}
                                <br />
                                {cta.href}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                        {habillage.apresAction?.(ctx)}
                        {apresCta}
                        {lienEspace && cta?.href !== lienEspace ? (
                          <div
                            data-bloc="lienEspace"
                            style={{ textAlign: "center", margin: "22px 0 4px 0" }}
                          >
                            <Link
                              href={lienEspace}
                              style={{
                                display: "inline-block",
                                border: `2px solid ${COULEURS.brique}`,
                                borderRadius: "999px",
                                padding: "10px 18px",
                                color: COULEURS.briqueProfond,
                                fontWeight: 700,
                                textDecoration: "none",
                              }}
                            >
                              {t.ouvrirMonEspace}
                            </Link>
                            <p
                              className="ax-muted"
                              style={texte({
                                margin: "8px 0 0 0",
                                fontSize: `${TAILLES.note}px`,
                                color: COULEURS.texteDoux,
                              })}
                            >
                              {MENTION_LIEN_PERSONNEL}
                            </p>
                          </div>
                        ) : null}
                        {bandeau ? <Bandeau>{ligneAvis}</Bandeau> : null}
                        {partage && (snowball === "review" || snowball === "both") ? (
                          <PartageCarte
                            titre={t.reviewTitle}
                            texte={t.reviewText}
                            lien={avecUtm(REVIEW_URL, famille, "bloc-avis", campagne)}
                            libelle={t.reviewCta}
                          />
                        ) : null}
                        {partage && (snowball === "referral" || snowball === "both") ? (
                          <PartageCarte
                            titre={t.referralTitle}
                            texte={t.referralText}
                            lien={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                              avecUtm(SITE_URL_PARTAGE, famille, "partage-linkedin", campagne),
                            )}`}
                            libelle={t.referralCta}
                          />
                        ) : null}
                        {regime.soupapeReponse && interne !== true ? (
                          <p
                            className="ax-muted rule"
                            data-bloc="soupape"
                            style={texte({
                              margin: "26px 0 0 0",
                              paddingTop: "16px",
                              borderTop: `1px solid ${COULEURS.trait}`,
                              fontSize: "15px",
                              lineHeight: 1.55,
                              color: COULEURS.texteDoux,
                            })}
                          >
                            {t.soupape}
                          </p>
                        ) : null}
                        {signatureVisible ? (
                          <Signature
                            t={t}
                            famille={famille}
                            campagne={campagne}
                            equipe={signatureEquipe}
                            courte={signatureCourte}
                            sansLinkedin={apporteur && famille === "A"}
                          />
                        ) : null}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <Pied
                          t={t}
                          decision={decision}
                          familleAncienne={famille}
                          piedNeutre={piedNeutre === true}
                          footerComplet={regime.footerComplet}
                          espaceApporteur={donnees.espaceApporteur === true}
                          unsubscribeLabel={unsubscribeLabel}
                          annee={contexte.annee ?? new Date().getFullYear()}
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </Body>
    </Html>
  );
}

function PartageCarte({
  titre,
  texte: corps,
  lien,
  libelle,
}: {
  titre: string;
  texte: string;
  lien: string;
  libelle: string;
}): ReactElement {
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ marginTop: "22px" }}
      data-bloc="partage"
    >
      <tbody>
        <tr>
          <td
            className="ax-bloc"
            style={{
              backgroundColor: COULEURS.bloc,
              border: `1px solid ${COULEURS.trait}`,
              borderRadius: "16px",
              padding: "16px 18px",
            }}
          >
            <p style={texte({ margin: "0 0 6px 0", fontSize: "15px", fontWeight: 800 })}>{titre}</p>
            <p
              className="ax-muted"
              style={texte({
                margin: "0 0 10px 0",
                fontSize: "15px",
                lineHeight: 1.5,
                color: COULEURS.texteDoux,
              })}
            >
              {corps}
            </p>
            <Link
              href={lien}
              style={{ color: COULEURS.brique, fontWeight: 700, textDecoration: "underline" }}
            >
              {libelle} →
            </Link>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function Signature({
  t,
  famille,
  campagne,
  equipe,
  courte,
  sansLinkedin,
}: {
  t: TextesChassis;
  famille: EmailLayoutProps["famille"];
  campagne: string | undefined;
  equipe: boolean;
  courte: boolean;
  sansLinkedin: boolean;
}): ReactElement {
  const lien: CSSProperties = {
    color: COULEURS.brique,
    fontWeight: 600,
    textDecoration: "underline",
  };
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ marginTop: "22px" }}
      data-bloc="signature"
    >
      <tbody>
        <tr>
          <td
            style={{
              borderLeft: `3px solid ${COULEURS.brique}`,
              padding: "2px 0 2px 14px",
              fontFamily: POLICE_TEXTE,
              fontSize: "15px",
              lineHeight: 1.5,
              color: COULEURS.texte,
            }}
          >
            <span style={{ fontWeight: 800 }}>
              {equipe ? t.signatureEquipe : EMAIL_SIGNATURE.fullName}
            </span>
            <br />
            {!equipe ? (
              <>
                <span className="ax-muted" style={{ color: COULEURS.texteDoux }}>
                  {t.signatureRole}
                </span>
                <br />
              </>
            ) : null}
            {!courte ? (
              <>
                <span
                  className="ax-muted"
                  style={{ color: COULEURS.texteDoux, fontStyle: "italic" }}
                >
                  {t.signaturePositionnement}
                </span>
                <br />
                <span
                  className="ax-muted"
                  style={{ color: COULEURS.texteDoux, fontSize: `${TAILLES.recapCle}px` }}
                >
                  {t.signatureServices}
                </span>
                <br />
                <Link href={avecUtm(APPEL_URL, famille, "signature", campagne)} style={lien}>
                  {t.signatureRdv}
                </Link>
                {" · "}
              </>
            ) : null}
            {sansLinkedin ? null : (
              <Link href={equipe ? LINKEDIN_SOCIETE : EMAIL_SIGNATURE.linkedin} style={lien}>
                {t.signatureLinkedin}
              </Link>
            )}
          </td>
        </tr>
      </tbody>
    </table>
  );
}
