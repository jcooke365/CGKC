import openpyxl, json, random, sys, os
src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
random.seed(135)
ids=['res1','main1','main2','main3','main4','res4','fwd','ctr','aft','upr']
maxw=[3200,15600,16800,16800,15600,3200,43000,54000,47300,16100]
cases=[]
for k in range(40):
    dens=random.choice([6.7,6.5,6.8,6.6,7.0])
    fuel={}
    for i,m in zip(ids,maxw):
        r=random.random()
        fuel[i]= 0 if r<0.15 else (m if r<0.25 else round(random.uniform(0,m)))
    if k==0: fuel={i:0 for i in ids}
    if k==1: fuel={i:m for i,m in zip(ids,maxw)}
    cargo=[]
    for j in range(random.randint(0,6)):
        cargo.append({'weight': random.choice([1,1,-1])*random.randint(50,9000),'arm':round(random.uniform(300,1500),1)})
    c={'basicWeight':random.randint(98000,108000),'basicMoment':round(random.uniform(78000,88000),1),'density':dens,'fuel':fuel,'cargo':cargo}
    cases.append(c)
    wb=openpyxl.load_workbook(src); ws=wb.active
    ws['B4']=c['basicWeight']; ws['C4']=c['basicMoment']; ws['D4']=dens
    for r,i in zip(range(8,18),ids): ws[f'B{r}']=fuel[i]
    for j in range(15):
        if j<len(cargo): ws[f'B{22+j}']=cargo[j]['weight']; ws[f'C{22+j}']=cargo[j]['arm']
        else: ws[f'B{22+j}']=0; ws[f'C{22+j}']=0
    wb.save(f'{outdir}/case{k:02d}.xlsx')
json.dump(cases,open(f'{outdir}/cases.json','w'))
