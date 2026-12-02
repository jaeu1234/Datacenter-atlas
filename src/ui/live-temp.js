/* ============ 5. 실시간 기온 ============ */
DATA.forEach(c=>c.tempBase=c.tempC);   // 실시간 모드가 꺼졌을 때 되돌아갈 연평균 기온(원자료, °C)

// URL 길이 제한을 피하려고 좌표를 나눠서 요청한다 (한 번에 40개씩)
const LIVE_BATCH=40;
async function fetchBatch(items){
  const lat=items.map(c=>c.lat.toFixed(3)).join(',');
  const lng=items.map(c=>c.lng.toFixed(3)).join(',');
  const res=await fetchTimeout(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m`);
  if(!res.ok) throw new Error('HTTP '+res.status);
  let d=await res.json();
  if(!Array.isArray(d)) d=[d];
  d.forEach((x,i)=>{
    const t=x&&x.current&&x.current.temperature_2m;
    if(typeof t==='number'&&items[i]){ items[i].liveC=t; items[i].tempLiveC=t; }
  });
}
let liveFetching=false;
async function fetchLive(){
  // 버튼 연타나 10분 타이머와 수동 갱신이 겹치면 여러 요청이 동시에 날아가고,
  // 늦게 도착한 응답이 최신 응답을 덮어써 화면에 오래된 기온이 남을 수 있다.
  if(liveFetching) return;
  liveFetching=true;
  liveState={s:'load',at:liveState.at,msg:''}; renderLive();
  try{
    const batches=[];
    for(let i=0;i<DATA.length;i+=LIVE_BATCH) batches.push(DATA.slice(i,i+LIVE_BATCH));
    const results=await Promise.allSettled(batches.map(fetchBatch));
    const ok=results.filter(r=>r.status==='fulfilled').length;
    if(ok===0) throw new Error('모든 요청 실패');
    liveState={s:'ok',at:new Date(),
      msg: ok<batches.length ? `일부 지역(${batches.length-ok}/${batches.length} 구간)은 갱신하지 못했습니다.` : ''};
    if(liveOn) applyTemp();
  }catch(e){
    liveState={s:'err',at:liveState.at,msg:'실시간 데이터를 불러오지 못했습니다.'};
    announce('실시간 기온을 불러오지 못했습니다. 기준 데이터로 계속 계산합니다.');
  }finally{
    liveFetching=false;
  }
  renderLive();
  refresh('live');
}
// 기온(raw °C)과 거기서 파생되는 외기냉각 비율을 함께 갱신해야 점수 엔진에 실제로 반영된다
function applyTemp(){
  DATA.forEach(c=>{
    setTempC(c, (liveOn&&typeof c.tempLiveC==='number') ? c.tempLiveC : c.tempBase);
  });
}
function setLive(on){
  liveOn=on; if(liveTimer){clearInterval(liveTimer);liveTimer=null;}
  if(on && era!=='now'){
    // 현재 시각의 기온에 미래 상승폭을 덧씌우면 의미가 없으므로 시나리오를 현재로 되돌린다
    era='now'; invalidateRank();
    if(typeof renderEras==='function') renderEras();
    const note=document.getElementById('eraNote');
    if(note) note.innerHTML='실시간 기온을 켜면 기후 시나리오는 <b>현재</b>로 고정됩니다. '+
      '미래 시나리오를 보려면 실시간 기온을 꺼주세요.';
    if(filterMode!=='off') paintGrid();
  }
  if(on){ fetchLive(); liveTimer=setInterval(fetchLive,600000); }
  else{ applyTemp(); renderLive(); refresh('live'); }
}
function renderLive(){
  const el=document.getElementById('liveBar');
  const tm=liveState.at?liveState.at.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):'—';
  let dot='off',txt='기준 데이터(연평균 기반)로 계산 중';
  if(liveOn&&liveState.s==='ok'){dot='on';txt=`실시간 기온 반영 중 · ${tm} 갱신 · 10분마다 자동`;}
  if(liveOn&&liveState.s==='load'){dot='load';txt='실시간 기온 불러오는 중…';}
  if(liveOn&&liveState.s==='err'){dot='err';txt=liveState.msg;}
  el.innerHTML=`<div class="live-left"><span class="live-dot ${dot}"></span><span class="live-text">${txt}</span></div>
    <div class="live-right"><label class="switch"><input type="checkbox" id="lt" ${liveOn?'checked':''}><span>실시간 기온 반영</span></label>
    <button class="mini-btn" id="lr" ${(liveOn&&!liveFetching)?'':'disabled'}>지금 갱신</button></div>`;
  document.getElementById('lt').onchange=e=>setLive(e.target.checked);
  document.getElementById('lr').onclick=()=>{ if(liveOn) fetchLive(); };
}
