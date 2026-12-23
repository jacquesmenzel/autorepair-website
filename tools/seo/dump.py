import sys,re,html
for f in sys.argv[1:]:
    s=open(f).read()
    print('=====',f); print('DESC',re.findall(r'<meta name="description" content="(.*?)"',s)); print('CANON',re.findall(r'rel="canonical" href="(.*?)"',s)); print('LD',re.findall(r'"@type":\s*"(.*?)"',s))
    b=re.sub(r'(?s)<(script|style|svg)\b.*?</\1>',' ',s); b=re.sub(r'(?s)^.*?</head>','',b)
    b=re.sub(r'<(h[1-4])[^>]*>',r'\n[\1] ',b); b=re.sub(r'</?(p|li|div|section|tr|details|summary|h[1-4]|br|header|footer|nav)[^>]*>','\n',b)
    b=html.unescape(re.sub(r'<[^>]+>',' ',b)); print('\n'.join(x for x in (re.sub(r'\s+',' ',l).strip() for l in b.split('\n')) if x))
