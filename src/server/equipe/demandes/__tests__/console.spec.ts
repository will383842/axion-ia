/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";

import {
  etatEmailCollaborateur,
  etatEmailEntreprise,
  etatVisio,
  jourOuvreDe,
  lireDemande,
  lireDemandesPages,
  libelleDelaiRappel,
  libelleRappel,
  pastilleDemandeNonRappelee,
} from "../console";

const paris = (local: string) => {
  // Hiver (UTC+1) : décembre 2026.
  const [j, h] = local.split("T");
  return new Date(`${j}T${h}:00+01:00`);
};

describe("états mot pour mot [E3]", () => {
  const base = { informe: "avec_coordonnees", transmiseAt: new Date() };
  it("e-mail au collaborateur", () => {
    expect(etatEmailCollaborateur(base, { status: "sent", bouncedAt: null })).toBe(
      "parti (avec coordonnées)",
    );
    expect(
      etatEmailCollaborateur(
        { ...base, informe: "sans_coordonnees_deja_suivie" },
        { status: "sent", bouncedAt: null },
      ),
    ).toBe("parti (sans coordonnées)");
    expect(etatEmailCollaborateur(base, { status: "sent", bouncedAt: new Date() })).toBe("rebond");
    expect(etatEmailCollaborateur(base, null)).toBe("en file");
    expect(etatEmailCollaborateur(base, { status: "pending", bouncedAt: null })).toBe("en file");
    expect(etatEmailCollaborateur(base, { status: "failed", bouncedAt: null })).toBe(
      "non envoyé : erreur",
    );
    const non = (informe: string) => etatEmailCollaborateur({ informe, transmiseAt: null }, null);
    expect(non("non_envoye_pause")).toBe("non envoyé : information en pause");
    expect(non("non_envoye_accord_manquant")).toBe("non envoyé : accord de publication manquant");
    expect(non("non_envoye_interrupteur")).toBe("non envoyé : information éteinte");
    expect(non("non_envoye_opposition")).toBe("non envoyé : opposition");
    expect(non("non_envoye_erreur")).toBe("non envoyé : erreur");
    expect(non("non_envoye_meme_entreprise")).toBe(
      "non envoyé : entreprise du collaborateur lui-même, Axion-IA.com répond seule",
    );
    expect(non("non_envoye_dossier_inactif")).toBe(
      "non envoyé : dossier plus actif, Axion-IA.com répond seule",
    );
  });
  it("e-mail à l'entreprise", () => {
    expect(etatEmailEntreprise({ status: "sent", bouncedAt: null })).toBe("parti");
    expect(etatEmailEntreprise({ status: "bounced", bouncedAt: new Date() })).toBe("rebond");
    expect(etatEmailEntreprise({ status: "pending", bouncedAt: null })).toBe("en file");
    expect(etatEmailEntreprise(null)).toBe("—");
  });
  it("visio", () => {
    expect(etatVisio(null)).toBe("—");
    expect(etatVisio("scheduled")).toBe("réservée");
    expect(etatVisio("completed")).toBe("tenue");
    expect(etatVisio("canceled")).toBe("annulée");
    expect(etatVisio("no_show")).toBe("annulée");
  });
  it("rappel", () => {
    expect(
      libelleRappel({ rappelAxionAt: null, rappelAxionPar: null, rappelAxionIssue: null }),
    ).toBe("à faire");
    expect(
      libelleRappel({
        rappelAxionAt: paris("2026-12-08T14:05"),
        rappelAxionPar: "adm-1",
        rappelAxionIssue: "joint",
      }),
    ).toBe("fait le 08/12 à 14 h 05 par adm-1 — joint");
    expect(
      libelleRappel({
        rappelAxionAt: paris("2026-12-08T09:00"),
        rappelAxionPar: "adm-1",
        rappelAxionIssue: "pas_joint",
      }),
    ).toBe("fait le 08/12 à 09 h 00 par adm-1 — pas joint");
  });
  it("délai d'Axion-IA.com, par ligne", () => {
    expect(libelleDelaiRappel(paris("2026-12-08T10:00"), paris("2026-12-08T11:20"))).toBe(
      "Rappelée en 1 h 20",
    );
    expect(libelleDelaiRappel(paris("2026-12-08T10:00"), paris("2026-12-10T12:00"))).toBe(
      "Rappelée en 2 j 2 h",
    );
  });
});

describe("pastille #12 [E3]", () => {
  // 2026-12-04 = vendredi, 2026-12-07 = lundi.
  it("jour ouvré de la demande", () => {
    expect(jourOuvreDe(paris("2026-12-04T17:00"))).toBe("2026-12-04");
    expect(jourOuvreDe(paris("2026-12-04T19:00"))).toBe("2026-12-07");
    expect(jourOuvreDe(paris("2026-12-05T11:00"))).toBe("2026-12-07");
  });
  it("lundi de Pentecôte : travaillé", () => {
    expect(jourOuvreDe(paris("2027-05-17T10:00"))).toBe("2027-05-17");
  });
  it("24 décembre après-midi : non travaillé, jour ouvré suivant", () => {
    expect(jourOuvreDe(paris("2026-12-24T11:00"))).toBe("2026-12-24");
    expect(jourOuvreDe(paris("2026-12-24T14:00"))).toBe("2026-12-28");
  });
  it("s'allume à 18 h 01 le jour même, pas à 17 h 59", () => {
    const recue = paris("2026-12-08T10:00");
    expect(pastilleDemandeNonRappelee(recue, null, paris("2026-12-08T17:59"))).toBe(false);
    expect(pastilleDemandeNonRappelee(recue, null, paris("2026-12-08T18:01"))).toBe(true);
  });
  it("vendredi 17 h → vendredi 18 h 01 ; vendredi 19 h → lundi 18 h 01 ; samedi → lundi 18 h 01", () => {
    expect(
      pastilleDemandeNonRappelee(paris("2026-12-04T17:00"), null, paris("2026-12-04T18:01")),
    ).toBe(true);
    const vendredi19 = paris("2026-12-04T19:00");
    expect(pastilleDemandeNonRappelee(vendredi19, null, paris("2026-12-04T23:00"))).toBe(false);
    expect(pastilleDemandeNonRappelee(vendredi19, null, paris("2026-12-05T20:00"))).toBe(false);
    expect(pastilleDemandeNonRappelee(vendredi19, null, paris("2026-12-07T18:01"))).toBe(true);
    const samedi = paris("2026-12-05T11:00");
    expect(pastilleDemandeNonRappelee(samedi, null, paris("2026-12-07T17:59"))).toBe(false);
    expect(pastilleDemandeNonRappelee(samedi, null, paris("2026-12-07T18:01"))).toBe(true);
  });
  it("jamais allumée une fois rappelée", () => {
    expect(
      pastilleDemandeNonRappelee(
        paris("2026-12-08T10:00"),
        paris("2026-12-08T11:00"),
        paris("2026-12-09T20:00"),
      ),
    ).toBe(false);
  });
});

describe("lecture de la liste [E3]", () => {
  const maintenant = paris("2026-12-08T20:00");
  function db(
    opts: {
      occupant?: boolean;
      rappelPar?: string;
      admins?: boolean;
      issue?: string;
      rappelPersonneAt?: Date;
    } = {},
  ) {
    return {
      teamMemberDemande: {
        findMany: async (a: { where?: { calendlyEventId?: unknown } }) =>
          a.where && "calendlyEventId" in a.where
            ? []
            : [
                {
                  id: "d1",
                  submissionId: "s1",
                  memberId: "m1",
                  apporteurId: "a1",
                  rappelSouhaite: true,
                  informe: "avec_coordonnees",
                  transmiseAt: paris("2026-12-08T10:01"),
                  rappelAxionAt: opts.rappelPar ? paris("2026-12-08T11:00") : null,
                  rappelAxionPar: opts.rappelPar ?? null,
                  rappelAxionIssue: opts.rappelPar ? "joint" : null,
                  calendlyEventId: null,
                  presentationId: null,
                  declareeAt: null,
                  issue: opts.issue ?? "en_cours",
                  rappelPersonneAt: opts.rappelPersonneAt ?? null,
                  creeAt: paris("2026-12-08T10:00"),
                },
              ],
      },
      adminUser: {
        findMany: async () => (opts.admins ? [{ id: "adm-uuid", name: "Will" }] : []),
      },
      submission: {
        findMany: async () => [
          { id: "s1", companyName: "Boulangerie Test", submittedAt: paris("2026-12-08T10:00") },
        ],
      },
      teamMember: {
        findMany: async () => [
          {
            id: "m1",
            slug: "marie-lyon",
            firstName: "Marie",
            locationLabel: "Lyon",
            status: "publie",
            apporteurReseauId: "a1",
          },
        ],
      },
      emailLog: {
        findMany: async (a: { where: { jobId?: unknown } }) =>
          a.where.jobId
            ? [{ jobId: "apporteur-demande-via-page-d1", status: "sent", bouncedAt: null }]
            : [],
      },
      calendlyEvent: {
        findMany: async () => [
          {
            id: "ev1",
            status: "scheduled",
            capturedAt: paris("2026-12-08T09:00"),
            inviteeName: "Camille Martin",
            inviteeEmail: "camille@exemple.fr",
            utmTerm: "equipe-marie-lyon",
            utmContent: null,
            rawPayload: {
              invitee: {
                questions_and_answers: [{ question: "Votre entreprise", answer: "Atelier Z" }],
              },
            },
          },
          {
            id: "ev2",
            status: "scheduled",
            capturedAt: paris("2026-12-08T09:30"),
            inviteeName: "Y",
            utmTerm: "equipe-hub",
            utmContent: null,
            rawPayload: {},
          },
        ],
      },
    } as never;
  }

  it("une demande écrite et une visio directe, sans clé interdite", async () => {
    const r = await lireDemandesPages({}, maintenant, db());
    expect(r.lignes).toHaveLength(2);
    const ecrite = r.lignes.find((l) => l.origine === "Demande écrite");
    expect(ecrite).toMatchObject({
      pageDe: "Marie · Lyon",
      entreprise: "Boulangerie Test",
      emailCollaborateur: "parti (avec coordonnées)",
      rappelAxion: "à faire",
      visio: "—",
      declaree: "—",
      pastille: true,
    });
    const visio = r.lignes.find((l) => l.origine !== "Demande écrite");
    expect(visio).toMatchObject({
      origine: "visio réservée depuis la page de Marie",
      entreprise: "Atelier Z",
      visio: "réservée",
      emailCollaborateur: "—",
      pastille: false,
      issueModifiable: false,
    });
    // [E10b] Visio directe : de quoi ouvrir « Affecter à Marie » ; demande écrite : rien.
    expect(visio?.affectation).toEqual({
      evenementId: "ev1",
      apporteurId: "a1",
      prenom: "Marie",
      personneNom: "Camille Martin",
      personneEmail: "camille@exemple.fr",
    });
    expect(ecrite?.affectation).toBeNull();
    expect(r.nombrePastille).toBe(1);
    const json = JSON.stringify(r);
    expect(json).not.toMatch(/"(moyenne|taux|rang|delaiCollaborateur)"/);
    expect(json).not.toContain("Jullin");
  });
  it("close ou déjà appelée par la personne : plus d'étiquette « non rappelée », comme le menu", async () => {
    for (const opts of [{ issue: "sans_suite" }, { rappelPersonneAt: maintenant }]) {
      const r = await lireDemandesPages({}, maintenant, db(opts));
      expect(r.lignes.find((l) => l.origine === "Demande écrite")?.pastille).toBe(false);
    }
  });
  it("affiche le nom de l'administrateur qui a noté le rappel", async () => {
    const r = await lireDemandesPages({}, maintenant, db({ rappelPar: "adm-uuid", admins: true }));
    const ecrite = r.lignes.find((l) => l.origine === "Demande écrite");
    expect(ecrite?.rappelAxion).toBe("fait le 08/12 à 11 h 00 par Will — joint");
  });
  it("garde l'identifiant si le nom est introuvable (jamais bloquant)", async () => {
    const r = await lireDemandesPages({}, maintenant, db({ rappelPar: "adm-uuid" }));
    const ecrite = r.lignes.find((l) => l.origine === "Demande écrite");
    expect(ecrite?.rappelAxion).toBe("fait le 08/12 à 11 h 00 par adm-uuid — joint");
  });
});

describe("« Avant de rappeler » [E3, relecture]", () => {
  it("liste aussi les demandes antérieures du même SIREN, même sans adresse connue", async () => {
    const creeAt = new Date("2026-12-05T10:00:00Z");
    const demande = {
      id: "d2",
      submissionId: "s2",
      memberId: "m1",
      apporteurId: null,
      rappelSouhaite: true,
      informe: "avec_coordonnees",
      transmiseAt: null,
      rappelAxionAt: null,
      rappelAxionPar: null,
      rappelAxionIssue: null,
      calendlyEventId: null,
      presentationId: null,
      declareeAt: null,
      issue: "en_cours",
      creeAt,
      siren: "123456789",
      siret: "12345678900011",
      relance1At: null,
      relance2At: null,
      relancesArreteesAt: null,
      relancesMotif: null,
      fenetreFinAt: null,
      fenetreRetireeAt: null,
      issueAt: null,
    };
    const antérieure = { id: "d1", submissionId: "s1", creeAt: new Date("2026-12-01T10:00:00Z") };
    const db = {
      teamMemberDemande: {
        findUnique: async () => demande,
        findMany: async (a: { where: { siren?: string; id?: unknown } }) =>
          a.where.siren === "123456789" ? [antérieure] : [demande],
      },
      submission: {
        findUnique: async () => ({ details: {}, contactEmailHash: null }),
        findMany: async (a: { where: { id?: { in?: string[] } } }) =>
          (a.where.id?.in ?? []).map((id) => ({
            id,
            companyName: id === "s1" ? "Société Un" : "Société Deux",
            submittedAt: id === "s1" ? antérieure.creeAt : creeAt,
          })),
      },
      teamMember: {
        findMany: async () => [
          { id: "m1", slug: "m", firstName: "Marie", locationLabel: null, status: "publie" },
        ],
      },
      emailLog: { findMany: async () => [] },
      calendlyEvent: { findMany: async () => [] },
    };
    const f = await lireDemande("d2", new Date("2026-12-07T10:00:00Z"), db as never);
    expect(f?.anterieures.map((a) => a.texte)).toEqual(["Société Un"]);
    // [E10b] Le SIRET de la demande sort, pour pré-remplir le formulaire d'affectation.
    expect(f?.siret).toBe("12345678900011");
  });

  it("la fiche est lue par son identifiant : la liste du membre (300 au plus) n'est pas relue", async () => {
    const recherches: unknown[] = [];
    const demandeLue = {
      id: "d300",
      submissionId: "s300",
      memberId: "m1",
      apporteurId: null,
      rappelSouhaite: true,
      informe: "avec_coordonnees",
      transmiseAt: null,
      rappelAxionAt: null,
      rappelAxionPar: null,
      rappelAxionIssue: null,
      calendlyEventId: null,
      presentationId: null,
      declareeAt: null,
      issue: "en_cours",
      creeAt: new Date("2025-01-01T10:00:00Z"),
      siren: null,
      siret: null,
      relance1At: null,
      relance2At: null,
      relancesArreteesAt: null,
      relancesMotif: null,
      fenetreFinAt: null,
      fenetreRetireeAt: null,
      issueAt: null,
    };
    const db = {
      teamMemberDemande: {
        findUnique: async (a: unknown) => (recherches.push(a), demandeLue),
        findMany: async (a: unknown) => (recherches.push(a), []),
      },
      submission: {
        findUnique: async () => ({ details: {}, contactEmailHash: null }),
        findMany: async () => [{ id: "s300", companyName: "Société Ancienne", submittedAt: null }],
      },
      teamMember: {
        findMany: async () => [
          { id: "m1", slug: "m", firstName: "Marie", locationLabel: null, status: "publie" },
        ],
      },
      emailLog: { findMany: async () => [] },
      calendlyEvent: { findMany: async () => [] },
    };
    const f = await lireDemande("d300", new Date("2026-12-07T10:00:00Z"), db as never);
    expect(f?.ligne.id).toBe("d300");
    expect(f?.ligne.entreprise).toBe("Société Ancienne");
    expect(f?.ligne.pageDe).toContain("Marie");
    // Aucune lecture de liste par membre : seule la demande est lue, par son identifiant.
    expect(recherches.filter((r) => (r as { take?: number }).take === 300)).toEqual([]);
  });

  it("une demande inconnue : rien, sans erreur", async () => {
    const db = { teamMemberDemande: { findUnique: async () => null } };
    expect(await lireDemande("absente", new Date(), db as never)).toBeNull();
  });
});

describe("fiche d'une demande : offre de priorité", () => {
  const creeAt = new Date("2026-12-16T10:00:00Z");
  const base = {
    id: "d9",
    submissionId: "s9",
    memberId: "m1",
    apporteurId: "a1",
    rappelSouhaite: true,
    informe: "avec_coordonnees",
    transmiseAt: creeAt,
    rappelAxionAt: null,
    rappelAxionPar: null,
    rappelAxionIssue: null,
    calendlyEventId: null,
    presentationId: null,
    declareeAt: null,
    issue: "en_cours",
    creeAt,
    siren: null,
    siret: null,
    relance1At: null,
    relance2At: null,
    relancesArreteesAt: null,
    relancesMotif: null,
    fenetreFinAt: null,
    fenetreRetireeAt: null,
    issueAt: null,
    regime: "garde_v3" as string | null,
    gardeJusquAt: new Date("2026-12-16T17:00:00Z"),
    promesseClientAt: new Date("2026-12-16T17:00:00Z"),
    rappelPersonneAt: null as Date | null,
    rappelPersonneIssue: null as string | null,
    repriseAt: null as Date | null,
    repriseMotif: null as string | null,
  };
  const dbDe = (demande: typeof base, evenements: unknown[] = []) =>
    ({
      teamMemberDemande: { findUnique: async () => demande, findMany: async () => [demande] },
      submission: {
        findUnique: async () => ({ details: {}, contactEmailHash: null }),
        findMany: async () => [{ id: "s9", companyName: "Atelier", submittedAt: creeAt }],
      },
      teamMember: {
        findMany: async () => [
          { id: "m1", slug: "m", firstName: "Marie", locationLabel: null, status: "publie" },
        ],
      },
      emailLog: { findMany: async () => [] },
      calendlyEvent: { findMany: async () => [] },
      apporteurReseau: { findUnique: async () => ({ prenom: "Dominique" }) },
      teamMemberEvent: { findMany: async () => evenements },
    }) as never;
  const textes = (f: Awaited<ReturnType<typeof lireDemande>>) =>
    f?.journal.map((j) => j.texte) ?? [];
  const maintenant = new Date("2026-12-16T11:00:00Z");

  it("offre en cours : heure limite, et rappel noté exactement (envoyé / non envoyé)", async () => {
    const f = await lireDemande(
      "d9",
      maintenant,
      dbDe(base, [
        {
          createdAt: new Date("2026-12-16T16:00:00Z"),
          details: { demandeId: "d9", statut: "envoye" },
        },
      ]),
    );
    expect(textes(f)).toContain("Offre de priorité en cours, heure limite : 18 h 00");
    expect(textes(f)).toContain("Rappel d'une heure avant l'échéance : e-mail envoyé");
    const g = await lireDemande(
      "d9",
      maintenant,
      dbDe(base, [
        { createdAt: new Date("2026-12-16T16:00:00Z"), details: { statut: "non_envoye_retenu" } },
      ]),
    );
    expect(textes(g).join("|")).toContain("NON envoyé (adresse retenue)");
    expect(textes(g).join("|")).not.toContain("e-mail envoyé");
    const h = await lireDemande(
      "d9",
      maintenant,
      dbDe(base, [
        {
          createdAt: new Date("2026-12-16T16:00:00Z"),
          details: { statut: "non_envoye_sans_adresse" },
        },
      ]),
    );
    expect(textes(h).join("|")).toContain("NON envoyé (aucune adresse)");
    expect(textes(h).join("|")).not.toContain("e-mail envoyé");
  });

  it("offre acceptée : dit qui l'a prise (prénom seulement)", async () => {
    const f = await lireDemande(
      "d9",
      maintenant,
      dbDe({
        ...base,
        rappelPersonneAt: new Date("2026-12-16T12:00:00Z"),
        rappelPersonneIssue: "acceptee",
      }),
    );
    expect(textes(f)).toContain("Offre acceptée par Dominique");
  });

  it("offre caduque / doublon fermé / hors régime", async () => {
    const caduque = await lireDemande(
      "d9",
      maintenant,
      dbDe({ ...base, repriseAt: base.gardeJusquAt, repriseMotif: "garde_echue" }),
    );
    expect(textes(caduque)).toContain("Offre caduque : demande prise en charge par la Société");
    const doublon = await lireDemande(
      "d9",
      maintenant,
      dbDe({ ...base, repriseAt: base.gardeJusquAt, repriseMotif: "garde_doublon_clos" }),
    );
    expect(textes(doublon)).toContain("Doublon : offre fermée sans prise en charge");
    const hors = await lireDemande("d9", maintenant, dbDe({ ...base, regime: null }));
    expect(textes(hors).join("|")).not.toContain("Offre");
  });

  it("lecture de l'offre en erreur : la fiche reste affichée", async () => {
    const db = dbDe(base) as unknown as { teamMemberEvent: { findMany: () => Promise<never> } };
    db.teamMemberEvent.findMany = async () => {
      throw new Error("base");
    };
    const f = await lireDemande("d9", maintenant, db as never);
    expect(f).not.toBeNull();
  });
});

describe("fiche d'une demande : offre de priorité", () => {
  const creeAt = new Date("2026-12-16T10:00:00Z");
  const base = {
    id: "d9",
    submissionId: "s9",
    memberId: "m1",
    apporteurId: "a1",
    rappelSouhaite: true,
    informe: "avec_coordonnees",
    transmiseAt: creeAt,
    rappelAxionAt: null,
    rappelAxionPar: null,
    rappelAxionIssue: null,
    calendlyEventId: null,
    presentationId: null,
    declareeAt: null,
    issue: "en_cours",
    creeAt,
    siren: null,
    siret: null,
    relance1At: null,
    relance2At: null,
    relancesArreteesAt: null,
    relancesMotif: null,
    fenetreFinAt: null,
    fenetreRetireeAt: null,
    issueAt: null,
    regime: "garde_v3" as string | null,
    gardeJusquAt: new Date("2026-12-16T17:00:00Z") as Date | null,
    promesseClientAt: new Date("2026-12-16T17:00:00Z") as Date | null,
    rappelPersonneAt: null as Date | null,
    rappelPersonneIssue: null as string | null,
    repriseAt: null as Date | null,
    repriseMotif: null as string | null,
  };
  const dbDe = (demande: typeof base, evenements: unknown[] = []) =>
    ({
      teamMemberDemande: { findUnique: async () => demande, findMany: async () => [demande] },
      submission: {
        findUnique: async () => ({ details: {}, contactEmailHash: null }),
        findMany: async () => [{ id: "s9", companyName: "Atelier", submittedAt: creeAt }],
      },
      teamMember: {
        findMany: async () => [
          { id: "m1", slug: "m", firstName: "Marie", locationLabel: null, status: "publie" },
        ],
      },
      emailLog: { findMany: async () => [] },
      calendlyEvent: { findMany: async () => [] },
      apporteurReseau: { findUnique: async () => ({ prenom: "Dominique" }) },
      teamMemberEvent: { findMany: async () => evenements },
    }) as never;
  const textes = (f: Awaited<ReturnType<typeof lireDemande>>) =>
    f?.journal.map((j) => j.texte) ?? [];
  const maintenant = new Date("2026-12-16T11:00:00Z");

  it("offre en cours : heure limite, et rappel noté exactement (envoyé / non envoyé)", async () => {
    const f = await lireDemande(
      "d9",
      maintenant,
      dbDe(base, [
        {
          createdAt: new Date("2026-12-16T16:00:00Z"),
          details: { demandeId: "d9", statut: "envoye" },
        },
      ]),
    );
    expect(textes(f)).toContain("Offre de priorité en cours, heure limite : 18 h 00");
    expect(textes(f)).toContain("Rappel d'une heure avant l'échéance : e-mail envoyé");
    const g = await lireDemande(
      "d9",
      maintenant,
      dbDe(base, [
        { createdAt: new Date("2026-12-16T16:00:00Z"), details: { statut: "non_envoye_retenu" } },
      ]),
    );
    expect(textes(g).join("|")).toContain("NON envoyé (adresse retenue)");
    expect(textes(g).join("|")).not.toContain("e-mail envoyé");
    const h = await lireDemande(
      "d9",
      maintenant,
      dbDe(base, [
        {
          createdAt: new Date("2026-12-16T16:00:00Z"),
          details: { statut: "non_envoye_sans_adresse" },
        },
      ]),
    );
    expect(textes(h).join("|")).toContain("NON envoyé (aucune adresse)");
    expect(textes(h).join("|")).not.toContain("e-mail envoyé");
  });

  it("ligne appel_v4 : dit l'offre d'appel et le rendu à l'équipe, jamais « offre de priorité »", async () => {
    const f = await lireDemande("d9", maintenant, dbDe({ ...base, regime: "appel_v4" }));
    expect(textes(f)).toContain("Offre d'appel posée, heure limite : 18 h 00");
    expect(textes(f).join("|")).not.toContain("priorité");
    const g = await lireDemande(
      "d9",
      maintenant,
      dbDe({ ...base, regime: "appel_v4", repriseAt: new Date("2026-12-16T17:00:00Z") }),
    );
    expect(textes(g)).toContain("Offre d'appel non prise : demande rendue à l'équipe");
    const h = await lireDemande(
      "d9",
      maintenant,
      dbDe({
        ...base,
        regime: "appel_v4",
        gardeJusquAt: null,
        promesseClientAt: null,
        repriseAt: new Date("2026-12-16T11:00:00Z"),
        repriseMotif: "occupee_a_reception",
      }),
    );
    expect(textes(h)).toContain("Entreprise déjà suivie : demande rendue à l'équipe");
    const i = await lireDemande(
      "d9",
      maintenant,
      dbDe({ ...base, regime: "appel_v4", promesseClientAt: null }),
    );
    expect(textes(i).join("|")).toContain("Doublon rattaché à une offre d'appel en cours");
  });

  it("offre acceptée : dit qui l'a prise (prénom seulement)", async () => {
    const f = await lireDemande(
      "d9",
      maintenant,
      dbDe({
        ...base,
        rappelPersonneAt: new Date("2026-12-16T12:00:00Z"),
        rappelPersonneIssue: "acceptee",
      }),
    );
    expect(textes(f)).toContain("Offre acceptée par Dominique");
  });

  it("offre caduque / doublon fermé / hors régime", async () => {
    const caduque = await lireDemande(
      "d9",
      maintenant,
      dbDe({ ...base, repriseAt: base.gardeJusquAt, repriseMotif: "garde_echue" }),
    );
    expect(textes(caduque)).toContain("Offre caduque : demande prise en charge par la Société");
    const doublon = await lireDemande(
      "d9",
      maintenant,
      dbDe({ ...base, repriseAt: base.gardeJusquAt, repriseMotif: "garde_doublon_clos" }),
    );
    expect(textes(doublon)).toContain("Doublon : offre fermée sans prise en charge");
    const hors = await lireDemande("d9", maintenant, dbDe({ ...base, regime: null }));
    expect(textes(hors).join("|")).not.toContain("Offre");
  });

  it("lecture de l'offre en erreur : la fiche reste affichée", async () => {
    const db = dbDe(base) as unknown as { teamMemberEvent: { findMany: () => Promise<never> } };
    db.teamMemberEvent.findMany = async () => {
      throw new Error("base");
    };
    const f = await lireDemande("d9", maintenant, db as never);
    expect(f).not.toBeNull();
  });
});
