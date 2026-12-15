;(()=>{if(window.__NumeriaBlockEditorV3)return;window.__NumeriaBlockEditorV3=1;
const KEY="numeria.report-format.blocks.v3",OLD="numeria.report-format.blocks.v2",V1="numeria:report-format:v1:ws_personal",MIGRATION_BACKUP="numeria.report-format.blocks.migration-backup.v1",T={"page-title":"ページタイトル",heading:"見出し",body:"本文","ai-text":"AI鑑定文章",divider:"区切り線","numerology-result":"数秘術の結果","tarot-cards":"タロットカード"},R=["50:50","40:60","60:40"],uid=p=>`${p}_${crypto.randomUUID?crypto.randomUUID():Date.now()+Math.random().toString(36).slice(2)}`,esc=x=>String(x??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const DIVINATION={numerology:{label:"数秘術",catalogSelectable:true,blocks:["numerology-result"]},tarot:{label:"タロット",catalogSelectable:true,blocks:["tarot-cards"]},"nine-star-ki":{label:"九星気学",catalogSelectable:true,resultConnected:false,visual:"/assets/divination-visuals/nine-star-ki-mandala-v1.png"},"four-pillars":{label:"四柱推命",catalogSelectable:true,resultConnected:false,visual:"/assets/divination-visuals/four-pillars-ornament-v1.png"},"western-astrology":{label:"西洋占星術",catalogSelectable:true,resultConnected:false,visual:"/assets/divination-visuals/western-astrology-wheel-v1.png"},"zi-wei-dou-shu":{label:"紫微斗数",catalogSelectable:true,resultConnected:false,visual:"/assets/divination-visuals/zi-wei-dou-shu-palaces-v1.png"}};
const character=()=>({characterId:"preset-gentle-reader",type:"preset",characterVersion:"1",name:"Numeria Reader",personality:"",speakingStyle:"",writingRules:[],customInstruction:""});
const makeBlock=(type,content)=>({blockId:uid("block"),type,position:0,style:{},content:content??(type==="page-title"?"新しい鑑定書":type==="heading"?"見出し":""),dataBinding:type==="numerology-result"?{source:"confirmed-result",methodKey:"numerology",resultKey:"core_numbers"}:type==="tarot-cards"?{source:"confirmed-result",methodKey:"tarot",resultKey:"spread"}:null,aiConfig:type==="ai-text"?{commentPurpose:"auto",contextMode:"auto",sourceBlockIds:[],sourceDataKeys:[],customInstruction:"",generationStatus:"idle"}:null});
const makeRegion=(columns=1)=>({regionId:uid("region"),position:0,columns,ratio:columns===2?"50:50":"100",columnBlocks:Array.from({length:columns},()=>[])});
function makePage(title="新しい自由ページ",pageKind="free"){let r=makeRegion();r.columnBlocks[0].push(makeBlock("page-title",title));return{pageId:uid("page"),pageKind,title,position:0,manualBreakBefore:false,layoutRegions:[r]}}
function fresh(){return{schemaVersion:3,formatId:uid("format"),templateId:"default",templateVersion:1,selectedDivination:"numerology",characterSnapshot:character(),globalStyle:{},allowedFeatures:{},pageSelection:[],pages:[makePage("鑑定書","cover"),makePage("鑑定のまとめ")],updatedAt:new Date().toISOString()}}
function block(b,i){let type=T[b?.type]?b.type:"body",ai=b?.aiConfig||{};return{blockId:b?.blockId||b?.id||uid("block"),type,role:REPORT_PAGE_COMMENT_ROLES.has(b?.role)?b.role:null,position:i,style:b?.style||{},content:String(b?.content??""),dataBinding:b?.dataBinding||null,aiConfig:type==="ai-text"?{commentPurpose:ai.commentPurpose||b?.purpose||"auto",contextMode:ai.contextMode||"auto",sourceBlockIds:Array.isArray(ai.sourceBlockIds)?ai.sourceBlockIds:[],sourceDataKeys:Array.isArray(ai.sourceDataKeys)?ai.sourceDataKeys:[],customInstruction:String(ai.customInstruction||""),generationStatus:ai.generationStatus||"idle",pendingDraft:String(ai.pendingDraft||""),generationId:String(ai.generationId||""),characterSnapshot:ai.characterSnapshot||null}:null}}
function normal(x){
  if(!x||typeof x!=="object")return fresh();
  if(x.schemaVersion===3&&Array.isArray(x.pages)){
    x.pages.forEach((p,i)=>{
      p.pageId||=uid("page");p.pageKind=p.pageDefinitionId?"fixed":p.pageKind==="cover"?"cover":"free";p.title||=`ページ ${i+1}`;
      p.layoutRegions=(p.layoutRegions||[]).map((r,j)=>({
        regionId:r.regionId||uid("region"),position:j,columns:r.columns===2?2:1,
        ratio:R.includes(r.ratio)?r.ratio:r.columns===2?"50:50":"100",
        columnBlocks:Array.from({length:r.columns===2?2:1},(_,c)=>(r.columnBlocks?.[c]||[]).map(block))
      }));
      if(!p.layoutRegions.length)p.layoutRegions=[makeRegion()]
    });
    x.characterSnapshot={...character(),...(x.characterSnapshot||{})};x.pageSelection=(Array.isArray(x.pageSelection)?x.pageSelection:[]).filter(item=>item&&typeof item.pageDefinitionId==="string").map((item,index)=>({...item,visible:item.visible!==false,order:Number.isFinite(Number(item.order))?Number(item.order):index,customComment:{visible:item.customComment?.visible!==false,content:String(item.customComment?.content||"")}}));x.pages.forEach(page=>{const selection=x.pageSelection.find(item=>item.pageDefinitionId===page.pageDefinitionId),title=selection?.title;if(title){let titleBlock=page.layoutRegions.flatMap(region=>region.columnBlocks.flat()).find(item=>item.type==="page-title");if(titleBlock)titleBlock.content=title;else page.layoutRegions[0].columnBlocks[0].unshift(makeBlock("page-title",title))}if(selection)syncReportPageCommentBlocks(page,selection,makeBlock)});return x.pages.length?x:fresh()
  }
  if(x.version===1&&Array.isArray(x.pages)){let converted={...x,pages:x.pages.flatMap(p=>(p.sections||[]).map((section,index)=>({id:index?`${p.id||uid("page")}_${index}`:p.id,title:index?`${p.title||"ページ"} ${index+1}`:p.title,layout:section.columns===2?"two":"one",ratio:section.ratio,columns:section.content}))) };return normal({...converted,version:2})}
  let y={schemaVersion:3,formatId:uid("format"),templateId:"legacy-import",templateVersion:1,selectedDivination:"numerology",characterSnapshot:character(),globalStyle:{},allowedFeatures:{},pageSelection:[],pages:[],updatedAt:new Date().toISOString()};
  (x.pages||[]).forEach((p,i)=>{
    let r=makeRegion(p.layout==="two"?2:1);r.ratio=R.includes(p.ratio)?p.ratio:"50:50";
    r.columnBlocks=Array.from({length:r.columns},(_,c)=>{
      let legacy=p.columns?.[c]||(c===0?(p.blocks||[]):[]);
      return legacy.map((item,k)=>block({...item,type:{title:"page-title",ai:"ai-text"}[item.type]||item.type},k));
    });
    let title=p.title||r.columnBlocks.flat().find(b=>b.type==="page-title")?.content||`ページ ${i+1}`;
    if(!r.columnBlocks.flat().some(b=>b.type==="page-title"))r.columnBlocks[0].unshift(makeBlock("page-title",title));
    y.pages.push({pageId:p.id||uid("page"),pageKind:"free",title,position:i,manualBreakBefore:false,layoutRegions:[r]})
  });
  return y.pages.length?y:fresh()
}
function stored(){let source=localStorage.getItem(KEY)?KEY:localStorage.getItem(OLD)?OLD:localStorage.getItem(V1)?V1:null;try{if(!source)return fresh();let raw=localStorage.getItem(source),parsed=JSON.parse(raw),isMigration=parsed?.schemaVersion!==3;if(isMigration)localStorage.setItem(MIGRATION_BACKUP,JSON.stringify({source,raw,createdAt:new Date().toISOString()}));let migrated=normal(parsed);if(isMigration)localStorage.setItem(KEY,JSON.stringify(migrated));return migrated}catch{try{let backup=JSON.parse(localStorage.getItem(MIGRATION_BACKUP)||"null");if(backup?.raw)return normal(JSON.parse(backup.raw))}catch{}return fresh()}}
let data=stored(),selected=data.pages[0].pageId,root,dirty=false,history=[],future=[],last=JSON.stringify(data),status="未保存",tab="edit",insertion=null,revision=0,backups=[],pageLimit=3,pageDefinitions=[],pageDefinitionsPlan="free",pageDefinitionsReady=false;
const editorPages=()=>data.pages.filter(page=>!page.methodKey||page.methodKey===data.selectedDivination);
const current=()=>editorPages().find(page=>page.pageId===selected)||editorPages()[0]||null;
function adjacentEditorPage(pageId,direction){const pages=editorPages(),index=pages.findIndex(page=>page.pageId===pageId);return index<0?null:pages[index+direction]||null}
function moveEditorPage(direction){const page=current(),neighbor=adjacentEditorPage(page?.pageId,direction);if(!page||!neighbor)return;const from=data.pages.indexOf(page),to=data.pages.indexOf(neighbor);[data.pages[from],data.pages[to]]=[data.pages[to],data.pages[from]];remember();render()}

const isFixedPage=page=>Boolean(page?.pageDefinitionId),isFreePage=page=>page?.pageKind==="free"&&!isFixedPage(page);
const confirmedResultSource=()=>scopedNumerologyResultSource(data.selectedDivination==="numerology"?window.NumeriaNavigation?.getReadingSnapshot?.():null,window.NumeriaNumerologyResultApproval,window.NumeriaConfirmedDivinationResult||null);
function remember(){let next=JSON.stringify(data);if(next!==last){history.push(last);history=history.slice(-50);future=[];last=next}dirty=true;status="未保存";try{localStorage.setItem(KEY,JSON.stringify(data))}catch{}}
function reset(raw,changed=true){data=normal(JSON.parse(raw));selected=data.pages.some(p=>p.pageId===selected)?selected:data.pages[0].pageId;last=JSON.stringify(data);dirty=changed;render()}
function undo(){if(history.length){future.push(JSON.stringify(data));reset(history.pop())}}function redo(){if(future.length){history.push(JSON.stringify(data));reset(future.pop())}}
async function headers(){let h={"Content-Type":"application/json","X-Workspace-Id":"ws_personal"};let t=await window.Clerk?.session?.getToken?.().catch(()=>"");if(t)h.Authorization=`Bearer ${t}`;return h}async function request(method,body){let r=await fetch("/api/report-formats/default",{method,headers:await headers(),body:body?JSON.stringify(body):undefined}),j=await r.json().catch(()=>({}));if(!r.ok){let e=Error(j.message||"保存先に接続できません");e.code=j.errorCode;throw e}return j}
async function loadPageDefinitions(){let methodKey=data.selectedDivination;pageDefinitionsReady=false;try{let r=await fetch(`/api/report-page-definitions?methodKey=${encodeURIComponent(methodKey)}`,{headers:await headers()}),j=await r.json().catch(()=>({}));if(!r.ok)throw Error();if(methodKey!==data.selectedDivination)return;pageDefinitions=Array.isArray(j.definitions)?j.definitions:[];pageDefinitionsPlan=j.planId||"free";pageDefinitions.filter(definition=>definition.tier==="basic").forEach(definition=>{ensurePageSelection(definition.pageDefinitionId);ensureFixedPage(definition.pageDefinitionId)});let hydration=rebaseHydratedReportFormat(last,data,serialized=>{try{localStorage.setItem(KEY,serialized)}catch{}});if(hydration.changed){last=hydration.serialized;dirty=true}pageDefinitionsReady=true;if(root?.classList.contains("open"))render()}catch{if(methodKey!==data.selectedDivination)return;pageDefinitions=[];pageDefinitionsReady=false;if(root?.classList.contains("open"))render()}}
async function save(){status="保存中";render();try{data.updatedAt=new Date().toISOString();let result=await request("PUT",{format:data,expectedRevision:revision});data=normal(result.format);revision=result.revision;dirty=false;last=JSON.stringify(data);status="サーバー保存済み"}catch(error){status=error.code==="REPORT_FORMAT_CONFLICT"?"競合 · 再読み込みが必要":"保存失敗 · 再試行"}render()}
async function load(){try{let r=await request("GET"),remote=r.format;backups=Array.isArray(r.backups)?r.backups:[];pageLimit=Math.max(1,Number(r.pageLimit||3));if(remote?.pages?.length&&!dirty){data=normal(remote);selected=data.pages[0].pageId;last=JSON.stringify(data);revision=Number(r.revision||0);status="サーバー保存済み"}else status="未保存";render()}catch{status="サーバー未接続 · ローカル下書き";render()}void loadPageDefinitions()}
async function restoreBackup(backupId){if(!window.confirm("この時点へ復元します。現在の内容はバックアップとして残ります。"))return;status="復元中";render();try{let result=await request("POST",{backupId,expectedRevision:revision});data=normal(result.format);revision=result.revision;dirty=false;last=JSON.stringify(data);status="バックアップから復元済み";await load()}catch(error){status=error.code==="REPORT_FORMAT_CONFLICT"?"競合 · 再読み込みが必要":"復元失敗 · 再試行";render()}}
function find(regionId,column,blockId){let r=current().layoutRegions.find(x=>x.regionId===regionId),i=r?.columnBlocks[column]?.findIndex(b=>b.blockId===blockId)??-1;return{r,i,b:r?.columnBlocks[column]?.[i]}}
function addPage(){if(data.pages.filter(isFreePage).length>=pageLimit){status=`このプランでは自由ページは${pageLimit}件までです`;render();return}let nextNumber=Math.max(0,...data.pages.filter(isFreePage).map(page=>Number(String(page.title).match(/^自由ページ (\d+)$/)?.[1]||0)))+1,p=makePage(`自由ページ ${nextNumber}`),i=data.pages.findIndex(page=>page.pageId===selected);data.pages.splice(i+1,0,p);selected=p.pageId;remember();status="自由ページを追加しました";render()}
function isResultBlock(block){return ["numerology-result","tarot-cards"].includes(block.type)}
function refreshNumerologyResultBlocks(){
  if(!root)return;
  const blocks=new Map(data.pages.flatMap(page=>page.layoutRegions.flatMap(region=>region.columnBlocks.flat())).filter(block=>block.type==="numerology-result").map(block=>[block.blockId,block]));
  root.querySelectorAll(".nbe-numerology-result").forEach(element=>{const block=blocks.get(element.dataset.blockId),display=element.querySelector(".nbe-result,.nbe-result-empty");if(block&&display)display.outerHTML=renderResultBlock(block)});
}
function renderResultBlock(b){let match=confirmedResultForBinding(confirmedResultSource(),b.dataBinding);if(!match)return `<p class="nbe-result-empty">確定済みの${esc(T[b.type])}が接続されると、ここに表示されます。</p>`;if(b.type==="numerology-result"){let d=match.data||{};return `<dl class="nbe-result"><div><dt>Life Path</dt><dd>${esc(d.lifePath??d.lifePathNumber??"—")}</dd></div><div><dt>Destiny</dt><dd>${esc(d.destiny??"—")}</dd></div></dl>`}let cards=Array.isArray(match.data?.cards)?match.data.cards:[];return cards.length?`<ol class="nbe-cards">${cards.map(card=>`<li>${esc(card.spreadPosition||"カード")}：${esc(card.cardName||card.cardKey||"—")}（${esc(card.orientation||"upright")}）</li>`).join("")}</ol>`:`<p class="nbe-result-empty">確定済みのカード結果がありません。</p>`}
function renderBlock(b,r,c,i){let generated=REPORT_PAGE_COMMENT_ROLES.has(b.role),result=isResultBlock(b),field=generated?`<p>${esc(b.content)}</p>`:b.type==="divider"?"<hr>":result?renderResultBlock(b):b.type==="body"||b.type==="ai-text"?`<textarea data-edit="${b.blockId}" aria-label="${T[b.type]}">${esc(b.content)}</textarea>`:`<input data-edit="${b.blockId}" value="${esc(b.content)}" aria-label="${T[b.type]}">`;return `<div class="nbe-insert"><button data-insert="${r.regionId}|${c}|${i}" aria-label="ここへ追加">＋</button></div><section class="nbe-block nbe-${b.type}${b.type==="ai-text"?" nbe-ai":""}" data-block-id="${b.blockId}"><div class="nbe-meta"><span>${generated?"独自コメント":T[b.type]}</span><span>${!generated&&b.type==="ai-text"?`<button data-ai-target="${b.blockId}">AIの反映先にする</button>`:""}${generated?"":`<button data-copy="${r.regionId}|${c}|${b.blockId}">複製</button><button data-delete="${r.regionId}|${c}|${b.blockId}">×</button>`}</span></div>${field}${!generated&&b.type==="ai-text"?`<select data-purpose="${r.regionId}|${c}|${b.blockId}"><option value="auto">目的を自動判定</option><option value="introduction">導入</option><option value="explanation">結果の説明</option><option value="advice">アドバイス</option><option value="summary">まとめ</option></select>`:""}</section>`}
function render(){if(!root)return;let p=current()||{pageId:"",title:"選択した占術のページを読み込み中",layoutRegions:[]};if(p.pageId)selected=p.pageId;let divination=DIVINATION[data.selectedDivination]||DIVINATION.numerology,insertTypes=Object.entries(T).filter(([type])=>!["numerology-result","tarot-cards"].includes(type)||divination.blocks?.includes(type));root.className=`numeria-block-editor open nbe-tab-${tab}`;root.innerHTML=`<header><button data-close>戻る</button><div><strong>鑑定書ビルダー</strong><small role="status">${status}</small></div><button data-undo ${history.length?"":"disabled"}>元に戻す</button><button data-redo ${future.length?"":"disabled"}>やり直す</button><button data-print>印刷</button><button data-formal-print>正式PDFを保存</button><button data-save ${status==="保存中"?"disabled":""}>保存</button></header><main><aside class="nbe-pages"><h2>ページ</h2>${editorPages().map((x,i)=>`<button class="${x.pageId===p.pageId?"active":""}" data-page="${x.pageId}">${i+1}. ${esc(x.title)}</button>`).join("")}<button data-add-page>新規ページ</button><button data-copy-page>複製</button><button data-delete-page ${data.pages.length===1?"disabled":""}>削除</button></aside><section class="nbe-edit-pane"><div class="nbe-toolbar"><button data-add-region="1">1列を追加</button><button data-add-region="2">2列を追加</button><small>A4完成プレビュー</small></div><article class="nbe-a4">${p.layoutRegions.map(r=>`<section class="nbe-region cols-${r.columns} ratio-${r.ratio.replace(":","-")}">${r.columns===2?`<select data-ratio="${r.regionId}">${R.map(x=>`<option ${x===r.ratio?"selected":""}>${x}</option>`).join("")}</select>`:""}${r.columnBlocks.map((col,c)=>`<div class="nbe-column">${col.map((b,i)=>renderBlock(b,r,c,i)).join("")}<div class="nbe-insert"><button data-insert="${r.regionId}|${c}|${col.length}">＋</button></div></div>`).join("")}</section>`).join("")}</article></section><aside class="nbe-settings"><h2>設定</h2><label>ページタイトル<input data-title value="${esc(p.title)}"></label><label>選択占術<select data-divination>${Object.entries(DIVINATION).map(([key,value])=>`<option value="${key}" ${value.catalogSelectable?"":"disabled"}>${value.label}${value.catalogSelectable?"":"（準備中）"}</option>`).join("")}</select></label><p>${divination.resultConnected!==false?`${esc(divination.label)}の確定済み結果だけを専用ブロックへ接続します。`:"ページ台帳は確認できます。確定結果スキーマが未接続のため、結果専用ブロックは利用できません。"}</p></aside></main><nav><button data-tab="pages">ページ</button><button data-tab="edit">編集</button><button data-tab="settings">設定</button></nav>${insertion?`<div class="nbe-sheet"><section><button data-dismiss>×</button><h2>ブロックを追加</h2>${insertTypes.map(([type,label])=>`<button data-type="${type}">${label}</button>`).join("")}</section></div>`:""}`;bind()}
function bind(){root.querySelector("[data-close]").onclick=close;root.querySelector("[data-save]").onclick=save;root.querySelector("[data-undo]").onclick=undo;root.querySelector("[data-redo]").onclick=redo;root.querySelector("[data-add-page]").onclick=addPage;root.querySelector("[data-copy-page]").onclick=()=>{let source=structuredClone(current()),copy=structuredClone(source);copy.pageId=uid("page");copy.title+="（コピー）";copy.layoutRegions.forEach(r=>{r.regionId=uid("region");r.columnBlocks.forEach(c=>c.forEach(b=>{b.blockId=uid("block");if(b.type==="page-title")b.content=copy.title}))});data.pages.splice(data.pages.findIndex(x=>x.pageId===source.pageId)+1,0,copy);selected=copy.pageId;remember();render()};root.querySelector("[data-delete-page]").onclick=()=>{if(data.pages.length===1)return;let i=data.pages.findIndex(x=>x.pageId===selected);data.pages.splice(i,1);selected=data.pages[Math.max(0,i-1)].pageId;remember();render()};root.querySelectorAll("[data-page]").forEach(x=>x.onclick=()=>{selected=x.dataset.page;render()});root.querySelectorAll("[data-add-region]").forEach(x=>x.onclick=()=>{if(!current())return;current().layoutRegions.push(makeRegion(+x.dataset.addRegion));remember();render()});root.querySelectorAll("[data-ratio]").forEach(x=>x.onchange=e=>{current().layoutRegions.find(r=>r.regionId===x.dataset.ratio).ratio=e.target.value;remember();render()});root.querySelectorAll("[data-insert]").forEach(x=>x.onclick=()=>{let [regionId,column,index]=x.dataset.insert.split("|");insertion={regionId,column:+column,index:+index};render()});root.querySelectorAll("[data-type]").forEach(x=>x.onclick=()=>{let r=current().layoutRegions.find(x=>x.regionId===insertion.regionId);r.columnBlocks[insertion.column].splice(insertion.index,0,makeBlock(x.dataset.type));insertion=null;remember();render()});root.querySelector("[data-dismiss]")?.addEventListener("click",()=>{insertion=null;render()});root.querySelectorAll("[data-edit]").forEach(el=>el.oninput=e=>{let area=e.target.closest(".nbe-region"),c=[...area.querySelectorAll(".nbe-column")].findIndex(x=>x.contains(e.target)),r=current().layoutRegions.find(x=>x.regionId===area.parentElement.querySelector("[data-ratio]")?.dataset.ratio)||current().layoutRegions.find(x=>x.contains?.(area));let target=current().layoutRegions.find(x=>x.columnBlocks.some(col=>col.some(b=>b.blockId===e.target.dataset.edit)));let col=target.columnBlocks.find(col=>col.some(b=>b.blockId===e.target.dataset.edit)),b=col.find(b=>b.blockId===e.target.dataset.edit);b.content=e.target.value;if(b.type==="page-title")current().title=e.target.value||"無題のページ";remember()});root.querySelectorAll("[data-purpose]").forEach(el=>el.onchange=e=>{let [r,c,b]=e.target.dataset.purpose.split("|"),x=find(r,+c,b);if(x.b){x.b.aiConfig.commentPurpose=e.target.value;remember()}});root.querySelectorAll("[data-delete]").forEach(x=>x.onclick=()=>{let [r,c,b]=x.dataset.delete.split("|"),q=find(r,+c,b);q.r.columnBlocks[+c].splice(q.i,1);remember();render()});root.querySelectorAll("[data-copy]").forEach(x=>x.onclick=()=>{let [r,c,b]=x.dataset.copy.split("|"),q=find(r,+c,b);q.r.columnBlocks[+c].splice(q.i+1,0,{...structuredClone(q.b),blockId:uid("block")});remember();render()});root.querySelector("[data-title]").oninput=e=>{current().title=e.target.value||"無題のページ";remember()};root.querySelector("[data-divination]").value=data.selectedDivination;root.querySelector("[data-divination]").onchange=e=>{data.selectedDivination=e.target.value;pageDefinitions=[];remember();render();void loadPageDefinitions()};root.querySelectorAll("[data-tab]").forEach(x=>x.onclick=()=>{tab=x.dataset.tab;render()})}
const PRINT_PAGE_CSS="@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;color:#251d38;font-family:-apple-system,BlinkMacSystemFont,'Hiragino Kaku Gothic ProN','Yu Gothic',sans-serif;line-height:1.8}.sheet{width:210mm;min-height:297mm;padding:20mm 18mm;break-after:page}.region{display:grid;gap:8mm;margin-bottom:8mm}.cols-1{grid-template-columns:1fr}.cols-2{grid-template-columns:1fr 1fr}.ratio-40-60{grid-template-columns:2fr 3fr}.ratio-60-40{grid-template-columns:3fr 2fr}h1,h2,hr{break-inside:avoid}h1{font:700 26pt Georgia,serif;text-align:center;margin:0 0 20mm}h2{font-size:15pt;margin:0 0 5mm;padding-bottom:2mm;border-bottom:1px solid #cdb47c}p{font-size:11pt;margin:0 0 7mm;orphans:2;widows:2}.ai{border-left:3px solid #c6a057;padding-left:4mm}hr{border:0;border-top:1px solid #cdb47c;margin:9mm 0}"+REPORT_FIGURE_CSS;
function renderPrintBlock(b){return b.reportFigure?renderReportFigure(b.reportFigure):(isResultBlock(b)?renderResultBlock(b):b.type==="divider"?"<hr>":b.type==="page-title"?`<h1>${esc(b.content)}</h1>`:b.type==="heading"?`<h2>${esc(b.content)}</h2>`:`<p class="${b.type==="ai-text"?"ai":""}">${esc(b.content).replace(/\n/g,"<br>")}</p>` )}
function measurePhysicalPlan(){
  const frame=document.createElement("iframe");
  frame.setAttribute("aria-hidden","true");
  frame.style.cssText="position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;visibility:hidden;pointer-events:none";
  document.body.append(frame);
  try{
    const doc=frame.contentDocument;
    const format=createReportFigurePrintFormat(data,pageDefinitions,confirmedResultSource());
    const pages=format.pages.map(page=>`<article class="sheet">${page.layoutRegions.map(region=>`<section class="region cols-${region.columns} ratio-${String(region.ratio||"50:50").replace(":","-")}">${region.columnBlocks.map(column=>`<div>${column.map(block=>`<div data-print-measure="${esc(block.blockId)}" style="display:flow-root">${renderPrintBlock(block)}</div>`).join("")}</div>`).join("")}</section>`).join("")}</article>`).join("");
    doc.open();doc.write(`<!doctype html><meta charset="utf-8"><style>${PRINT_PAGE_CSS}</style><body>${pages}</body>`);doc.close();
    const heights={};
    doc.querySelectorAll("[data-print-measure]").forEach(block=>{heights[block.dataset.printMeasure]=Math.ceil(block.getBoundingClientRect().height)});
    const sheet=doc.querySelector(".sheet"),style=frame.contentWindow.getComputedStyle(sheet);
    const available=297*96/25.4-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
    const plan=window.NumeriaPhysicalPagePlan?.createPhysicalPagePlan(format,heights,{contentHeightPx:available});
    window.NumeriaLastPhysicalPagePlan=plan;
    return plan;
  }finally{frame.remove()}
}
function print(){
  if(!pageDefinitionsReady){status="ページの利用条件を確認中です。読み込み完了後にもう一度お試しください。";render();return}
  const blockers=reportPublicationBlockers(data,pageDefinitions,confirmedResultSource());if(blockers.length){status=`発行できません：${blockers[0].title} — ${blockers[0].reason}`;render();return}
  for(const page of data.pages){const definition=pageDefinitions.find(item=>item.pageDefinitionId===page.pageDefinitionId);if(!definition||page.methodKey&&page.methodKey!==data.selectedDivination||data.pageSelection?.some(item=>item.pageDefinitionId===page.pageDefinitionId&&item.visible===false))continue;const figures=resolveReportPageFigures(definition,confirmedResultSource());if(!figures.available){status="発行できません："+figures.reason;render();return}}
  const plan=measurePhysicalPlan();if(plan?.warnings?.length){status="組版測定が不足しています。印刷前に内容を確認してください。";render();return}
  const format=createReportFigurePrintFormat(data,pageDefinitions,confirmedResultSource());
  const renderBlock=renderPrintBlock;
  const blocks=new Map();format.pages.forEach(page=>page.layoutRegions.forEach(region=>region.columnBlocks.forEach(column=>column.forEach(block=>blocks.set(block.blockId,block)))));
  const pages=plan.physicalPages.map(physical=>{let byRegion=new Map();physical.items.forEach(item=>{let group=byRegion.get(item.regionId)||[];group.push(item);byRegion.set(item.regionId,group)});let regions=[...byRegion.values()].map(items=>{let columns=items.some(item=>item.continuationColumns===1)?1:items[0].sourceColumns,html=columns===2?[0,1].map(column=>`<div>${items.filter(item=>item.columnIndex===column).map(item=>renderBlock(blocks.get(item.blockId))).join("")}</div>`).join(""):`<div>${items.map(item=>renderBlock(blocks.get(item.blockId))).join("")}</div>`;return `<section class="region cols-${columns} ratio-${String(items[0].ratio||"50:50").replace(":","-")}">${html}</section>`}).join("");return `<article class="sheet" data-logical-page="${esc(physical.logicalPageId)}">${regions}</article>`}).join("");
  const popup=window.open("about:blank","_blank");if(!popup){status="印刷ウィンドウを開けませんでした。ポップアップを許可して再試行してください。";render();return}
  popup.opener=null;
  popup.document.write(`<!doctype html><meta charset="utf-8"><title>鑑定書</title><style>${PRINT_PAGE_CSS}</style><body>${pages}<script>onload=()=>print()<\/script>`);popup.document.close();
}
document.addEventListener("click", async event => {
  const button = event.target.closest(".numeria-block-editor [data-formal-print]");
  if (!button || !root?.classList.contains("open") || button.disabled) return;
  const reading = window.NumeriaNavigation?.getReadingSnapshot?.();
  if (!reading?.id || reading.divination !== data.selectedDivination) {
    status = "対象の完成鑑定を開いてから正式PDFを保存してください。";
    render();
    return;
  }
  const popup = window.open("about:blank", "_blank");
  if (!popup) {
    status = "ポップアップを許可してから、もう一度お試しください。";
    render();
    return;
  }
  popup.opener = null;
  button.disabled = true;
  try {
    const layout = window.NumeriaReportTemplate?.read?.().layoutId;
    const response = await window.NumeriaAuthenticatedFetch("/api/reports/export", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appraisalId: reading.id, publication: "formal", output: "print-markup", layout }),
    });
    const result = await response.json();
    const current = window.NumeriaNavigation?.getReadingSnapshot?.();
    if (!root?.classList.contains("open") || current?.id !== reading.id || data.selectedDivination !== reading.divination) {
      popup.close();
      return;
    }
    if (!response.ok || typeof result.markup !== "string" || !result.markup.startsWith("<!doctype html>")) {
      popup.close();
      status = result.errorCode === "REPORT_PUBLICATION_NOT_APPROVED"
        ? "正式発行が承認された完成鑑定が必要です。"
        : "正式PDFの印刷原稿を取得できませんでした。";
      render();
      return;
    }
    const markup = result.markup.replace("<meta charset=\"utf-8\">",
      `<meta charset="utf-8"><base href="${window.location.origin}/">`);
    await printCompletedDocument(popup, markup);
  } catch {
    popup.close();
    status = "正式PDFを準備できませんでした。もう一度お試しください。";
    render();
  } finally {
    button.disabled = false;
  }
});
document.addEventListener("click",event=>{if(root?.classList.contains("open")&&event.target.closest(".numeria-block-editor [data-print]")){event.preventDefault();print()}});
document.addEventListener("click",event=>{let button=event.target.closest(".numeria-block-editor [data-ai-target]");if(!button)return;let target=locateBlock(button.dataset.aiTarget);if(!target||target.block.type!=="ai-text")return;window.NumeriaBlockEditorAiTarget={formatId:data.formatId,blockId:target.block.blockId,characterSnapshot:data.characterSnapshot,commentPurpose:target.block.aiConfig?.commentPurpose||"auto"};status="AI下書きの反映先を選択済み";render()});
window.addEventListener("numeria:ai-draft-ready",event=>{let detail=event.detail||{},target=detail.targetBlockId||detail.blockId||window.NumeriaBlockEditorAiTarget?.blockId;if(!target)return;let found=locateBlock(target);if(!found||found.block.type!=="ai-text")return;found.block.aiConfig={...(found.block.aiConfig||{}),generationStatus:"draft-ready",generationId:String(detail.generationId||""),pendingDraft:String(detail.output||"").trim(),characterSnapshot:detail.characterSnapshot||window.NumeriaBlockEditorAiTarget?.characterSnapshot||data.characterSnapshot};remember();status="AI下書きを確認待ちで保存しました";render()});
function locateBlock(blockId){
  for(const page of data.pages)for(const region of page.layoutRegions)for(let column=0;column<region.columnBlocks.length;column++){let index=region.columnBlocks[column].findIndex(block=>block.blockId===blockId);if(index>=0)return{page,region,column,index,block:region.columnBlocks[column][index]}}
  return null
}
function pageSelectionFor(definition){
  return data.pageSelection.find(item=>item.pageDefinitionId===definition.pageDefinitionId)||{pageDefinitionId:definition.pageDefinitionId,pageInstanceId:`page_${definition.pageDefinitionId}`,title:definition.title,visible:definition.tier==="basic",order:Math.max(0,pageDefinitions.findIndex(item=>item.pageDefinitionId===definition.pageDefinitionId)),customComment:{visible:true,content:""}}
}
function ensurePageSelection(pageDefinitionId){
  let selection=data.pageSelection.find(item=>item.pageDefinitionId===pageDefinitionId);if(selection)return selection;
  const definition=pageDefinitions.find(item=>item.pageDefinitionId===pageDefinitionId);if(!definition)return null;selection=pageSelectionFor(definition);data.pageSelection.push(selection);return selection
}
function ensureFixedPage(pageDefinitionId){
  let page=data.pages.find(item=>item.pageDefinitionId===pageDefinitionId);if(page)return page;
  const definition=pageDefinitions.find(item=>item.pageDefinitionId===pageDefinitionId),selection=ensurePageSelection(pageDefinitionId);if(!definition||!selection)return null;
  page=makePage(selection.title||definition.title,"fixed");page.pageDefinitionId=pageDefinitionId;page.methodKey=data.selectedDivination;
  const firstFree=data.pages.findIndex(isFreePage),insertionIndex=firstFree<0?data.pages.length:firstFree;data.pages.splice(insertionIndex,0,page);return page
}
function setPageVisibility(pageDefinitionId,visible){
  const selection=ensurePageSelection(pageDefinitionId);if(!selection)return;
  selection.visible=visible;if(visible)ensureFixedPage(pageDefinitionId);remember();status=visible?"ページをONにしました":"ページをOFFにしました（内容は保持されます）";render()
}
function setPageDefinitionTitle(pageDefinitionId,title){
  const definition=pageDefinitions.find(item=>item.pageDefinitionId===pageDefinitionId);if(!definition)return;
  const selection=ensurePageSelection(pageDefinitionId);if(!selection)return;selection.title=String(title||"").trim()||definition.title;
  data.pages.filter(page=>page.pageDefinitionId===pageDefinitionId).forEach(page=>{let titleBlock=page.layoutRegions.flatMap(region=>region.columnBlocks.flat()).find(block=>block.type==="page-title");if(titleBlock)titleBlock.content=selection.title;else page.layoutRegions[0].columnBlocks[0].unshift(makeBlock("page-title",selection.title))});remember();status="ページタイトルを変更しました";render()
}
function setPageComment(pageDefinitionId,update){
  const selection=ensurePageSelection(pageDefinitionId);if(!selection)return;selection.customComment={visible:true,content:"",...(selection.customComment||{}),...update};if(selection.customComment.visible!==false&&String(selection.customComment.content||"").trim())ensureFixedPage(pageDefinitionId);data.pages.filter(page=>page.pageDefinitionId===pageDefinitionId).forEach(page=>syncReportPageCommentBlocks(page,selection,makeBlock));remember();status=selection.customComment.visible?"独自コメントを保存しました":"独自コメントをOFFにしました（内容は保持されます）";render()
}
function orderedDefinitions(definitions){
  return definitions.map((definition,index)=>({definition,index,order:pageSelectionFor(definition).order})).sort((left,right)=>left.order-right.order||left.index-right.index).map(item=>item.definition)
}
function movePageDefinition(pageDefinitionId,direction){
  const definition=pageDefinitions.find(item=>item.pageDefinitionId===pageDefinitionId);if(!definition)return;
  const ordered=orderedDefinitions(pageDefinitions),from=ordered.findIndex(item=>item.pageDefinitionId===pageDefinitionId),to=from+(direction<0?-1:1);if(from<0||to<0||to>=ordered.length)return;
  const selections=ordered.map(item=>ensurePageSelection(item.pageDefinitionId));
  [selections[from],selections[to]]=[selections[to],selections[from]];selections.forEach((selection,index)=>selection.order=index);remember();status="ページ順序を変更しました";render()
}
function renderDefinitionRow(definition){
  const selection=pageSelectionFor(definition),comment=selection.customComment||{visible:true,content:""},availability=assessReportPageAvailability(definition,confirmedResultSource());
  return `<details data-page-definition-id="${esc(definition.pageDefinitionId)}" data-renderer-type="${esc(definition.rendererType)}" class="${availability.available?"":"nbe-page-unavailable"}"><summary><label><input type="checkbox" data-page-visibility="${esc(definition.pageDefinitionId)}" ${selection.visible?"checked":""}>${esc(definition.pageDefinitionId)} · ${esc(selection.title||definition.title)}</label><span><small>出力順 ${Number(selection.order)+1}</small><button type="button" data-page-definition-up="${esc(definition.pageDefinitionId)}" aria-label="${esc(definition.title)}を前へ">↑</button><button type="button" data-page-definition-down="${esc(definition.pageDefinitionId)}" aria-label="${esc(definition.title)}を後へ">↓</button></span></summary>${availability.available?"":`<strong role="alert">発行不可：${esc(availability.reason)}</strong>`}<label>表示タイトル<input data-page-definition-title="${esc(definition.pageDefinitionId)}" value="${esc(selection.title||definition.title)}"></label><label><input type="checkbox" data-page-comment-visibility="${esc(definition.pageDefinitionId)}" ${comment.visible!==false?"checked":""}>独自コメントを掲載</label><label>独自コメント<textarea data-page-comment="${esc(definition.pageDefinitionId)}">${esc(comment.content||"")}</textarea></label><small>元の定義：${esc(definition.title)}<br>表示タイプ：${esc(definition.rendererLabel)}（${esc(definition.rendererType)}）<br>図表：${esc(definition.diagramSpecification)}<br>条件：${esc(definition.availabilityCondition)}</small></details>`
}
function renderDefinitionCatalog(definitions){
  const rows=items=>items.map(renderDefinitionRow).join("");
  const view=buildReportPageCatalogView(definitions);
  const basic=orderedDefinitions(view.basic);
  const additional=orderedDefinitions(view.additional);
  return `<section data-page-tier="basic"><h4>基本ページ（${basic.length}）</h4>${rows(basic)}</section>${additional.length?`<details data-page-tier="additional"><summary>追加ページ・Pro（${additional.length}）</summary>${rows(additional)}</details>`:""}`
}
function renderFixedPageVisualSlot(page){
  const definition=pageDefinitions.find(item=>item.pageDefinitionId===page?.pageDefinitionId);if(!definition)return "";
  if(!definition.visualRequired)return "";
  return `<section data-report-visual-slot>${renderReportPageFigures(definition,confirmedResultSource())}</section>`;
}
function decorateEditor(){
  if(!document.querySelector("[data-report-figure-css]")){const style=document.createElement("style");style.dataset.reportFigureCss="1";style.textContent=REPORT_FIGURE_CSS;document.head.append(style)}
  if(!root?.classList.contains("open"))return;
  const settings=root.querySelector(".nbe-settings");
  if(settings&&data.selectedDivination==="four-pillars"&&!settings.querySelector("[data-bazi-input-form]")){
    const form=document.createElement("section");form.dataset.baziInputForm="1";settings.append(form);mountFourPillarsInputForm(form,{getDefinitions:()=>pageDefinitions,getLayout:()=>window.NumeriaReportTemplate?.read?.().layoutId||"standard",...(window.NumeriaNavigation?.getRole?.()==="admin"?{getAdminDefinitions:async()=>{const response=await fetch("/api/admin/four-pillars-draft-definitions",{headers:await headers()}),body=await response.json();if(!response.ok||body.previewOnly!==true||body.publicationAllowed!==false||!Array.isArray(body.definitions))throw Error("ADMIN_PREVIEW_UNAVAILABLE");return body.definitions;}}:{})});
  }
  if(settings&&data.selectedDivination==="nine-star-ki"&&!settings.querySelector("[data-kigaku-input-form]")){
    const form=document.createElement("section");form.dataset.kigakuInputForm="1";settings.append(form);mountKigakuInputForm(form);
  }
  if(settings&&data.selectedDivination==="numerology"&&!settings.querySelector("[data-numerology-calculation-preview]")){
    const preview=document.createElement("section");preview.dataset.numerologyCalculationPreview="1";
    preview.innerHTML=`<h3>数秘術の計算プレビュー</h3><div data-numerology-name-form></div><div data-numerology-review-form></div><p data-numerology-result-readiness role="status"></p><div data-numerology-calculation-values></div>`;
    const refreshReview=mountNumerologyReviewForm(preview.querySelector("[data-numerology-review-form]"),{getSnapshot:()=>window.NumeriaNavigation?.getReadingSnapshot?.(),getHeaders:headers,fetcher:(...args)=>fetch(...args),onApproval:approval=>{window.NumeriaNumerologyResultApproval=approval;refresh()}});
    const refresh=()=>{const snapshot=window.NumeriaNavigation?.getReadingSnapshot?.();preview.querySelector("[data-numerology-calculation-values]").innerHTML=renderNumerologyCalculationPreview(numerologyPageDataFromReading(snapshot),pageDefinitions);preview.querySelector("[data-numerology-result-readiness]").textContent=adaptNumerologyConfirmedResult(snapshot,window.NumeriaNumerologyResultApproval).reason;refreshNumerologyResultBlocks()};
    refresh();mountNumerologyNameForm(preview.querySelector("[data-numerology-name-form]"),()=>{refresh();refreshReview()});
    settings.append(preview);
  }
  if(settings&&!settings.querySelector("[data-v3-divination-visuals]")){
    const gallery=document.createElement("section");gallery.dataset.v3DivinationVisuals="1";gallery.className="nbe-divination-visuals";
    gallery.innerHTML=`<h3>対応予定の占術ビジュアル</h3><p>結果スキーマが接続されるまで、鑑定結果の代わりには表示しません。</p>${Object.entries(DIVINATION).filter(([,item])=>item.visual).map(([,item])=>`<figure><img src="${item.visual}" alt="${esc(item.label)}の構成イメージ"><figcaption>${esc(item.label)} · 準備中</figcaption></figure>`).join("")}`;
    settings.append(gallery);
  }
  if(settings&&!settings.querySelector("[data-v3-page-definitions]")){
    const catalog=document.createElement("section");catalog.dataset.v3PageDefinitions="1";catalog.className="nbe-page-definitions";
    catalog.innerHTML=`<h3>利用可能なページ定義（${pageDefinitions.length}件）</h3><p>${esc(pageDefinitionsPlan)}プラン · 結果が確定した場合のみ追加できます。</p>${pageDefinitions.length?renderDefinitionCatalog(pageDefinitions):"<small>ページ定義を読み込めませんでした。</small>"}`;
    catalog.querySelectorAll("[data-page-visibility]").forEach(input=>input.onchange=()=>setPageVisibility(input.dataset.pageVisibility,input.checked));
    catalog.querySelectorAll("[data-page-definition-title]").forEach(input=>input.onchange=()=>setPageDefinitionTitle(input.dataset.pageDefinitionTitle,input.value));
    catalog.querySelectorAll("[data-page-comment-visibility]").forEach(input=>input.onchange=()=>setPageComment(input.dataset.pageCommentVisibility,{visible:input.checked}));
    catalog.querySelectorAll("[data-page-comment]").forEach(input=>input.onchange=()=>setPageComment(input.dataset.pageComment,{content:input.value}));
    catalog.querySelectorAll("[data-page-definition-up]").forEach(button=>button.onclick=event=>{event.preventDefault();movePageDefinition(button.dataset.pageDefinitionUp,-1)});
    catalog.querySelectorAll("[data-page-definition-down]").forEach(button=>button.onclick=event=>{event.preventDefault();movePageDefinition(button.dataset.pageDefinitionDown,1)});
    settings.append(catalog);
  }
  if(settings&&!settings.querySelector("[data-v3-format-backups]")&&backups.length){
    const panel=document.createElement("section");panel.dataset.v3FormatBackups="1";panel.className="nbe-format-backups";panel.innerHTML=`<h3>保存世代を復元</h3><p>復元前の内容も保存世代として残ります。</p>${backups.map(backup=>`<button type="button" data-restore-backup="${esc(backup.backupId)}">${esc(new Date(backup.createdAt).toLocaleString("ja-JP"))} · rev ${Number(backup.revision||0)}</button>`).join("")}`;
    panel.querySelectorAll("[data-restore-backup]").forEach(button=>button.onclick=()=>restoreBackup(button.dataset.restoreBackup));settings.append(panel);
  }
  const pagePane=root.querySelector(".nbe-pages");
  const pageHeading=pagePane?.querySelector("h2");
  if(pageHeading&&!pageHeading.querySelector("[data-v3-page-limit]")){let limit=document.createElement("small");limit.dataset.v3PageLimit="1";limit.textContent=` 自由 ${data.pages.filter(isFreePage).length}/${pageLimit}`;pageHeading.append(limit)}
  const fixedPage=isFixedPage(current()),freePage=isFreePage(current()),addPageButton=pagePane?.querySelector("[data-add-page]"),deletePage=pagePane?.querySelector("[data-delete-page]");
  if(addPageButton&&addPageButton.textContent!=="自由ページを追加")addPageButton.textContent="自由ページを追加";
  if(deletePage){if(deletePage.textContent!=="自由ページを削除")deletePage.textContent="自由ページを削除";deletePage.disabled=!freePage}
  const titleField=root.querySelector("[data-title]");if(titleField){titleField.disabled=fixedPage||!current();titleField.title=fixedPage?"固定ページのタイトルはページ台帳から変更します":""}
  const copyPage=pagePane?.querySelector("[data-copy-page]");
  if(copyPage){if(copyPage.textContent!=="自由ページを複製")copyPage.textContent="自由ページを複製";copyPage.disabled=!freePage;if(!copyPage.dataset.v3PageLimitBound){copyPage.dataset.v3PageLimitBound="1";const copy=copyPage.onclick;copyPage.onclick=()=>{if(!isFreePage(current()))return;if(data.pages.filter(isFreePage).length>=pageLimit){status=`このプランでは自由ページは${pageLimit}件までです`;render();return}copy()}}}
  if(fixedPage){const titleBlock=current().layoutRegions.flatMap(region=>region.columnBlocks.flat()).find(block=>block.type==="page-title"),titleSection=titleBlock&&root.querySelector(`[data-block-id="${titleBlock.blockId}"]`);titleSection?.querySelectorAll("input,textarea,button").forEach(control=>control.disabled=true)}
  if(fixedPage&&!root.querySelector("[data-report-visual-slot]")){const titleBlock=current().layoutRegions.flatMap(region=>region.columnBlocks.flat()).find(block=>block.type==="page-title"),titleSection=titleBlock&&root.querySelector(`[data-block-id="${titleBlock.blockId}"]`),visualSlot=renderFixedPageVisualSlot(current());if(titleSection&&visualSlot)titleSection.insertAdjacentHTML("afterend",visualSlot)}
  if(pagePane&&!pagePane.querySelector("[data-v3-page-order]")){
    const controls=document.createElement("div");controls.dataset.v3PageOrder="1";controls.className="nbe-page-order";controls.innerHTML="<button type=button data-page-up>ページを前へ</button><button type=button data-page-down>ページを後へ</button>";
    controls.querySelector("[data-page-up]").onclick=()=>moveEditorPage(-1);
    controls.querySelector("[data-page-down]").onclick=()=>moveEditorPage(1);
    pagePane.append(controls);
  }
  root.querySelectorAll(".nbe-block").forEach(section=>{
    if(section.querySelector("[data-v3-block-move]"))return;
    const blockId=section.querySelector("[data-edit]")?.dataset.edit;
    if(!blockId)return;
    const actions=document.createElement("span");actions.dataset.v3BlockMove="1";actions.innerHTML="<button type=button data-block-up aria-label=上へ移動>↑</button><button type=button data-block-down aria-label=下へ移動>↓</button><button type=button data-block-column aria-label=反対列へ移動>⇄</button><button type=button data-block-page aria-label=次ページへ移動>次頁</button>";
    const locate=()=>locateBlock(blockId);
    actions.querySelector("[data-block-up]").onclick=()=>{let x=locate();if(!x||x.index===0)return;let list=x.region.columnBlocks[x.column];[list[x.index-1],list[x.index]]=[list[x.index],list[x.index-1]];remember();render()};
    actions.querySelector("[data-block-down]").onclick=()=>{let x=locate();if(!x||x.index===x.region.columnBlocks[x.column].length-1)return;let list=x.region.columnBlocks[x.column];[list[x.index+1],list[x.index]]=[list[x.index],list[x.index+1]];remember();render()};
    actions.querySelector("[data-block-column]").onclick=()=>{let x=locate();if(!x||x.region.columns!==2)return;let destination=x.column===0?1:0;x.region.columnBlocks[x.column].splice(x.index,1);x.region.columnBlocks[destination].push(x.block);remember();render()};
    actions.querySelector("[data-block-page]").onclick=()=>{let x=locate();if(!x)return;let destination=adjacentEditorPage(x.page.pageId,1);if(!destination){if(data.pages.filter(isFreePage).length>=pageLimit){status=`このプランでは自由ページは${pageLimit}件までです`;render();return}destination=makePage(`自由ページ ${data.pages.filter(isFreePage).length+1}`);data.pages.push(destination)}x.region.columnBlocks[x.column].splice(x.index,1);destination.layoutRegions[0].columnBlocks[0].push(x.block);selected=destination.pageId;remember();render()};
    section.querySelector(".nbe-meta span:last-child")?.prepend(actions);
  });
  root.querySelectorAll(".nbe-ai").forEach(section=>{
    if(section.querySelector("[data-v3-ai-config]"))return;
    const blockId=section.querySelector("[data-edit]")?.dataset.edit,found=blockId&&locateBlock(blockId);if(!found)return;
    const config=found.block.aiConfig||{};
    const panel=document.createElement("details");panel.dataset.v3AiConfig="1";panel.className="nbe-ai-config";panel.innerHTML=`<summary>AIの参照設定</summary><label>参照ブロックID（カンマ区切り）<input data-ai-source-blocks value="${esc((config.sourceBlockIds||[]).join(","))}"></label><label>参照データキー（カンマ区切り）<input data-ai-source-data value="${esc((config.sourceDataKeys||[]).join(","))}"></label><label>自由指示<textarea data-ai-instruction>${esc(config.customInstruction||"")}</textarea></label><small>確定済みの鑑定結果のみを参照します。AIは数値・カード・正逆を変更しません。</small>`;
    if(config.pendingDraft){let review=document.createElement("section");review.className="nbe-ai-draft-review";review.innerHTML=`<strong>AI下書き（確認待ち）</strong><p>${esc(config.pendingDraft)}</p><button type="button" data-ai-adopt>この下書きを採用</button><button type="button" data-ai-discard>破棄</button>`;review.querySelector("[data-ai-adopt]").onclick=()=>{let target=locateBlock(blockId);if(!target)return;target.block.content=config.pendingDraft;target.block.aiConfig={...target.block.aiConfig,pendingDraft:"",generationStatus:"adopted"};remember();status="AI下書きを採用しました";render()};review.querySelector("[data-ai-discard]").onclick=()=>{let target=locateBlock(blockId);if(!target)return;target.block.aiConfig={...target.block.aiConfig,pendingDraft:"",generationStatus:"discarded"};remember();status="AI下書きを破棄しました";render()};panel.append(review)}
    const saveConfig=()=>{let target=locateBlock(blockId);if(!target)return;let split=selector=>String(panel.querySelector(selector).value||"").split(",").map(value=>value.trim()).filter(Boolean);target.block.aiConfig={...target.block.aiConfig,sourceBlockIds:split("[data-ai-source-blocks]"),sourceDataKeys:split("[data-ai-source-data]"),customInstruction:panel.querySelector("[data-ai-instruction]").value};remember()};
    panel.querySelectorAll("input,textarea").forEach(field=>field.addEventListener("input",saveConfig));section.append(panel);
  });
}
new MutationObserver(decorateEditor).observe(document.documentElement,{childList:true,subtree:true});
window.addEventListener("beforeunload",event=>{if(!root?.classList.contains("open")||!dirty)return;event.preventDefault();event.returnValue="未保存の鑑定書フォーマットがあります。";return event.returnValue});
function close(){root.classList.remove("open");document.body.style.overflow=""}function open(){if(!root){root=document.createElement("section");document.body.append(root)}document.body.style.overflow="hidden";render();load()}
window.NumeriaBlockEditorPrintToPdf=()=>{if(!root?.classList.contains("open"))open();print()};
let css=document.createElement("style");css.textContent=`#numeria-block-launch{display:grid;gap:4px;width:100%;margin:12px 0;padding:15px;border:1px solid #d7bd7c;border-radius:12px;background:#fffaf1;color:#271d39;text-align:left;font:inherit}.numeria-block-editor{position:fixed;inset:0;z-index:99999;display:none;background:#eee9e1;color:#251d38;font:14px system-ui}.numeria-block-editor.open{display:block}.numeria-block-editor header{display:flex;align-items:center;gap:8px;padding:10px 18px;background:#241b3a;color:#fff}.numeria-block-editor header div{margin-right:auto}.numeria-block-editor header strong,.numeria-block-editor header small{display:block}.numeria-block-editor button,.numeria-block-editor select,.numeria-block-editor input{font:inherit}.numeria-block-editor main{display:grid;grid-template-columns:210px minmax(0,1fr) 210px;gap:14px;height:calc(100vh - 58px);padding:14px;box-sizing:border-box;overflow:auto}.nbe-pages,.nbe-settings{align-self:start;display:grid;gap:7px;padding:13px;border-radius:10px;background:#fffaf2}.nbe-settings [data-bazi-input-form]{display:grid;gap:12px;min-width:0;font-size:13px;line-height:1.5}.nbe-settings [data-bazi-input-form] h3,.nbe-settings [data-bazi-input-form] h4,.nbe-settings [data-bazi-input-form] p{margin:0}.nbe-settings [data-bazi-input-form] fieldset{display:grid;gap:10px;min-width:0;margin:0;padding:10px;border:1px solid #d6cbbb;border-radius:8px}.nbe-settings [data-bazi-input-form] label{display:grid;gap:4px;min-width:0}.nbe-settings [data-bazi-input-form] label:has(input[type=checkbox]){display:flex;align-items:flex-start;gap:6px}.nbe-settings [data-bazi-input-form] input:not([type=checkbox]),.nbe-settings [data-bazi-input-form] select{display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box;padding:6px;border:1px solid #c5baa9;border-radius:4px;background:#fff}.nbe-settings [data-bazi-input-form] input[readonly]{background:#f0ece6}.nbe-settings [data-bazi-input-form] button{padding:9px;border:1px solid #b2a088;border-radius:6px;background:#eee1c8;white-space:normal;cursor:pointer}.nbe-settings [data-bazi-result] ul{margin:8px 0;padding-left:20px}.nbe-settings [data-bazi-status]{color:#665037;overflow-wrap:anywhere}.nbe-pages h2,.nbe-settings h2{margin:0;font-size:15px}.nbe-pages button{min-height:36px;text-align:left}.nbe-pages .active{background:#eee1c8}.nbe-toolbar{display:flex;gap:8px;align-items:center;max-width:794px;margin:0 auto 10px}.nbe-a4{width:min(794px,100%);min-height:1123px;margin:auto;padding:64px;box-sizing:border-box;background:#fff;box-shadow:0 3px 16px #0002}.nbe-region{display:grid;gap:22px;margin-bottom:24px}.cols-1{grid-template-columns:1fr}.cols-2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.ratio-40-60{grid-template-columns:2fr 3fr}.ratio-60-40{grid-template-columns:3fr 2fr}.nbe-column{min-width:0}.nbe-block{padding:6px;border:1px solid transparent}.nbe-block:focus-within{border-color:#d6bd86;background:#fffdf8}.nbe-meta{display:flex;color:#8a765d;font-size:10px}.nbe-meta span:last-child{margin-left:auto}.nbe-meta button{border:0;background:transparent}.nbe-block input,.nbe-block textarea{width:100%;box-sizing:border-box;border:0;background:transparent;color:inherit;font:inherit}.nbe-block textarea{min-height:88px;resize:vertical;line-height:1.7}.nbe-page-title input{font:700 28px Georgia;text-align:center}.nbe-heading input{font-size:18px;font-weight:800}.nbe-ai{border-left:3px solid #c6a057}.nbe-report-visual-slot{display:grid;gap:6px;min-height:150px;margin:12px 6px 20px;padding:24px;border:1px solid #d6bd86;border-radius:12px;background:#fffaf2;text-align:center;place-content:center}.nbe-report-visual-slot strong{font:700 18px Georgia,serif}.nbe-report-visual-slot span,.nbe-report-visual-slot small{display:block}.nbe-report-visual-slot.is-unavailable{border-style:dashed;color:#745f46;background:#faf7f1}.nbe-insert{height:18px;display:grid;place-items:center;opacity:.3}.nbe-column:hover>.nbe-insert,.nbe-insert:focus-within{opacity:1}.nbe-insert button{width:25px;height:25px;border:1px dashed #cbb68a;border-radius:50%;background:#fffaf2}.numeria-block-editor nav{display:none}.nbe-sheet{position:absolute;inset:0;display:grid;place-items:end center;background:#0005}.nbe-sheet section{width:min(620px,100%);padding:20px;border-radius:18px 18px 0 0;background:#fffdf8}.nbe-sheet section>button{min-width:44%;min-height:44px;margin:4px}.nbe-sheet [data-dismiss]{float:right;min-width:auto}@media(max-width:760px){.numeria-block-editor header{padding:10px}.numeria-block-editor header button:not([data-close]):not([data-save]){display:none}.numeria-block-editor main{display:block;height:calc(100vh - 110px);padding:8px;overflow:auto}.nbe-pages,.nbe-settings{display:none}.nbe-tab-pages .nbe-pages,.nbe-tab-settings .nbe-settings{display:grid}.nbe-tab-pages .nbe-edit-pane,.nbe-tab-settings .nbe-edit-pane{display:none}.nbe-a4{width:100%;min-height:calc((100vw - 16px)*1.414);padding:clamp(20px,8vw,42px);box-shadow:none}.nbe-region{gap:10px}.cols-2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.numeria-block-editor nav{position:absolute;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;left:10px;right:10px;bottom:calc(8px + env(safe-area-inset-bottom));padding:6px;border-radius:14px;background:#241b3a}.numeria-block-editor nav button{min-height:44px;border:0;border-radius:9px;background:#fffdf8}.nbe-toolbar{position:sticky;top:0;padding:6px;background:#eee9e1}.nbe-toolbar button{min-height:44px}}`;document.head.append(css);
function mount(){let controls=document.querySelector(".settings-page .settings-controls,.tarot-settings-controls");if(!controls||document.getElementById("numeria-block-launch"))return;let b=document.createElement("button");b.id="numeria-block-launch";b.innerHTML="<b>鑑定書フォーマット ブロックエディタ</b><small>ページ・配置・文章をA4プレビューで編集</small>";b.onclick=open;controls.prepend(b)}new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true});document.addEventListener("keydown",e=>{if(!root?.classList.contains("open"))return;if(e.key==="Escape")close();if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="z"){e.preventDefault();e.shiftKey?redo():undo()}});mount()})();
