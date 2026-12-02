/* ============ 5-C. 운영 시뮬레이터 (전력·냉각·탄소·비용) ============ */

// 기후가 좋을수록 PUE(전력효율지표)가 1에 가까워진다
function estPUE(tempScore){ return 1.10 + (1 - tempScore/100) * 0.45; }
// 전력 탄소집약도는 실제 계통 값을 쓴다.
// 재생에너지 비율만으로 추정하면 원자력 비중이 큰 나라(프랑스·스웨덴·한국)가 크게 왜곡된다.
function estCarbonIntensity(c){
  if(typeof c==='number') return Math.round(700 - c*6.2);
  if(typeof c.ci==='number') return c.ci;
  const re=(c.raw&&c.raw.renewPct)||c.renewPct||0;
  return Math.round(700 - re*6.2);
}
// 전기요금 원자료(¢/kWh)를 달러로 환산한다
function estTariff(elecPriceCents){ return (typeof elecPriceCents==='number' ? elecPriceCents : 10)/100; }

// 실시간 기온은 '지금 이 순간' 값이라 연간 효율 추정에는 쓰지 않는다 — 항상 연평균(tempBase)을 쓴다
function annualTempScore(c){
  const base=(typeof c.tempBase==='number') ? c.tempBase : c.tempC;
  const adj=adjustedRaw({...c, tempC:base});
  const f=FACTORS.find(x=>x.key==='tempC');
  return indScore(adj.tempC, f.hi, f.lo);
}
// 냉각 방식별 PUE 보정과 물 사용량 계수
const COOLING = {
  air   :{name:'공랭식',      pue:+0.10, water:0.4, why:'설비가 단순하지만 더운 지역에서 전력을 많이 씁니다'},
  water :{name:'수냉식',      pue:0,     water:1.0, why:'냉각 효율이 좋지만 물을 많이 소비합니다'},
  free  :{name:'외기 냉방',   pue:-0.06, water:0.15,why:'서늘한 지역에서만 가능하며 전력·물을 모두 아낍니다'},
  liquid:{name:'액침 냉각',   pue:-0.12, water:0.1, why:'GPU 고밀도 랙에 적합하나 초기 투자비가 큽니다'},
};

// 외기 냉방 가능 비율은 연평균 기온 점수를 그대로 재사용한다(둘 다 "서늘할수록 좋다"는 같은 신호다)
function freeCoolFeasibility(c){ return Math.max(0, Math.min(1, annualTempScore(c)/100)); }
function simulate(c){
  const cool=COOLING[coolingMode]||COOLING.water;
  const feas = coolingMode==='free' ? freeCoolFeasibility(c) : 1;
  const pueAdj = coolingMode==='free'
    ? cool.pue*feas + COOLING.air.pue*(1-feas)     // 불가능한 만큼 공랭식으로 대체된다
    : cool.pue;
  const waterAdj = coolingMode==='free'
    ? cool.water*feas + COOLING.air.water*(1-feas)
    : cool.water;
  const pue = Math.max(1.03, estPUE(annualTempScore(c)) + pueAdj);
  const annualGWh = itMW * pue * 8760 / 1000;          // 연간 총 전력량
  const coolShare = (pue - 1) / pue;                    // 냉각 등 부대설비 비중
  const ci = estCarbonIntensity(c);
  // GWh × (g/kWh) = 톤  (1GWh = 1e6 kWh, 1e6 g = 1톤 이므로 계수가 상쇄된다)
  const tonsCO2 = annualGWh * ci;                       // 연간 탄소배출 (톤)
  const tariff = estTariff(c.raw ? c.raw.elecPrice : c.elecPrice);
  // GWh × ($/kWh) = 백만 달러  (1e6 kWh × $/kWh = 백만 달러 단위)
  const costM = annualGWh * tariff;                     // 연간 전기요금 (백만 달러)
  const waterKL = annualGWh * 1.8 * (1 - annualTempScore(c)/100) * waterAdj; // 연간 냉각수 (천 톤)
  // 장비 규모 추정: GPU 서버 1대(8GPU) 약 10kW, 일반 서버 약 0.5kW
  const gpuCount = Math.round(itMW*1000*gpuShare/100/1.25);      // GPU 1장당 약 1.25kW
  const serverCount = Math.round(itMW*1000*(100-gpuShare)/100/0.5);
  // GPU 고밀도 랙은 배전·냉각 설비가 더 필요하고, 액침 냉각은 초기 투자가 크다
  const capexPerMW = 7.5 + (gpuShare/100)*6.5 + (coolingMode==='liquid'?2.2:0);
  const capexM = itMW * capexPerMW;
  return {pue, annualGWh, coolShare, ci, tonsCO2, tariff, costM, waterKL,
          gpuCount, serverCount, capexM, capexPerMW, cool, feas};
}

let simBuilt=false;
function buildSimulator(){
  const box=$('simBox'); if(!box) return;
  box.innerHTML=`
    <div class="sim-input">
      <label>IT 부하 규모
        <input type="range" id="mwRange" min="5" max="500" step="5" value="${itMW}"
               aria-label="IT 부하 규모(메가와트)">
        <b id="mwLabel">${itMW}MW</b>
      </label>
      <label>GPU 랙 비중
        <input type="range" id="gpuRange" min="0" max="100" step="5" value="${gpuShare}"
               aria-label="GPU 랙 비중(퍼센트)">
        <b id="gpuLabel">${gpuShare}%</b>
      </label>
      <div class="cool-row">냉각 방식
        ${Object.entries(COOLING).map(([k,v])=>
          `<button type="button" class="cool-btn ${k===coolingMode?'on':''}" data-c="${k}"
            aria-pressed="${k===coolingMode}" title="${v.why}">${v.name}</button>`).join('')}
      </div>
      <div class="sim-hint" id="coolHint">${COOLING[coolingMode].why}</div>
    </div>
    <div class="sim-grid">
      ${[['장비 규모','gear'],['PUE (전력효율)','pue'],['연간 전력 소비','gwh'],
         ['연간 전기요금','cost'],['연간 냉각비 몫','coolcost'],['연간 탄소배출','co2'],
         ['연간 냉각수','water'],['초기 건설비(추정)','capex'],['1위 국가와 비교','cmp']]
        .map(([k,id])=>`<div class="sim-card"><div class="sk">${k}</div>
         <div class="sv" id="sv-${id}">—</div><div class="sn" id="sn-${id}"></div></div>`).join('')}
    </div>
    <div class="sim-note">PUE는 기후 점수와 냉각 방식으로, 탄소집약도는 실제 계통 값으로,
      전력 단가는 전기요금 원자료를 환산한 값입니다.
      장비 수량은 GPU 1장 약 1.25kW, 일반 서버 약 0.5kW로 가정했습니다.</div>`;

  $('mwRange').addEventListener('input',e=>{
    itMW=+e.target.value; $('mwLabel').textContent=itMW+'MW'; updateSimulator(); });
  $('gpuRange').addEventListener('input',e=>{
    gpuShare=+e.target.value; $('gpuLabel').textContent=gpuShare+'%'; updateSimulator(); });
  box.querySelectorAll('.cool-btn').forEach(b=>b.onclick=()=>{
    coolingMode=b.dataset.c;
    box.querySelectorAll('.cool-btn').forEach(x=>{ x.classList.toggle('on',x===b); x.setAttribute('aria-pressed', String(x===b)); });
    $('coolHint').textContent=COOLING[coolingMode].why;
    updateSimulator();
  });
  simBuilt=true;
}
function updateSimulator(){
  if(!simBuilt) buildSimulator();
  const c=ranked().find(x=>x.n===selected); if(!c || !$('sv-pue')) return;
  const r=simulate(c), best=ranked()[0], rb=simulate(best);
  const set=(id,val,note,col)=>{
    const v=$('sv-'+id); if(!v) return;
    v.innerHTML=val; v.style.color=col||'';
    const n=$('sn-'+id); if(n && note!==undefined) n.textContent=note;
  };
  set('gear', `${r.gpuCount.toLocaleString()}<span>GPU</span>`,
      `일반 서버 약 ${r.serverCount.toLocaleString()}대`);
  set('pue', r.pue.toFixed(2),
      coolingMode==='free'
        ? (r.feas>=0.85 ? '외기 냉방 연중 가능'
          : r.feas<=0.05 ? '이 지역은 외기 냉방이 사실상 불가능'
          : `외기 냉방 가능 비율 약 ${Math.round(r.feas*100)}%`)
        : `${r.cool.name} 기준`,
      r.pue<=1.2?'var(--good)':r.pue<=1.35?'var(--mid)':'var(--bad)');
  set('gwh', `${r.annualGWh.toFixed(0)}<span>GWh</span>`, `이 중 ${(r.coolShare*100).toFixed(0)}%가 냉각·부대설비`);
  set('cost', `$${r.costM.toFixed(0)}<span>M</span>`, `단가 $${r.tariff.toFixed(3)}/kWh 가정`);
  set('coolcost', `$${(r.costM*r.coolShare).toFixed(0)}<span>M</span>`, '전기요금 중 냉각이 차지하는 몫');
  set('co2', `${Math.round(r.tonsCO2).toLocaleString()}<span>tCO₂</span>`, `탄소집약도 ${r.ci}g/kWh`,
      r.tonsCO2<100000?'var(--good)':r.tonsCO2<400000?'var(--mid)':'var(--bad)');
  set('water', `${Math.round(r.waterKL).toLocaleString()}<span>천 톤</span>`,
      coolingMode==='free' && r.feas<0.85 ? '부족분은 공랭식으로 대체' : `${r.cool.name} 기준`);
  set('capex', `$${r.capexM.toFixed(0)}<span>M</span>`,
      `MW당 약 $${r.capexPerMW.toFixed(1)}M (GPU ${gpuShare}%${coolingMode==='liquid'?' · 액침':''})`);
  const dCO2=r.tonsCO2-rb.tonsCO2, dCost=r.costM-rb.costM;
  set('cmp', `${dCO2>=0?'+':''}${Math.round(dCO2).toLocaleString()} tCO₂`,
      `${best.n} 대비 전기요금 ${dCost>=0?'+':''}$${dCost.toFixed(0)}M`,
      dCO2>0?'var(--bad)':'var(--good)');
  const el=$('sv-cmp'); if(el) el.style.fontSize='15px';
}
const renderSimulator = updateSimulator;
