// Le dossier média en PDF (A4, sortie « bureau »). Module SERVEUR : tout vient du modèle.
import { Document, Image as PhotoPdf, Page, Text, View } from "@react-pdf/renderer";

import { enBuffer } from "@/features/conformite-rgpd/registre-pdf";

import { F, GRAS, Logo, TAILLE_FICHE, mm, txt } from "../../fiche-pdf-primitives";
import { PHRASE_MISSION, PHRASE_STATUT } from "../../mention";
import { FAITS_DOSSIER, type ModeleDossierMedia } from "../dossier-media";

const BRIQUE = "#b23f16";
const IVOIRE = "#faf8f3";
const MOCHA = "#2a2520";

/** JPEG ou PNG seulement : les autres formats ne sont pas lus par le rendu PDF. */
function formatImage(o: Buffer): "jpg" | "png" | null {
  if (o.length > 3 && o[0] === 0xff && o[1] === 0xd8) return "jpg";
  if (o.length > 8 && o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e) return "png";
  return null;
}

function Titre({ children }: { children: string }) {
  return (
    <Text
      style={{
        fontFamily: F.sans,
        fontWeight: GRAS,
        fontSize: 13,
        color: BRIQUE,
        marginTop: mm(6),
      }}
    >
      {txt(children)}
    </Text>
  );
}

function Para({ children }: { children: string }) {
  return (
    <Text style={{ fontFamily: F.sans, fontSize: 11.5, lineHeight: 1.45, marginTop: mm(2) }}>
      {txt(children)}
    </Text>
  );
}

/** Une adresse ne se coupe pas : très longue, elle rapetisse pour rester dans la marge, à côté de la photo. */
function tailleContact(c: string): number {
  return Math.min(11.5, 680 / c.length);
}

export function DocumentDossierMedia({ m }: { m: ModeleDossierMedia }) {
  const format = m.photo ? formatImage(m.photo) : null;
  const contacts = [m.telephone, m.email, m.page].filter((x): x is string => Boolean(x));
  return (
    <Document title="Dossier média — Axion-IA.com">
      <Page size={TAILLE_FICHE} style={{ backgroundColor: IVOIRE, color: MOCHA, padding: mm(18) }}>
        <Logo hauteur={14} />
        <Text style={{ fontFamily: F.serif, fontSize: 26, marginTop: mm(8), lineHeight: 1.2 }}>
          {txt(FAITS_DOSSIER.slogan.replace(". ", ".\n"))}
        </Text>
        <View style={{ flexDirection: "row", marginTop: mm(8) }}>
          {m.photo && format ? (
            <PhotoPdf
              src={{ data: m.photo, format }}
              style={{ width: mm(30), height: mm(30), borderRadius: mm(15), objectFit: "cover" }}
            />
          ) : null}
          <View style={{ marginLeft: m.photo && format ? mm(6) : 0, justifyContent: "center" }}>
            <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 18 }}>{txt(m.nom)}</Text>
            <Text style={{ fontFamily: F.sans, fontSize: 12, marginTop: mm(1) }}>
              {txt(m.mention)}
            </Text>
            {contacts.map((c) => (
              <Text
                key={c}
                style={{ fontFamily: F.sans, fontSize: tailleContact(c), marginTop: mm(1) }}
              >
                {txt(c)}
              </Text>
            ))}
          </View>
        </View>
        <Titre>Qui est Axion-IA.com</Titre>
        <Para>{FAITS_DOSSIER.qui}</Para>
        <Para>{FAITS_DOSSIER.pourQui}</Para>
        <Titre>Ce que propose Axion-IA.com</Titre>
        {FAITS_DOSSIER.offres.map((o) => (
          <Para key={o}>{`•  ${o}`}</Para>
        ))}
        <View style={{ position: "absolute", left: mm(18), right: mm(18), bottom: mm(14) }}>
          <Text style={{ fontFamily: F.sans, fontSize: 9 }}>{txt(PHRASE_STATUT)}</Text>
          <Text style={{ fontFamily: F.sans, fontSize: 9 }}>{txt(PHRASE_MISSION)}</Text>
        </View>
      </Page>
    </Document>
  );
}

export async function rendreDossierMediaPdf(m: ModeleDossierMedia): Promise<Buffer> {
  return enBuffer(<DocumentDossierMedia m={m} />);
}
