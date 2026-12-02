/* ============ 4. 지도 ============ */
const map = L.map('map',{zoomControl:false,worldCopyJump:true,minZoom:0,maxZoom:12,
  zoomSnap:0.5,zoomDelta:0.5,wheelPxPerZoomLevel:90,
  maxBounds:[[-85,-Infinity],[85,Infinity]],maxBoundsViscosity:0.8,
  // '동작 줄이기'를 켠 사람에게는 확대·축소·타일 전환을 애니메이션 없이 바로 보여 준다
  ...(reducedMotion()?{zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false}:{})});

function coverZoom(){
  const s = map.getSize();
  return Math.max(0, Math.ceil(Math.max(Math.log2(Math.max(s.x,1)/256), Math.log2(Math.max(s.y,1)/256))*2)/2);
}
function goHome(){ map.invalidateSize(); const z=coverZoom(); map.setMinZoom(z); map.setView([20,10],z,{animate:false}); }
goHome(); window.addEventListener('load',goHome); setTimeout(goHome,300);
window.addEventListener('resize',()=>{ map.invalidateSize(); const z=coverZoom(); map.setMinZoom(z);
  if(map.getZoom()<z) map.setZoom(z); });

const TILES = [
  {name:'단순 지도',labels:false,url:'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
   o:{attribution:'© Esri',maxNativeZoom:16,maxZoom:19}},
  {name:'자연 지형',labels:false,url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}',
   o:{attribution:'© Esri',maxNativeZoom:8,maxZoom:19}},
  {name:'다크 지도',labels:false,url:'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
   o:{attribution:'© Esri',maxNativeZoom:16,maxZoom:19}},
  {name:'표준 지도',labels:true,url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
   o:{attribution:'© OpenStreetMap contributors',maxZoom:19}},
];
// 타일이 실패했을 때 표시할 투명 이미지 (오류가 연쇄되지 않게 한다)
const BLANK_TILE='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
let baseLayer=null, tileIdx=0, switching=false;

function loadTiles(i){
  if(i>=TILES.length) i=0;
  tileIdx=i; switching=false;
  if(baseLayer){ baseLayer.off(); map.removeLayer(baseLayer); }
  const s=TILES[i];
  baseLayer=L.tileLayer(s.url, Object.assign({errorTileUrl:BLANK_TILE}, s.o));
  let err=0, ok=0;
  baseLayer.on('tileload',()=>{
    ok++;
    const mn=document.getElementById('mapNotice');
    if(mn) mn.style.display='none';
  });
  baseLayer.on('tileerror',()=>{
    err++;
    if(ok>0 || switching || err<4) return;
    switching=true;
    baseLayer.off('tileerror');          // 같은 판정이 반복되지 않게 즉시 해제
    // Leaflet 이벤트 처리 중에 레이어를 갈아끼우면 내부 상태가 꼬이므로 다음 틱으로 미룬다
    setTimeout(()=>{
      try{
        if(i+1<TILES.length) loadTiles(i+1);
        else{
          const mn=document.getElementById('mapNotice');
          if(mn) mn.style.display='block';
        }
      }catch(e){ console.warn('[Atlas] 타일 전환 실패:', e && e.message); }
    },0);
  });
  baseLayer.addTo(map); baseLayer.bringToBack();
  if(typeof labelLayer!=='undefined'){ s.labels ? map.removeLayer(labelLayer) : labelLayer.addTo(map); }
  // 어두운 지도에서는 라벨을 밝은 색으로 반전한다
  document.getElementById('map').classList.toggle('dark-map', s.name==='다크 지도');
}

// 한국어 국가 라벨
const MAJOR = new Set(['러시아','중국','미국','캐나다','브라질','호주','인도','아르헨티나','카자흐스탄',
  '그린란드','알제리','사우디아라비아','멕시코','인도네시아','리비아','수단','이란','몽골','일본','대한민국']);
const SMALL = new Set(['북한','대만','싱가포르','캄보디아','라오스','네팔','스리랑카','방글라데시','조지아',
  '이스라엘','요르단','시리아','예멘','오만','아랍에미리트','벨라루스','체코','헝가리','세르비아','크로아티아',
  '불가리아','오스트리아','스위스','벨기에','네덜란드','아일랜드','포르투갈','덴마크','에스토니아','라트비아',
  '리투아니아','튀니지','가나','짐바브웨','보츠와나','나미비아','모잠비크','과테말라','쿠바','우루과이',
  '파라과이','에콰도르','볼리비아','파푸아뉴기니']);
const LABELS = [['대한민국',36.5,127.9],['북한',40,127],['일본',36.2,138.3],['중국',35,103],['몽골',46.9,103.8],
['대만',23.7,121],['베트남',14.1,108.3],['태국',15.9,100.9],['필리핀',12.9,121.8],['인도네시아',-2.5,118],
['말레이시아',4.2,102],['싱가포르',1.35,103.8],['미얀마',21.9,96],['캄보디아',12.6,104.9],['라오스',19.9,102.5],
['인도',22.6,79],['파키스탄',30.4,69.3],['방글라데시',23.7,90.4],['네팔',28.4,84.1],['스리랑카',7.9,80.8],
['카자흐스탄',48,66.9],['우즈베키스탄',41.4,64.6],['아프가니스탄',33.9,67.7],['이란',32.4,53.7],['이라크',33.2,43.7],
['사우디아라비아',24,45.1],['예멘',15.6,48],['오만',21.5,56],['아랍에미리트',24,54],['튀르키예',39,35.2],
['시리아',35,38],['이스라엘',31.4,35],['요르단',31.3,36.5],['조지아',42.3,43.4],['러시아',61.5,90],
['우크라이나',48.4,31.2],['벨라루스',53.7,27.9],['폴란드',52,19.4],['독일',51.2,10.4],['프랑스',46.6,2.2],
['스페인',40,-3.7],['포르투갈',39.5,-8.2],['이탈리아',42.8,12.6],['영국',54,-2.5],['아일랜드',53.2,-8],
['네덜란드',52.2,5.5],['벨기에',50.6,4.6],['스위스',46.8,8.2],['오스트리아',47.6,14.1],['체코',49.8,15.4],
['헝가리',47.1,19.4],['루마니아',45.9,25],['불가리아',42.7,25.4],['그리스',39,22],['세르비아',44.1,20.9],
['크로아티아',45.1,16.4],['노르웨이',62.5,9.5],['스웨덴',62,15.5],['핀란드',63.5,26],['덴마크',56,9.6],
['아이슬란드',64.9,-18.5],['에스토니아',58.7,25.6],['라트비아',56.9,24.7],['리투아니아',55.3,23.9],
['이집트',26.8,30],['리비아',26.5,17.5],['알제리',28.1,2.6],['모로코',31.9,-7.1],['튀니지',34,9.6],
['수단',15.5,30.3],['에티오피아',9.2,39.6],['케냐',0.2,37.9],['탄자니아',-6.4,34.9],['나이지리아',9.1,8.7],
['니제르',17.6,8.1],['차드',15.5,18.7],['말리',17.6,-4],['가나',7.9,-1],['콩고 민주\n공화국',-2.9,23.6],
['앙골라',-11.2,17.9],['나미비아',-22,17.2],['보츠와나',-22.3,24.7],['짐바브웨',-19,29.2],
['남아프리카\n공화국',-29,24.7],['마다가스카르',-18.8,46.9],['모잠비크',-18.7,35.5],['미국',39.5,-98.4],
['캐나다',56.1,-106.3],['멕시코',23.6,-102.5],['과테말라',15.8,-90.2],['쿠바',21.5,-79.5],['브라질',-10.8,-52.9],
['아르헨티나',-35.4,-64.2],['칠레',-33.5,-71],['페루',-9.2,-75],['콜롬비아',4.6,-74.3],['볼리비아',-16.3,-63.6],
['베네수엘라',6.4,-66.6],['파라과이',-23.4,-58.4],['우루과이',-32.5,-55.8],['에콰도르',-1.8,-78.2],
['호주',-25.3,133.8],['뉴질랜드',-41.5,172.8],['파푸아뉴기니',-6.3,143.9],['그린란드',72,-42]];

const tierOf = n => MAJOR.has(n) ? 1 : (SMALL.has(n) ? 3 : 2);
const labelLayer = L.layerGroup().addTo(map);
LABELS.forEach(([n,lat,lng])=>{
  L.marker([lat,lng],{interactive:false,keyboard:false,zIndexOffset:-500,icon:L.divIcon({
    className:'',iconSize:[0,0],iconAnchor:[0,0],
    html:`<div class="country-label" data-tier="${tierOf(n)}">${n.replace(/\n/g,'<br>')}</div>`
  })}).addTo(labelLayer);
});
loadTiles(0);

let labelEls=null;
function labelVis(){
  if(!labelEls) labelEls=Array.from(document.querySelectorAll('.country-label'));
  const z=map.getZoom();
  labelEls.forEach(el=>{
    const t=+el.dataset.tier, min = t===1?0 : t===2?3 : 4.5;
    const hide = z<min, cur = el.style.display==='none';
    if(cur!==hide) el.style.display = hide?'none':'';
  });
}
function labelScale(){
  // 세계 전체를 볼 때도 11px 아래로 줄이지 않는다 — 9.5px 은 마커 사이에서 거의 읽히지 않았다
  const s=Math.max(11,Math.min(15,8+map.getZoom()*0.8));
  document.documentElement.style.setProperty('--label-size',s.toFixed(1)+'px');
}

// 데이터센터 마커 — 점수는 현재 가중치로 실시간 계산한다
const markers={}; let activeId=null;
/* ---- 같은 도시에 여러 지점이 있으면 하나로 묶는다 ----
   프랑크푸르트에는 AWS·Oracle·Equinix 세 곳이 좌표까지 똑같아 그냥 두면
   맨 위 마커 하나만 클릭된다. 25km 이내를 한 묶음으로 만들고 개수를 표시한다. */
const GROUPS=[];
(function buildGroups(){
  const used=new Set();
  SITES.forEach(s=>{
    if(used.has(s.id)) return;
    used.add(s.id);
    const members=[s];
    SITES.forEach(t=>{
      if(used.has(t.id)) return;
      if(hav({lat:s.lat,lng:s.lng},{lat:t.lat,lng:t.lng})<25){ members.push(t); used.add(t.id); }
    });
    GROUPS.push({
      id: GROUPS.length,
      lat: members.reduce((a,x)=>a+x.lat,0)/members.length,
      lng: members.reduce((a,x)=>a+x.lng,0)/members.length,
      sites: members,
    });
  });
  SITES.forEach(s=>{ s._g = GROUPS.findIndex(g=>g.sites.includes(s)); });
})();

// 묶음의 대표 점수는 소속 지점 중 최고점
function groupScore(g){ return Math.max(...g.sites.map(x=>siteEval(x).total)); }
function groupLabel(g){
  const cos=[...new Set(g.sites.map(x=>x.co))].join(', ');
  return `${cos} · ${g.sites[0].pl}, ${g.sites[0].ct} · 적합도 ${Math.round(groupScore(g))}점`;
}
function applyMarkerColor(g){
  const el=document.getElementById(`mk-${g.id}`);
  if(!el) return;
  const s=groupScore(g);
  el.style.color=color(s);
  el.classList.remove('tier-good','tier-mid','tier-bad');
  el.classList.add('tier-'+scoreTier(s));
  const outer=el.closest('.leaflet-marker-icon');
  if(outer) outer.setAttribute('aria-label', groupLabel(g));
}
GROUPS.forEach(g=>{
  const n=g.sites.length;
  const mk=L.marker([g.lat,g.lng],{alt:groupLabel(g),icon:L.divIcon({className:'',iconSize:[16,16],iconAnchor:[8,8],
    html:`<div class="dc-marker${n>1?' multi':''} tier-${scoreTier(groupScore(g))}" id="mk-${g.id}" style="color:${color(groupScore(g))}">
      <div class="ring2"></div><div class="ring"></div><div class="core"></div>
      ${n>1?`<span class="mk-count">${n}</span>`:''}</div>`})}).addTo(map);
  mk.on('click',()=>openGroup(g.id));
  mk.on('add',()=>{ applyMarkerColor(g); requestAnimationFrame(()=>applyMarkerColor(g)); bindMarkerKeys(mk,()=>openGroup(g.id)); });
  bindMarkerKeys(mk,()=>openGroup(g.id));
  markers[g.id]=mk;
});
function updateMarkerColors(){ GROUPS.forEach(applyMarkerColor); }
/* Leaflet 1.9 마커는 Tab 으로 초점은 받지만(role=button), Enter 는 팝업이 연결된 마커에서만
   처리한다. 이 앱은 클릭으로 옆 패널을 열기 때문에 키보드로는 아무 일도 일어나지 않았다.
   버튼과 똑같이 Enter·Space 로 열리게 직접 연결한다. (지도를 다시 붙이면 요소가 새로 생길 수 있어
   'add' 때마다 확인하고, 같은 요소에 두 번 걸지 않는다) */
function bindMarkerKeys(mk, open){
  const el=mk.getElement(); if(!el || el._kbBound) return;
  el._kbBound=true;
  el.addEventListener('keydown',e=>{
    if(e.key==='Enter' || e.key===' '){ e.preventDefault(); e.stopPropagation(); open(); }
  });
}

/* ---- 색상 필터(그리드) ---- */
const gridRenderer=L.canvas({padding:0.5});
const gridLayer=L.layerGroup();
let gridCells=null, gridRects=null;
const FILTERS=[{id:'off',l:'끄기'},{id:'total',l:'종합 적합도'},...FACTORS.map(f=>({id:f.key,l:f.label}))];



/* 격자(약 2,200칸)는 칸마다 최근접 기준점·바다를 찾고 사각형을 만들어야 해서, 색상 필터를 처음
   켤 때 휴대폰에서 0.4초가량 화면이 멈췄다. 시작 후 브라우저가 한가할 때(prewarmGrid) 위도 한
   줄씩, 사각형 50개씩 미리 만들어 두고, 다 만들기 전에 필터를 켜면 남은 부분만 그 자리에서 마저 만든다.
   단, 지도에 붙이는 것은 필터가 켜져 있는 동안뿐이다. 붙어 있으면 보이지 않아도 확대·이동할 때마다
   2천여 칸의 위치를 다시 계산해, 필터를 안 쓰는 사람까지 확대가 두 배 느려졌다(4배 느린 CPU 기준
   80ms→160ms). 필터를 켜고 끌 때 붙였다 떼는 비용(수십 ms)이 그보다 훨씬 싸다. */
const GRID_LA=2.5, GRID_LO=3, GRID_LAT0=-56, GRID_LAT1=80;
let _gridLat=GRID_LAT0, _gridPartial=[], _gridRectsMade=[];
function resetGrid(){
  gridCells=null; gridRects=null;
  _gridLat=GRID_LAT0; _gridPartial=[]; _gridRectsMade=[];
  gridLayer.clearLayers();
  prewarmGrid();   // 원자료가 바뀌었으니 다음 필터를 위해 다시 미리 만들어 둔다
}
// 위도 한 줄을 계산한다. 격자가 다 만들어졌으면 true
function gridRow(){
  if(gridCells) return true;
  const lat=_gridLat;
  for(let lng=-180;lng<180;lng+=GRID_LO){
    const cLat=lat+GRID_LA/2, cLng=lng+GRID_LO/2;
    const {ref,dist}=nearest(cLat,cLng);
    if(dist>850) continue;              // 육지 기준점에서 너무 멀면 제외
    if(nearestSea(cLat,cLng) < dist) continue;  // 바다에 더 가까우면 제외
    const rem=Math.max(0,Math.min(1,(dist-400)/1600));
    const cellTC = ref.tc + (estTemp(cLat) - estTemp(ref.lat));   // 지점 평가와 동일한 규칙
    // 기준 국가의 원자료를 그대로 물려받고, 기온만 이 칸의 위도로 다시 보정한다.
    // 허브에서 먼 칸은 지점 평가와 같은 규칙으로 통신·전력·토지 원자료를 깎는다.
    const m={...ref, lat:cLat, tc:cellTC,
      netSpeed:Math.round(ref.netSpeed*(1-rem*0.55)),
      outage:Math.round(ref.outage*(1+rem*0.9)),
      landPrice:Math.round(Math.max(50, ref.landPrice*(1-rem*0.35)))};
    setTempC(m, cellTC);
    _gridPartial.push({bounds:[[lat,lng],[lat+GRID_LA,lng+GRID_LO]],m});
  }
  _gridLat+=GRID_LA;
  if(_gridLat>=GRID_LAT1) gridCells=_gridPartial;
  return !!gridCells;
}
function buildGrid(){ while(!gridRow()); return gridCells; }
// 사각형을 n개까지 더 만들어 (지도에 붙지 않은) gridLayer 에 넣어 둔다. 다 만들었으면 true
function gridRectBatch(n){
  if(gridRects) return true;
  const cells=buildGrid(), end=Math.min(cells.length, _gridRectsMade.length+n);
  for(let i=_gridRectsMade.length;i<end;i++){
    const r=L.rectangle(cells[i].bounds,{renderer:gridRenderer,stroke:false,interactive:false});
    r._m=cells[i].m; gridLayer.addLayer(r); _gridRectsMade.push(r);
  }
  if(_gridRectsMade.length===cells.length){
    gridRects=_gridRectsMade;
    Object.values(markers).forEach(mk=>mk.setZIndexOffset(1000));
  }
  return !!gridRects;
}
let _gridWarming=false;
function prewarmGrid(){
  if(_gridWarming || gridRects) return;   // 이미 진행 중이면 두 번 돌리지 않는다
  _gridWarming=true;
  // Safari 등 requestIdleCallback 이 없는 브라우저는 50ms마다 8ms씩만 나눠 쓴다
  const idle=window.requestIdleCallback ? (cb=>window.requestIdleCallback(cb))
    : (cb=>setTimeout(()=>{ const t0=Date.now(); cb({timeRemaining:()=>Math.max(0, 8-(Date.now()-t0))}); },50));
  const step=deadline=>{
    try{
      while(deadline.timeRemaining()>2){
        if(!gridCells){ gridRow(); continue; }
        if(gridRectBatch(50)){ _gridWarming=false; return; }
      }
    }catch(e){
      // 미리 만들기는 최적화일 뿐이다 — 실패하면 멈추고, 필터를 켤 때 paintGrid 가 그 자리에서 만든다.
      // 진행 표시를 풀어 둬야 다음 resetGrid() 때 다시 시도할 수 있다.
      _gridWarming=false; console.warn('격자 미리 만들기 중단:', e); return;
    }
    idle(step);
  };
  idle(step);
}
const heat = v => v>=85?'#2E9E63' : v>=75?'#68B85C' : v>=65?'#C9B23E' : v>=55?'#D68A38' : v>=45?'#CE6A3E' : '#B94A3C';
const cellValue = (m,mode) => {
  // 탄소집약도는 낮을수록 좋으므로 점수로 뒤집어 표시한다
  if(mode==='carbon') return Math.max(5, Math.min(100, Math.round(100 - (m.ci||500)/7.5)));
  const adj=adjustedRaw(m);
  if(mode==='total'){
    const tw=totalWeight()||1;
    return DKEYS.reduce((a,d)=>a+domainScore(adj,d)*weights[d],0)/tw;
  }
  const f=FACTORS.find(x=>x.key===mode);
  return f ? factorScore(adj,f) : 0;
};

function gridVis(){
  if(filterMode==='off') return;
  const show=map.getZoom()<=5.5;
  if(show&&!map.hasLayer(gridLayer)) gridLayer.addTo(map);
  if(!show&&map.hasLayer(gridLayer)) map.removeLayer(gridLayer);
  document.getElementById('gridHint').style.display = show?'none':'block';
}
function paintGrid(){
  if(filterMode==='off'){
    // 꺼져 있는 동안은 지도에서 떼어 둔다 — 위의 격자 설명 참고
    if(map.hasLayer(gridLayer)) map.removeLayer(gridLayer);
    document.getElementById('gridHint').style.display='none';
    renderLegend(); return;
  }
  if(!gridRects) gridRectBatch(Infinity);   // 미리 만들어 두지 못한 나머지만 마저 만든다
  // 색을 먼저 정하고 붙여야 붙이는 순간 한 번만 그린다
  gridRects.forEach(r=>r.setStyle({fillColor:heat(cellValue(r._m,filterMode)),fillOpacity:0.5}));
  gridVis(); renderLegend();   // 지도에 붙이는 것은 gridVis 가 확대 수준을 보고 정한다
}
function renderLegend(){
  const b=document.getElementById('legendBody'), t=document.getElementById('legendTitle');
  if(filterMode==='off'){
    t.textContent='데이터센터 적합도';
    b.innerHTML=`<div class="row"><span class="dot tier-good" style="background:#3EA76B"></span> 85 – 100 · 매우 우수</div>
      <div class="row"><span class="dot tier-mid" style="background:#D9962C"></span> 65 – 84 · 양호</div>
      <div class="row"><span class="dot tier-bad" style="background:#C94830"></span> 65 미만 · 미흡</div>`;
  }else{
    t.textContent=FILTERS.find(f=>f.id===filterMode).l+' 분포';
    b.innerHTML=`<div class="scale">${[40,50,60,70,80,90].map(v=>`<i style="background:${heat(v)}"></i>`).join('')}</div>
      <div class="scale-lb"><span>◀ 낮음 (40)</span><span>높음 (90) ▶</span></div>`;
  }
}
function renderFilters(){
  const el=document.getElementById('filterSelect');
  if(!el.dataset.init){
    el.innerHTML=FILTERS.map(f=>`<option value="${f.id}">${f.l}</option>`).join('');
    el.addEventListener('change',()=>{ filterMode=el.value; paintGrid(); });
    el.dataset.init='1';
  }
  el.value=filterMode;
}
renderFilters(); renderLegend();

/* ---- 기업 · 지역 필터 ---- */
let coFilter='all', regionFilter='all';
// 목록은 쓰이는 시점에 한 번만 만든다 (선언 순서에 영향받지 않게)
let _companies=null, _regions=null;
function companyList(){
  if(!_companies) _companies=[...new Set(SITES.map(s=>s.co))].sort();
  return _companies;
}
function regionList(){
  if(!_regions) _regions=[...new Set(RANKED_SET.map(c=>c.region).filter(Boolean))].sort();
  return _regions;
}

function siteVisible(x){
  if(coFilter!=='all' && x.co!==coFilter) return false;
  if(regionFilter!=='all'){
    const c=RANKED_SET.find(k=>k.n===x.ct);
    if(!c || c.region!==regionFilter) return false;
  }
  return true;
}
function applySiteFilter(){
  let shown=0;
  GROUPS.forEach(g=>{
    const visSites=g.sites.filter(siteVisible), vis=visSites.length>0;
    const mk=markers[g.id];
    if(vis && !map.hasLayer(mk)) mk.addTo(map);
    if(!vis && map.hasLayer(mk)) map.removeLayer(mk);
    shown += visSites.length;
  });
  const el=document.getElementById('siteFilterCount');
  if(el) el.textContent = (coFilter==='all'&&regionFilter==='all')
    ? `전체 ${SITES.length}곳` : `${shown}곳 표시 중`;
}
function renderSiteFilter(){
  const box=document.getElementById('siteFilter'); if(!box) return;
  box.innerHTML=`
    <select id="coSel" aria-label="기업 필터">
      <option value="all">전체 기업 (${companyList().length})</option>
      ${companyList().map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}
    </select>
    <select id="regionSel" aria-label="지역 필터">
      <option value="all">전체 지역</option>
      ${regionList().map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join('')}
    </select>
    <span class="sf-count" id="siteFilterCount">전체 ${SITES.length}곳</span>`;
  document.getElementById('coSel').onchange=e=>{ coFilter=e.target.value; applySiteFilter(); };
  document.getElementById('regionSel').onchange=e=>{ regionFilter=e.target.value; applySiteFilter(); };
}

/* ---- 이 위치를 고른 이유 (규칙 기반 해설) ---- */
function whyHere(x){
  const r=siteEval(x);
  const m=r.m, reasons=[];
  if(m.tempC>=70) reasons.push('연평균 기온이 낮아 외기 냉방으로 냉각비를 크게 아낄 수 있습니다');
  if(m.elecPrice>=75) reasons.push('전력 단가가 낮아 장기 운영비가 유리합니다');
  if(m.renewPct>=70) reasons.push('재생에너지 비중이 높아 탄소중립 목표에 부합합니다');
  if(m.cableDist>=80 && m.netSpeed>=75) reasons.push('해저케이블·통신 인프라가 가까워 지연시간이 짧고 이용자 접근성이 좋습니다');
  if(m.outage>=88) reasons.push('정전이 드물어 무중단 운영에 유리합니다');
  if(m.landPrice>=75) reasons.push('부지 비용이 낮아 대규모 캠퍼스를 조성하기 좋습니다');
  if(m.wri>=85 && m.quakes>=85) reasons.push('지진·재해 위험이 낮습니다');
  if(!reasons.length) reasons.push('개별 지표보다 시장 접근성과 기존 인프라를 우선한 선택으로 보입니다');
  const weak=FKEYS.map(k=>({k,v:m[k]})).sort((a,b)=>a.v-b.v)[0];
  return {reasons:reasons.slice(0,3), weak, total:r.total};
}

/* ---- 지점 평가 ---- */
const mpanel=document.getElementById('mpanel'), mpanelIn=document.getElementById('mpanelIn');
let probeMarker=null;

/* 옆 패널의 초점 관리
   - 열 때: 패널로 초점을 옮겨, 키보드·화면 낭독기 사용자가 방금 열린 내용을 바로 읽게 한다.
            패널 본문(tabindex=-1)이 초점을 받으므로 방향키로 스크롤도 된다.
   - 닫을 때: 패널 안에 초점이 있었다면 패널을 연 요소(마커·검색창 등)로 되돌린다.
   - 닫혀 있는 동안은 inert — 너비 0으로 숨긴 패널 안 버튼에 Tab 이 들어가지 않는다. */
let _panelOpener=null;
function closePanel(){
  const hadFocus=mpanel.contains(document.activeElement);
  if(activeId!==null){ document.getElementById(`mk-${activeId}`)?.classList.remove('selected'); activeId=null; }
  if(probeMarker){ map.removeLayer(probeMarker); probeMarker=null; }
  mpanel.classList.remove('open');
  mpanel.inert=true;
  document.getElementById('map').classList.remove('panel-open');
  if(hadFocus){
    const o=_panelOpener;
    if(o && document.contains(o) && o.getClientRects().length) o.focus({preventScroll:true});
    else document.getElementById('map').focus({preventScroll:true});
  }
  _panelOpener=null;
}
// 패널이 열려 있는 동안 범례·필터를 숨겨야 하는 화면 폭인지는 CSS(.panel-open)가 판단한다.
function openPanel(){
  const a=document.activeElement;
  if(a && a!==document.body && !mpanel.contains(a)) _panelOpener=a;
  mpanel.classList.add('open');
  mpanel.inert=false;
  const h=mpanelIn.querySelector('h2');
  mpanel.setAttribute('aria-label', h ? h.textContent.trim() : '지점 평가');
  document.getElementById('map').classList.add('panel-open');
  mpanelIn.focus({preventScroll:true});
}
// 패널 안이나 지도에서 Esc 를 누르면 닫는다(검색창의 Esc 는 검색 결과 닫기로 따로 처리)
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape' || !mpanel.classList.contains('open')) return;
  if(!(mpanel.contains(e.target) || document.getElementById('map').contains(e.target))) return;
  e.preventDefault(); closePanel();
});
// 지도를 클릭·롱프레스한 위치, 또는 검색으로 고른 국가 위치에 표시하는 공용 핀
function placePin(ll){
  if(probeMarker) map.removeLayer(probeMarker);
  // 위치 표시용일 뿐 누를 수 없으므로, 이름 없는 버튼으로 Tab 에 잡히지 않게 한다
  probeMarker=L.marker(ll,{interactive:false,keyboard:false,icon:L.divIcon({className:'',iconSize:[18,18],iconAnchor:[9,9],
    html:'<div class="probe-pin"><div class="probe-core"></div><div class="probe-ring"></div></div>'})}).addTo(map);
}
// 실제 운영 중인 지점은 인프라가 이미 갖춰져 있으므로 원거리 감점을 적용하지 않는다
// 같은 갱신 안에서 마커 색·마커 설명·실제 데이터센터 비교가 같은 지점을 여러 번 묻는다.
// 점수가 바뀌기 전(_rankGen 이 같은 동안)에는 앞서 계산한 결과를 그대로 돌려준다.
function siteEval(s){
  if(s._evalGen===_rankGen && s._eval) return s._eval;
  s._eval=computeSiteEval(s); s._evalGen=_rankGen;
  return s._eval;
}
function computeSiteEval(s){
  // 지점→기준점 매핑은 좌표만으로 정해지므로 최초 1회만 찾는다.
  // 기온은 매번 계산한다 — "실측 연평균 기온 불러오기"가 기준 국가의 tc 를 바꾸면
  // 격자·지도 클릭 평가와 똑같이 지점 점수에도 반영돼야 한다(처음 값을 저장해 두면 어긋난다).
  if(!s._ref) s._ref=nearest(s.lat,s.lng,true).ref;
  const ref=s._ref, est=ref.tc + (estTemp(s.lat) - estTemp(ref.lat));
  // 기온만 지점의 정확한 위도로 다시 추정하고, 나머지 15개 지표는 기준 국가 원자료를 그대로 쓴다
  const raw={...ref, lat:s.lat}; setTempC(raw, est);
  const adj=adjustedRaw(raw);
  const m={}; FACTORS.forEach(f=>m[f.key]=factorScore(adj,f));
  const tw=totalWeight()||1;
  const total=DKEYS.reduce((a,d)=>a+domainScore(adj,d)*weights[d],0)/tw;
  return {m,total,ref,est};
}
// 묶음의 대표 지명 — 가장 많이 등장하는 지명을 쓴다
function cityLabel(g){
  const cnt={};
  g.sites.forEach(x=>cnt[x.pl]=(cnt[x.pl]||0)+1);
  return Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0][0];
}
// 25km 반경 묶음은 국경을 넘기도 하므로(예: 싱가포르·조호르), 그 중 가장 많은 국가를 대표로 쓴다.
function countryLabel(g){
  const cnt={};
  g.sites.forEach(x=>cnt[x.ct]=(cnt[x.ct]||0)+1);
  return Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0][0];
}

// 묶음 카드: 여러 지점이면 목록을 먼저 보여주고, 고른 지점의 상세를 아래에 붙인다
function openGroup(gid, siteId){
  const g=GROUPS[gid]; if(!g) return;
  if(probeMarker){ map.removeLayer(probeMarker); probeMarker=null; }
  if(activeId!==null) document.getElementById(`mk-${activeId}`)?.classList.remove('selected');
  activeId=gid;
  document.getElementById(`mk-${gid}`)?.classList.add('selected');
  map.panTo([g.lat,g.lng],{animate:!reducedMotion()});

  const ranked=g.sites.map(x=>({x, r:siteEval(x)})).sort((a,b)=>b.r.total-a.r.total);
  const cur = ranked.find(o=>o.x.id===siteId) || ranked[0];
  const s=cur.x, r=cur.r, c=color(r.total);
  const es=FKEYS.map(k=>({k,v:r.m[k]})).sort((a,b)=>b.v-a.v);
  const grade=r.total>=85?'입지가 매우 우수합니다':r.total>=65?'입지가 양호합니다':'입지 조건이 불리한 편입니다';
  // 상위/하위 3개는 항상 순위로만 뽑히므로, 순위와 별개로 실제 '양호'(65점) 기준을
  // 넘거나 못 미치는 항목만 적합 요인/고려 사항으로 표시한다.
  const goodFactors=es.slice(0,3).filter(e=>e.v>=65);
  const badFactors=es.slice(-3).reverse().filter(e=>e.v<65);

  const mainCountry = g.sites.length>1 ? countryLabel(g) : s.ct;
  const countryCount = new Set(g.sites.map(x=>x.ct)).size;
  const list = g.sites.length>1 ? `
    <div class="sec-t">이 지역의 데이터센터 ${g.sites.length}곳</div>
    <div class="grp-list">${ranked.map(o=>`
      <button class="grp-item ${o.x.id===s.id?'on':''}" data-sid="${o.x.id}">
        <span class="gi-nm">${esc(o.x.co)} <em>${esc(o.x.pl)}${o.x.ct!==mainCountry?` · ${esc(o.x.ct)}`:''}</em></span>
        <span class="gi-sc" style="color:${color(o.r.total)}">${o.r.total.toFixed(1)}</span>
      </button>`).join('')}</div>` : '';

  mpanelIn.innerHTML=`
    <div class="p-eyebrow"><span>운영 중 데이터센터${g.sites.length>1?` // ${g.sites.length}곳`:''}</span>
      <button type="button" class="p-close" id="cbtn" aria-label="패널 닫기">닫기 ✕</button></div>
    ${g.sites.length>1
      ? `<h2>${esc(mainCountry)} · ${esc(cityLabel(g))}</h2>
         <div class="sub">서로 다른 사업자 ${g.sites.length}곳이 모여 있습니다${countryCount>1?` · ${countryCount}개국에 걸쳐 있음`:''}</div>`
      : `<h2>${esc(s.co)} ${esc(s.pl)}</h2><div class="sub">${esc(s.ct)} · ${grade}</div>`}
    ${list}
    ${g.sites.length>1
      ? `<div class="sec-t">${esc(s.co)} ${esc(s.pl)} · ${grade}</div>` : ''}
    <div class="score-block"><div class="num" style="color:${c}">${r.total.toFixed(1)}<small>/100</small></div>
      <div class="stars" style="color:${c}">${stars(r.total)}</div></div>
    <div class="sec-t">적합 요인</div>
    <ul class="flist good">${goodFactors.length
      ? goodFactors.map(e=>`<li><span class="mk">✓</span>${FLABEL[e.k]} ${e.v}점</li>`).join('')
      : `<li class="flist-empty">65점 이상인 항목이 없습니다</li>`}</ul>
    <div class="sec-t">고려 사항</div>
    <ul class="flist bad">${badFactors.length
      ? badFactors.map(e=>`<li><span class="mk">△</span>${FLABEL[e.k]} ${e.v}점</li>`).join('')
      : `<li class="flist-empty">65점 미만인 항목이 없습니다</li>`}</ul>
    <div class="metrics">${FKEYS.map(k=>`<div class="metric"><div class="lbl">${FLABEL[k]}</div>
      <div class="bar"><i style="width:${r.m[k]}%;background:${color(r.m[k])}"></i></div>
      <div class="val">${r.m[k]} / 100</div></div>`).join('')}</div>
    <div class="sec-t">왜 이 위치를 골랐을까</div>
    <ul class="flist good">${whyHere(s).reasons.map(t=>`<li><span class="mk">›</span>${t}</li>`).join('')}</ul>
    <div class="note-txt" style="font-size:11.5px">다만 ${FLABEL[whyHere(s).weak.k]}는
      ${whyHere(s).weak.v}점으로 이 지점의 가장 큰 약점입니다.</div>
    <div class="sec-t">평가 방식</div>
    <div class="note-txt">기온은 연평균 ${r.est.toFixed(1)}°C, 나머지 항목은
      ${esc(r.ref.n.replace('\n',''))} 국가값을 사용했습니다. 현재
      <b style="color:var(--ink)">${PURPOSES.find(p=>p.id===activePurpose)?.name || '사용자 지정'}</b>
      가중치 기준이라, 분석 탭에서 목적을 바꾸면 이 점수도 함께 달라집니다.
      ${g.sites.length>1?`<br><br>같은 도시에 ${g.sites.length}곳이 모여 있어 지도에서는 하나로 묶어 표시합니다.`:''}</div>`;
  openPanel();
  document.getElementById('cbtn').onclick=closePanel;
  mpanelIn.querySelectorAll('.grp-item').forEach(b=>
    b.onclick=()=>openGroup(gid, +b.dataset.sid));
}
// 검색 등에서 개별 지점을 지정해 열 때 사용
function selectSite(id){
  const s=SITES.find(x=>x.id===id);
  if(!s) return;
  // 필터에 걸려 지도에서 숨겨진 지점이면 필터를 풀고 다시 보여 준다
  if(!siteVisible(s)){
    coFilter='all'; regionFilter='all';
    renderSiteFilter(); applySiteFilter();
    const note=document.getElementById('siteFilterCount');
    if(note) note.textContent='선택한 지점을 보여주려고 필터를 해제했습니다';
  }
  openGroup(s._g, id);
}

// 임의 지점의 최근 1년 실측 기후 프로필 — 연평균기온·프리쿨링(외기 냉방) 가능 일수·
// 폭염 일수·강수량을 계산한다. 습도는 무료 archive API의 일별 값으로는 안정적으로
// 구할 수 없어 항상 null로 둔다 (렌더링 쪽에서 null이면 해당 줄을 건너뛴다).
async function climateProfile(lat,lng){
  const end=new Date(Date.now()-6*864e5), start=new Date(end-364*864e5);
  const fmt=d=>d.toISOString().slice(0,10);
  const url=`https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}`
    +`&start_date=${fmt(start)}&end_date=${fmt(end)}`
    +`&daily=temperature_2m_mean,temperature_2m_max,precipitation_sum&timezone=UTC`;
  const res=await fetchTimeout(url);
  if(!res.ok) throw new Error('HTTP '+res.status);
  const d=await res.json();
  const daily=d && d.daily;
  const means=((daily&&daily.temperature_2m_mean)||[]).filter(v=>typeof v==='number');
  if(means.length<200) throw new Error('관측치 부족');   // 결측이 많으면 위도 추정으로 폴백시킨다
  const maxes=((daily&&daily.temperature_2m_max)||[]).filter(v=>typeof v==='number');
  const precs=((daily&&daily.precipitation_sum)||[]).filter(v=>typeof v==='number');
  const annualMean=means.reduce((a,b)=>a+b,0)/means.length;
  const freeCoolDays=means.filter(v=>v<=18).length;
  const heatDays=maxes.filter(v=>v>=33).length;
  const precip=precs.length ? precs.reduce((a,b)=>a+b,0) : null;
  return {annualMean, freeCoolDays, heatDays, humidity:null, precip, days:means.length};
}
async function evalPoint(lat,lng){
  const {ref,dist}=nearest(lat,lng,true);
  let liveC=null, elev=null, clim=null;
  try{
    const r=await fetchTimeout(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&current=temperature_2m`);
    if(r.ok){ const d=await r.json();
      if(d.current&&typeof d.current.temperature_2m==='number') liveC=d.current.temperature_2m;
      if(typeof d.elevation==='number') elev=d.elevation; }
  }catch(e){}
  try{ clim=await climateProfile(lat,lng); }catch(e){}
  // 실제 관측된 연평균 기온이 있으면 위도 추정 대신 그 값으로 채점한다
  const est = (clim && clim.annualMean!==null)
    ? clim.annualMean
    : ref.tc + (estTemp(lat) - estTemp(ref.lat));
  const rem=Math.max(0,Math.min(1,(dist-400)/1600));
  // 기온만 이 지점으로 다시 추정하고, 허브에서 먼 만큼 통신·전력·토지 원자료를 깎는다
  // (실제 운영 중인 지점과 달리, 임의 지점은 아직 인프라가 없다고 가정한다)
  const raw={...ref, lat}; setTempC(raw, est);
  raw.netSpeed  = Math.round(raw.netSpeed*(1-rem*0.55));
  raw.outage    = Math.round(raw.outage*(1+rem*0.9));
  raw.landPrice = Math.round(Math.max(50, raw.landPrice*(1-rem*0.35)));
  const adj=adjustedRaw(raw);
  const m={}; FACTORS.forEach(f=>m[f.key]=factorScore(adj,f));
  const tw=totalWeight()||1;
  const total=DKEYS.reduce((a,d)=>a+domainScore(adj,d)*weights[d],0)/tw;
  return {lat,lng,ref,liveC,est,elev,m,total,rem,clim};
}
function renderProbe(r){
  const c=color(r.total);
  const es=FKEYS.map(k=>({k,v:r.m[k]})).sort((a,b)=>b.v-a.v);
  const grade=r.total>=85?'매우 유망한 후보지':r.total>=65?'검토해볼 만한 후보지':'권장하기 어려운 지역';
  const goodFactors=es.slice(0,3).filter(e=>e.v>=65);
  const badFactors=es.slice(-3).reverse().filter(e=>e.v<65);
  mpanelIn.innerHTML=`
    <div class="p-eyebrow"><span>지점 평가 // ${r.lat.toFixed(2)}°, ${r.lng.toFixed(2)}°</span>
      <button type="button" class="p-close" id="cbtn" aria-label="패널 닫기">닫기 ✕</button></div>
    <h2>${grade}</h2>
    <div class="sub">기준 국가: ${r.ref.n.replace('\n','')}${r.elev!==null?` · 해발 ${Math.round(r.elev)}m`:''}</div>
    <div class="score-block"><div class="num" style="color:${c}">${r.total.toFixed(1)}<small>/100</small></div>
      <div class="stars" style="color:${c}">${stars(r.total)}</div></div>
    <div class="sec-t">유리한 조건</div>
    <ul class="flist good">${goodFactors.length
      ? goodFactors.map(e=>`<li><span class="mk">✓</span>${FLABEL[e.k]} ${e.v}점</li>`).join('')
      : `<li class="flist-empty">65점 이상인 항목이 없습니다</li>`}</ul>
    <div class="sec-t">불리한 조건</div>
    <ul class="flist bad">${badFactors.length
      ? badFactors.map(e=>`<li><span class="mk">△</span>${FLABEL[e.k]} ${e.v}점</li>`).join('')
      : `<li class="flist-empty">65점 미만인 항목이 없습니다</li>`}</ul>
    <div class="metrics">${FKEYS.map(k=>`<div class="metric"><div class="lbl">${FLABEL[k]}</div>
      <div class="bar"><i style="width:${r.m[k]}%;background:${color(r.m[k])}"></i></div>
      <div class="val">${r.m[k]} / 100</div></div>`).join('')}</div>
    ${r.clim ? `<div class="sec-t">기후 프로필 <span style="text-transform:none;letter-spacing:0">최근 1년 실측</span></div>
    <div class="clim-grid">
      <div class="cl"><div class="ck">연평균 기온</div><div class="cv">${r.clim.annualMean.toFixed(1)}°C</div></div>
      <div class="cl"><div class="ck">프리쿨링 가능 일수</div><div class="cv" style="color:${r.clim.freeCoolDays>=250?'var(--good)':r.clim.freeCoolDays>=120?'var(--mid)':'var(--bad)'}">${r.clim.freeCoolDays}일</div></div>
      <div class="cl"><div class="ck">폭염 일수 (33°C↑)</div><div class="cv" style="color:${r.clim.heatDays<=5?'var(--good)':r.clim.heatDays<=40?'var(--mid)':'var(--bad)'}">${r.clim.heatDays}일</div></div>
      ${r.clim.humidity!==null?`<div class="cl"><div class="ck">평균 습도</div><div class="cv">${r.clim.humidity.toFixed(0)}%</div></div>`:''}
      ${r.clim.precip!==null?`<div class="cl"><div class="ck">연강수량</div><div class="cv">${Math.round(r.clim.precip)}mm</div></div>`:''}
      <div class="cl"><div class="ck">외기 냉방 비율</div><div class="cv">${Math.round(r.clim.freeCoolDays/r.clim.days*100)}%</div></div>
    </div>
    <div class="note-txt" style="font-size:11.5px">일평균 18°C 이하인 날을 프리쿨링(외기 냉방) 가능일로 계산했습니다.
      이 일수가 길수록 냉방기를 돌리지 않고 바깥 공기만으로 서버를 식힐 수 있어 전력 소비가 크게 줄어듭니다.</div>` : ''}
    <div class="sec-t">판정 근거</div>
    <div class="note-txt">기온 점수는 ${r.clim?`실측 연평균 ${r.est.toFixed(1)}°C`:`위도 기준 추정 ${r.est.toFixed(1)}°C`}로 계산했습니다${r.liveC!==null?` (현재 ${r.liveC.toFixed(1)}°C)`:''}.
      나머지 항목은 가장 가까운 기준 국가인 <b style="color:var(--ink)">${r.ref.n.replace('\n','')}</b>의 값을 사용했고,
      ${r.rem>0.15?'주요 인프라 중심지에서 떨어져 있어 전력망·통신을 감점했습니다.':'인프라 감점은 적용하지 않았습니다.'}
      현재 <b style="color:var(--ink)">${PURPOSES.find(p=>p.id===activePurpose)?.name || '사용자 지정'}</b> 가중치 기준입니다.</div>`;
  openPanel();
  document.getElementById('cbtn').onclick=closePanel;
}
async function probeAt(ll){
  // 좌클릭(지도 클릭)과 같은 육지/바다 판정을 적용한다 — 이게 없으면 우클릭·롱프레스로는
  // 바다 한가운데를 눌러도 "지점 평가" 패널이 그럴듯하게 떠 버린다.
  const {dist}=nearest(ll.lat, ll.lng, true);
  if(dist>900 || nearestSea(ll.lat, ll.lng)<dist) return false;
  if(activeId!==null){ document.getElementById(`mk-${activeId}`)?.classList.remove('selected'); activeId=null; }
  placePin(ll);
  mpanelIn.innerHTML='<div class="placeholder"><div class="glyph"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg></div><p>이 지점을 평가하는 중입니다…</p></div>';
  openPanel();
  renderProbe(await evalPoint(ll.lat,ll.lng));
}
map.on('contextmenu',e=>probeAt(e.latlng));

let longPressTimer=null, pressOrigin=null;
const mapEl=document.getElementById('map');
// 키보드로도 지점 평가를 할 수 있게: 지도 자체에 초점이 있을 때 Enter → 화면 가운데 지점을 평가한다.
// (방향키 이동·+/- 확대는 Leaflet 이 이미 처리한다. 마커의 Enter 는 마커가 먼저 받아 여기까지 오지 않는다)
mapEl.addEventListener('keydown',e=>{
  if(e.key!=='Enter' || e.target!==mapEl) return;
  e.preventDefault();
  probeAt(map.getCenter()).then(ok=>{
    if(ok===false) announce('화면 가운데가 바다라 평가하지 않습니다. 방향키로 지도를 육지로 옮긴 뒤 다시 Enter를 누르세요.');
  });
});
function cancelLongPress(){ if(longPressTimer){ clearTimeout(longPressTimer); longPressTimer=null; } }
mapEl.addEventListener('touchstart',e=>{
  if(e.touches.length!==1) return;
  const touch=e.touches[0];
  pressOrigin={x:touch.clientX,y:touch.clientY};
  longPressTimer=setTimeout(()=>{
    const box=mapEl.getBoundingClientRect();
    probeAt(map.containerPointToLatLng(L.point(touch.clientX-box.left, touch.clientY-box.top)));
    longPressTimer=null;
  },600);
},{passive:true});
mapEl.addEventListener('touchmove',e=>{
  if(!longPressTimer||!pressOrigin) return;
  const touch=e.touches[0];
  if(Math.abs(touch.clientX-pressOrigin.x)>12||Math.abs(touch.clientY-pressOrigin.y)>12) cancelLongPress();
},{passive:true});
mapEl.addEventListener('touchend',cancelLongPress,{passive:true});
mapEl.addEventListener('touchcancel',cancelLongPress,{passive:true});

document.getElementById('zoomIn').onclick=()=>map.zoomIn();
document.getElementById('zoomOut').onclick=()=>map.zoomOut();
document.getElementById('zoomReset').onclick=goHome;

// 축소했을 때 마커가 뭉쳐 보이지 않도록 크기만 조절한다 (지점은 항상 전부 표시)
function updateMarkerScale(){
  const z=map.getZoom();
  // 세계 전체 화면에서 0.62배까지 줄이면 점이 5px, 묶음 숫자가 6px 남짓이 돼 보이지 않았다
  document.documentElement.style.setProperty('--mk-scale', z<2.5 ? 0.75 : z<4 ? 0.88 : 1);
}

let zRaf=null;
map.on('zoomend',()=>{ if(zRaf) cancelAnimationFrame(zRaf);
  zRaf=requestAnimationFrame(()=>{ labelScale(); labelVis(); gridVis(); zRaf=null; }); });
labelScale(); labelVis();

/* ---- 검색 ---- */
// 공식 표기의 연속된 부분 문자열이 아닌 구어체 국명 — 예: "대한민국"은 '한'과 '국' 사이에
// '민'이 끼어 있어 "한국"으로 검색해도 부분 문자열 매칭에 걸리지 않는다.
const COUNTRY_ALIASES = { '대한민국':'한국', '남아프리카공화국':'남아공' };
const SEARCH_INDEX = [
  ...RANKED_SET.map(c=>({label:c.n, sub:c.region||'국가', alias:COUNTRY_ALIASES[c.n]||'', lat:c.lat, lng:c.lng, type:'country', n:c.n})),
  ...SITES.map(s=>({label:`${s.co} ${s.pl}`, sub:s.ct, alias:'', lat:s.lat, lng:s.lng, type:'site', id:s.id})),
];
// 화살표 키 탐색·Enter 선택을 지원하려면 지금 보여준 결과 목록과 그중 몇 번째가
// 골라져 있는지를 runSearch 밖(키보드 핸들러)에서도 알아야 한다.
let searchHits=[], searchActiveIdx=-1;
// role="combobox" 는 결과 목록이 펼쳐졌는지를 aria-expanded 로도 알려줘야
// 스크린리더가 화살표 키 탐색이 가능한 상태라는 걸 안다.
function setSearchExpanded(open){ $('searchInput').setAttribute('aria-expanded', open?'true':'false'); }
function selectSearchHit(h){
  if(reducedMotion()) map.setView([h.lat,h.lng], Math.max(map.getZoom(), 4.5), {animate:false});
  else map.flyTo([h.lat,h.lng], Math.max(map.getZoom(), 4.5), {duration:0.8});
  if(h.type==='site') selectSite(h.id);
  else {
    selected=h.n; refresh('selection'); showCountryCard(h.n, {lat:h.lat,lng:h.lng});
    // 비교 탭에 있을 때는 검색창만 비워지고 화면엔 아무 변화가 없어 보이므로,
    // 검색으로 고른 국가를 비교 목록에도 더한다.
    if(document.getElementById('comparePane')?.classList.contains('on') && typeof addToCompare==='function'){
      addToCompare(h.n);
    }
  }
  $('searchInput').value=''; $('searchResults').style.display='none'; setSearchExpanded(false);
  $('searchInput').removeAttribute('aria-activedescendant');
  searchHits=[]; searchActiveIdx=-1;
}
function highlightSearchActive(){
  const box=$('searchResults');
  box.querySelectorAll('.sr').forEach((el,i)=>{
    const on=i===searchActiveIdx;
    el.classList.toggle('active', on);
    el.setAttribute('aria-selected', on);
  });
  const activeEl = searchActiveIdx>=0 ? box.querySelector(`#sr-item-${searchActiveIdx}`) : null;
  if(activeEl){ $('searchInput').setAttribute('aria-activedescendant', activeEl.id); activeEl.scrollIntoView({block:'nearest'}); }
  else $('searchInput').removeAttribute('aria-activedescendant');
}
// ArrowDown/ArrowUp/Enter 로 검색 결과를 훑을 수 있게 한다 — role="combobox" 로
// 선언해 놓고 마우스로만 고를 수 있으면 스크린리더 사용자에게 오히려 혼란을 준다.
function searchKeyNav(e){
  const box=$('searchResults');
  if(box.style.display==='none' || !searchHits.length) return;
  if(e.key==='ArrowDown'){
    e.preventDefault();
    searchActiveIdx=(searchActiveIdx+1)%searchHits.length;
    highlightSearchActive();
  }else if(e.key==='ArrowUp'){
    e.preventDefault();
    // 아직 아무것도 안 골랐거나(-1) 첫 항목(0)에서 위로 가면 마지막 항목으로
    // 순환해야 한다. (searchActiveIdx-1+len)%len 는 -1에서 N-2로 어긋난다.
    searchActiveIdx = searchActiveIdx<=0 ? searchHits.length-1 : searchActiveIdx-1;
    highlightSearchActive();
  }else if(e.key==='Enter'){
    e.preventDefault();
    selectSearchHit(searchHits[searchActiveIdx>=0?searchActiveIdx:0]);
  }else if(e.key==='Escape'){
    box.style.display='none'; setSearchExpanded(false);
    $('searchInput').removeAttribute('aria-activedescendant');
    searchActiveIdx=-1;
  }
}
function runSearch(q){
  const box=$('searchResults');
  const term=q.trim().toLowerCase();
  searchActiveIdx=-1;
  if(!term){ box.innerHTML=''; box.style.display='none'; setSearchExpanded(false); searchHits=[]; return; }
  const hits=SEARCH_INDEX.filter(x=>
    x.label.toLowerCase().includes(term) || (x.sub||'').toLowerCase().includes(term)
    || (x.alias||'').toLowerCase().includes(term)).slice(0,7);
  searchHits=hits;
  if(!hits.length){ box.innerHTML='<div class="sr-empty">검색 결과가 없습니다</div>'; box.style.display='block'; setSearchExpanded(true);
    announce('검색 결과가 없습니다'); return; }
  announce(`검색 결과 ${hits.length}개. 아래 방향키로 고르고 Enter를 누르세요.`);
  box.innerHTML=hits.map((h,i)=>
    `<button type="button" class="sr" role="option" id="sr-item-${i}" data-i="${i}"><span class="sr-nm">${esc(h.label)}</span><span class="sr-sub">${esc(h.sub)}</span></button>`).join('');
  box.style.display='block'; setSearchExpanded(true);
  box.querySelectorAll('.sr').forEach(el=>el.onclick=()=>selectSearchHit(hits[+el.dataset.i]));
}

/* ---- 지도에서 국가를 누르면 국가 카드 ---- */
function showCountryCard(name, ll){
  const c=ranked().find(x=>x.n===name); if(!c) return;
  const sites=sitesInCountry(name), col=color(c.score);
  // 최고·최저 항목을 한 번만 계산한다
  const bestKey=FKEYS.reduce((a,k)=>c[k]>c[a]?k:a);
  const worstKey=FKEYS.reduce((a,k)=>c[k]<c[a]?k:a);
  // 클릭·검색으로 이 카드를 연 위치를 지도에 핀으로 남겨, 패널 내용과 지도 위 지점을 다시 연결할 수 있게 한다
  if(ll) placePin(ll);
  else if(probeMarker){ map.removeLayer(probeMarker); probeMarker=null; }
  mpanelIn.innerHTML=`
    <div class="p-eyebrow"><span>국가 분석 // ${c.region||''}</span>
      <button type="button" class="p-close" id="cbtn" aria-label="패널 닫기">닫기 ✕</button></div>
    <h2>${c.n}</h2>
    <div class="sub">${sites.length?`데이터센터 ${sites.length}곳 운영 중`:'수록된 데이터센터 없음'}
      · ${ERAS[era].label} 기준</div>
    <div class="score-block"><div class="num" style="color:${col}">${c.score.toFixed(1)}<small>/100</small></div>
      <div class="stars" style="color:${col}">${stars(c.score)}</div></div>
    <div class="metrics">${FKEYS.map(k=>`<div class="metric"><div class="lbl">${FLABEL[k]}</div>
      <div class="bar"><i style="width:${c[k]}%;background:${color(c[k])}"></i></div>
      <div class="val">${c[k]} / 100</div></div>`).join('')}</div>
    <div class="sec-t">50MW 데이터센터 가정 시</div>
    <div class="clim-grid">
      <div class="cl"><div class="ck">PUE</div><div class="cv">${estPUE(c.tempC).toFixed(2)}</div></div>
      <div class="cl"><div class="ck">연간 전력</div><div class="cv">${(50*estPUE(c.tempC)*8760/1000).toFixed(0)}GWh</div></div>
      <div class="cl"><div class="ck">탄소집약도</div><div class="cv">${estCarbonIntensity(c)}g</div></div>
      <div class="cl"><div class="ck">전력 단가</div><div class="cv">$${estTariff(c.raw.elecPrice).toFixed(3)}</div></div>
    </div>
    ${sites.length?`<div class="sec-t">운영 중인 데이터센터</div>
      <ul class="flist good">${sites.slice(0,8).map(x=>
        `<li><span class="mk">•</span>${esc(x.co)} ${esc(x.pl)}</li>`).join('')}</ul>`:''}
    <div class="sec-t">분석 의견</div>
    <div class="note-txt">${reasonOf(bestKey, c[bestKey])}.
      반면 ${FLABEL[worstKey]} 항목은 ${c[worstKey]}점으로 가장 취약합니다.</div>
    <button class="mini-btn" id="openInAnalysis" style="margin-top:14px;width:100%">
      분석 탭에서 자세히 보기</button>`;
  openPanel();
  $('cbtn').onclick=closePanel;
  $('openInAnalysis').onclick=()=>{
    selected=c.n; refresh('selection');
    document.querySelector('.tab[data-t="analysis"]').click();
  };
}
// 지도 위 오버레이(검색·범례·필터·줌)를 누를 때 지도 클릭·드래그가 함께 일어나지 않게 한다
document.querySelectorAll('#map .ov').forEach(el=>{
  L.DomEvent.disableClickPropagation(el);
  L.DomEvent.disableScrollPropagation(el);
});

map.on('click', e=>{
  const {ref,dist}=nearest(e.latlng.lat, e.latlng.lng, true);
  if(dist>900) return;
  if(nearestSea(e.latlng.lat, e.latlng.lng) < dist) return;  // 바다를 눌렀으면 무시
  if(RANKED_SET.find(c=>c.n===ref.n)) showCountryCard(ref.n, e.latlng); // 분석 탭 선택은 건드리지 않는다
});

/* ---- 공유 링크 ---- */
function shareURL(){
  const p=new URLSearchParams();
  p.set('c', selected); p.set('e', era); p.set('mw', itMW);
  p.set('w', DKEYS.map(k=>weights[k]).join('-'));
  if(activePurpose) p.set('p', activePurpose);
  // file:// 로 열었을 때 origin 이 "null" 이 되므로 현재 주소에서 해시만 떼어낸다
  return location.href.split('#')[0]+'#'+p.toString();
}
function restoreFromURL(){
  if(!location.hash) return;
  const p=new URLSearchParams(location.hash.slice(1));
  const w=p.get('w');
  // 공유 링크는 누구나 만들 수 있으므로 슬라이더로 만들 수 있는 값(0~70 정수)만 받는다.
  // 예전엔 숫자이기만 하면 받아서 #w=Infinity-1-1-1-1 링크 하나로 68개국 점수가 모두 NaN 이 됐다.
  if(w){ const v=w.split('-').map(Number);
    if(v.length===DKEYS.length && v.every(x=>Number.isInteger(x) && x>=0 && x<=70)){
      const patch={}; DKEYS.forEach((k,i)=>patch[k]=v[i]); setWeights(patch);
    }
  }
  // lastPurpose 는 프리셋 칩을 실제로 누른 이력만 반영해야 하므로, URL 복원 시에도 activePurpose 와 함께 맞춘다.
  // (기본값 'balanced' 를 그대로 두면 커스텀 가중치 링크에서 엉뚱한 프리셋 이름의 되돌리기 힌트가 뜬다.)
  if(p.get('p') && PURPOSES.find(x=>x.id===p.get('p'))){ activePurpose=p.get('p'); lastPurpose=activePurpose; }
  else { activePurpose=null; lastPurpose=null; }
  // ERAS['constructor'] 처럼 객체가 원래 가진 속성 이름도 '있음'으로 통과하므로, 직접 정의한 키인지 확인한다
  if(p.get('e') && Object.prototype.hasOwnProperty.call(ERAS, p.get('e'))) era=p.get('e');
  if(p.get('mw')) itMW=Math.max(5,Math.min(300,+p.get('mw')||50));
  if(p.get('c') && RANKED_SET.find(c=>c.n===p.get('c'))) selected=p.get('c');
  invalidateRank();
}

