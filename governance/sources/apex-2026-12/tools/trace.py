import re,csv,collections
U='/home/claude/pkg/aforce-engineering-package/sources/'
rows=[]
def add(doc,sec,title,disp,ms,note=''):rows.append([doc,sec,title.strip(),disp,ms,note])
R,C,SU,D,RJ,F='Retained','Combined','Superseded','Deferred','Rejected','Requires founder resolution'
# ---- S01 Apex 101
s=open(U+'S01_Project_Apex_101_Sections.txt',encoding='utf-8').read()
titles={int(m.group(1)):m.group(2).title() for m in re.finditer(r'^SECTION (\d+) — (.*)$',s,re.M)}
A={1:(C,'M1; M11'),2:(R,'M66; M58','Prototype built (Claude artifact). Its journeys are now acceptance-test sources.'),3:(C,'M1'),4:(C,'M44; M4'),5:(C,'M1'),6:(R,'M1'),7:(C,'M10; M8'),8:(C,'M11'),
9:(C,'M13','Inventory kept as candidates, not mandates.'),10:(C,'M13'),11:(C,'M13'),12:(C,'M11'),13:(C,'M11'),14:(C,'M13','GBrain: install from GitHub, not npm (licence/identity to verify).'),15:(C,'M19'),16:(C,'M18'),17:(R,'M17'),18:(C,'M17; M44'),
19:(C,'M21','One Breath Final Build Spec governs where it differs.'),20:(C,'M21; M58'),21:(C,'M22'),22:(C,'M22'),23:(C,'M24'),24:(C,'M24'),25:(C,'M24'),26:(C,'M23'),27:(C,'M25'),28:(C,'M25'),29:(C,'M25'),30:(C,'M26'),31:(R,'M26'),
32:(C,'M27'),33:(C,'M28'),34:(C,'M29'),35:(C,'M29'),36:(C,'M30'),37:(C,'M30'),38:(C,'M31'),39:(C,'M32'),40:(C,'M33'),41:(C,'M37'),42:(R,'M39'),43:(C,'M41','Cruise architecture post-beta.'),44:(C,'M34'),45:(C,'M35'),46:(C,'M34'),47:(C,'M43'),48:(C,'M17'),
49:(C,'M44'),50:(C,'M44'),51:(C,'M44'),52:(C,'M46'),53:(C,'M21; M44'),54:(C,'M27; M44'),55:(C,'M29; M44'),56:(C,'M44'),57:(C,'M44'),58:(C,'M44'),59:(C,'M44'),60:(C,'M44'),61:(C,'M44'),62:(C,'M47'),63:(C,'M47'),64:(C,'M48'),65:(C,'M45'),66:(C,'M50'),
67:(SU,'M42; M4','"OS Command" tier superseded by OS Core / OS Performance (founder resolution 9 Dec). Feature differentiation deferred to post-build packaging.'),68:(C,'M51'),69:(R,'M52'),70:(R,'M52'),71:(C,'M57'),72:(C,'M56'),73:(C,'M59'),74:(R,'M34'),75:(C,'M54'),76:(C,'M44; M61'),77:(C,'M58'),
**{k:(C,'M58','Demonstrated in prototype JOUR registry; convert to production acceptance test.') for k in range(78,90)},90:(C,'M58; M60'),91:(C,'M60'),92:(C,'M61'),93:(R,'M18'),94:(C,'M14'),95:(C,'M65'),96:(C,'M12'),97:(C,'M67; M10'),98:(C,'M59; M15'),99:(C,'M61','Weights kept as internal aspiration only; no fabricated scores.'),100:(C,'M68'),101:(C,'M66')}
for k in range(1,102):
    d=A[k];add('S01 Project Apex (101)',f'§{k}',titles[k],d[0],d[1],d[2] if len(d)>2 else '')
# ---- S02 Section 0
s=open(U+'S02_Section_0_Supreme_Governance.txt',encoding='utf-8').read()
t0={m.group(1):m.group(2).title() for m in re.finditer(r'^(0\.\d+) — (.*)$',s,re.M)}
B={'0.1':(R,'M2'),'0.2':(R,'M3','Titles locked 9 Dec.'),'0.3':(R,'M5'),'0.4':(R,'M4; FOUNDER_DECISIONS'),'0.5':(R,'M40'),'0.6':(C,'M13'),'0.7':(R,'M11'),'0.8':(R,'M6'),'0.9':(C,'M20'),'0.10':(R,'M50'),'0.11':(R,'M26','Restored in full (S09 had dropped the specifics).'),
'0.12':(R,'M52','Jurisdiction list restored.'),'0.13':(R,'M29'),'0.14':(R,'M51'),'0.15':(R,'M53'),'0.16':(R,'M54','Full target list restored.'),'0.17':(F,'M55','Cost ceilings are proposals; see U7.'),'0.18':(R,'M47'),'0.19':(R,'M46'),'0.20':(D,'M49','Post-beta; Parking Lot.'),'0.21':(F,'M43','2/day budget proposed; see U6.'),
'0.22':(R,'M48'),'0.23':(F,'M62','North star proposed; see U8.'),'0.24':(C,'M63'),'0.25':(R,'M64','Two-investor-call test definition needed (U9).'),'0.26':(C,'M7; M57'),'0.27':(C,'M15'),'0.28':(C,'M66; STARTUP; CODEX_PROTOCOL'),'0.29':(C,'M68')}
for k in sorted(B,key=lambda x:int(x.split('.')[1])):
    d=B[k];add('S02 Section 0',k,t0[k],d[0],d[1],d[2] if len(d)>2 else '')
# ---- S03 commentary
for sec,title,d,ms,n in [('1','Where I agree with Claude',C,'M2; M63',''),('2A','Founder authority must become programmable',C,'M3; M57','Enforced via CI gates, protected branches.'),('2B','Do not restrict the prototype to the beta',R,'M5; M66',''),
('2C','Legal and emergency handling need precision',R,'M26; M52',''),('2D','GBrain and AI tools as an engineering operating system',C,'M13','"GrokBot" identity unverified (U14).'),('2E','Permanent definition of done',C,'M63',''),('3','Section 0 draft',SU,'S02','Superseded by the final Section 0 (S02).')]:
    add('S03 Multi-AI commentary',sec,title,d,ms,n)
# ---- S04 commentary
for sec,title,d,ms,n in [('1','How much human involvement can we eliminate?',C,'M12',''),('2','Additional technologies to connect',C,'M13','Candidates only.'),('3','How the autonomous engineering machine should operate',C,'M11',''),('4','Three levels of autonomous authority',C,'M12',''),('5','Embedded Final Consolidation directive',SU,'S05','Duplicate of S05.'),('6','What this could mean for AForce as a company',RJ,'—','Commentary, not a requirement.')]:
    add('S04 Autonomous engineering commentary',sec,title,d,ms,n)
# ---- S05 Final Consolidation
E={1:('Produce one definitive canonical document',C,'M7'),2:('Resolve the outstanding founder decisions',C,'M4; FOUNDER_DECISIONS Part 2'),3:('Canonical governance repository',C,'M14'),4:('AForce Autonomous Engineering System',C,'M11'),5:('Specialized AI and engineering ecosystem',C,'M13'),6:('Automatic integration and installation',C,'M13','Install only after verification; never claim connection without evidence.'),
7:('Three autonomous authority levels',R,'M12'),8:('Automated technical research and evidence verification',C,'M13'),9:('Independent scientific evidence engine',C,'M52; M36','Kept as a review process, not a new engine (name collision with Evidence Engine™).'),10:('Automated security and compliance verification',C,'M51; M52'),11:('Automated design intelligence',C,'M44'),12:('Machine-like interaction engineering',C,'M45'),
13:('Complete Phantom Band prototype',R,'M40','Built in prototype (simulated, labelled).'),14:('Automated AI economics',C,'M55'),15:('Bounded autonomous correction',R,'M11'),16:('Evidence-based automated approval',C,'M12; M63'),17:('Developer-facing command center',C,'M15'),18:('Preserve the complete member intelligence vision',C,'M1; M16'),19:('Prototype vs production distinction',C,'M60'),20:('Execute in the correct sequence',C,'M65')}
for k,v in E.items():add('S05 Final Consolidation',f'§{k}',v[0],v[1],v[2],v[3] if len(v)>3 else '')
# ---- S06 Circle 20
G={1:('Preserve all existing authority',C,'M2; M37'),2:('Establish Human Connection Intelligence',C,'M37'),3:('Circle Presence',R,'M37'),4:('Circle Time Capsule',R,'M37'),5:('Circle Twin and Shared Ambition',C,'M37','"Twin" naming → Shared Ambition; supports different goals/activities.'),6:('Circle Pulse',R,'M37'),7:('Circle Rituals',R,'M37'),8:('Circle Cinematic',R,'M37'),9:('Circle Huddle',R,'M37'),10:('Circle Memory',C,'M37; M35'),
11:('Complete sports and lifestyle coverage',C,'M24'),12:('Circle Permission Engine',R,'M38; M20'),13:('Reliable event execution',C,'M50'),14:('Circle Experience Engine',C,'M44'),15:('Effortless natural-language operation',C,'M21; M37'),16:('Specialized engineering intelligence',C,'M13'),17:('Meaningful retention intelligence',C,'M62'),18:('Automated engineering verification',C,'M57; M59'),19:('Build the complete interactive prototype',R,'M58','Built; 16 Circle journeys are acceptance-test sources.'),20:('Production execution sequence',R,'M65 (Phase 7)')}
for k,v in G.items():add('S06 Circle Infinity (20)',f'§{k}',v[0],v[1],v[2],(v[3] if len(v)>3 else '')+(' Reconcile against the 54-section directive when supplied (U1).' if True else ''))
# ---- S07, S08
for sec,title,d,ms in [('1','Make Circle feel like a living machine',C,'M37; M44'),('2','Engine on engine — one unified intelligence',C,'M17; M37'),('3','Genuinely useful every day (six experiences)',R,'M37'),('4','Visual details',C,'M44'),('5','Technologies to elevate it',C,'M13'),('6–9','World-class experience & unified engine refinement directive',C,'M37; M44; M45'),('Test','Effortless intelligence test (one sentence → multiple engines)',R,'M58; M21')]:
    add('S07 Circle refinement (ChatGPT)',sec,title,d,ms)
for sec,title,d,ms in [('1','Intelligence',C,'M21; M19'),('2','Unified Circle intelligence',C,'M37; M17'),('3','Circle Breath',R,'M37'),('4','Correct verified engineering weaknesses',R,'M37; M50'),('5','Specialized engineering intelligence',C,'M13; M59'),('6','Magnificent experience',C,'M44'),('7','Final verification',C,'M63; M60')]:
    add('S08 Circle final review',sec,title,d,ms,'Implemented and tested in prototype 9 Dec (5 suites pass); production must preserve.')
# ---- S09 Master 62
s=open(U+'S09_Final_Master_Engineering_Authority_62_Sections.txt',encoding='utf-8').read()
t9={}
for m in re.finditer(r'^(\d+)\. ([A-Z][^\n]+)$',s,re.M):
    k=int(m.group(1))
    if k<=62 and k not in t9 and not m.group(2).endswith('.'): t9[k]=m.group(2)
H={1:'M1',2:'M7',3:'M2; M3',4:'M14',5:'M8',6:'M9',7:'M10',8:'M11',9:'M13',10:'M13',11:'M12',12:'M16',13:'M16',14:'M17',15:'M18',16:'M19',17:'M21',18:'M22',19:'M23',20:'M24',21:'M25',22:'M26',23:'M27',24:'M28',25:'M29',26:'M30',27:'M31',28:'M32',29:'M33',30:'M34',31:'M35',32:'M36',33:'M37',34:'M38',35:'M40',36:'M41',37:'M42',38:'M44',39:'M45',40:'M46',41:'M47',42:'M48',43:'M43',44:'M20',45:'M50',46:'M51',47:'M52',48:'M53',49:'M54',50:'M55',51:'M56',52:'M57',53:'M59',54:'M58',55:'M61',56:'M62',57:'M5',58:'M65',59:'M15',60:'M63',61:'M67',62:'M68'}
note9={3:'Titles locked 9 Dec.',33:'54-section Circle directive missing (U1).',37:'Pricing to confirm (C2).',57:'Social beta question → U4.'}
for k in range(1,63):add('S09 Master Authority (62)',f'§{k}',t9.get(k,''),R if k in (15,45,46,60) else C,H[k],note9.get(k,''))
# ---- S10 Addendum
I={1:('Preserve the existing product','M8'),2:('Establish the baseline','M8'),3:('Preserve existing design rules','M44; M4'),4:('Convert demonstrations into acceptance tests','M58'),5:('Engine dependency protection','M57'),6:('Resolve specifications through evidence','M9'),7:('Automated engineering gates','M57'),8:('Truthful implementation status','M60'),9:('Protect the approved launch','M5'),10:('Final execution','M68')}
for k,v in I.items():add('S10 Addendum',f'§{k}',v[0],R,v[1],'Red rule amended per S11 §5.' if k==3 else '')
# ---- S11 resolutions
for k,(t,ms,d) in {1:('Founder titles','M3; F1',R),2:('Circle Infinity primary spec','M37; CI1',F),3:('January beta & feature flags','M5; R2',R),4:('Pricing','M4; M42; C2',R),5:('Visual correction (red rule)','M4; M44; V3',R),6:('Acceptance test source','M58',R),7:('Complete source package','SOURCE_INVENTORY',R),8:('Most important engineering instruction','M9',R),9:('Autonomous engineering','M12',R),10:('Final deliverables A–J','README',R)}.items():
    add('S11 Founder resolutions',f'§{k}',t,d,ms,'54-section directive not supplied (U1).' if k==2 else '')

N={1:('Preserve the complete Project Apex vision','M1; vision index',R),2:('Two independent intelligence systems','M1',R),3:("Preserve Brandon's existing work",'M8; M9',C),4:('Claude Code as principal orchestrator','M11; M13',C),5:('Codex as independent engineering intelligence','M59; CODEX_PROTOCOL',C),6:('Permanent engineering knowledge','M14',R),7:('Continuous technical research','M13',C),8:('Specialized member intelligence','M13; M17',C),9:('Preserve deterministic authority','M18',C),10:('Perfect engine-on-engine intelligence','M16; M17',C),
11:('Intelligent capability routing','M17',C),12:('NEXUS Impact Engine','M57; REGRESSION_STRATEGY §2',C),13:('NEXUS Regression Shield','M57; REGRESSION_STRATEGY §3',C),14:('World-class experience engineering','M44; M45',C),15:('Intelligence evaluation','M56',C),16:('Controlled engineering autonomy','M11; M12',C),17:('Protect the January beta and February launch','M5; ROADMAP',R),18:('One permanent engineering execution loop','M11',C),19:('Required initial deliverables','M67',C),20:('Final execution authority','M68',C)}
nn={12:'Name "Impact Engine" not adopted (no competing terminology); process = impact note.',13:'Name "Regression Shield" not adopted; process = CI gates.',17:'February 2027 commercial launch added to milestones.',1:'Still references the missing Architecture Reconciliation Protocol (U2).'}
for k,v in N.items():add('S12 NEXUS directive',f'§{k}',v[0],v[2],v[1],nn.get(k,''))
for k,(t,ms) in {1:('NEXUS = Machine One; independent product','M1'),2:('Runtime independence','M1'),3:('Permanent engineering intelligence','M14'),4:('Launch milestones (Jan beta, Feb 2027 commercial)','M5; ROADMAP'),5:('Preserve complete intelligence vision; tool empowerment','Vision index; M13'),6:('Final consolidation; specs closed','MASTER v1.1')}.items():
    add('S13 Founder resolutions v1.1',f'§{k}',t,R,ms)

P14=[('1','Complete App Spec v1.8.2','M21; M27; M44; M47'),('2','Proof Tracker','M58; REGRESSION_STRATEGY'),('3','AForce OS Constitution v1.0 (15 principles)','M2'),('4','Claude Code Build Rules','M11; M14'),('5','Architecture Appendix','M16; M18'),('6','Phase Roadmap','M65; ROADMAP'),('7','Stop-Ship Register §5 re-audit','M64'),('8','Beta Release Checklist §10','M64'),('9','Account deletion plan SS-04','M52; M64'),
('10','Spec v1.8.3 Amendment (PROPOSED)','M27; M28'),('11','Build Rules 15–32 (PROPOSED)','M11'),('12','Build sequence v1.8.3 (PROPOSED)','M65'),('13','Hydration in the Loop and Calendar Connections (PROPOSED)','M28; M33'),('14','Spec Review and Recommendations','M61'),('15','One Breath Loop Addendum review','M21'),('16','One Breath specification','M21'),('17','Founder decision register 18 Nov','M4; FOUNDER_DECISIONS'),('18','Beta direction approved by Brandon 21 Nov','M5; M27'),('19','Decisions for Julius and Brandon 21 Nov','FOUNDER_DECISIONS U18'),('20','One Breath decisions 6 Dec','M21; U15'),('21','Stop-Ship Register (current)','M64; ROADMAP A0')]
for sec,t,ms in P14: add('S14 Repo specs (main@85e8fcd5)',f'Part {sec}',t,'Retained (KEEP — repository authoritative)',ms,'Proposed; not approved for production.' if 'PROPOSED' in t else '')

for sec,t,ms in [('S15','ChatGPT: elite SkinIA refinement','M29'),('S16','ChatGPT: SkinIA lifestyle & environmental context (smoking)','M29'),('S17','ChatGPT: WUT & hydration signal intelligence','M28; BETA_TRACE B-H9, B-H10'),('S18','ChatGPT: autonomous scientific research & verification','M52A; M12; M13'),('S19','ChatGPT: v1.3.1 approval + two safeguards','BETA_TRACE B-H9; ROADMAP A0b'),('S20','ChatGPT: whole-system engineering & experience acceptance','M16; M23; REGRESSION_STRATEGY'),('S21','ChatGPT: long-horizon Moment intelligence','M22; M56'),('S23','ChatGPT: v1.3.4 review and final acceptance','M56; M59; M60; SIGNATURE_EXPERIENCES'),('S24','ChatGPT: global language, Profile, integrations','M31; M47; M48A; U26-U28'),('S25','ChatGPT: sodium and calculation acceptance','M28; CALCULATION_REGISTER'),('S26','ChatGPT: contextual formulation intelligence','M28; FORMULATION_CLAIMS; U29'),('S27','ChatGPT: historical preservation and closure','STOP_SHIP_CARRY_FORWARD; HISTORICAL_CAPABILITIES; U30'),('S28','ChatGPT: v1.3.6 review, recovered titles','SOURCE_INVENTORY; SUPERSESSION_MAP'),('S29','ChatGPT: maximum autonomy and A+ acceptance','M13; M68; CODEX_PROTOCOL; QUALITY_GATES; U31'),('S30','ChatGPT: v1.3.8 review','M68; QUALITY_GATES; CLAUDE_CODE_STARTUP'),('S31','ChatGPT: travel, airplane mode, calendar, Concierge','M32; M33; M50; CB46-CB57'),('S32','ChatGPT: v1.3.9 final review','M32; ROADMAP; U32'),('S33','ChatGPT: v1.3.10 consistency review','tools/package_audit.py; ROADMAP; QUALITY_GATES; M54'),('S34','ChatGPT: v1.4.0 final authorization','EXECUTION_AUTHORIZATION; tools/package_audit.py'),('S22','ChatGPT: One Breath conversational intelligence & experience acceptance','M21; M54; REGRESSION_STRATEGY CB15-CB29; U23; U24')]:
    add(sec,'all',t,'Combined',ms,'Phase-gated; see CHANGELOG v1.3.1')

for t,n in [('Circle Infinity master directive (54 sections)','MISSING — not supplied; not reconstructed (U1).'),('Architecture Reconciliation Protocol (33 sections)','MISSING — not supplied; not reconstructed (U2).')]:
    add('MISSING',"—",t,F,'SOURCE_INVENTORY',n)
P='/home/claude/pkg/aforce-engineering-package/governance/TRACEABILITY_MATRIX.csv'
with open(P,'w',newline='',encoding='utf-8') as f:
    w=csv.writer(f);w.writerow(['source_document','section','title','disposition','master_directive_sections','notes']);w.writerows(rows)
c=collections.Counter(r[3] for r in rows);print(len(rows),dict(c))
# check every M referenced exists
ms=set(re.findall(r'M\d+',' '.join(r[4] for r in rows)));md=open('/home/claude/pkg/aforce-engineering-package/governance/MASTER_DIRECTIVE.md').read()
print('missing M refs',[m for m in sorted(ms,key=lambda x:int(x[1:])) if f'### {m}.' not in md])
allm=set(re.findall(r'### (M\d+)\.',md));print('unreferenced M',sorted(allm-ms,key=lambda x:int(x[1:])))
print('empty titles',[r[:2] for r in rows if not r[2]])
