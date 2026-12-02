/* ============ 5-E. 실제 공개 데이터 연동 ============
   16개 지표 중 free API로 실측을 받아올 수 있는 것은 연평균 기온(Open-Meteo)뿐이다.
   나머지는 무료 API가 없어, 실측값을 쓰려면 data/countries.js 의 나라 항목에 직접 적는다. */

// 연동 상태: key → {status, year, src, note}.
// 나라 항목에 직접 적힌 실측값(c._given)이 있는 지표는 "실측 입력"으로 표시한다.
const dataStatus = {};
FKEYS.forEach(k=>{
  const n=RANKED_SET.filter(c=>c._given.includes(k)).length;
  dataStatus[k] = n>0
    ? {status:'real', src:'직접 입력한 실측값',
       note: n===RANKED_SET.length ? `${n}개국 모두 실측값 입력` : `${n}/${RANKED_SET.length}개국 실측값 입력 — 나머지는 학습용 추정값`}
    : {status:'est', src:SOURCES[k].n, note:SOURCES[k].d+' (학습용 추정값)'};
});
dataStatus.tempC = {status:'est', src:'문헌 근사치', note:'대표 지점 연평균 기온(°C) — 아래 버튼으로 실측 교체 가능'};

// 최근 1년 관측 기록에서 국가별 연평균 기온을 실제로 받아온다
async function fetchAnnualTemps(){
  const end=new Date(Date.now()-6*864e5), start=new Date(end-364*864e5);
  const fmt=d=>d.toISOString().slice(0,10);
  const targets=RANKED_SET.filter(c=>typeof c.lat==='number');
  const BATCH=12;
  let applied=0, failedBatches=0;
  const totalBatches=Math.ceil(targets.length/BATCH);

  for(let i=0;i<targets.length;i+=BATCH){
    const part=targets.slice(i,i+BATCH);
    const lat=part.map(c=>c.lat.toFixed(3)).join(',');
    const lng=part.map(c=>c.lng.toFixed(3)).join(',');
    const url=`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}`
      +`&start_date=${fmt(start)}&end_date=${fmt(end)}&daily=temperature_2m_mean&timezone=UTC`;
    // 배치 하나가 실패해도 나머지 배치는 계속 시도한다 — 예전엔 여기서 던지면
    // 이미 성공한 앞쪽 배치의 실측값이 반영됐는데도 전체가 "연동 실패"로 표시됐다.
    try{
      const res=await fetchTimeout(url);
      if(!res.ok) throw new Error('HTTP '+res.status);
      let d=await res.json();
      if(!Array.isArray(d)) d=[d];
      d.forEach((row,k)=>{
        const vals=row && row.daily && row.daily.temperature_2m_mean;
        if(!Array.isArray(vals)) return;
        const ok=vals.filter(v=>typeof v==='number');
        if(ok.length<200) return;                      // 결측이 많으면 건너뛴다
        const mean=ok.reduce((a,b)=>a+b,0)/ok.length;
        const c=part[k];
        if(c){
          c.tc=+mean.toFixed(1); setTempC(c, c.tc);
          applied++;
        }
      });
    }catch(e){
      failedBatches++;
    }
  }

  // 내륙 보조 기준점은 부모 국가의 새 기온에 위도 보정을 다시 적용한다
  DATA.filter(c=>c._parent).forEach(c=>{
    const src=RANKED_SET.find(x=>x.n===c._parent);
    if(!src) return;
    c.tc = src.tc + (estTemp(c.lat) - estTemp(src.lat));
    setTempC(c, c.tc);
  });
  // 기준 기온이 바뀌었으므로 실시간 모드의 원본 값도 갱신한다
  DATA.forEach(c=>{ c.tempBase = c.tempC; });
  return {applied, totalBatches, failedBatches};
}

let syncing=false;
async function syncRealData(){
  if(syncing) return;
  syncing=true;
  renderDataPanel('loading');
  // try/finally 로 감싸 예상 밖 오류가 나도 잠금(syncing)이 풀리고 버튼이
  // "불러오는 중…" 상태로 영구히 멈추지 않게 한다.
  try{
    try{
      const {applied:n, totalBatches, failedBatches}=await fetchAnnualTemps();
      dataStatus.tempC = n>0
        ? {status:'real', src:'Open-Meteo 아카이브', year:'최근 12개월',
           note: failedBatches>0
             ? `대표 지점 연평균 기온 실측 (${n}개국 연동, ${failedBatches}/${totalBatches} 구간은 갱신하지 못했습니다)`
             : `대표 지점 연평균 기온 실측 (${n}개국 연동)`}
        : {status:'fail', src:'Open-Meteo', note:'관측 자료를 받지 못했습니다'};
    }catch(e){
      dataStatus.tempC = {status:'fail', src:'Open-Meteo',
        note:'네트워크가 차단되었거나 응답이 없습니다 — 문헌 근사치를 유지합니다'};
    }
  }finally{
    syncing=false;
    SITES.forEach(x=>{ delete x._ref; });   // 지점별 기준점 캐시 무효화
    refresh('data');
  }
}

function renderDataPanel(state){
  const box=$('dataPanel'); if(!box) return;
  const badge=st=>st==='real'?'<span class="ds real">실측 연동</span>'
    :st==='fail'?'<span class="ds fail">연동 실패</span>'
    :'<span class="ds est">추정값</span>';
  const realCount=FKEYS.filter(k=>dataStatus[k].status==='real').length;
  box.innerHTML=`
    <div class="ds-head">
      <div><b>${realCount} / ${FKEYS.length}</b> 항목이 실제 공개 데이터입니다</div>
      <button class="mini-btn ${state==='loading'?'':'primary'}" id="syncBtn"
        ${state==='loading'?'disabled':''}>
        ${state==='loading'?'불러오는 중…':'실측 연평균 기온 불러오기'}</button>
    </div>
    <div class="ds-list">
      ${FKEYS.map(k=>{
        const d=dataStatus[k];
        return `<div class="ds-row">
          <span class="ds-nm">${FLABEL[k]}</span>
          ${badge(d.status)}
          <span class="ds-src">${esc(d.src)}${d.year?` · ${d.year}`:''}</span>
          <span class="ds-note">${esc(d.note||'')}</span>
        </div>`;
      }).join('')}
    </div>
    <div class="ds-foot">16개 지표 중 연평균 기온만 무료 API(Open-Meteo)로 실측 연동이 가능합니다.
      나머지는 무료 공개 API가 없어, 조사한 실측값을 data/countries.js 의 나라 항목에 직접 적으면
      그 값이 쓰이고 여기에 "실측 연동"으로 표시됩니다. 적지 않은 값은 학습용 추정값입니다.</div>`;
  const btn=$('syncBtn');
  if(btn && state!=='loading') btn.onclick=syncRealData;
}
