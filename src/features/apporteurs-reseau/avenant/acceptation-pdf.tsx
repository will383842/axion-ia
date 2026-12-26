/**
 * L'avenant 2.8 accepté, en PDF : le texte de l'avenant, puis un CERTIFICAT DE PREUVE de
 * l'acceptation (qui a accepté, quand, avec quelle IP hachée, quel navigateur et quelles
 * cases, et les empreintes SHA-256 du texte de l'avenant et du texte 2.8 accepté).
 *
 * Même esprit que `contrat-pdf.tsx` : le texte est figé par son empreinte SHA-256 ; la
 * mise en page PDF passe par `pourPdf` (polices Helvetica, jeu WinAnsi). Rendu serveur
 * exclusif. Aucun nom d'apporteur : le certificat ne porte que l'empreinte de l'IP, le
 * navigateur résumé, les cases et l'horodatage.
 */

import "server-only";

import React from "react";
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";

import { alineasDuBloc } from "@/lib/alineas-contrat";

import { dateHeureParis } from "../signature-regles";
import { empreinte, pourPdf } from "../contrat-pdf";
import { CASES_AVENANT, type PreuveAvenant } from "./acceptation-regles";

const C = {
  texte: "#241d15",
  doux: "#6b6153",
  terracotta: "#c24a1b",
  fonce: "#8c3010",
  trait: "#eee2d2",
  fond: "#f7ebe2",
};

const s = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 56,
    paddingHorizontal: 50,
    fontFamily: "Helvetica",
    fontSize: 9.4,
    color: C.texte,
  },
  titre: { fontFamily: "Helvetica-Bold", fontSize: 16, textAlign: "center", marginBottom: 14 },
  h3: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10.5,
    color: C.fonce,
    marginTop: 12,
    marginBottom: 5,
    paddingBottom: 2,
    borderBottomWidth: 0.6,
    borderBottomColor: C.trait,
  },
  p: { marginBottom: 5 },
  puce: { marginLeft: 10 },
  quote: { marginBottom: 5, padding: 6, backgroundColor: "#f6f1e8", color: "#3a3025" },
  gras: { fontFamily: "Helvetica-Bold" },
  italique: { fontFamily: "Helvetica-Oblique" },
  tableau: { marginVertical: 5, borderWidth: 0.6, borderColor: C.trait },
  ligne: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: C.trait },
  entete: { backgroundColor: C.fond },
  cellule: { flex: 1, padding: 3, fontSize: 8.4 },
  pied: {
    position: "absolute",
    bottom: 26,
    left: 50,
    right: 50,
    fontSize: 7.5,
    color: C.doux,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  certif: { marginTop: 8, padding: 10, borderWidth: 0.8, borderColor: C.terracotta },
  certifTitre: { fontFamily: "Helvetica-Bold", fontSize: 13, color: C.fonce, marginBottom: 8 },
  petit: { fontSize: 8.2, color: C.doux },
});

/** `**gras**` et `*italique*` en ligne. */
function enLigne(texte: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let i = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(texte))) {
    if (m.index > i) out.push(texte.slice(i, m.index));
    const brut = m[0];
    out.push(
      brut.startsWith("**") ? (
        <Text key={n++} style={s.gras}>
          {brut.slice(2, -2)}
        </Text>
      ) : (
        <Text key={n++} style={s.italique}>
          {brut.slice(1, -1)}
        </Text>
      ),
    );
    i = m.index + brut.length;
  }
  if (i < texte.length) out.push(texte.slice(i));
  return out;
}

/** Même découpage que `ContratLisible` (l'écran) : ce que l'apporteur lit est ce qu'il accepte. */
function blocs(markdown: string, alineasSepares = false): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let n = 0;
  for (const brut of markdown.split(/\n{2,}/)) {
    const b = brut.trim();
    if (!b || b === "---") continue;
    if (b.startsWith("# ")) {
      // Titre de premier niveau (« # Avenant n° … ») : un titre, jamais un dièse imprimé (mise en page seulement).
      out.push(
        <Text key={n++} style={s.titre}>
          {b.slice(2).trim()}
        </Text>,
      );
    } else if (b.startsWith("## ")) {
      out.push(
        <Text key={n++} style={s.titre}>
          {b.slice(3).trim()}
        </Text>,
      );
    } else if (b.startsWith("### ")) {
      out.push(
        <Text key={n++} style={s.h3} minPresenceAhead={40}>
          {b.slice(4).trim()}
        </Text>,
      );
    } else if (b.startsWith("|")) {
      const lignes = b.split("\n").filter((l) => l.startsWith("|") && !/^\|\s*-+/.test(l));
      out.push(
        <View key={n++} style={s.tableau} wrap={false}>
          {lignes.map((l, i) => (
            <View key={i} style={i === 0 ? [s.ligne, s.entete] : s.ligne}>
              {l
                .replace(/^\||\|$/g, "")
                .split("|")
                .map((c, j) => (
                  <Text key={j} style={i === 0 ? [s.cellule, s.gras] : s.cellule}>
                    {enLigne(c.trim())}
                  </Text>
                ))}
            </View>
          ))}
        </View>,
      );
    } else if (alineasSepares) {
      // Contrat 2.13 : chaque puce et chaque alinéa à part, dans une citation comme hors d'elle.
      const style = b.startsWith(">") ? s.quote : s.p;
      for (const a of alineasDuBloc(b)) {
        out.push(
          <Text key={n++} style={a.puce ? [style, s.puce] : style}>
            {a.puce ? "• " : ""}
            {enLigne(a.texte)}
          </Text>,
        );
      }
    } else if (b.startsWith(">")) {
      out.push(
        <Text key={n++} style={s.quote}>
          {enLigne(b.replace(/^>\s?/gm, "").replace(/\n/g, " "))}
        </Text>,
      );
    } else {
      out.push(
        <Text key={n++} style={s.p}>
          {enLigne(b.replace(/\n/g, " "))}
        </Text>,
      );
    }
  }
  return out;
}

function Certificat({
  sha,
  versionDepart,
  versionCible,
  preuve,
  sansSaut = false,
}: {
  sha: string;
  versionDepart: string;
  versionCible: string;
  preuve: PreuveAvenant;
  /** `true` : le certificat est seul dans son document (pas de saut de page avant lui). */
  sansSaut?: boolean;
}) {
  const libelle = (cle: string) => CASES_AVENANT.find((c) => c.cle === cle)?.texte ?? cle;
  return (
    <View break={!sansSaut}>
      <Text style={s.certifTitre}>Certificat de preuve d&apos;acceptation</Text>
      <Text style={s.p}>
        Document : avenant au contrat d&apos;apporteur d&apos;affaires, de la version{" "}
        {versionDepart} vers la version {versionCible}. Empreinte SHA-256 du texte de l&apos;avenant
        :
      </Text>
      <Text style={[s.p, s.gras]}>{sha}</Text>
      <Text style={s.p}>
        Empreinte SHA-256 du texte de la version {versionCible} du contrat acceptée :
      </Text>
      <Text style={[s.p, s.gras]}>{preuve.texteContratSha256}</Text>
      {preuve.contratRempliSha256 ? (
        <>
          <Text style={s.p}>
            Empreinte SHA-256 du contrat {versionCible} rempli au nom de l&apos;Apporteur (texte
            joint) :
          </Text>
          <Text style={[s.p, s.gras]}>{preuve.contratRempliSha256}</Text>
        </>
      ) : null}
      {preuve.ficheCommissions ? (
        <>
          <Text style={s.p}>
            Empreinte SHA-256 de la fiche des commissions jointe (annexe 1 bis) :
          </Text>
          <Text style={[s.p, s.gras]}>{preuve.ficheCommissions.sha256}</Text>
        </>
      ) : null}
      <View style={s.certif}>
        <Text style={s.gras}>Acceptation de l&apos;Apporteur</Text>
        <Text style={s.p}>
          Accepté le {dateHeureParis(new Date(preuve.accepteAt))}, depuis son lien personnel.
        </Text>
        <Text style={s.petit}>
          Adresse IP (empreinte) : {preuve.ipHash ?? "non relevée"} · Navigateur :{" "}
          {preuve.navigateur ?? "non relevé"}
        </Text>
        {preuve.casesDetail ? (
          // Depuis l'avenant n° 2 : chaque case, son libellé exact et sa valeur. L'article dépend du texte.
          <>
            <Text style={[s.p, { marginTop: 5 }]}>
              Cases de l&apos;article {versionCible === "2.13" ? "7" : "5"} :
            </Text>
            {preuve.casesDetail.map((c) => (
              <Text key={c.cle} style={s.petit}>
                · [{c.cochee ? "cochée" : "non cochée"}
                {c.obligatoire ? "" : ", facultative"}] {c.libelle}
              </Text>
            ))}
          </>
        ) : (
          <>
            <Text style={[s.p, { marginTop: 5 }]}>
              Cases cochées de l&apos;article 7 ({preuve.cases.length} case
              {preuve.cases.length > 1 ? "s" : ""} cochée
              {preuve.cases.length > 1 ? "s" : ""}) :
            </Text>
            {preuve.cases.map((c) => (
              <Text key={c} style={s.petit}>
                · {libelle(c)}
              </Text>
            ))}
          </>
        )}
      </View>
    </View>
  );
}

async function enBuffer(doc: React.ReactElement<React.ComponentProps<typeof Document>>) {
  const flux = await pdf(doc).toBuffer();
  return await new Promise<Buffer>((resolve, reject) => {
    const morceaux: Buffer[] = [];
    flux.on("data", (c: Buffer | Uint8Array) =>
      morceaux.push(Buffer.isBuffer(c) ? c : Buffer.from(c)),
    );
    flux.on("end", () => resolve(Buffer.concat(morceaux)));
    flux.on("error", reject);
  });
}

/**
 * Le texte du contrat 2.8 accepté, seul, en PDF (pièce jointe de « Votre acceptation est
 * enregistrée »). L'empreinte porte sur le texte tel qu'il a été proposé ; seule la mise en page
 * passe par `pourPdf`. Pas de certificat de signature : il appartient à la preuve.
 */
export async function rendreContratAvenantPdf(e: {
  texte: string;
  version: string;
  /**
   * Avenant n° 2 : `texte` est le contrat REMPLI au nom de l'apporteur ; ceci est l'empreinte du MODÈLE dont il vient.
   * Le pied porte alors les deux empreintes, nommées. Absent : le pied d'avant.
   */
  empreinteModele?: string;
}): Promise<Buffer> {
  const sha = empreinte(e.texte);
  return enBuffer(
    <Document
      title={`Contrat d'apporteur d'affaires, version ${e.version}`}
      author="AXION IA SAS"
      language="fr"
    >
      <Page size="A4" style={s.page} wrap>
        {blocs(pourPdf(e.texte), e.version === "2.13")}
        <View style={s.pied} fixed>
          {e.empreinteModele ? (
            <Text>
              Contrat d&apos;apporteur d&apos;affaires, version {e.version} · empreinte du modèle :{" "}
              {e.empreinteModele.slice(0, 16)}… · empreinte du contrat rempli : {sha.slice(0, 16)}…
            </Text>
          ) : (
            <Text>
              Contrat d&apos;apporteur d&apos;affaires, version {e.version} · empreinte SHA-256 :{" "}
              {sha.slice(0, 16)}…
            </Text>
          )}
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}

/** La PREUVE de l'acceptation, seule, en PDF : le certificat, avec les mêmes empreintes que l'avenant. */
export async function rendrePreuveAvenantPdf(e: {
  versionDepart: string;
  versionCible: string;
  preuve: PreuveAvenant;
}): Promise<Buffer> {
  return enBuffer(
    <Document title="Preuve d'acceptation de l'avenant" author="AXION IA SAS" language="fr">
      <Page size="A4" style={s.page} wrap>
        <Certificat
          sha={e.preuve.texteRempliSha256}
          versionDepart={e.versionDepart}
          versionCible={e.versionCible}
          preuve={e.preuve}
          sansSaut
        />
        <View style={s.pied} fixed>
          <Text>Preuve d&apos;acceptation de l&apos;avenant · AXION IA SAS</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}

/** L'avenant accepté, en PDF, avec son certificat de preuve. */
export async function rendreAvenantPdf(e: {
  texteAvenant: string;
  versionDepart: string;
  versionCible: string;
  preuve: PreuveAvenant;
}): Promise<Buffer> {
  // L'empreinte porte sur le texte de l'avenant ; seule la mise en page passe par `pourPdf`.
  const sha = empreinte(e.texteAvenant);
  const texte = pourPdf(e.texteAvenant);
  const doc = (
    <Document title="Avenant au contrat d'apporteur d'affaires" author="AXION IA SAS" language="fr">
      <Page size="A4" style={s.page} wrap>
        {blocs(texte, e.versionCible === "2.13")}
        <Certificat
          sha={sha}
          versionDepart={e.versionDepart}
          versionCible={e.versionCible}
          preuve={e.preuve}
        />
        <View style={s.pied} fixed>
          <Text>Avenant au contrat d&apos;apporteur d&apos;affaires · AXION IA SAS</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
  const flux = await pdf(doc).toBuffer();
  return await new Promise<Buffer>((resolve, reject) => {
    const morceaux: Buffer[] = [];
    flux.on("data", (c: Buffer | Uint8Array) =>
      morceaux.push(Buffer.isBuffer(c) ? c : Buffer.from(c)),
    );
    flux.on("end", () => resolve(Buffer.concat(morceaux)));
    flux.on("error", reject);
  });
}
