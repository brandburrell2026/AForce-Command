#!/usr/bin/env python3
"""AFORCE OS package audit. Run from the package root: python3 tools/package_audit.py
Works in the ZIP layout or the installed repo. Writes CONSISTENCY_REPORT.md next to QUALITY_GATES.md.
Verifies the prototype against the FROZEN PROTOTYPE_BASELINE.sha256 (never rewrites it).
PROTOTYPE_MANIFEST.csv is regenerated only with --regenerate-manifest.
Checks: references, retired wording (semantic contradictions), duplicate authority, test coverage, release eligibility.
LIMITS: this is a pattern and identifier check, not a full semantic review and not a release gate.
Codex verifies broader contradictions and actual release eligibility during implementation (M59, M64).
Counts in the report are computed, never typed by hand."""
import re, os, glob, csv, hashlib, sys
# Works from the package root (ZIP layout) or the repository root (installed layout, REPO_STRUCTURE).
SKIP=('node_modules','.git','sources/','governance/sources/','ios/','android/')
def find(name):
    hits=[f for f in glob.glob('**/'+name,recursive=True) if not any(k in f for k in SKIP)]
    if not hits: sys.exit(f'ERROR: {name} not found from {os.getcwd()}')
    return sorted(hits,key=len)[0]
REGEN='--regenerate-manifest' in sys.argv
proto_dir=os.path.dirname(find('HOW_TO_RUN.md'))
base_file=next((f for f in [os.path.join(os.path.dirname(proto_dir),'PROTOTYPE_BASELINE.sha256')] if os.path.exists(f)),None) or find('PROTOTYPE_BASELINE.sha256')
names=['MASTER_DIRECTIVE.md','FOUNDER_DECISIONS.md','REGRESSION_STRATEGY.md','QUALITY_GATES.md','SOURCE_INVENTORY.md','CALCULATION_REGISTER.csv','TRACEABILITY_MATRIX.csv','ROADMAP.md','CLAUDE_CODE_STARTUP.md','SIGNATURE_EXPERIENCES.md','AI_STACK.md','HANDOFF_CHECKLIST.md']
P={n:find(n) for n in names}
docs=list(P.values())+[f for f in glob.glob('**/*.md',recursive=True) if not any(k in f for k in SKIP) and not f.startswith(proto_dir) and 'CONSISTENCY_REPORT' not in f and f not in P.values()]
T={f:open(f,encoding='utf-8').read() for f in docs}; ALL='\n'.join(T.values())
md=T[P['MASTER_DIRECTIVE.md']]; fd=T[P['FOUNDER_DECISIONS.md']]; rs=T[P['REGRESSION_STRATEGY.md']]
ver=re.search(r'v(\d+\.\d+\.\d+)',md.splitlines()[1]).group(1)
U=sorted(set(re.findall(r'^\| (U\d+) \|',fd,re.M)),key=lambda x:int(x[1:]))
Uref={u for u in re.findall(r'\b(U\d+)\b',ALL)}
CB=set(re.findall(r'^\| (CB\d+) \|',rs,re.M)); CBref=set(re.findall(r'\b(CB\d+)\b',ALL))
L=set(re.findall(r'^\| (L\d+) \|',rs,re.M)); D=set(re.findall(r'^\| (D\d+) \|',rs,re.M)); S=set(re.findall(r'^\| (S\d+) \|',rs,re.M))
M=set(re.findall(r'^### (M\d+[A-Z]?(?:\.\d+)?)',md,re.M))
Mref=set(re.findall(r'\bM(\d+[AB]?)\b',ALL))
badM=sorted(m for m in Mref if not any(x=='M'+m or x.startswith('M'+m+'.') for x in M))
trace=sum(1 for _ in csv.reader(open(P['TRACEABILITY_MATRIX.csv'],encoding='utf-8')))-1
qg=len(re.findall(r'^\| (?!Category|---)[^|]+\|',T[P['QUALITY_GATES.md']],re.M))
calc=list(csv.DictReader(open(P['CALCULATION_REGISTER.csv'],encoding='utf-8')))
cs={}; [cs.__setitem__(r['status'],cs.get(r['status'],0)+1) for r in calc]
# file refs inside the package (repo files and Phase 0 outputs are listed separately)
pkgdirs=('design/','verification/','roadmap/','templates/')
broken=sorted({m for t in T.values() for m in re.findall(r'`((?:design|verification|roadmap|templates)/[\w.\-/]+\.(?:md|csv|yaml))`',t) if not glob.glob('**/'+os.path.basename(m),recursive=True) and 'CONSISTENCY_REPORT' not in m})
# open U decisions = rows without 'Superseded'
openU=[u for u in U if 'Superseded' not in fd.split('| '+u+' |')[1].split('\n')[0]]
# prototype integrity: verify against the FROZEN baseline (never rewritten here)
base={}
for line in open(base_file,encoding='utf-8'):
    if line.strip() and not line.startswith('#'):
        h,rel=line.rstrip('\n').split('  ',1); base[rel]=h
cur={}
for f in sorted(glob.glob(os.path.join(proto_dir,'**','*'),recursive=True)):
    if os.path.isfile(f): cur[os.path.relpath(f,proto_dir)]=hashlib.sha256(open(f,'rb').read()).hexdigest()
changed=sorted(r for r in base if r in cur and cur[r]!=base[r]); gone=sorted(r for r in base if r not in cur); added=sorted(r for r in cur if r not in base)
rows=[[r,os.path.getsize(os.path.join(proto_dir,r)),h] for r,h in cur.items()]
if REGEN:
    with open(os.path.join(os.path.dirname(proto_dir),'PROTOTYPE_MANIFEST.csv'),'w',newline='',encoding='utf-8') as o:
        w=csv.writer(o); w.writerow(['path','bytes','sha256','production_eligible'])
        for r,b,h in rows: w.writerow([r,b,h,'VERIFY LICENCE' if r.startswith('w/') else 'NO (reference only)'])
shots=len([f for f in glob.glob('**/screenshots/*',recursive=True) if not any(k in f for k in SKIP)])
missing_src=[l.split('|')[2].strip() for l in T[P['SOURCE_INVENTORY.md']].splitlines() if 'MISSING' in l or 'Not attached' in l or 'Verbatim original missing' in l]
problems=[]
if changed or gone: problems.append(f'Prototype differs from the frozen baseline: changed {changed[:5]} missing {gone[:5]} (fix, or record a DECISION_LOG entry and update the baseline deliberately)')
if added: problems.append(f'New prototype files not in the frozen baseline: {added[:5]}')
# semantic contradictions: retired wording that must not reappear in active instructions
RETIRED={r"This is Phase 0: read-only":"Phase 0 is split into 0A/0B",
 r"only the orb emits light\b(?! red)":"orb is the only RED light; HydroScan bone light is the exception",
 r"Motion: 60 FPS on supported devices":"adaptive 120/60 FPS (M54)",
 r"U10 paid-services approvals":"U31 replaced U10",
 r"Not included: the `vo/` voice clips":"vo/ clips are included",
 r"is activated in Track C after approval":"Tier 1 starts in Phase 0B",
 r"Map CB1–CB14, L1–L2":"startup maps the whole catalog",
 r"LISTENING \(blinking red dot\)":"listening dot is bone"}
for f,t in T.items():
    if 'CHANGELOG' in f: continue
    for pat,why in RETIRED.items():
        if re.search(pat,t): problems.append(f'Retired wording in {f}: "{pat}" ({why})')
# duplicate authority: each U-decision defined once; each calculation id once
import collections
dupU=[u for u,c in collections.Counter(re.findall(r'^\| (U\d+) \|',fd,re.M)).items() if c>1]
if dupU: problems.append(f'Decisions defined twice: {dupU}')
dupC=[c for c,n in collections.Counter(r['calc_id'] for r in calc).items() if n>1]
if dupC: problems.append(f'Calculations defined twice: {dupC}')
# test coverage: every CB defined is mentioned in the startup mapping range
st=T[P['CLAUDE_CODE_STARTUP.md']]; mx=max(int(c[2:]) for c in CB)
if f'CB1–CB{mx}' not in st: problems.append(f'Startup does not map CB1–CB{mx}')
# release eligibility: a calculation that is not VERIFIED can't be enabled
not_ready=[r['calc_id'] for r in calc if r['status']!='VERIFIED' and r['status']!='DEFERRED']
if broken: problems.append(f'Broken package file references: {broken}')
if badM: problems.append(f'Undefined directive sections referenced: {badM}')
if CBref-CB: problems.append(f'Undefined CB tests referenced: {sorted(CBref-CB)}')
if Uref-set(U): problems.append(f'Undefined decisions referenced: {sorted(Uref-set(U))}')
rep=f"""# Package Consistency Report (generated)
Package v{ver} · generated by `tools/package_audit.py` · counts below are computed, not typed.

| Item | Count |
|---|---|
| Master Directive sections (incl. sub-sections) | {len(M)} |
| Traceability matrix rows | {trace} |
| Quality-gate categories | {qg} |
| Acceptance tests | CB {len(CB)} · L {len(L)} · D {len(D)} · S {len(S)} |
| Founder decisions (open / total) | {len(openU)} / {len(U)} |
| Registered calculations | {len(calc)} ({', '.join(f'{k} {v}' for k,v in sorted(cs.items()))}) |
| Prototype files (verified against frozen baseline) | {len(cur)} (voice clips {sum(1 for r in cur if r.startswith('vo/'))}) |\n| Calculations not release-eligible yet | {len(not_ready)} |
| Reference screenshots | {shots} |

## Reference integrity
{'**No problems found.**' if not problems else chr(10).join('- '+p for p in problems)}

## Missing or blocking sources (from SOURCE_INVENTORY)
{chr(10).join('- '+m for m in missing_src) or '- none'}

## Calculations not yet VERIFIED
{chr(10).join(f"- {r['calc_id']} {r['calculation']}: {r['status']}" for r in calc if r['status']!='VERIFIED')}

**Limits of this report:** it checks references, retired wording, identifiers and prototype fingerprints. It is not a full semantic review and does not decide release eligibility; Codex verifies those (M59, M64).

Paths that are not in the package but are referenced are Brandon's repository files or files Phase 0 creates; they are checked in Phase 0A, not here.
"""
open(os.path.join(os.path.dirname(P['QUALITY_GATES.md']),'CONSISTENCY_REPORT.md'),'w',encoding='utf-8').write(rep)
print(rep[:900]); sys.exit(1 if problems else 0)
