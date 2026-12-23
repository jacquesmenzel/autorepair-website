import json,sys
for f in sys.argv[1:]:
    d=json.load(open(f'out/{f}.json')); P=d['pages']; print('\n######',f)
    for i,r in enumerate(P):
        print(f"--- {'OURS' if i==0 else r['url']} | {r['title'][:90]} ({r['title_len']}) | h1 {r['h1'][:2]} | {r['words']}w | phrase {r['phrase_count']} town {r['town_count']} | photos {r['photos']} | links {r['links_in_body_internal']} | mod {r['last_modified'][:20]}")
        print('   offers',list(r['offers']),'| prices',r['prices'][:12],'| makes',len(r['makes']),'| schema',[k for k in r['schema'] if k in('FAQPage','AutoRepair','Service','Offer','Review','AggregateRating','BreadcrumbList')])
        if i:
            print('   svc not ours:',[k for k in r['services'] if k not in P[0]['services']],'prob not ours:',[k for k in r['problems'] if k not in P[0]['problems']])
            print('   h2:',' ; '.join(r['h2'][:16])[:600]); print('   Q:',' / '.join(r['questions'][:9])[:600]); print('   rev:',' / '.join(r['reviews_shown'][:2])[:200])
