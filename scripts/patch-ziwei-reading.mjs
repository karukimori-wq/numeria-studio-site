import { readFileSync, writeFileSync } from "node:fs";
const path = "dist/assets/numeria-app-Cckhajir.js";
let source = readFileSync(path, "utf8");
const replace = (before, after) => {
  if (source.split(before).length !== 2) throw Error(`Zi Wei reading anchor: ${before.slice(0, 80)}`);
  source = source.replace(before, after);
};
replace('numeriaNameInputsRef=(0,i.useRef)', 'numeriaZiweiRef=(0,i.useRef)({input:null,edits:{},comments:{}}),numeriaNameInputsRef=(0,i.useRef)');
replace('numerologyNameInputs:normalizeNumerologyNameInputs(numeriaNameInputsRef.current),', 'ziweiInput:l==="zi-wei-dou-shu"?structuredClone(numeriaZiweiRef.current.input):null,ziweiTextEdits:l==="zi-wei-dou-shu"?structuredClone(numeriaZiweiRef.current.edits):{},ziweiPageComments:l==="zi-wei-dou-shu"?structuredClone(numeriaZiweiRef.current.comments):{},numerologyNameInputs:normalizeNumerologyNameInputs(numeriaNameInputsRef.current),');
for (const anchor of ['di=()=>{', 'hi=e=>{']) replace(anchor, anchor + 'numeriaZiweiRef.current={input:null,edits:{},comments:{}};');
replace('let n=t.snapshot;', 'let n=t.snapshot;numeriaZiweiRef.current=n.divination==="zi-wei-dou-shu"?{input:structuredClone(n.ziweiInput||null),edits:structuredClone(n.ziweiTextEdits||{}),comments:structuredClone(n.ziweiPageComments||{})}:{input:null,edits:{},comments:{}};');
replace('Y=(e,t)=>{', 'Y=(e,t)=>{if(t?.snapshotArchiveRef&&t.id){window.NumeriaAppRoutes?.navigate(`/app/readings/${encodeURIComponent(t.id)}`);return;}');
replace('updateNumerologyNames:function(change){', `updateZiweiReading:function(change){
if(l!=="zi-wei-dou-shu"||!change||typeof change!=="object")return{ok:false};
const current=numeriaZiweiRef.current;
numeriaZiweiRef.current={input:change.input!==undefined?structuredClone(change.input):current.input,edits:change.edits!==undefined?structuredClone(change.edits):current.edits,comments:change.comments!==undefined?structuredClone(change.comments):current.comments};
window.dispatchEvent(new CustomEvent("numeria-reading-draft-save-status",{detail:{state:"dirty"}}));return{ok:true};},updateNumerologyNames:function(change){`);
replace('updateNumerologyNames:function(){return call(`updateNumerologyNames`,arguments)}', 'updateZiweiReading:function(){return call(`updateZiweiReading`,arguments)},updateNumerologyNames:function(){return call(`updateNumerologyNames`,arguments)}');
replace('(0,Z.jsx)(`p`,{children:W.description}),', '(0,Z.jsx)(`p`,{children:W.description}),l==="zi-wei-dou-shu"&&(0,Z.jsx)(NumeriaZiweiInput,{},Dn||zt),');
// The old screen estimated nine-palace placeholders from a Gregorian month.
// Zi Wei now uses the explicit saved-input route and never calls that estimator.
replace('wr=l!==`nine-star-ki`', 'wr=l!=="zi-wei-dou-shu"&&l!==`nine-star-ki`');
replace('Mr=Cr?', 'Mr=Cr&&l!=="zi-wei-dou-shu"?');
replace('Pr=et&&Cr?', 'Pr=et&&Cr&&l!=="zi-wei-dou-shu"?');
for (const label of ['出生時刻', '出生地']) replace('l!==`nine-star-ki`&&(0,Z.jsxs)(`label`,{children:[`'+label+'`', 'l!=="zi-wei-dou-shu"&&l!==`nine-star-ki`&&(0,Z.jsxs)(`label`,{children:[`'+label+'`');
replace('onClick:()=>re(`preview`),children:`次へ →`', 'onClick:()=>{if(l==="zi-wei-dou-shu"){document.querySelector("[data-zw-preview]")?.click();return}re(`preview`)},children:`次へ →`');
replace('Ji=async()=>{', 'Ji=async()=>{if(l==="zi-wei-dou-shu"){Gt("紫微斗数は保存内容のページ確認から内容を確認してください。正式PDFは承認済みの結果が必要です。");return}');
replace('statusNote:`旧暦変換・命盤作成・主星配置の計算を追加予定です。`', 'statusNote:`出生入力を保存して、命盤・大限・流年と登録解説を確認できます。`');
source += '\nfunction NumeriaZiweiInput(){const ref=i.useRef(null);i.useEffect(()=>{const timer=setTimeout(()=>{if(ref.current)mountZiweiInputForm(ref.current)},0);return()=>clearTimeout(timer)},[]);return Z.jsx("section",{ref,className:"reading-panel"})}\n';
writeFileSync(path, source);
console.log("Zi Wei explicit input, edited copy and comments connected to save/restore/reset.");
