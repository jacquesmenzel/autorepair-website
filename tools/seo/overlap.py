#!/usr/bin/env python3
"""How alike our own pages are: share of 5-word runs in common, town names blanked. Usage: overlap.py SITE FOLDER"""
import sys,os,re,glob,itertools
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from page_compare import analyse
site,folder=sys.argv[1:3]; T={}
towns=[os.path.basename(f)[:-5].replace('-fl','').replace('-',' ') for f in glob.glob(f'{site}/locations/*.html')]
for f in sorted(glob.glob(f'{site}/{folder}/*.html')):
    t=analyse(open(f).read(),'https://x/'+f,'x','')['text'].lower().replace('st.','st')
    for n in sorted(towns,key=len,reverse=True): t=t.replace(n,'TOWN')
    w=re.findall(r"[A-Za-z']+",t); T[os.path.basename(f)[:-5]]={tuple(w[i:i+5]) for i in range(len(w)-4)}
for a in T:
    r=sorted(((len(T[a]&T[b])/max(1,min(len(T[a]),len(T[b]))),b) for b in T if b!=a),reverse=True)
    print(f'{a:28} closest: '+', '.join(f'{b} {x:.0%}' for x,b in r[:3]))
