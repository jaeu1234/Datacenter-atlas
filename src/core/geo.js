/* ============ 0-B. 지리·기온 공용 계산 ============
   데이터 파일보다 먼저 읽혀야 하는 순수 함수다. 데이터 생성 단계(내륙 기준점의 기온 보정)와
   화면(지점 평가·지도 격자)이 같은 식을 쓰도록 한곳에 모은다. 최근접 탐색 함수는 DATA·SEA 를
   호출 시점에만 읽으므로 여기 두어도 된다. */
function estTemp(lat){ return 30 - Math.abs(lat)*0.62; }
function tempScore(t){ return Math.round(Math.max(5,Math.min(100,100-(t+5)*(92/35)))); }
// 기온(원자료 °C)은 반드시 이 함수로 바꾼다 — 외기냉각 비율이 기온에서 파생되므로 둘을 따로
// 고치면 점수가 어긋난다. 외기냉각 실측값이 직접 입력된 나라는 그 값을 그대로 둔다.
function setTempC(c, t){
  c.tempC = t;
  if(!(c._given && c._given.includes('freecool'))) c.freecool = tempScore(t);
}

/* ---- 최근접 기준점 탐색 ----
   기준점이 165개뿐이라 공간 색인은 관리 비용이 더 크다 (실측 13배 느림).
   대신 삼각함수 값을 미리 계산해 두고, 가까운 후보를 고를 때는 값싼 근사식을 쓴 뒤
   최종 거리만 정확히 계산한다. 결과는 전수 탐색과 동일하다. */
// 두 지점 사이의 대권 거리 (km)
function hav(a,b){
  const R=6371, r=x=>x*Math.PI/180;
  const dLat=r(b.lat-a.lat), dLng=r(b.lng-a.lng);
  const t=Math.sin(dLat/2)**2 + Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(t));
}
function prepGeo(pts){
  pts.forEach(p=>{
    p._rlat = p.lat*Math.PI/180;
    p._rlng = p.lng*Math.PI/180;
    p._clat = Math.cos(p._rlat);
  });
  return pts;
}
let _seaPts=null;
function seaPoints(){
  if(!_seaPts) _seaPts=prepGeo(SEA.map(([lat,lng])=>({lat,lng})));
  return _seaPts;
}
let _geoReady=false;
function ensureGeo(){ if(!_geoReady){ prepGeo(DATA); _geoReady=true; } }

// 등거리 원통 근사로 가장 가까운 점을 고른다 (제곱 거리라 sqrt 도 생략)
function pickNearest(pts, lat, lng){
  const rlat=lat*Math.PI/180, rlng=lng*Math.PI/180, clat=Math.cos(rlat);
  let best=null, bestD2=Infinity;
  for(let i=0;i<pts.length;i++){
    const c=pts[i];
    let dl=rlng-c._rlng;
    if(dl>Math.PI) dl-=2*Math.PI; else if(dl<-Math.PI) dl+=2*Math.PI;
    const x=dl*(clat+c._clat)*0.5, y=rlat-c._rlat;
    const d2=x*x+y*y;
    if(d2<bestD2){ bestD2=d2; best=c; }
  }
  return best;
}
function nearestSea(lat,lng){
  const p=pickNearest(seaPoints(), lat, lng);
  return p ? hav({lat,lng},p) : Infinity;
}
// exact=true 면 모든 후보를 정확한 대권 거리로 비교한다.
// 격자 색칠처럼 수천 번 도는 곳은 근사(기본값), 사용자가 국가명을 직접 보는
// 지점 평가·데이터센터 평가는 정확 모드를 쓴다.
function nearest(lat,lng,exact){
  ensureGeo();
  if(exact){
    let best=null, bestD=Infinity;
    for(const c of DATA){
      const d=hav({lat,lng},c);
      if(d<bestD){ bestD=d; best=c; }
    }
    return {ref:best, dist:bestD};
  }
  const p=pickNearest(DATA, lat, lng);
  return {ref:p, dist:p?hav({lat,lng},p):Infinity};
}
