(function(){
  const $=id=>document.getElementById(id);
  let data=null, downloads=null, busyDl=false;
  const fmt=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const ORD=["সর্বনিম্ন","২য় সর্বনিম্ন","৩য় সর্বনিম্ন","৪র্থ সর্বনিম্ন","৫ম সর্বনিম্ন","৬ষ্ঠ সর্বনিম্ন","৭ম সর্বনিম্ন","৮ম সর্বনিম্ন","৯ম সর্বনিম্ন"];
  const SLT="উল্লেখযোগ্যভাবে নিম্নমূল্যের দরপত্র (SLT) ও অগ্রহণযোগ্য";
  try{ pdfjsLib.GlobalWorkerOptions.workerSrc=chrome.runtime.getURL("lib/pdf.worker.min.js"); }catch(e){}
  (async()=>{ downloads=true; refresh(); })();

  function showErr(t){ $("err").textContent=t; $("err").hidden=!t; }
  function oceVal(){ const v=parseFloat(($("oce").value||"").replace(/,/g,"")); return isFinite(v)&&v>0?v:null; }

  function ratio(){ const v=parseFloat(($("nppi").value||"").replace(/,/g,"")); return isFinite(v)&&v>0&&v<=2?v:null; }
  function nppi(oce){ return oce*(ratio()||0); }
  function calc(oce){
    const cps=data.rows.map(r=>r.final), n=cps.length;
    const avg=cps.reduce((a,b)=>a+b,0)/n;
    const X=oce*0.2+avg*0.5+nppi(oce)*0.3;
    const S=cps.reduce((a,c)=>a+(X-c)*(X-c),0);
    const SD=Math.sqrt(S/n);
    return {X,SD,T:X-SD};
  }
  function refresh(){
    const tb=$("tb"); tb.textContent="";
    if(!data){ return; }
    const oce=oceVal(), c=(oce&&ratio())?calc(oce):null;
    $("nppiAutoVal").textContent=(oce&&ratio())?"XNPPI = "+fmt(oce*ratio())+" টাকা":"";
    let rank=0;
    data.rows.forEach((r,i)=>{
      const tr=document.createElement("tr");
      const cells=[i+1,r.name,fmt(r.without),r.pct?r.pct.toFixed(2):"0.00",fmt(r.final)];
      cells.forEach((v,k)=>{const td=document.createElement("td"); td.textContent=v; if(k>=2) td.className="n"; tr.appendChild(td);});
      const td=document.createElement("td");
      if(c){ const p=document.createElement("span"); p.className="pill";
        if(r.final<c.T){p.className="pill no";p.textContent="SLT / অগ্রহণযোগ্য";} else {rank++;p.textContent="গ্রহণযোগ্য "+(ORD[rank-1]||rank)}
        td.appendChild(p);} else td.textContent="—";
      tr.appendChild(td); tb.appendChild(tr);
    });
    $("sum").hidden=!c;
    if(c){ $("vX").textContent=fmt(c.X); $("vSD").textContent=fmt(c.SD); $("vT").textContent=fmt(c.T); }
    const ok=!!data&&!!oce&&!!ratio()&&data.rows.length>=2&&data.rows.length<=9;
    $("dl").disabled=!ok||busyDl||!downloads;
    const dm=$("dmsg");
    if(data&&!downloads){dm.className="msg warn";dm.textContent="এই ভিউতে ডাউনলোড চালু নেই। claude.ai-তে পেজটি খুলে চেষ্টা করুন।";dm.hidden=false;}
    else if(data&&!oce){dm.className="msg warn";dm.textContent="ডাউনলোডের আগে Official Cost Estimate দিন।";dm.hidden=false;}
    else if(data&&!ratio()){dm.className="msg warn";dm.textContent="NPPI অনুপাত দিন (০ থেকে ২-এর মধ্যে, যেমন 0.92)।";dm.hidden=false;}
    else dm.hidden=true;
  }

  async function handle(f){
    showErr(""); data=null; $("s2").hidden=true; $("s3").hidden=true;
    if(!f) return;
    $("fname").textContent=f.name;
    if(!/\.pdf$/i.test(f.name)&&f.type!=="application/pdf"){ showErr("শুধু PDF ফাইল দিন।"); return; }
    if(!window.pdfjsLib){ showErr("PDF রিডার লোড হয়নি। পেজ রিলোড করে আবার চেষ্টা করুন।"); return; }
    $("busy").hidden=false;
    try{
      const buf=await f.arrayBuffer();
      const pdf=await pdfjsLib.getDocument({data:new Uint8Array(buf)}).promise;
      const d=await parseTenderPdf(pdf);
      d.rows.sort((a,b)=>a.final-b.final);
      if(d.rows.some(r=>!r.name||!isFinite(r.final))) throw new Error("কিছু দরদাতার নাম বা দর পড়া যায়নি।");
      if(d.rows.length>9) throw new Error("টেমপ্লেটে সর্বোচ্চ ৯ জন দরদাতার জায়গা আছে। এই PDF-এ "+d.rows.length+" জন।");
      if(d.rows.length<2) throw new Error("কমপক্ষে ২ জন দরদাতা দরকার।");
      data=d;
      $("mId").textContent=d.id||"—"; $("mN").textContent=d.rows.length+" জন"; $("mBrief").textContent=d.brief||"—";
      $("lbl").value=((shortName(d.brief)+" "+(d.id||"")).trim()+" Tr-1").trim();
      $("s2").hidden=false; $("s3").hidden=false;
    }catch(e){ showErr(e&&e.message?e.message:"PDF পড়া যায়নি।"); }
    $("busy").hidden=true; refresh();
  }

  function shortName(brief){
    if(!brief) return "";
    const b=brief.replace(/\s+/g," ").trim().replace(/\.$/,"");
    const title=s=>s.toLowerCase().replace(/\b[a-z]/g,m=>m.toUpperCase());
    const ac=b.match(/\(([A-Z][A-Za-z0-9&. -]{1,15})\)/);
    if(ac){
      const tail=b.split(",").pop().replace(/\(.*\)/,"").trim();
      const place=(tail&&tail.toUpperCase()!==ac[1].toUpperCase()&&tail.split(" ").length<=3)?title(tail):"";
      return (ac[1]+" "+place).trim();
    }
    const m=b.match(/\b(?:AT|IN)\s+(.+)$/i); const t=(m?m[1]:b).replace(/[,.(].*$/,"");
    return title(t.split(" ").filter(w=>!/^(THE|OF|AND|AT|FOR)$/i.test(w)).slice(0,3).join(" "));
  }

  function styleSheet(ws,n,ratio,rows){
    const G="FF1E5B3F",GM="FF2E7D55",GL="FFE3F1E9",GR="FFF5F7F6",LN="FFC4CFC9",INK="FF1B2A26",MUT="FF7C8A84",AMB="FFFFF1C7",WH="FFFFFFFF";
    const thin={style:"thin",color:{argb:LN}}, box={top:thin,left:thin,bottom:thin,right:thin};
    const solid=a=>({type:"pattern",pattern:"solid",fgColor:{argb:a}});
    const each=(r1,c1,r2,c2,fn)=>{for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++)fn(ws.getCell(r,c),r,c);};
    const set=(a,o)=>{const c=ws.getCell(a); if(o.font)c.font=Object.assign({name:"Calibri",size:10,color:{argb:INK}},o.font); if(o.fill)c.fill=solid(o.fill); if(o.fmt)c.numFmt=o.fmt; if(o.al)c.alignment=Object.assign({vertical:"middle"},o.al); if(o.box)c.border=box;};
    const NUM="#,##0.00", O=15;
    // text fixes (template had broken Bengali glyphs)
    ws.getCell("A1").value="পিপিআর অনুযায়ী টেন্ডার যাচাই বাছাই শীট";
    ws.getCell("A41").value=String(ws.getCell("A41").value).replace(/গ্রহনযোগ্য/g,"গ্রহণযোগ্য");
    ws.getCell("A43").value=String(ws.getCell("A43").value).replace(/গ্রহনযোগ্য/g,"গ্রহণযোগ্য");
    ws.getCell("A44").value="আর্থিকভাবে গ্রহণযোগ্য সর্বনিম্ন দরসীমার ভিত্তিতে দরদাতাগণের চূড়ান্ত গ্রহণযোগ্যতার অবস্থান ও ক্রম নির্ণয়";
    ws.getCell("A45").value="#";
    ws.getCell("B45").value="দরদাতার নাম"; ws.getCell("D45").value="দরপত্র মূল্য (টাকায়)";
    ws.getCell("F45").value="আর্থিক মূল্যায়নে অবস্থান"; ws.getCell("H45").value="% নিম্নদর / উচ্চদর";
    ws.getCell("J45").value="সর্বনিম্ন গ্রহণযোগ্য দরসীমা"; ws.getCell("L45").value="Result (দর − দরসীমা)";
    // helper cells in unused rows
    ["L","N","P"].forEach(c=>{ws.getCell(c+15).value=null;ws.getCell(c+16).value=null;});
    ws.getCell("E20").value="XNPPI = Official Cost Estimate × NPPI (NPPI = "+ratio+")";
    // break style objects shared between cells before restyling
    each(1,1,54,17,c=>{c.style=JSON.parse(JSON.stringify(c.style||{}));});
    // reset
    each(1,1,54,17,c=>{c.fill={type:"pattern",pattern:"none"};c.border={};c.font={name:"Calibri",size:10,color:{argb:INK}};c.alignment={vertical:"middle"};c.numFmt="General";});
    ws.views=[{showGridLines:false}]; ws.properties.tabColor={argb:G};
    ws.properties.outlineProperties=undefined; // keeps <sheetPr> children in schema order (Excel rejects tabColor, pageSetUpPr, outlinePr)
    // column widths
    [["A",9],["B",24],["C",3],["D",20],["E",18],["F",30],["G",9],["H",24],["I",9],["J",24],["K",3],["L",22],["M",9],["N",8],["O",19],["P",9]].forEach(([k,w])=>ws.getColumn(k).width=w);
    // title + banner
    each(1,1,1,O,c=>c.fill=solid(G));
    set("A1",{font:{size:15,bold:true,color:{argb:WH}},al:{horizontal:"left",indent:1}}); ws.getRow(1).height=34;
    each(3,1,3,O,c=>c.fill=solid(GM));
    set("A3",{font:{size:11,bold:true,color:{argb:WH}},al:{horizontal:"center"}}); ws.getRow(3).height=22;
    // step rows
    [2,4,20,23,25].forEach(r=>{each(r,1,r,O,c=>c.fill=solid(GL)); set("A"+r,{font:{bold:true,color:{argb:G}},al:{horizontal:"left",indent:1}}); ws.getRow(r).height=24;});
    ["C2","C4","C20","C23","C25"].forEach(a=>set(a,{font:{bold:true},al:{horizontal:"left"}}));
    set("E20",{font:{color:{argb:MUT}},al:{horizontal:"left"}}); set("E23",{font:{color:{argb:MUT}},al:{horizontal:"left"}});
    set("G2",{font:{size:12,bold:true},fill:AMB,fmt:NUM,box:true,al:{horizontal:"center"}}); set("H2",{fill:AMB,box:true});
    set("I2",{font:{italic:true,color:{argb:G},bold:true},al:{horizontal:"left",indent:1}});
    // table 1
    each(5,1,5,O,c=>{c.fill=solid(G);c.font={name:"Calibri",size:10,bold:true,color:{argb:WH}};c.alignment={horizontal:"center",vertical:"middle",wrapText:true};c.border=box;});
    ws.getRow(5).height=30;
    for(let i=0;i<n;i++){const r=6+i; ws.getRow(r).height=20;
      each(r,1,r,10,c=>{c.border=box; if(i%2)c.fill=solid(GR);}); each(r,14,r,15,c=>{c.border=box; if(i%2)c.fill=solid(GR);});
      set("A"+r,{fmt:NUM,al:{horizontal:"right"},font:{color:{argb:MUT}}}); set("C"+r,{al:{horizontal:"center"}});
      set("E"+r,{font:{bold:true},al:{horizontal:"left",indent:1}}); set("H"+r,{fmt:NUM,font:{bold:true},al:{horizontal:"right"}});
      set("I"+r,{fmt:"0.00%",al:{horizontal:"center"}}); set("N"+r,{fmt:NUM,al:{horizontal:"right"}});
      ["L","M","P"].forEach(k=>set(k+r,{font:{color:{argb:MUT},size:9},fmt:k==="L"?NUM:"0.00%"}));
    }
    // averages
    set("E17",{font:{bold:true},al:{horizontal:"right"}}); set("G17",{font:{bold:true},fill:GL,fmt:NUM,box:true,al:{horizontal:"right"}}); set("H17",{fill:GL,box:true});
    set("B18",{font:{color:{argb:MUT}},al:{horizontal:"right"}}); set("D18",{font:{bold:true},al:{horizontal:"left"}});
    set("A19",{font:{bold:true},al:{horizontal:"left",indent:1}}); set("E19",{font:{bold:true,size:11},fill:AMB,fmt:NUM,box:true,al:{horizontal:"right"}}); set("F19",{fill:AMB,box:true});
    ws.getRow(19).height=22;
    set("A21",{font:{bold:true},al:{horizontal:"left",indent:1}}); set("E21",{font:{bold:true,size:11},fill:AMB,fmt:NUM,box:true,al:{horizontal:"right"}}); set("F21",{fill:AMB,box:true});
    ws.getRow(21).height=22;
    set("C24",{font:{bold:true},al:{horizontal:"right"}}); set("E24",{font:{bold:true,size:12},fill:AMB,fmt:NUM,box:true,al:{horizontal:"right"}}); set("F24",{fill:AMB,box:true});
    ws.getRow(24).height=24;
    // table 2
    each(27,1,27,10,c=>{c.fill=solid(G);c.font={name:"Calibri",size:10,bold:true,color:{argb:WH}};c.alignment={horizontal:"center",vertical:"middle",wrapText:true};c.border=box;});
    ws.getRow(27).height=24;
    for(let i=0;i<n;i++){const r=28+i; each(r,1,r,10,c=>{c.border=box; if(i%2)c.fill=solid(GR);});
      ["A","C","E","G"].forEach(k=>set(k+r,{fmt:NUM,al:{horizontal:"right"}})); set("I"+r,{fmt:"#,##0",al:{horizontal:"right"}});}
    for(let r=28;r<=38;r++) set("L"+r,{font:{color:{argb:MUT},size:9},al:{horizontal:"center"}});
    set("G39",{font:{bold:true},al:{horizontal:"right"}}); set("I39",{fmt:"#,##0",al:{horizontal:"right"},font:{bold:true}});
    set("G40",{font:{bold:true},al:{horizontal:"right"}}); set("I40",{fmt:"#,##0",al:{horizontal:"right"},font:{bold:true}});
    set("A41",{font:{bold:true},al:{horizontal:"right",wrapText:true}}); set("I41",{font:{bold:true,size:12},fill:AMB,fmt:NUM,box:true,al:{horizontal:"right"}}); set("J41",{fill:AMB,box:true});
    set("A43",{font:{bold:true},al:{horizontal:"left",vertical:"middle",wrapText:true,indent:1}}); set("I43",{font:{bold:true,size:13,color:{argb:WH}},fill:G,fmt:NUM,box:true,al:{horizontal:"right"}}); set("J43",{fill:G,box:true});
    ws.getRow(41).height=26; ws.getRow(43).height=44;
    // results
    each(44,1,44,14,c=>c.fill=solid(G));
    set("A44",{font:{size:12,bold:true,color:{argb:WH}},al:{horizontal:"left",indent:1}}); ws.getRow(44).height=28;
    each(45,1,45,14,c=>{c.fill=solid(GM);c.font={name:"Calibri",size:10,bold:true,color:{argb:WH}};c.alignment={horizontal:"center",vertical:"middle",wrapText:true};c.border=box;});
    ws.getRow(45).height=30;
    for(let i=0;i<n;i++){const r=46+i; each(r,1,r,14,c=>c.border=box); ws.getRow(r).height=(rows[i].name.length>26?34:24);
      set("A"+r,{al:{horizontal:"center"},font:{bold:true}}); set("B"+r,{al:{horizontal:"left",wrapText:true,indent:1},font:{bold:true}});
      set("D"+r,{fmt:NUM,al:{horizontal:"right"}}); set("F"+r,{al:{horizontal:"left",wrapText:true,indent:1}});
      set("H"+r,{fmt:"0.00%",al:{horizontal:"center"}}); set("J"+r,{fmt:NUM,al:{horizontal:"right"}}); set("L"+r,{fmt:NUM,al:{horizontal:"right"},font:{bold:true}});}
    const red={type:"pattern",pattern:"solid",bgColor:{argb:"FFFBE0DD"}}, grn={type:"pattern",pattern:"solid",bgColor:{argb:"FFE3F1E9"}};
    ws.conditionalFormattings=[];
    ws.addConditionalFormatting({ref:"A46:N54",rules:[
      {type:"expression",priority:1,formulae:['ISNUMBER(SEARCH("অগ্রহণযোগ্য",$F46))'],style:{fill:red,font:{color:{argb:"FF9C1C14"}}}},
      {type:"expression",priority:2,formulae:['AND($F46<>"",NOT(ISNUMBER(SEARCH("অগ্রহণযোগ্য",$F46))))'],style:{fill:grn}}]});
    // font per script: Bengali text -> Hind Siliguri, numbers/Latin -> Calibri
    each(1,1,54,17,c=>{const v=c.value; const t=(v&&typeof v==="object")?String(v.formula||v.result||v.richText||""):String(v==null?"":v);
      const f=Object.assign({},c.font,{name:/[ঀ-৿]/.test(t)?"Hind Siliguri":"Calibri"}); c.font=f;});
    ws.pageSetup={paperSize:9,orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.4,right:.4,top:.5,bottom:.5,header:.2,footer:.2}};
    ws.pageSetup.printArea="A1:N"+(45+n);
    ws.getRow(43).addPageBreak();
  }

  function b64ToBuf(b){ const s=atob(b), u=new Uint8Array(s.length); for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i); return u.buffer; }

  async function buildXlsx(){
    const oce=oceVal(), rows=data.rows, n=rows.length;
    const wb=new ExcelJS.Workbook(); await wb.xlsx.load(b64ToBuf(TEMPLATE_B64));
    const ws=wb.worksheets[0];
    if(data.id) ws.name=data.id.slice(0,31);
    ws.getCell("G2").value=oce;
    ws.getCell("E21").value={formula:"+G2*"+ratio()};
    ws.getCell("I2").value=$("lbl").value||"";
    const ch=ORD.map(o=>'"গ্রহণযোগ্য '+o+' দর"').join(",");
    for(let i=0;i<9;i++){
      const r6=6+i, r28=28+i, r46=46+i;
      if(i<n){
        ws.getCell("C"+r6).value=i+1; ws.getCell("E"+r6).value=rows[i].name; ws.getCell("H"+r6).value=rows[i].final;
        ws.getCell("N"+r6).value={formula:`G$2-(G$2*I${r6})`};
      }else{
        ["A","C","E","H","I","L","N","P"].forEach(c=>ws.getCell(c+r6).value=null);
        ["A","C","E","G","I"].forEach(c=>ws.getCell(c+r28).value=null);
        ["A","B","D","F","H","J","L"].forEach(c=>ws.getCell(c+r46).value=null);
      }
    }
    ws.getCell("G40").value="Avg of Sum ( S/"+n+" ) =";
    for(let i=0;i<n;i++){
      const r=46+i;
      ws.getCell("A"+r).value=i+1;
      ws.getCell("B"+r).value={formula:`+E${6+i}`};
      ws.getCell("D"+r).value={formula:`+C${28+i}`};
      ws.getCell("H"+r).value={formula:`(D${r}-G$2)/G$2`};
      ws.getCell("J"+r).value={formula:`+I$43`};
      ws.getCell("L"+r).value={formula:`(D${r}-J${r})`};
      ws.getCell("F"+r).value={formula:`IF(D${r}<J${r},"${SLT}",CHOOSE(COUNTIFS(D$46:D$54,"<="&D${r},D$46:D$54,">="&J${r}),${ch}))`};
    }
    styleSheet(ws,n,ratio(),rows);
    wb.calcProperties=Object.assign(wb.calcProperties||{},{fullCalcOnLoad:true});
    const out=await wb.xlsx.writeBuffer();
    return new Blob([out],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  }

  $("dl").addEventListener("click",async()=>{
    if(busyDl||!data||!oceVal()||!downloads) return;
    busyDl=true; refresh(); const dm=$("dmsg");
    try{
      const blob=await buildXlsx();
      const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="Tender_Sheet_"+(data.id||"report")+".xlsx"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),10000);
      dm.className="msg ok"; dm.textContent="ডাউনলোড শুরু হয়েছে।"; dm.hidden=false;
    }catch(e){
      dm.className="msg "+(e&&e.code==="declined"?"warn":"bad");
      dm.textContent=e&&e.code==="declined"?"ডাউনলোড বাতিল হয়েছে।":"Excel তৈরি বা সংরক্ষণ করা যায়নি"+(e&&e.message?": "+e.message:".");
      dm.hidden=false;
    }
    busyDl=false; $("dl").disabled=!(data&&oceVal()&&downloads);
  });
  $("oce").addEventListener("input",refresh);
  $("nppi").addEventListener("input",refresh);
  $("file").addEventListener("change",e=>handle(e.target.files[0]));
  const dz=$("drop");
  ["dragenter","dragover"].forEach(t=>dz.addEventListener(t,e=>{e.preventDefault();dz.classList.add("over")}));
  ["dragleave","drop"].forEach(t=>dz.addEventListener(t,e=>{e.preventDefault();dz.classList.remove("over")}));
  dz.addEventListener("drop",e=>{ const f=e.dataTransfer&&e.dataTransfer.files[0]; if(f) handle(f); });
})();
