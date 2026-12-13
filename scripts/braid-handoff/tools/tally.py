import re,glob,sys,collections
d=sys.argv[1] if len(sys.argv)>1 else '/projects/sandbox/bound-by-glory/.pto/dg'
C=collections.Counter(); ex=collections.defaultdict(list)
for fn in sorted(glob.glob(d+'/*.txt')):
    recs=[];cur=None
    for l in open(fn).read().split('\n'):
        if re.match(r'^(stuck|frozen)',l): cur=[l];recs.append(cur)
        elif l.startswith('   ') and cur is not None: cur.append(l)
    for r in recs:
        h=r[0].split(); uf=h[10]=='1'; acts=[x.split()[1].split('/')[0] for x in r[1:]]; last=acts[-1] if acts else '?'
        modes=[x.split()[1] for x in r[1:]]
        if 'break' in acts: k='morale (break in window)'
        elif last in ('treat','drag') or 'treat' in acts or 'drag' in acts: k='care (treat/drag)'
        elif last=='clear' or 'clear' in acts: k='clear (house)'
        elif last=='cover' and uf: k='cover under fire'
        elif last=='cover': k='cover not under fire'
        elif last=='support': k='support'
        else: k='other '+last
        C[k]+=1; ex[k].append(fn.split('/')[-1][:-4]+' '+h[1]+' '+h[2])
for k,v in C.most_common(): print(v,k,'  e.g.',', '.join(ex[k][:3]))
