import sys,subprocess,os
F='src/features/apporteurs-reseau/passage-quotidien.ts'
orig=open(F).read()
M=[
("M1 contrôles jamais armés","          controles = true;","          controles = false;"),
("M2 contrôles même si commission née","if (p.reservation && p.confirmeeAt === null && !dejaUneCommission) {","if (p.reservation && p.confirmeeAt === null) {"),
("M3 relecture de la confirmation ignorée","        if (rel.confirmeeAt) {","        if (false) {"),
("M4 décision console ignorée (présentation unique)","        const d = decisions.get(commande.factureCleId);\n        if (d) {","        const d = decisions.get(commande.factureCleId);\n        if (false && d) {"),
("M5 panne de lecture => on crée quand même","        signalerErreurReseau(\"contrôles de la commission (lecture)\", err);\n        continue;","        signalerErreurReseau(\"contrôles de la commission (lecture)\", err);"),
("M6 Serializable retiré","                return \"cree\" as const;\n              }, OPTIONS_SERIALIZABLE),","                return \"cree\" as const;\n              }),"),
("M7 verrou SIREN retiré","                await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${p.siren}`}))`;\n",""),
("M8 candidat retiré de la ligne à attribuer (motif devis)","      if (motif) {\n        await ouvrirAAttribuer({\n          factureId: commande.factureCleId,\n          siren,\n          siret,\n          candidats: [p.id],","      if (motif) {\n        await ouvrirAAttribuer({\n          factureId: commande.factureCleId,\n          siren,\n          siret,\n          candidats: [],"),
("M9 SIRET du devis non validé","(siretDuDevis && siretValide(siretDuDevis) ?","(siretDuDevis ?"),
("M10 motif absent de l'alerte","alerterAAttribuer(commande.factureCleId, siren, maintenant, motif)","alerterAAttribuer(commande.factureCleId, siren, maintenant)"),
("M11 borne de date des clients sans SIREN retirée","              emiseAt: { gte: plusAncienneRecue },\n",""),
("M12 Société première retirée au paiement","                if (await societePremiere(p, tx)) return \"societe\" as const;\n",""),
]
env=dict(os.environ,DATABASE_URL="postgresql://postgres@127.0.0.1:5433/axion_test",DIRECT_URL="postgresql://postgres@127.0.0.1:5433/axion_test",SKIP_ENV_VALIDATION="true")
def run(args):
    r=subprocess.run(args,capture_output=True,text=True,env=env,timeout=900)
    out=r.stdout+r.stderr
    line=[l for l in out.splitlines() if "Tests " in l]
    return line[-1].strip() if line else "?? "+out[-300:]
try:
  for name,a,b in M:
    if orig.count(a)!=1: print(name,"MOTIF introuvable/ambigu",orig.count(a)); continue
    open(F,'w').write(orig.replace(a,b))
    u=run(["pnpm","exec","vitest","run","src/features/apporteurs-reseau/__tests__/passage-commissions-controles.spec.ts","src/features/apporteurs-reseau/__tests__/passage-rendez-vous.spec.ts","src/components/admin/apporteurs"])
    i=run(["pnpm","exec","vitest","run","--config","vitest.integration.config.ts","tests/integration/verdict-4092/commissions-controles-pg.spec.ts"])
    print(f"{name} | unitaires: {u} | intégration: {i}",flush=True)
finally:
  open(F,'w').write(orig)
