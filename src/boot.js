/* ============ 7. 초기화 ============ */
$('stCount').textContent=SITES.length;
const scn=$('siteCountNote');
if(scn) scn.textContent=`전 세계에는 약 11,000개의 데이터센터가 있습니다. `
  +`이 지도에는 ${new Set(SITES.map(x=>x.co)).size}개 사업자의 대표 캠퍼스 ${SITES.length}곳을 표시합니다.`;
// 같은 도시의 지점은 하나로 묶여 표시되므로 마커 수를 함께 알려 준다
$('stCountLabel').textContent = GROUPS.length<SITES.length
  ? `수록 지점 · ${GROUPS.length}군` : '수록 지점';
$('stCountLabel').title = `데이터센터 ${SITES.length}곳을 지도에서는 ${GROUPS.length}개 마커로 묶어 표시합니다`;
restoreFromURL();
applyTemp(); invalidateRank();
renderLive(); renderChips(); buildWeights(); renderImpact();
buildRankList(); updateRankList(); buildDetail(); buildCompare(); updateMarkerColors();
renderEras(); renderSources();
/* ---- 아코디언: 분석 탭의 긴 섹션을 접을 수 있게 ---- */
function setupAccordion(){
  document.querySelectorAll('#analysisPane section').forEach((sec,i)=>{
    const body=sec.querySelector('.ai-box,.detail,.break-box,.sim-box,.site-cmp');
    if(!body) return;
    const head=sec.querySelector('.sec-head'), h2=head.querySelector('h2');
    head.classList.add('collapsible');
    head.insertAdjacentHTML('beforeend','<span class="acc-arrow" aria-hidden="true">▾</span>');
    // 예전엔 머리줄 전체에 role=button 을 줬는데, 그러면 안의 <h2> 가 제목으로 인식되지 않아
    // 화면 낭독기의 '제목으로 이동'에서 분석 탭 섹션이 사라졌다. 제목 안에 진짜 버튼을 넣는다.
    if(!body.id) body.id='acc-body-'+i;
    const btn=document.createElement('button');
    btn.type='button'; btn.className='acc-btn';
    btn.setAttribute('aria-expanded','true'); btn.setAttribute('aria-controls', body.id);
    while(h2.firstChild) btn.appendChild(h2.firstChild);
    h2.appendChild(btn);
    // 머리줄 어디를 눌러도 접히게 한다. 버튼을 누르면(Enter·Space 포함) 클릭이 머리줄로 올라와 한 번만 처리된다
    head.addEventListener('click',()=>{
      const closed=sec.classList.toggle('closed');
      btn.setAttribute('aria-expanded', String(!closed));
    });
  });
}

/* ---- 기본 / 고급 모드 ---- */
function setMode(adv){
  $('weights').style.display = adv ? '' : 'none';
  $('modeHint').style.display = adv ? 'none' : '';
  $('modeAdv').classList.toggle('on', adv);
  $('modeBasic').classList.toggle('on', !adv);
  $('modeAdv').setAttribute('aria-pressed', String(adv));
  $('modeBasic').setAttribute('aria-pressed', String(!adv));
}

$('modeBasic').onclick=e=>{ e.stopPropagation(); setMode(false); };
$('modeAdv').onclick=e=>{ e.stopPropagation(); setMode(true); };
setMode(true);   // 가중치 슬라이더를 기본으로 펼쳐 둔다

/* ---- 예시 데이터 배너 ---- */
// 저장소를 못 쓰는 환경에서도 앱이 멈추지 않도록 감싼다
const store={
  get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
  set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} },
};
if(store.get('atlas.banner')==='closed'){ $('dataBanner').style.display='none'; $('nbReopen').style.display='block'; }
$('nbClose').onclick=()=>{
  $('dataBanner').style.display='none'; $('nbReopen').style.display='block';
  store.set('atlas.banner','closed');
};
$('nbReopen').onclick=()=>{
  $('dataBanner').style.display='flex'; $('nbReopen').style.display='none';
  store.set('atlas.banner','open');
};

$('repPreview').onclick=previewReport;
$('repDownload').onclick=downloadReport;
$('repCSV').onclick=()=>download(
  `datacenter-scores-${new Date().toISOString().slice(0,10)}.csv`, toCSV(), 'text/csv;charset=utf-8');
$('repPDF').onclick=()=>{
  const box=$('reportBox');
  box.style.display='block'; box.textContent=buildReport();
  document.body.classList.add('printing');
  setTimeout(()=>{ window.print();
    setTimeout(()=>document.body.classList.remove('printing'),400); },120);
};
$('repShare').onclick=async ()=>{
  const url=shareURL();
  try{ await navigator.clipboard.writeText(url); $('repShare').textContent='링크가 복사되었습니다'; announce('분석 결과 링크를 복사했습니다'); }
  catch(e){ prompt('아래 링크를 복사하세요', url); }
  setTimeout(()=>{ $('repShare').textContent='분석 결과 링크 복사'; },2200);
};
$('searchInput').addEventListener('input',e=>runSearch(e.target.value));
$('searchInput').addEventListener('blur',()=>setTimeout(()=>{
  if(!$('searchResults').contains(document.activeElement)){
    $('searchResults').style.display='none'; setSearchExpanded(false);
  }
},180));
$('searchInput').addEventListener('focus',e=>{ if(e.target.value.trim()) runSearch(e.target.value); });
$('searchInput').addEventListener('keydown',searchKeyNav);
// 계산 과정·시뮬레이터는 위의 buildDetail() 이 이미 그렸다 — 여기서 다시 그리면 시작이 늦어진다
setupAccordion(); updateMarkerScale(); renderDataPanel(); renderSiteFilter();
prewarmGrid();   // 색상 필터 격자는 브라우저가 한가할 때 미리 만들어 둔다

/* ---- 분석 탭 바로가기: 클릭하면 해당 그룹으로 스크롤, 스크롤 위치에 따라 활성 표시 ---- */
// .quicknav 는 position:sticky 라 스크롤해도 위에 그대로 남는다. 그 높이만큼
// scroll-margin-top 을 줘야 이동한 섹션 맨 위가 sticky 바에 가려지지 않는다.
// 분석 탭이 처음엔 숨겨져 있어(display:none) 로드 시점엔 높이가 0이므로,
// 탭을 열 때도 다시 재는 게 필수다 — 그래서 top-level 함수로 둬 tabs.js에서도 부른다.
// 숨겨진 탭에서 offsetHeight 를 읽으면 결과는 0인데도 페이지 전체 배치를 강제로 다시 계산한다
// (시작 시 휴대폰 기준 약 90ms). 분석 탭이 보일 때만 잰다.
function syncQuickNavHeight(){
  const nav=document.querySelector('.quicknav'); if(!nav) return;
  if(!$('analysisPane').classList.contains('on')) return;
  document.documentElement.style.setProperty('--qn-h', nav.offsetHeight+'px');
}
(function setupQuickNav(){
  const nav=document.querySelector('.quicknav'); if(!nav) return;
  const chips=Array.from(nav.querySelectorAll('.qn-chip'));
  syncQuickNavHeight();
  window.addEventListener('resize', syncQuickNavHeight);
  chips.forEach(b=>b.addEventListener('click',()=>{
    const target=$(b.dataset.jump);
    if(target) target.scrollIntoView({behavior:reducedMotion()?'auto':'smooth', block:'start'});
  }));
  const targets=chips.map(b=>$(b.dataset.jump)).filter(Boolean);
  const scrollRoot=document.querySelector('#analysisPane .scroll');
  if(!targets.length || !scrollRoot || typeof IntersectionObserver==='undefined') return;
  const io=new IntersectionObserver(entries=>{
    entries.forEach(en=>{
      if(!en.isIntersecting) return;
      const i=targets.indexOf(en.target);
      chips.forEach((b,j)=>b.classList.toggle('on', j===i));
    });
  }, {root: scrollRoot, rootMargin:'-10% 0px -75% 0px', threshold:0});
  targets.forEach(t=>io.observe(t));
})();
