/* ============ 2-A. 점수 공식 ============ */
// 지표점수 = (값 − 0점 기준) ÷ (100점 기준 − 0점 기준) × 100, 0~100으로 자르고 정수로 반올림한다.
// hi<lo 인 지표(전기요금·정전시간·기온·물스트레스·해저케이블 거리·지진·건설비)는
// 값이 작을수록 좋다는 뜻이고, 식 자체는 그대로 적용된다(분모·분자 부호가 같이 뒤집힌다).
function indScore(raw, hi, lo){
  if(typeof raw!=='number' || isNaN(raw)) return 0;
  return Math.round(Math.max(0, Math.min(100, (raw-lo)/(hi-lo)*100)));
}
// 습도만 "40~60%가 가장 좋고 양쪽으로 멀어질수록 나빠지는" 특수 규칙을 쓴다.
function humidityScore(h){
  if(typeof h!=='number' || isNaN(h)) return 0;
  if(h>=40 && h<=60) return 100;
  return h<40 ? indScore(h,40,20) : indScore(h,60,80);
}
function factorScore(c,f){ return f.special==='humidity' ? humidityScore(c[f.key]) : indScore(c[f.key], f.hi, f.lo); }
// 영역 점수 = Σ(지표점수 × 영역 내 비중). 최종 점수 = Σ(영역 점수 × 영역 가중치) ÷ 가중치 합.
function domainScore(c, domainId){
  return FBY_DOMAIN[domainId].reduce((a,f)=>a+factorScore(c,f)*f.share, 0);
}

/* ============ 2. 애플리케이션 상태 ============
   화면 전체가 공유하는 가변 상태를 한곳에 모아 둔다.
   여기 있는 값이 바뀌면 순위 캐시(invalidateRank)를 반드시 무효화할 것. */
let weights      = {...PURPOSES[0].w};  // 영역별 가중치 (%) — power/cool/network/stability/economy
let activePurpose= 'balanced';          // 선택된 가중치 시나리오 (직접 조정 시 null)
let lastPurpose  = 'balanced';          // 슬라이더로 시나리오에서 벗어난 뒤에도 "되돌아갈 곳"을 기억해 둔다
let selected     = null;                // 분석 탭에서 선택된 국가명
let lastShift    = null;                // 직전 조정으로 인한 순위 변동 요약
let era          = 'now';               // 기후 시나리오: now | e35 | e50 | e80 | e100
let itMW         = 50;                  // 시뮬레이터의 IT 부하 규모 (MW)
let gpuShare     = 60;                  // 전력 중 GPU 랙이 차지하는 비율 (%)
let coolingMode  = 'water';             // 냉각 방식 (air | water | free | liquid)
let filterMode   = 'off';               // 지도 색상 필터 (off | total | 영역키)
let liveOn       = false;               // 실시간 기온 반영 여부
let liveTimer    = null;                // 실시간 갱신 타이머 핸들
let liveState    = {s:'idle', at:null, msg:''};  // 실시간 갱신 상태

const totalWeight = ()=> DKEYS.reduce((a,k)=>a+weights[k],0);
/* weights 는 반드시 이 함수를 통해서만 바꾼다 — 값을 바꾸고 캐시를 무효화하는 걸
   둘 다 잊지 않게 하나로 묶어 둔다. (직접 대입하면 순위가 갱신되지 않는 버그가 난다) */
function setWeights(patch){ Object.assign(weights, patch); invalidateRank(); }
/* ---- 기후 시나리오 ----
   IPCC 중간 경로(SSP2-4.5) 기준 전지구 평균기온 상승폭을 단순 적용한다.
   기후변화로 악화된다고 보는 원자료(기온·물스트레스·재해위험)만 보정하고,
   지진 빈도·정치안정성처럼 수십 년 기후변화와 무관한 지표는 그대로 둔다. */
const ERAS={
  now :{dt:0,   label:'현재'},
  e35 :{dt:1.1, label:'2035'},
  e50 :{dt:2.2, label:'2050'},
  e80 :{dt:3.2, label:'2080'},
  e100:{dt:3.9, label:'2100'},
};

/* 지역별 기후변화 증폭 계수
   전 세계가 똑같이 더워지지 않는다. 북극은 지구 평균의 2~3배로 빨리 데워지고(북극 증폭),
   열대는 상대적으로 완만하다. 남반구는 바다 비중이 커 북반구보다 상승폭이 작다. */
function warmFactor(lat){
  const a=Math.min(Math.abs(lat||0), 90);
  const amp = Math.pow(a/90, 2.2);
  return lat>=0 ? 0.75 + 1.95*amp    // 북반구: 강한 북극 증폭
                : 0.75 + 0.95*amp;   // 남반구: 해양이 완충
}
/* 물 부족 심화 계수 — 아열대 건조대(위도 20~35°)에서 가장 크게 악화된다 */
function droughtFactor(lat){
  const a=Math.abs(lat||0);
  return 0.45 + 1.35*Math.exp(-Math.pow((a-27)/14, 2));
}
/* 기상재해 강화 계수 — 태풍·허리케인이 발생하는 저·중위도에서 크다 */
function stormFactor(lat){
  const a=Math.abs(lat||0);
  return 0.5 + 1.3*Math.exp(-Math.pow((a-20)/18, 2));
}

// eraKey 시나리오에 맞춰 기온(tempC)·물스트레스(waterWRI)·재해위험(wri) 원자료만 악화시킨다.
// 나머지 13개 지표는 기후 시나리오와 무관하므로 그대로 돌려준다.
function adjustedRaw(c, eraKey){
  const scenario = ERAS[eraKey] || ERAS[era] || ERAS.now;
  const dt = scenario.dt;
  if(!dt) return c;
  const lat = (typeof c.lat==='number') ? c.lat : 45;
  const o = {...c};
  o.tempC = c.tempC + dt*warmFactor(lat);
  const dry = c.waterWRI>2.2 ? 0.22 : 0.09;      // 이미 물스트레스가 큰 곳이 더 크게 악화
  o.waterWRI = Math.min(5, c.waterWRI*(1+(dt/2.2)*dry*droughtFactor(lat)));
  o.wri = c.wri + dt*2.2*stormFactor(lat);
  return o;
}
// 원자료 하나에 (기후 보정 후) 최종 점수까지 모두 매긴다: 16개 지표 점수 + 영역 점수 5개 + 최종 점수.
// c.raw 에 원자료를 그대로 백업해 둔다 — rawText() 등이 "원자료" 열을 보여줄 때 쓴다.
function scoreAll(c){
  const raw = {...c};
  const o = {...c, raw};
  FACTORS.forEach(f=>{ o[f.key]=factorScore(raw,f); });
  DKEYS.forEach(d=>{ o[d]=domainScore(raw,d); });
  const tw = totalWeight()||1;
  o.score = DKEYS.reduce((a,d)=>a+o[d]*weights[d],0)/tw;
  return o;
}
function adjust(c, eraKey){ return scoreAll(adjustedRaw(c, eraKey)); }
// 전역 era 를 건드리지 않고 특정 시나리오의 순위를 계산한다
function rankedFor(eraKey){
  return RANKED_SET.map(c=>adjust(c,eraKey)).sort((a,b)=>b.score-a.score);
}

let _rankCache=null;
// 점수에 영향을 주는 모든 변경(가중치·시나리오·원자료)은 invalidateRank()를 거친다.
// 세대 번호를 함께 올려, 지점 점수·시나리오별 순위처럼 같은 조건이면 결과가 같은 계산을
// 그 세대 동안만 재사용하게 한다.
let _rankGen=0;
function invalidateRank(){ _rankCache=null; _rankGen++; }
// 기후 시나리오별 순위 — 비교 탭의 순위 추세가 탭을 열 때마다 5개 시나리오를 다시 계산하지 않게 한다
let _eraRankCache={gen:-1, byEra:{}};
function rankedForCached(eraKey){
  if(_eraRankCache.gen!==_rankGen) _eraRankCache={gen:_rankGen, byEra:{}};
  return _eraRankCache.byEra[eraKey] || (_eraRankCache.byEra[eraKey]=rankedFor(eraKey));
}
function ranked(){
  // map 은 콜백에 (요소, 인덱스)를 넘긴다. adjust 의 2번째 인자가 eraKey 이므로
  // adjust 를 그대로 넘기면 인덱스가 시나리오 키로 새어 들어간다.
  if(!_rankCache) _rankCache = RANKED_SET.map(c=>adjust(c)).sort((a,b)=>b.score-a.score);
  return _rankCache;
}
const color = s => s>=85?'#4FBF87' : s>=65?'#E0A63F' : '#D2634A';
const scoreTier = s => s>=85?'good' : s>=65?'mid' : 'bad';
const stars = s => { const n=Math.round(s/20); return '★★★★★'.slice(0,n)+'☆☆☆☆☆'.slice(0,5-n); };
