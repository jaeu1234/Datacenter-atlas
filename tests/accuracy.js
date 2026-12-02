/* 계산이 "맞는지"를 검사한다 (tests/run.js 가 불러 쓴다).
   run.js 의 기존 검사는 앱이 오류 없이 돌고 값이 범위 안에 있는지를 본다. 여기서는
   알고리즘 문서의 정의대로 계산되는지(정답값), 바뀌어야 할 방향으로 바뀌는지(단조성),
   외부 데이터를 받았을 때 제대로 반영되는지(Open-Meteo 응답을 흉내 낸 가짜 응답)를 본다.

   그룹마다 앱을 새로 띄워(fresh) 한 검사가 바꾼 상태가 다음 검사에 새지 않게 한다.
   DOM·Leaflet 스텁은 run.js 가 전역에 먼저 깔아 둔다. */

// 앱 안쪽의 함수·상태를 꺼내 쓰기 위한 목록. let 변수는 읽기·쓰기 함수로 감싼다.
const EXPORTS = `{
  indScore, humidityScore, factorScore, domainScore, scoreAll, adjustedRaw, rankedFor, ranked,
  invalidateRank, setWeights, getWeights:()=>({...weights}), ERAS, warmFactor,
  FACTORS, FBY_DOMAIN, DOMAINS, DKEYS, PURPOSES,
  estPUE, COOLING, simulate, setCooling:m=>{ coolingMode=m; }, getItMW:()=>itMW,
  siteEval, SITES, RANKED_SET, DATA, nearest, estTemp, setTempC, buildGrid,
  toCSV, buildReport, setSelected:n=>{ selected=n; },
  restoreFromURL, shareURL,
  getState:()=>({selected, era, itMW, weights:{...weights}, activePurpose}),
  syncRealData, fetchLive, applyTemp, setLiveOn:v=>{ liveOn=v; }, getLiveState:()=>liveState, dataStatus
}`;
const fresh = script => new Function(script + '\nreturn ' + EXPORTS + ';')();

async function runAccuracy(script){
  const results=[];
  const ok=(group,name,cond,detail='')=>results.push({group,name,ok:!!cond,detail});
  const close=(a,b,eps=1e-9)=>Math.abs(a-b)<=eps;

  /* ---- A. 점수 공식 정답값 ---- */
  {
    const a=fresh(script), G='점수 공식';
    // A1. 선형 환산: 100점 기준이면 100, 0점 기준이면 0, 그 가운데면 50, 범위 밖은 잘린다
    const bad=[];
    a.FACTORS.filter(f=>!f.special).forEach(f=>{
      const mid=(f.hi+f.lo)/2, beyondHi=f.hi+(f.hi-f.lo), beyondLo=f.lo-(f.hi-f.lo);
      const got=[f.hi,f.lo,mid,beyondHi,beyondLo].map(v=>a.factorScore({[f.key]:v},f));
      if(String(got)!==String([100,0,50,100,0])) bad.push(`${f.key}: ${got}`);
    });
    ok(G,'16개 지표 선형 환산 (100점·0점 기준, 중간값 50, 범위 밖 잘림)', !bad.length, bad.join('; '));
    // A2. 습도: 40~60% 가 100점, 20%·80% 에서 0점까지 직선으로 줄어든다
    const hum=[[50,100],[40,100],[60,100],[30,50],[70,50],[20,0],[80,0],[10,0],[95,0]];
    const hbad=hum.filter(([h,e])=>a.humidityScore(h)!==e).map(([h,e])=>`${h}%→${a.humidityScore(h)}(기대 ${e})`);
    ok(G,'습도 특수 규칙 (40~60% 100점, 20·80% 0점)', !hbad.length, hbad.join(', '));
    // A3. 영역 안 비중의 합은 1, 기본 가중치 합은 100
    const sbad=a.DKEYS.filter(d=>!close(a.FBY_DOMAIN[d].reduce((s,f)=>s+f.share,0),1));
    ok(G,'영역마다 지표 비중 합이 1', !sbad.length, sbad.join(','));
    ok(G,'기본 영역 가중치 합 100', a.DOMAINS.reduce((s,d)=>s+d.w,0)===100);
    // A4. 영역 점수 = Σ(지표점수 × 비중): 한 지표만 만점이고 나머지가 0점이면 영역 점수는 그 지표의 비중 × 100
    const allLow=Object.fromEntries(a.FACTORS.map(f=>[f.key, f.special?0:f.lo]));
    const dbad=[];
    a.FACTORS.forEach(f=>{
      const c={...allLow, [f.key]: f.special?50:f.hi};
      const got=a.domainScore(c,f.domain);
      if(!close(got,f.share*100,1e-6)) dbad.push(`${f.key}: ${got} (기대 ${f.share*100})`);
    });
    ok(G,'영역 점수 = 지표점수 × 영역 내 비중의 합', !dbad.length, dbad.join('; '));
    // A5. 최종 점수 = Σ(영역 점수 × 가중치) ÷ 가중치 합: 경제만 0점이고 나머지 만점이면 기본 가중치에서 90점
    a.setWeights({...a.PURPOSES[0].w});
    const allHi=Object.fromEntries(a.FACTORS.map(f=>[f.key, f.special?50:f.hi]));
    const econLow={...allHi}; a.FBY_DOMAIN.economy.forEach(f=>{ econLow[f.key]=f.lo; });
    const s=a.scoreAll(econLow).score;
    ok(G,'최종 점수 = 영역 점수의 가중 평균 (경제만 0점 → 90점)', close(s,90,1e-9), `${s}`);
    a.setWeights({power:50,cool:20,network:10,stability:10,economy:10});
    const s2=a.scoreAll(econLow).score;
    ok(G,'가중치를 바꾸면 그 비율대로 (전력 중시 → 90점)', close(s2,90,1e-9), `${s2}`);
    a.setWeights({power:100,cool:0,network:0,stability:0,economy:0});
    const powerLow={...allHi}; a.FBY_DOMAIN.power.forEach(f=>{ powerLow[f.key]=f.lo; });
    ok(G,'전력 가중치만 있으면 최종 점수 = 전력 영역 점수', close(a.scoreAll(powerLow).score,0) && close(a.scoreAll(allHi).score,100));
  }

  /* ---- B. 기후 시나리오의 방향 ---- */
  {
    const a=fresh(script), G='기후 시나리오';
    const order=['now','e35','e50','e80','e100'];
    const bad={temp:[],water:[],wri:[],cool:[],other:[]};
    a.RANKED_SET.forEach(c=>{
      const seq=order.map(k=>a.adjustedRaw(c,k));
      for(let i=1;i<seq.length;i++){
        if(!(seq[i].tempC>seq[i-1].tempC)) bad.temp.push(`${c.n} ${order[i]}`);
        // 물 스트레스는 상한(5)에 닿기 전까지는 반드시 커져야 한다 — '같거나 커짐'만 보면 악화를 빼먹어도 통과한다
        const w0=seq[i-1].waterWRI, w1=seq[i].waterWRI;
        if(w1>5 || (w0<5 && c.waterWRI>0 ? !(w1>w0) : w1<w0)) bad.water.push(`${c.n} ${order[i]}`);
        if(!(seq[i].wri>seq[i-1].wri)) bad.wri.push(`${c.n} ${order[i]}`);
        if(a.domainScore(seq[i],'cool')>a.domainScore(seq[i-1],'cool')+1e-9) bad.cool.push(`${c.n} ${order[i]}`);
      }
      // 기후와 무관한 13개 지표는 그대로여야 한다
      const last=seq[seq.length-1];
      a.FACTORS.filter(f=>!['tempC','waterWRI','wri','freecool'].includes(f.key)).forEach(f=>{
        if(last[f.key]!==c[f.key]) bad.other.push(`${c.n} ${f.key}`);
      });
    });
    ok(G,'미래로 갈수록 기온 상승 (68개국 × 4단계)', !bad.temp.length, bad.temp.slice(0,3).join(', '));
    ok(G,'미래로 갈수록 물 부족 악화 (상한 5 전까지 반드시 증가)', !bad.water.length, bad.water.slice(0,3).join(', '));
    ok(G,'미래로 갈수록 재해 위험 증가', !bad.wri.length, bad.wri.slice(0,3).join(', '));
    ok(G,'미래로 갈수록 냉각 점수가 오르지 않음', !bad.cool.length, bad.cool.slice(0,3).join(', '));
    ok(G,'기후와 무관한 지표는 그대로', !bad.other.length, bad.other.slice(0,3).join(', '));
    ok(G,'북극 증폭: 고위도 > 저위도, 북반구 > 남반구', a.warmFactor(70)>a.warmFactor(10) && a.warmFactor(60)>a.warmFactor(-60));
    const c0=a.RANKED_SET[0], snap=JSON.stringify(c0); a.adjustedRaw(c0,'e100');
    ok(G,'시나리오 계산이 원자료를 바꾸지 않음', JSON.stringify(c0)===snap);
  }

  /* ---- C. 운영 시뮬레이터의 방향 ---- */
  {
    const a=fresh(script), G='시뮬레이터';
    ok(G,'기후 점수가 좋을수록 PUE 가 낮다', a.estPUE(100)<a.estPUE(50) && a.estPUE(50)<a.estPUE(0) && close(a.estPUE(100),1.10,1e-9));
    const P=a.COOLING;
    ok(G,'냉각 방식 PUE 순서: 액침 < 외기 < 수냉 < 공랭', P.liquid.pue<P.free.pue && P.free.pue<P.water.pue && P.water.pue<P.air.pue);
    a.setCooling('water');
    const list=a.ranked(), byT=[...list].sort((x,y)=>x.raw.tempC-y.raw.tempC);
    const cold=a.simulate(byT[0]), hot=a.simulate(byT[byT.length-1]);
    ok(G,`추운 나라(${byT[0].n})가 더운 나라(${byT[byT.length-1].n})보다 PUE 가 낮다`, cold.pue<hot.pue, `${cold.pue} vs ${hot.pue}`);
    ok(G,'연간 전력량 = IT 부하 × PUE × 8,760시간', close(cold.annualGWh, a.getItMW()*cold.pue*8760/1000,1e-9));
    a.setCooling('air'); const air=a.simulate(byT[0]); a.setCooling('liquid'); const liq=a.simulate(byT[0]);
    ok(G,'같은 나라에서 액침 냉각이 공랭식보다 PUE 가 낮다', liq.pue<air.pue, `${liq.pue} vs ${air.pue}`);
  }

  /* ---- D. 지점 평가·지도 격자 ---- */
  {
    const a=fresh(script), G='지점·격자';
    // D1. 지점 기온 = 기준 국가 연평균 + 위도 차이에 따른 보정
    const tbad=a.SITES.filter(s=>{ const r=a.siteEval(s); return !close(r.est, r.ref.tc+(a.estTemp(s.lat)-a.estTemp(r.ref.lat)),1e-9); });
    const shifted=a.SITES.filter(s=>{ const r=a.siteEval(s); return Math.abs(r.est-r.ref.tc)>0.5; }).length;
    ok(G,'지점 기온 = 기준 국가 기온 + 위도 보정 (212곳)', !tbad.length && shifted>0, tbad.slice(0,3).map(s=>s.pl).join(', '));
    // D2. 기준 국가 기온이 바뀌면 지점 평가에도 반영된다 (예전 버그: 처음 값을 계속 썼다)
    const s0=a.SITES[0], r0=a.siteEval(s0), before=r0.est;
    r0.ref.tc+=5; a.setTempC(r0.ref, r0.ref.tc); a.invalidateRank();
    ok(G,'기준 국가 기온 +5℃ → 지점 기온 +5℃', close(a.siteEval(s0).est, before+5, 1e-9), `${before} → ${a.siteEval(s0).est}`);
    // D3. 격자: 허브에서 멀수록 통신·전력을 깎고 땅값은 내리며, 허브 근처는 그대로다
    const b=fresh(script), cells=b.buildGrid();
    let reduced=0; const gbad=[];
    cells.forEach(cell=>{
      const [[la,lo],[la2,lo2]]=cell.bounds, {ref,dist}=b.nearest((la+la2)/2,(lo+lo2)/2), m=cell.m;
      if(m.netSpeed>ref.netSpeed || m.outage<ref.outage || m.landPrice>ref.landPrice) gbad.push(`${la},${lo}`);
      if(m.netSpeed<ref.netSpeed) reduced++;
      if(dist<=400 && (m.netSpeed!==ref.netSpeed || m.outage!==ref.outage)) gbad.push(`허브 근처 ${la},${lo}`);
    });
    ok(G,`격자 ${cells.length}칸: 허브에서 멀면 감점, 가까우면 그대로`, !gbad.length && reduced>50, gbad.slice(0,3).join(', ')+` (감점된 칸 ${reduced})`);
  }

  /* ---- E. 외부 데이터 반영 (가짜 Open-Meteo 응답) ---- */
  {
    const G='외부 데이터 반영', realFetch=global.fetch;
    const coords=url=>{ const q=new URL(url).searchParams; return q.get('latitude').split(',').map(Number); };
    const base=lat=>Math.round((25-0.4*Math.abs(lat))*10)/10;          // 위도로 정한 가짜 연평균
    const reply=(arr)=>({ok:true,status:200,json:async()=>arr.length===1?arr[0]:arr});
    const archive=url=>reply(coords(url).map(lat=>({daily:{temperature_2m_mean:
      Array.from({length:364},(_,i)=>base(lat)+(i%2?3:-3))}})));          // 평균이 정확히 base 가 되도록 ±3 번갈아
    const forecast=url=>reply(coords(url).map(lat=>({current:{temperature_2m:base(lat)+10}})));
    try{
      // E1. 연평균 기온 동기화: 모든 국가가 받은 관측치의 평균으로 바뀐다
      const a=fresh(script);
      const site=a.SITES.find(s=>Math.abs(s.lat)>40), estBefore=a.siteEval(site).est;
      global.fetch=async url=>/archive-api/.test(url)?archive(url):{ok:false,status:500,json:async()=>({})};
      await a.syncRealData();
      const wrong=a.RANKED_SET.filter(c=>c.tc!==Number(base(Number(c.lat.toFixed(3))).toFixed(1)));
      ok(G,'연평균 기온 = 받은 일별 관측치의 평균 (68개국)', !wrong.length, wrong.slice(0,3).map(c=>`${c.n} ${c.tc}`).join(', '));
      ok(G,'연동 상태가 "실측"으로 바뀜', a.dataStatus.tempC.status==='real' && /68개국/.test(a.dataStatus.tempC.note), JSON.stringify(a.dataStatus.tempC));
      // 부모가 순위 목록에 있는 보조 기준점만 갱신 대상이다(앱도 부모를 못 찾으면 건너뛴다)
      const aux=a.DATA.filter(c=>c._parent && a.RANKED_SET.some(x=>x.n===c._parent));
      const auxBad=aux.filter(c=>{ const p=a.RANKED_SET.find(x=>x.n===c._parent); return !close(c.tc, p.tc+(a.estTemp(c.lat)-a.estTemp(p.lat)),1e-9); });
      ok(G,'내륙 보조 기준점도 부모 국가 기온 + 위도 보정으로 갱신', aux.length>0 && !auxBad.length, auxBad.slice(0,3).map(c=>c.n).join(', '));
      const r=a.siteEval(site);
      ok(G,'동기화 후 지점 평가가 새 기온을 쓴다', close(r.est, r.ref.tc+(a.estTemp(site.lat)-a.estTemp(r.ref.lat)),1e-9) && r.est!==estBefore, `${estBefore} → ${r.est}`);
      ok(G,'실시간 기온의 기준값(tempBase)도 갱신', a.DATA.every(c=>c.tempBase===c.tempC));
      // E2. 일부 구간만 실패해도 나머지는 반영하고, 실패 구간 수를 알린다
      const b=fresh(script); let n=0;
      global.fetch=async url=>(n++===0)?{ok:false,status:500,json:async()=>({})}:archive(url);
      await b.syncRealData();
      ok(G,'일부 구간 실패: 나머지는 반영, 실패 구간을 안내', b.dataStatus.tempC.status==='real' && /구간은 갱신하지 못했습니다/.test(b.dataStatus.tempC.note), b.dataStatus.tempC.note);
      // E3. 모두 실패: 연동 실패로 표시하고 기존 값 유지
      const c=fresh(script), tcBefore=c.RANKED_SET.map(x=>x.tc).join();
      global.fetch=async()=>({ok:false,status:503,json:async()=>({})});
      await c.syncRealData();
      ok(G,'모두 실패: "연동 실패" 표시, 기존 기온 유지', c.dataStatus.tempC.status==='fail' && c.RANKED_SET.map(x=>x.tc).join()===tcBefore);
      // E4. 실시간 기온: 켜면 받은 현재 기온으로 계산하고, 끄면 연평균으로 돌아온다
      const d=fresh(script); global.fetch=async url=>/forecast/.test(url)?forecast(url):{ok:false,status:500,json:async()=>({})};
      const coolBefore=d.ranked().find(x=>x.n==='핀란드').cool;
      d.setLiveOn(true); await d.fetchLive();
      const lbad=d.DATA.filter(x=>x.tempLiveC!==base(Number(x.lat.toFixed(3)))+10 || x.tempC!==x.tempLiveC);
      ok(G,'실시간 기온 켜기: 받은 현재 기온으로 계산', d.getLiveState().s==='ok' && !lbad.length, lbad.slice(0,3).map(x=>x.n).join(', '));
      d.invalidateRank();
      ok(G,'실시간 기온이 더 높으면 냉각 점수가 내려감', d.ranked().find(x=>x.n==='핀란드').cool<coolBefore);
      d.setLiveOn(false); d.applyTemp();
      ok(G,'실시간 기온 끄기: 연평균으로 복귀', d.DATA.every(x=>x.tempC===x.tempBase));
    }finally{ global.fetch=realFetch; }
  }

  /* ---- F. 공유 링크 ---- */
  {
    const G='공유 링크';
    const withHash=(h,fn)=>{ global.location.hash=h; try{ return fn(); }finally{ global.location.hash=''; } };
    const a=fresh(script);
    withHash('#c='+encodeURIComponent('독일')+'&e=e50&mw=120&w=50-20-10-10-10&p=power', ()=>a.restoreFromURL());
    const st=a.getState();
    ok(G,'국가·시나리오·규모·가중치·목적 복원', st.selected==='독일' && st.era==='e50' && st.itMW===120 && st.activePurpose==='power'
      && JSON.stringify(st.weights)===JSON.stringify({power:50,cool:20,network:10,stability:10,economy:10}), JSON.stringify(st));
    const link=a.shareURL(), b=fresh(script);
    withHash('#'+link.split('#')[1], ()=>b.restoreFromURL());
    ok(G,'만든 링크를 다시 열면 같은 상태', JSON.stringify(b.getState())===JSON.stringify(st), JSON.stringify(b.getState()));
    const c=fresh(script), def=JSON.stringify(c.getState());
    withHash('#w=Infinity-1-1-1-1&e=constructor&c='+encodeURIComponent('<img>')+'&mw=1e9', ()=>c.restoreFromURL());
    const cs=c.getState();
    ok(G,'잘못된 값은 무시 (가중치 Infinity, 시나리오 constructor, 없는 국가)', cs.era==='now' && cs.selected===JSON.parse(def).selected
      && JSON.stringify(cs.weights)===JSON.stringify(JSON.parse(def).weights) && cs.itMW===300, JSON.stringify(cs));
  }

  /* ---- K. 내보내기 내용 ---- */
  {
    const a=fresh(script), G='내보내기';
    const top=a.ranked()[0], row=a.toCSV().replace(/^﻿/,'').split('\n')[1].split(',');
    const fac=a.FACTORS.map((f,i)=>Number(row[4+i])===top[f.key]).every(Boolean);
    ok(G,'CSV 1행 = 1위 국가의 순위·이름·총점·16개 지표 점수', row[0]==='1' && row[1]===top.n && row[3]===top.score.toFixed(2) && fac, row.slice(0,6).join(','));
    a.setSelected(top.n);
    const rep=a.buildReport();
    ok(G,'보고서에 선택 국가 이름·점수·순위', rep.includes(top.n) && rep.includes(`**${top.score.toFixed(1)} / 100**`) && rep.includes('1위'));
  }
  return results;
}
module.exports={runAccuracy};
