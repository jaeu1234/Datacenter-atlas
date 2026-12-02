#!/usr/bin/env node
/* 브라우저 없이 계산 로직을 검증한다.
   DOM·Leaflet 을 최소 스텁으로 대체해 앱 전체를 실제로 평가한 뒤 selfTest() 를 실행한다.
   구문만 맞고 실행이 안 되는 상태를 잡기 위한 장치다. */
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..');
// 파일 순서는 build.js 에만 적는다 — 테스트가 실제 빌드와 똑같은 코드를 검사하도록.
const {concatScript}=require(path.join(ROOT,'build.js'));
const script=concatScript();

const noop=()=>{};
const el=()=>({ style:{setProperty:noop}, dataset:{}, classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},
  addEventListener:noop, removeEventListener:noop, appendChild:noop, insertAdjacentHTML:noop, removeChild:noop,
  insertBefore:noop, firstChild:null, nextSibling:null, contains:()=>false, getClientRects:()=>[],
  setAttribute:noop, getAttribute:()=>null, querySelector:()=>el(), querySelectorAll:()=>[],
  getBoundingClientRect:()=>({left:0,top:0,width:800,height:600}), textContent:'', innerHTML:'',
  scrollIntoView:noop, click:noop, focus:noop, value:'', closest:()=>el() });
const layer=()=>({ on:()=>layer(), off:()=>layer(), addTo:()=>layer(), removeLayer:noop, addLayer:noop,
  clearLayers:noop, bringToBack:noop, bringToFront:noop, setStyle:noop, setZIndexOffset:noop, getElement:()=>null });
global.window={addEventListener:noop, location:{search:'',href:'file:///x',hash:''}};
global.document={ getElementById:()=>el(), querySelector:()=>el(), querySelectorAll:()=>[],
  createElement:()=>el(), createDocumentFragment:()=>el(), body:el(),
  documentElement:{style:{setProperty:noop}}, addEventListener:noop };
global.location=global.window.location;
global.navigator={clipboard:{writeText:async()=>{}}};
global.localStorage={getItem:()=>null,setItem:noop};
global.requestAnimationFrame=f=>{f();return 1;}; global.cancelAnimationFrame=noop;
global.setTimeout=()=>0; global.setInterval=()=>0; global.clearInterval=noop;
global.fetch=async()=>({ok:false,status:0,json:async()=>[]});
global.L={ map:()=>({ on:noop,setView:noop,getZoom:()=>3,getSize:()=>({x:800,y:600}),
    invalidateSize:noop,setMinZoom:noop,setZoom:noop,panTo:noop,flyTo:noop,fitBounds:noop,
    hasLayer:()=>false,removeLayer:noop,addLayer:noop,zoomIn:noop,zoomOut:noop,
    containerPointToLatLng:()=>({lat:0,lng:0}) }),
  tileLayer:()=>layer(), layerGroup:()=>layer(), marker:()=>layer(), rectangle:()=>layer(),
  divIcon:()=>({}), canvas:()=>({}), point:(a,c)=>({x:a,y:c}), latLngBounds:()=>({}),
  DomEvent:{disableClickPropagation:noop, disableScrollPropagation:noop} };

let api;
try{
  api = new Function(script + '\nreturn {selfTest, ranked, RANKED_SET, SITES, GROUPS, FKEYS};')();
  console.log('✔ 앱 전체 평가 성공 (초기화 시 참조 오류 없음)\n');
}catch(e){
  console.error('✘ 실행 오류:', e.message);
  console.error(e.stack.split('\n').slice(1,3).join('\n'));
  process.exit(1);
}

/* ---- 데이터 스키마 검증 ----
   좌표·점수는 리터럴로 손으로 입력되므로, 오타(위경도 뒤바뀜, 범위 밖 점수 등)를
   빌드 시점에 잡아낸다. */
function validateData(api){
  const errs=[];
  api.SITES.forEach((s,i)=>{
    const tag=`SITES[${i}] (${s.co||'?'} ${s.pl||'?'})`;
    if(typeof s.co!=='string' || !s.co) errs.push(`${tag}: co 누락`);
    if(typeof s.pl!=='string' || !s.pl) errs.push(`${tag}: pl 누락`);
    if(typeof s.ct!=='string' || !s.ct) errs.push(`${tag}: ct 누락`);
    if(typeof s.lat!=='number' || s.lat< -90 || s.lat>90) errs.push(`${tag}: lat 범위 밖(${s.lat})`);
    if(typeof s.lng!=='number' || s.lng< -180 || s.lng>180) errs.push(`${tag}: lng 범위 밖(${s.lng})`);
  });
  api.RANKED_SET.forEach((c,i)=>{
    const tag=`RANKED_SET[${i}] (${c.n||'?'})`;
    if(typeof c.n!=='string' || !c.n) errs.push(`${tag}: n 누락`);
    // 16개 지표는 이제 원자료(¢/kWh, 분/년, ℃, km 등)라 값의 범위가 저마다 달라
    // 0~100 하나로 묶어 검사할 수 없다 — 유효한 유한수인지만 확인한다.
    api.FKEYS.forEach(k=>{
      const v=c[k];
      if(typeof v!=='number' || !isFinite(v)) errs.push(`${tag}: ${k} 값이 유효하지 않음(${v})`);
    });
  });
  return errs;
}
const dataErrs = validateData(api);
if(dataErrs.length){
  console.error(`✘ 데이터 검증 실패 (${dataErrs.length}건)`);
  dataErrs.slice(0,20).forEach(e=>console.error('  - '+e));
  if(dataErrs.length>20) console.error(`  ... 외 ${dataErrs.length-20}건`);
  process.exit(1);
}
console.log(`✔ 데이터 검증 통과 (SITES ${api.SITES.length} · RANKED_SET ${api.RANKED_SET.length})\n`);

/* ---- 실측값 보존 ----
   나라 항목에 직접 적은 지표 값이 추정 단계에 덮어쓰이지 않는지 확인한다. 탐구 보고서용으로
   실측값을 채워 넣는 것이 이 데이터 구조의 목적이라, 덮어쓰기는 조용하지만 치명적인 회귀다. */
function checkGivenValues(){
  const anchor="{n:'노르웨이',rank:1,";
  if(!script.includes(anchor)) return ['노르웨이 항목을 찾지 못해 검사할 수 없음'];
  const injected=script.replace(anchor, anchor+"humidity:78,quakes:4,freecool:55,dcDensity:9,");
  const t=new Function(injected+'\nreturn {RANKED_SET, DATA, dataStatus};')();
  const no=t.RANKED_SET.find(c=>c.n==='노르웨이');
  const errs=[];
  [['humidity',78],['quakes',4],['freecool',55],['dcDensity',9]].forEach(([k,v])=>{
    if(no[k]!==v) errs.push(`${k}: 입력 ${v} → ${no[k]} 로 바뀜`);
  });
  // 실측 외기냉각 값은 기온을 다시 설정해도(실시간 기온 등) 유지돼야 한다
  t.DATA.filter(c=>c.n==='노르웨이').forEach(c=>{ if(c.freecool!==55) errs.push(`내륙 기준점 freecool ${c.freecool}`); });
  if(t.dataStatus.humidity.status!=='real') errs.push('데이터 연동 표에 humidity 가 실측으로 표시되지 않음');
  // 입력하지 않은 지표는 여전히 추정값으로 채워져야 한다
  if(typeof no.wgi!=='number') errs.push('입력하지 않은 wgi 가 채워지지 않음');
  return errs;
}
const givenErrs=checkGivenValues();
if(givenErrs.length){
  console.error('✘ 실측값 보존 검사 실패');
  givenErrs.forEach(e=>console.error('  - '+e));
  process.exit(1);
}
console.log('✔ 직접 입력한 실측값이 추정값에 덮어쓰이지 않음\n');

const r = api.selfTest();
console.log(`\n국가 ${api.RANKED_SET.length} · 데이터센터 ${api.SITES.length} · 지도 마커 ${api.GROUPS.length}`);
process.exit(r.fail ? 1 : 0);
