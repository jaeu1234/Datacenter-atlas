/* ---- 점수 계산 수식 공개 (영역 단위) ---- */
function renderFormula(){
  const box=$('formulaBox'); if(!box) return;
  const c=ranked().find(x=>x.n===selected); if(!c) return;
  const tw=totalWeight()||1;
  const terms=DOMAINS.map(d=>({
    label:d.label, v:c[d.id],
    pct:(weights[d.id]/tw*100),
    part:c[d.id]*weights[d.id]/tw,
  }));
  const total=terms.reduce((a,t)=>a+t.part,0);
  box.innerHTML=`
    <div class="fm-line">최종점수 = Σ (영역 점수 × 영역 가중치) ÷ 가중치 합계</div>
    <div class="fm-calc">${terms.map(t=>
      `<div class="fm-term"><span class="fm-nm">${t.label}</span>
       <span class="fm-num">${t.v.toFixed(1)}</span><span class="fm-op">×</span>
       <span class="fm-w">${t.pct.toFixed(1)}%</span><span class="fm-op">=</span>
       <span class="fm-part">${t.part.toFixed(2)}</span></div>`).join('')}
      <div class="fm-term fm-sum"><span class="fm-nm">합계</span>
        <span class="fm-part">${total.toFixed(2)}</span></div>
    </div>
    <div class="fm-note">영역 점수 자체는 그 안의 16개 지표를 "영역 내 비중"(알고리즘 설계값, 고정)으로
      가중합한 값입니다. 위 다섯 영역의 가중치만 사용자가 조절합니다.
      ${era!=='now'?`<br>${ERAS[era].label} 시나리오가 적용되어 기온·물스트레스·재해위험 원자료가 조정된 값입니다.`:''}</div>`;
}

/* ============ 5-D. 점수 계산 과정 시각화 (영역 단위) ============ */
function renderBreakdown(){
  const box=$('breakBox'); if(!box) return;
  renderFormula();
  const c=ranked().find(x=>x.n===selected); if(!c) return;
  const tw=totalWeight()||1;
  const parts=DOMAINS.map((d,i)=>({
    label:d.label, w:weights[d.id], v:c[d.id],
    contrib: c[d.id]*weights[d.id]/tw,
    col: SERIES_COLORS[i%SERIES_COLORS.length],
  })).sort((a,b)=>b.contrib-a.contrib);
  const total=parts.reduce((a,x)=>a+x.contrib,0);
  box.innerHTML=`
    <div class="bd-bar">${parts.map(p=>
      `<i style="width:${p.contrib/total*100}%;background:${p.col}" title="${p.label} ${p.contrib.toFixed(1)}점"></i>`).join('')}</div>
    <div class="bd-list">${parts.map(p=>`
      <div class="bd-row">
        <span class="bd-dot" style="background:${p.col}"></span>
        <span class="bd-nm">${p.label}</span>
        <span class="bd-calc">${p.v.toFixed(1)}점 × ${(p.w/tw*100).toFixed(0)}%</span>
        <span class="bd-val">${p.contrib.toFixed(1)}</span>
      </div>`).join('')}
      <div class="bd-row bd-total">
        <span class="bd-dot" style="background:transparent"></span>
        <span class="bd-nm">합계</span><span class="bd-calc"></span>
        <span class="bd-val">${total.toFixed(1)}</span>
      </div>
    </div>`;
}
