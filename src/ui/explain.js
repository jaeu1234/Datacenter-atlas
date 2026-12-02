/* ============ 5-B. 데이터 출처 · 항목 해설 · AI 설명 ============ */
const SOURCES = {
  elecPrice:{n:'GlobalPetrolPrices · IEA',   u:'https://www.globalpetrolprices.com/electricity_prices/', d:'산업용 전기요금', unit:'¢/kWh', fmt:v=>v.toFixed(2)+'¢/kWh'},
  outage   :{n:'각국 규제기관 SAIDI 공표값',  u:'https://www.iea.org/',                                   d:'연간 정전 시간',   unit:'분/년',  fmt:v=>Math.round(v)+'분/년'},
  renewPct :{n:'Ember Global Electricity Review', u:'https://ember-energy.org/',                          d:'재생에너지 발전 비중', unit:'%',  fmt:v=>v+'%'},
  tempC    :{n:'Open-Meteo / NOAA 재분석',   u:'https://open-meteo.com/',                                 d:'연평균 기온',     unit:'℃',   fmt:v=>v.toFixed(1)+'℃'},
  freecool :{n:'연평균 기온에서 환산(배정값)', u:'https://open-meteo.com/',                                d:'외기냉각 가능 비율', unit:'%', fmt:v=>Math.round(v)+'%'},
  humidity :{n:'기후대 추정(배정값)',        u:'https://open-meteo.com/',                                 d:'연평균 상대습도',  unit:'%',   fmt:v=>Math.round(v)+'%'},
  waterWRI :{n:'WRI Aqueduct 물 스트레스',   u:'https://www.wri.org/aqueduct',                            d:'물 스트레스',      unit:'0~5', fmt:v=>v.toFixed(1)},
  cableDist:{n:'해저케이블 지도 추정(배정값)', u:'https://www.submarinecablemap.com/',                     d:'해저케이블 상륙 거리', unit:'km', fmt:v=>Math.round(v)+'km'},
  netSpeed :{n:'Ookla Speedtest Global Index', u:'https://www.speedtest.net/global-index',                d:'평균 인터넷 속도', unit:'Mbps',fmt:v=>Math.round(v)+'Mbps'},
  dcDensity:{n:'수록 지점 좌표 직접 계산',    u:'',                                                        d:'반경 100km 내 데이터센터 수', unit:'개', fmt:v=>v+'개'},
  wri      :{n:'WorldRiskIndex 2024',        u:'https://weltrisikobericht.de/',                           d:'재해 위험 지수(낮을수록 안전)', unit:'점', fmt:v=>v.toFixed(1)+'점'},
  quakes   :{n:'USGS 지진 통계 추정(배정값)', u:'https://earthquake.usgs.gov/',                            d:'규모 5+ 지진(최근 30년)', unit:'회', fmt:v=>v+'회'},
  wgi      :{n:'World Governance Indicators 추정(배정값)', u:'https://info.worldbank.org/governance/wgi/', d:'정치 안정성', unit:'지수', fmt:v=>v.toFixed(2)},
  landPrice:{n:'각국 산업용지 시세 보고서',   u:'https://data.worldbank.org/',                             d:'산업용지 가격',   unit:'$/㎡', fmt:v=>'$'+v+'/㎡'},
  buildCost:{n:'건설비 보고서 추정(배정값)',  u:'',                                                        d:'건설비',          unit:'$/W', fmt:v=>'$'+v.toFixed(1)+'/W'},
  taxBreak :{n:'유치 인센티브 운영 여부(배정값)', u:'',                                                    d:'세금 감면 유무',  unit:'유무', fmt:v=>v>=50?'있음':'없음'},
};
// 원자료 값을 보기 좋게 반환 (없으면 null). scoreAll() 이 c.raw 에 원자료를 백업해 둔다.
function rawText(c,k){
  const src=SOURCES[k]; if(!src) return null;
  return (c.raw && typeof c.raw[k]==='number') ? src.fmt(c.raw[k]) : null;
}

// "왜 이 점수인가" 한 줄 해설
// 항목마다 값의 분포가 달라 고정 임계값(80/55)은 부적절하다.
// 각 항목의 상·하위 3분위를 기준으로 판정한다.
let _cuts=null;
function cuts(){
  if(_cuts) return _cuts;
  _cuts={};
  FKEYS.forEach(k=>{
    const v=RANKED_SET.map(c=>c[k]).sort((a,b)=>a-b);
    const q=f=>v[Math.min(v.length-1, Math.floor(f*(v.length-1)))];
    _cuts[k]={hi:q(0.67), lo:q(0.33)};
  });
  return _cuts;
}
function reasonOf(k,v){
  const c=cuts()[k] || {hi:80, lo:55};
  const hi=v>=c.hi, mid=v>=c.lo;
  switch(k){
    case 'elecPrice': return hi?'전력 단가가 낮아 운영비의 가장 큰 항목을 아낄 수 있습니다'
                        :mid?'전력 단가가 평균 수준입니다'
                            :'전력 단가가 높아 장기 운영비 부담이 큽니다';
    case 'outage'   : return hi?'정전이 드물고 예비 전력이 충분해 무중단 운영에 유리합니다'
                        :mid?'전력망은 안정적이나 대규모 신규 수요 수용에는 협의가 필요합니다'
                            :'정전이 잦아 자체 발전 설비 등 추가 투자가 필요합니다';
    case 'renewPct' : return hi?'수력·풍력 비중이 높아 탄소중립 목표를 맞추기 쉽습니다'
                        :mid?'재생에너지 비중이 중간 수준이라 부족분은 전력구매계약(PPA)으로 메워야 합니다'
                            :'화석연료 비중이 높아 RE100 대응이 어렵습니다';
    case 'tempC'    : return hi?'연평균 기온이 낮아 외기 냉방만으로 서버를 식힐 수 있는 날이 많습니다'
                        :mid?'냉방기 가동이 필요한 시기가 절반가량 됩니다'
                            :'고온다습해 연중 기계식 냉방이 필요하고 냉각 전력이 크게 듭니다';
    case 'freecool' : return hi?'외기 냉방 가능 시간이 길어 냉각 전력을 크게 아낄 수 있습니다'
                        :mid?'외기 냉방은 계절에 따라 부분적으로만 가능합니다'
                            :'외기 냉방이 사실상 불가능해 기계식 냉각에 의존해야 합니다';
    case 'humidity' : return hi?'습도가 적정 범위(40~60%)라 결로·정전기 위험이 모두 낮습니다'
                        :mid?'습도가 다소 치우쳐 있어 가습·제습 설비 보정이 필요합니다'
                            :'습도가 극단적이라(너무 습하거나 건조해) 설비 보정 비용이 큽니다';
    case 'waterWRI' : return hi?'냉각수를 안정적으로 확보할 수 있고 물 분쟁 위험이 낮습니다'
                        :mid?'냉각수 확보는 가능하나 갈수기 사용 제한 가능성이 있습니다'
                            :'물 부족 지역이라 수냉식 냉각이 어렵고 지역 갈등 위험이 있습니다';
    case 'cableDist': return hi?'해저케이블 상륙지점이 가까워 국제 구간 지연시간이 짧습니다'
                        :mid?'국제 회선은 확보되나 주요 허브를 경유해야 합니다'
                            :'해저케이블 상륙지점에서 멀어 국제 구간 지연시간이 깁니다';
    case 'netSpeed' : return hi?'인터넷 인프라가 빨라 이용자 체감 품질이 좋습니다'
                        :mid?'인터넷 속도가 평균 수준입니다'
                            :'인터넷 인프라가 느려 지연시간이 길어집니다';
    case 'dcDensity': return hi?'주변에 데이터센터가 밀집해 상호접속·생태계가 잘 갖춰져 있습니다'
                        :mid?'주변에 데이터센터가 어느 정도 있어 생태계가 형성되는 중입니다'
                            :'주변에 데이터센터가 드물어 상호접속 인프라를 새로 갖춰야 합니다';
    case 'wri'      : return hi?'재해 위험 지수가 낮아 전반적인 자연재해 노출이 적습니다'
                        :mid?'일부 자연재해 위험이 있어 대비가 필요합니다'
                            :'재해 위험 지수가 높아 설비 보호 비용이 크게 듭니다';
    case 'quakes'   : return hi?'지진이 드물어 내진 설계 부담이 적습니다'
                        :mid?'지진이 간헐적으로 발생해 내진 설계가 권장됩니다'
                            :'지진이 잦아 내진·면진 설비 투자가 필수적입니다';
    case 'wgi'      : return hi?'정치가 안정적이라 정책 변화에 따른 사업 리스크가 낮습니다'
                        :mid?'정치 안정성이 보통 수준입니다'
                            :'정치가 불안정해 정책·규제 리스크가 큽니다';
    case 'landPrice': return hi?'산업용지 가격이 낮아 대규모 캠퍼스를 조성하기 좋습니다'
                        :mid?'산업용지 가격이 평균 수준입니다'
                            :'산업용지 가격이 높아 부지 확보 비용이 큰 부담이 됩니다';
    case 'buildCost': return hi?'건설비가 낮아 초기 투자 부담이 적습니다'
                        :mid?'건설비가 평균 수준입니다'
                            :'건설비가 높아 초기 투자 부담이 큽니다';
    case 'taxBreak' : return v>=50?'세금 감면 등 유치 인센티브가 있어 초기 투자 부담을 덜 수 있습니다'
                            :'알려진 세금 감면·유치 인센티브가 없습니다';
  }
  return '';
}

// 해당 국가에 실제로 데이터센터가 있는지 조회
function sitesInCountry(name){ return SITES.filter(s=>s.ct===name); }

// AI 자연어 추천 설명
function aiNarrative(c){
  const list=ranked(), rank=list.findIndex(x=>x.n===c.n)+1;
  const sorted=[...FACTORS].sort((a,b)=>c[b.key]-c[a.key]);
  const strong=sorted.filter(f=>c[f.key]>=75).slice(0,4);
  const weak=sorted.filter(f=>c[f.key]<55).slice(-3).reverse();
  const purpose=PURPOSES.find(p=>p.id===activePurpose);
  const pName=purpose?purpose.name:'사용자 지정 가중치';
  const real=sitesInCountry(c.n);
  const eraTxt = era==='now' ? '' :
    ` ${ERAS[era].label}년 기후 시나리오를 적용한 결과입니다.`;

  let head;
  if(rank===1) head=`<b>${c.n}</b>를 1순위로 추천합니다.`;
  else if(rank<=5) head=`<b>${c.n}</b>는 상위권(${rank}위) 후보입니다.`;
  else if(c.score>=65) head=`<b>${c.n}</b>는 조건부로 검토할 만합니다 (${rank}위).`;
  else head=`<b>${c.n}</b>는 현재 기준에서는 권장하기 어렵습니다 (${rank}위).`;

  const bullets = strong.length
    ? strong.map(f=>`<li><span class="mk">✓</span>${f.label} ${c[f.key]}점 — ${reasonOf(f.key,c[f.key])}</li>`).join('')
    : `<li><span class="mk">✓</span>뚜렷한 강점 항목이 없습니다</li>`;

  let realTxt;
  if(real.length){
    const cos=[...new Set(real.map(r=>r.co))];
    realTxt=`<div class="ai-real">✔ 실제로 ${cos.join(', ')}가 이곳에 데이터센터를 운영 중입니다 (${real.length}개 지점).
      모델의 판단이 기업들의 실제 선택과 일치합니다.</div>`;
  }else if(c.score>=80){
    realTxt=`<div class="ai-real warn">! 점수는 높지만 아직 주요 기업의 대형 데이터센터가 없습니다.
      전력·통신은 좋아도 이용자와 멀어 지연시간이 길거나, 시장 규모가 작기 때문일 수 있습니다.</div>`;
  }else realTxt='';

  const concl = c.score>=80
    ? `따라서 <b>${pName}</b> 기준으로 ${c.n}는 적합한 입지입니다.`
    : c.score>=65
    ? `<b>${pName}</b> 기준으로 무난하지만, 위 약점을 보완할 계획이 필요합니다.`
    : `<b>${pName}</b> 기준으로는 다른 후보를 먼저 검토하는 편이 낫습니다.`;

  return `<div class="ai-head">${head} 총점 <b>${c.score.toFixed(1)}점</b>입니다.${eraTxt}</div>
    <div class="ai-sec"><div class="ai-sub">① 장점</div>
      <ul class="flist good">${bullets}</ul></div>
    <div class="ai-sec"><div class="ai-sub">② 단점</div>
      ${weak.length ? `<ul class="flist bad">${
        weak.map(f=>`<li><span class="mk">△</span>${f.label} ${c[f.key]}점 — ${reasonOf(f.key,c[f.key])}</li>`).join('')}</ul>`
        : '<div class="ai-none">뚜렷한 약점 항목이 없습니다.</div>'}</div>
    <div class="ai-sec"><div class="ai-sub">③ 실제 사례</div>
      ${realTxt || '<div class="ai-none">참고할 실제 운영 사례가 수록되어 있지 않습니다.</div>'}</div>
    <div class="ai-sec"><div class="ai-sub">④ 추천 여부</div>
      <div class="ai-concl">${concl}</div></div>`;
}
