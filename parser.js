
async function parseTenderPdf(pdf){
  const items=[];
  for(let p=1;p<=pdf.numPages;p++){
    const page=await pdf.getPage(p); const tc=await page.getTextContent();
    for(const it of tc.items){ const s=(it.str||'').trim(); if(!s) continue;
      items.push({s, x:it.transform[4], y:it.transform[5]-p*10000, p}); }
  }
  // reading order
  items.sort((a,b)=> (b.y-a.y)>3||(a.y-b.y)>3 ? b.y-a.y : a.x-b.x);
  const text=items.map(i=>i.s).join(' ');
  const idm=text.match(/Tender\/Proposal ID\s*:?\s*(\d{5,})/);
  const bm=text.match(/Lot No\. and Description\s*:?\s*[\d.]*\s*&?\s*(.*?)\s*Tender Date and Time/)||text.match(/Brief\s*:\s*(.*?)\s*Tender Opening Report/);
  const pm=text.match(/Tender Package No\. and\s*Description\s*:\s*(\S+)/);
  const start=items.findIndex(i=>/Opening Report Header/i.test(i.s));
  if(start<0) throw new Error('"Opening Report Header" অংশ পাওয়া যায়নি। এটি Tender Opening Report PDF কিনা দেখুন।');
  let end=items.findIndex((i,k)=>k>start&&/Opening Report Footer/i.test(i.s)); if(end<0) end=items.length;
  const sec=items.slice(start+1,end);
  const isAmt=s=>/^-?[\d,]+\.\d+$/.test(s);
  const amt=sec.filter(i=>isAmt(i.s));
  // rows = y-lines holding >=3 amounts
  const lines=[]; for(const a of amt){ let l=lines.find(l=>Math.abs(l.y-a.y)<3); if(!l){l={y:a.y,a:[]};lines.push(l);} l.a.push(a); }
  const rowsL=lines.filter(l=>l.a.length>=3).sort((a,b)=>b.y-a.y);
  if(!rowsL.length) throw new Error('দরের সারি পাওয়া যায়নি।');
  const rows=[];
  rowsL.forEach((l,k)=>{
    l.a.sort((a,b)=>a.x-b.x);
    const gapDown=k+1<rowsL.length? (l.y-rowsL[k+1].y)/2 : 60;
    const gapUp=k>0? (rowsL[k-1].y-l.y)/2 : Math.min(15,gapDown);
    const serial=sec.filter(i=>/^\d+$/.test(i.s)&&Math.abs(i.y-l.y)<3&&i.x<l.a[0].x).sort((a,b)=>a.x-b.x)[0];
    const sx=serial?serial.x:0, ax=l.a[0].x;
    const nm=sec.filter(i=>!isAmt(i.s)&&i!==serial&&i.x>sx+3&&i.x<ax-3&&i.y<=l.y+3&&i.y>(k+1<rowsL.length? rowsL[k+1].y+3 : l.y-60))
      .sort((a,b)=> (b.y-a.y)>3||(a.y-b.y)>3 ? b.y-a.y : a.x-b.x);
    const name=nm.map(i=>i.s).join(' ').replace(/\s+/g,' ').trim();
    const v=l.a.map(a=>parseFloat(a.s.replace(/,/g,'')));
    rows.push({name, without:v[0], pct:v[1], disc:v[2], final:v[v.length-1]});
  });
  return {id:idm?idm[1]:'', brief:bm?bm[1]:'', pkg:pm?pm[1]:'', rows};
}


