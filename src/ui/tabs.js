/* ============ 3. 탭 ============ */
document.querySelectorAll('.tab').forEach(t=>{
  t.onclick = ()=>{
    document.querySelectorAll('.tab').forEach(x=>x.classList.remove('on'));
    document.querySelectorAll('.pane').forEach(p=>p.classList.remove('on'));
    // 선택된 탭만 Tab 순서에 둔다(나머지는 방향키로 이동) — ARIA 탭 패턴
    document.querySelectorAll('.tab').forEach(x=>{ x.setAttribute('aria-selected','false'); x.tabIndex=-1; });
    t.classList.add('on'); t.setAttribute('aria-selected','true'); t.tabIndex=0;
    document.getElementById(t.dataset.t+'Pane').classList.add('on');
    if(t.dataset.t==='map') setTimeout(()=>map.invalidateSize(), 60);
    // 비교 탭은 다른 탭에 있는 동안 무거운 레이더·추세 재계산을 건너뛰므로,
    // 탭을 열 때 한 번 최신 상태로 다시 그린다.
    if(t.dataset.t==='compare') renderCompareTable(true);
    // 분석 탭은 숨겨져 있는 동안 퀵네비 높이가 0으로 측정되므로, 보일 때 다시 잰다.
    if(t.dataset.t==='analysis' && typeof syncQuickNavHeight==='function') syncQuickNavHeight();
  };
});


// 탭 목록 안에서 ←/→ 로 옆 탭, Home/End 로 처음·끝 탭으로 이동하며 바로 연다
document.querySelector('.tabs').addEventListener('keydown',e=>{
  const tabs=[...document.querySelectorAll('.tab')], i=tabs.indexOf(document.activeElement);
  if(i<0) return;
  const next = e.key==='ArrowRight' ? (i+1)%tabs.length
             : e.key==='ArrowLeft'  ? (i-1+tabs.length)%tabs.length
             : e.key==='Home' ? 0 : e.key==='End' ? tabs.length-1 : -1;
  if(next<0) return;
  e.preventDefault(); tabs[next].focus(); tabs[next].click();
});
