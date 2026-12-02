#!/usr/bin/env node
/* 실제 브라우저(Chromium)로 index.html 을 열어 화면 동작을 검사한다.
   tests/run.js 가 계산만 검사한다면, 여기서는 검색·필터·탭·지도 클릭처럼 화면을 거쳐야
   드러나는 회귀를 잡는다. 지도 타일·웹폰트·기상 API 는 외부 상태에 따라 결과가 흔들리므로
   모두 막고, 앱이 그 상태에서도 정상 동작하는지만 본다.

   실행:  node build.js && node tests/e2e.js
   Leaflet CDN 에 접근할 수 없는 환경에서는 LEAFLET_DIR=<leaflet 패키지의 dist 폴더> 를 주면
   그 파일로 대신 서빙한다. */
const http=require('http'), fs=require('fs'), path=require('path');
const {chromium}=require('playwright');
const ROOT=path.join(__dirname,'..');
const LEAFLET_DIR=process.env.LEAFLET_DIR;

const server=http.createServer((req,res)=>{
  const p=path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/,'') || 'index.html');
  if(!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()){ res.writeHead(404); return res.end(); }
  res.writeHead(200,{'Content-Type': p.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream'});
  fs.createReadStream(p).pipe(res);
});

const results=[]; let failed=0;
function check(name, ok, detail=''){ results.push([ok,name,detail]); if(!ok) failed++; }

/* 가짜 Open-Meteo 응답 — 위도로 정한 값을 돌려줘, 받은 값이 화면·계산에 제대로 반영되는지 확인할 수 있게 한다.
   연평균은 base(lat), 실시간 기온은 base(lat)+10. (tests/accuracy.js 와 같은 규칙) */
const fakeBase=lat=>Math.round((25-0.4*Math.abs(lat))*10)/10;
function fakeMeteo(route){
  const url=new URL(route.request().url()), lats=(url.searchParams.get('latitude')||'0').split(',').map(Number);
  const rows=lats.map(lat=> url.hostname.startsWith('archive')
    ? {daily:{temperature_2m_mean:Array.from({length:364},(_,i)=>fakeBase(lat)+(i%2?3:-3)),
              temperature_2m_max:Array.from({length:364},()=>fakeBase(lat)+8),
              precipitation_sum:Array.from({length:364},()=>2)}}
    : {current:{temperature_2m:fakeBase(lat)+10}, elevation:120});
  return route.fulfill({status:200, contentType:'application/json', body:JSON.stringify(rows.length===1?rows[0]:rows)});
}

async function routes(page, base, {meteo='block'}={}){
  // 외부 의존(타일·폰트)은 막는다 — 앱은 이 상태에서도 동작해야 한다.
  // 기상 API 는 기본으로 막아 '실패해도 동작하는지'를 보고, meteo:'fake' 면 가짜 응답으로 '받은 값을 반영하는지'를 본다.
  await page.route(/basemaps|arcgisonline|arcgis\.com|openstreetmap|fonts\.(googleapis|gstatic)/, r=>r.abort());
  await page.route(/open-meteo\.com/, r=> meteo==='fake' ? fakeMeteo(r) : r.abort());
  if(LEAFLET_DIR){
    // 로컬 Leaflet 은 CDN 판본과 바이트가 달라 SRI(integrity) 검사에 걸리므로 index.html 에서 뺀다
    await page.route(base+'/index.html', async r=>{
      const body=fs.readFileSync(path.join(ROOT,'index.html'),'utf8')
        .replace(/\s+integrity="[^"]*"/g,'').replace(/\s+crossorigin(="anonymous")?/g,'');
      await r.fulfill({status:200, contentType:'text/html', body});
    });
    await page.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/leaflet\/.*\/leaflet\.min\.(js|css)$/, r=>{
      const isJs=r.request().url().endsWith('.js');
      r.fulfill({status:200, contentType:isJs?'application/javascript':'text/css',
        body:fs.readFileSync(path.join(LEAFLET_DIR, isJs?'leaflet.js':'leaflet.css'))});
    });
  }
}

(async()=>{
  await new Promise(r=>server.listen(0,r));
  const base=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const pageErrors=[], cspViolations=[];
    page.on('pageerror', e=>pageErrors.push(e.message));
    // CSP 가 막은 요청·코드는 콘솔에 'Content Security Policy' 오류로 남는다.
    // 앱이 쓰는 출처를 build.js 의 정책에 빠뜨리면 여기서 잡힌다.
    page.on('console', m=>{ if(m.type()==='error' && /Content Security Policy/i.test(m.text())) cspViolations.push(m.text().slice(0,160)); });
    await routes(page, base);
    await page.goto(base+'/index.html');
    await page.waitForFunction(()=>typeof ranked==='function' && document.querySelectorAll('.rank-row').length>0);

    // 1) 분석 탭: 영역 가중치 슬라이더 5개, 시나리오 4개, 시나리오 적용
    await page.click('.tab[data-t="analysis"]');
    check('영역 슬라이더 5개', await page.locator('#weights input[type=range]').count()===5);
    check('가중치 시나리오 4개', await page.locator('#chips .chip').count()===4);
    await page.click('.chip[data-p="power"]');
    const w=await page.evaluate(()=>({...weights}));
    check('전력 중시 시나리오 적용', w.power===50 && w.cool===20, JSON.stringify(w));
    check('상세 분석에 16개 지표', await page.locator('.mrows .mrow2').count()===16);
    check('개요 레이더 5축', await page.locator('.radar-wrap svg text').count()===5);
    const top=await page.evaluate(()=>ranked()[0]);
    check('1위 국가 점수 유효', top.score>0 && top.score<=100 && top.raw && typeof top.raw.elecPrice==='number');

    // 2) 슬라이더를 움직이면 시나리오 선택이 풀린다
    await page.locator('#weights input[type=range]').first().focus();
    await page.keyboard.press('ArrowRight');
    check('슬라이더 조작 시 시나리오 해제', await page.evaluate(()=>activePurpose)===null);

    // 3) 검색: 구어체 국명 별칭, 키보드 선택
    // 지도 탭으로 돌아오면 60ms 뒤에 지도 크기를 다시 잰다(tabs.js). 그 전에 Enter 를 누르면
    // 이동이 무시되는데, 사람이 그 안에 탭 전환·입력·Enter 를 다 할 수는 없으므로 잠깐 기다린다.
    await page.click('.tab[data-t="map"]');
    await page.waitForTimeout(200);
    await page.fill('#searchInput','한국');
    const hits=await page.evaluate(()=>searchHits.map(h=>h.label));
    check('"한국" 검색 → 대한민국', hits.includes('대한민국'), JSON.stringify(hits));
    check('검색 결과 열림 표시(aria-expanded)', await page.getAttribute('#searchInput','aria-expanded')==='true');
    await page.keyboard.press('Enter');
    const opened=await page.waitForFunction(()=>document.getElementById('mpanel').classList.contains('open')
      && document.getElementById('mpanelIn').textContent.includes('대한민국'), null, {timeout:3000}).then(()=>true,()=>false);
    check('검색 결과 선택 시 국가 카드 열림', opened);
    await page.evaluate(()=>closePanel());

    // 4) 지점 평가: 바다는 무시, 육지는 평가
    await page.evaluate(()=>probeAt({lat:36,lng:-61.67}));
    check('바다 우클릭은 평가하지 않음', !(await page.evaluate(()=>document.getElementById('mpanel').classList.contains('open'))));
    await page.evaluate(()=>probeAt({lat:39.5,lng:-98.4}));
    await page.waitForFunction(()=>document.getElementById('mpanelIn').textContent.includes('지점 평가'));
    check('육지 지점 평가 패널', await page.locator('#mpanelIn .metric').count()===16);
    await page.evaluate(()=>closePanel());

    // 5) 색상 필터
    await page.selectOption('#filterSelect','total');
    check('색상 필터(종합) 적용', await page.evaluate(()=>filterMode==='total' && gridRects && gridRects.length>0));
    await page.selectOption('#filterSelect','off');

    // 6) 비교 탭
    await page.click('.tab[data-t="compare"]');
    check('비교 표 16개 지표 + 총점 + 순위', await page.locator('#cmpTable tbody tr').count()===18);
    await page.click('.pchip[data-n="독일"]');
    check('비교 국가 추가', await page.evaluate(()=>picked.includes('독일')));

    // 7) 보고서·CSV
    const report=await page.evaluate(()=>buildReport());
    check('보고서에 5개 영역 표기', ['전력','냉각','네트워크','안정성','경제'].every(s=>report.includes(s)));
    const csvHead=await page.evaluate(()=>toCSV().split('\n')[0]);
    check('CSV 머리글에 16개 지표', (csvHead.match(/,/g)||[]).length>=19);

    // 8) 가시성: 지도 밖의 모든 글자가 배경 대비 4.5:1(큰 글자 3:1) 이상, 크기 11px 이상
    //    작은 글자 크기나 흐린 색을 다시 들이면 여기서 잡힌다. 비활성 버튼도 읽혀야 하므로 포함한다.
    const legibility=async()=>page.evaluate(()=>{
      // 나타나기 애니메이션(투명→불투명) 도중에 재면 글자가 흐리게 측정돼 결과가 흔들린다 — 끝난 상태로 맞춘다
      document.getAnimations().forEach(a=>{ try{ a.finish(); }catch(e){ /* 무한 반복 애니메이션은 건너뜀 */ } });
      const parse=s=>{ const m=s.match(/rgba?\(([^)]+)\)/); if(!m) return null; const p=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1}; };
      const lum=c=>{ const f=v=>{v/=255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);}; return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b); };
      const over=(t,b)=>({r:t.r*t.a+b.r*(1-t.a), g:t.g*t.a+b.g*(1-t.a), b:t.b*t.a+b.b*(1-t.a), a:1});
      const bad=[];
      document.querySelectorAll('body *').forEach(e=>{
        const txt=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim(); if(!txt) return;
        const rc=e.getBoundingClientRect(); if(!rc.width||!rc.height) return;
        const cs=getComputedStyle(e); if(cs.visibility==='hidden') return;
        const size=parseFloat(cs.fontSize);
        if(size<11 && !e.closest('.leaflet-control-attribution')) bad.push(`${txt.slice(0,12)} ${size}px`);
        const stack=[]; let x=e, onMap=false, op=1;
        for(let y=e;y;y=y.parentElement) op*=+getComputedStyle(y).opacity;
        if(op<0.05) return;   // 닫혀서 투명해진 패널 안의 글자는 보이지 않으므로 제외
        while(x&&x.nodeType===1){ if(x.classList.contains('leaflet-container')){ onMap=true; break; }
          const c=parse(getComputedStyle(x).backgroundColor); if(c&&c.a>0) stack.push(c); if(c&&c.a>=1) break; x=x.parentElement; }
        if(onMap) return;   // 지도 타일 위 글자는 배경색을 알 수 없다(외곽선으로 처리)
        let bg={r:10,g:25,b:48,a:1}; for(let i=stack.length-1;i>=0;i--) bg=over(stack[i],bg);
        const fg0=parse(cs.color); if(!fg0) return; const fg=over({...fg0,a:fg0.a*op},bg);
        const L1=lum(fg),L2=lum(bg), ratio=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);
        const need=(size>=24||(size>=18.66&&+cs.fontWeight>=700))?3:4.5;
        if(ratio<need) bad.push(`${txt.slice(0,12)} ${ratio.toFixed(2)}:1`);
      });
      return bad;
    });
    const legBad=[];
    for(const t of ['map','analysis','compare']){ await page.click(`.tab[data-t="${t}"]`); legBad.push(...await legibility()); }
    check('글자 대비 4.5:1·크기 11px 이상', legBad.length===0, [...new Set(legBad)].slice(0,6).join(' / '));

    // 9) 키보드만으로 지도 마커 열기: Enter → 패널이 열리고 초점이 패널로, Esc → 닫히고 초점이 마커로
    //    (Leaflet 마커는 팝업이 없으면 Enter 를 무시해, 예전엔 키보드로 데이터센터를 열 수 없었다)
    await page.click('.tab[data-t="map"]');
    await page.evaluate(()=>{ closePanel(); document.querySelector('.leaflet-marker-icon[role=button]').focus(); });
    await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    const kbOpen=await page.evaluate(()=>({open:mpanel.classList.contains('open'), focusIn:mpanel.contains(document.activeElement)}));
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    const kbClose=await page.evaluate(()=>({open:mpanel.classList.contains('open'), onMarker:document.activeElement.classList.contains('leaflet-marker-icon'), inert:mpanel.inert}));
    check('키보드: 마커 Enter 로 열고 Esc 로 닫으면 초점 복귀',
      kbOpen.open && kbOpen.focusIn && !kbClose.open && kbClose.onMarker && kbClose.inert, JSON.stringify({kbOpen,kbClose}));

    // 10) axe-core 자동 접근성 검사(WCAG 2.2 A·AA): 세 탭 모두 위반 0건
    let axeSrc=null; try{ axeSrc=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'); }catch(e){}
    if(!axeSrc) check('axe 접근성 검사 위반 0건', false, "axe-core 가 없습니다 — 'npm ci' 를 먼저 실행하세요");
    else{
      // CSP 가 인라인 <script> 삽입을 막으므로(그게 CSP 의 목적이다) 자동화 채널로 직접 실행한다
      await page.evaluate(axeSrc);
      const axeBad=[];
      for(const t of ['map','analysis','compare']){
        await page.click(`.tab[data-t="${t}"]`);
        const v=await page.evaluate(async()=>(await axe.run(document,{preload:false, runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}))
          .violations.map(x=>`${x.id}(${x.nodes.length})`));
        axeBad.push(...v.map(x=>t+':'+x));
      }
      check('axe 접근성 검사 위반 0건', axeBad.length===0, axeBad.join(', '));
    }

    // 11) 모바일 폭에서 탭 전환
    await page.setViewportSize({width:390,height:844});
    for(const t of ['map','analysis','compare']) await page.click(`.tab[data-t="${t}"]`);
    check('모바일 탭 전환', true);

    /* ===== 기능 시나리오 — 새 페이지(필요하면 새 브라우저 설정)에서 하나씩 =====
       위의 기본 점검이 "돌아가는지"를 본다면, 여기서는 사용자가 실제로 누르는 기능이 제대로 동작하는지 본다. */
    const openApp=async({hash='', meteo='fake', ctx={}, init=null}={})=>{
      const context=await browser.newContext({viewport:{width:1440,height:900}, ...ctx});
      if(init) await context.addInitScript(init);
      const p=await context.newPage();
      p.on('pageerror', e=>pageErrors.push(e.message));
      p.on('console', m=>{ if(m.type()==='error' && /Content Security Policy/i.test(m.text())) cspViolations.push(m.text().slice(0,160)); });
      await routes(p, base, {meteo});
      await p.goto(base+'/index.html'+hash);
      await p.waitForFunction(()=>typeof ranked==='function' && document.querySelectorAll('.rank-row').length>0);
      return {p, context};
    };

    // 12) 지도 격자: 미리 만들어 두되 필터를 켤 때만 지도에 붙인다 (붙여 두면 확대·이동이 2배 느려졌던 회귀)
    {
      const {p,context}=await openApp();
      await p.waitForFunction(()=>gridRects && gridRects.length>0, null, {timeout:20000});
      const off1=await p.evaluate(()=>map.hasLayer(gridLayer));
      await p.selectOption('#filterSelect','total'); const on=await p.evaluate(()=>map.hasLayer(gridLayer));
      await p.selectOption('#filterSelect','off'); const off2=await p.evaluate(()=>map.hasLayer(gridLayer));
      check('지도 격자: 필터를 켤 때만 지도에 붙음', !off1 && on && !off2, JSON.stringify({off1,on,off2}));
      await context.close();
    }

    // 13) 외부 데이터 반영: 연평균 동기화 · 실시간 기온 · 지점 평가 (가짜 Open-Meteo)
    {
      const {p,context}=await openApp();
      await p.click('.tab[data-t="analysis"]');
      await p.click('#syncBtn');
      await p.waitForFunction(()=>dataStatus.tempC.status!=='est', null, {timeout:15000});
      const sync=await p.evaluate(()=>({st:dataStatus.tempC.status, panel:document.getElementById('dataPanel').textContent,
        fi:RANKED_SET.find(c=>c.n==='핀란드').tc, fiLat:RANKED_SET.find(c=>c.n==='핀란드').lat}));
      check('연평균 기온 동기화: 받은 값 반영·"실측 연동" 표시',
        sync.st==='real' && sync.panel.includes('실측 연동') && sync.fi===Number(fakeBase(Number(sync.fiLat.toFixed(3))).toFixed(1)), JSON.stringify({st:sync.st, fi:sync.fi}));
      const before=await p.evaluate(()=>ranked().find(c=>c.n==='핀란드').cool);
      await p.check('#lt');
      await p.waitForFunction(()=>liveState.s==='ok', null, {timeout:15000});
      const live=await p.evaluate(()=>({cool:ranked().find(c=>c.n==='핀란드').cool, t:DATA.find(c=>c.n==='핀란드').tempC}));
      check('실시간 기온 켜기: 받은 현재 기온으로 다시 계산', live.cool<before, JSON.stringify({before, ...live}));
      await p.uncheck('#lt');
      check('실시간 기온 끄기: 연평균으로 복귀', await p.evaluate(()=>DATA.every(c=>c.tempC===c.tempBase)));
      await p.click('.tab[data-t="map"]');
      await p.evaluate(()=>probeAt(L.latLng(50.1,8.7)));
      const probed=await p.waitForFunction(()=>/실측 연평균/.test(document.getElementById('mpanelIn').textContent), null, {timeout:10000}).then(()=>true).catch(()=>false);
      check('지점 평가: 받은 1년 관측으로 기온 계산', probed);
      await context.close();
    }

    // 14) 기업·지역 필터, 묶음 목록에서 지점 바꾸기, 검색 방향키
    {
      const {p,context}=await openApp();
      const count=()=>p.evaluate(()=>document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon[role=button]').length);
      const all=await count();
      const co=await p.evaluate(()=>document.querySelector('#coSel option:nth-child(2)').value);
      await p.selectOption('#coSel', co);
      const f=await p.evaluate(()=>({shown:document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon[role=button]').length,
        expect:GROUPS.filter(g=>g.sites.some(siteVisible)).length, label:document.getElementById('siteFilterCount').textContent}));
      await p.selectOption('#coSel','all');
      check('기업 필터: 해당 기업 마커만 표시, 해제하면 전부', f.shown===f.expect && f.shown<all && /표시 중/.test(f.label) && await count()===all, JSON.stringify({all,...f}));
      const reg=await p.evaluate(()=>document.querySelector('#regionSel option:nth-child(2)').value);
      await p.selectOption('#regionSel', reg);
      const r=await p.evaluate(()=>({shown:document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon[role=button]').length, expect:GROUPS.filter(g=>g.sites.some(siteVisible)).length}));
      await p.selectOption('#regionSel','all');
      check('지역 필터: 해당 지역 마커만 표시', r.shown===r.expect && r.shown<all, JSON.stringify(r));
      await p.evaluate(()=>openGroup(GROUPS.find(g=>g.sites.length>1).id));
      const h1=await p.textContent('#mpanelIn h2');
      const sid=await p.evaluate(()=>document.querySelectorAll('#mpanelIn .grp-item')[1].dataset.sid);
      await p.click(`#mpanelIn .grp-item[data-sid="${sid}"]`);
      const g2=await p.evaluate(()=>({on:document.querySelector('#mpanelIn .grp-item.on')?.dataset.sid, h:document.querySelector('#mpanelIn h2').textContent}));
      check('묶음 목록에서 다른 지점 선택', g2.on===sid, JSON.stringify({h1,...g2}));
      await p.evaluate(()=>closePanel());
      await p.fill('#searchInput','Goo');
      await p.keyboard.press('ArrowDown'); const a1=await p.getAttribute('#searchInput','aria-activedescendant');
      await p.keyboard.press('ArrowDown'); const a2=await p.getAttribute('#searchInput','aria-activedescendant');
      await p.keyboard.press('ArrowUp'); const a3=await p.getAttribute('#searchInput','aria-activedescendant');
      const want=await p.evaluate(()=>searchHits[0].label);
      await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      const opened=await p.evaluate(()=>({open:mpanel.classList.contains('open'), text:document.getElementById('mpanelIn').textContent}));
      check('검색 방향키로 고르고 Enter', a1==='sr-item-0' && a2==='sr-item-1' && a3==='sr-item-0' && opened.open && opened.text.includes(want.split(' ')[0]), JSON.stringify({a1,a2,a3,want}));
      await context.close();
    }

    // 15) 보고서 미리보기·내려받기·CSV·PDF·링크 복사
    {
      const {p,context}=await openApp({ctx:{acceptDownloads:true}});
      await context.grantPermissions(['clipboard-read','clipboard-write'], {origin:base});
      await p.click('.tab[data-t="analysis"]');
      const sel=await p.evaluate(()=>selected);
      await p.click('#repPreview');
      const pv=await p.evaluate(()=>({vis:getComputedStyle(document.getElementById('reportBox')).display, t:document.getElementById('reportBox').textContent}));
      check('보고서 미리보기', pv.vis!=='none' && pv.t.includes(sel), pv.vis);
      const [d1]=await Promise.all([p.waitForEvent('download'), p.click('#repDownload')]);
      const md=fs.readFileSync(await d1.path(),'utf8');
      check('보고서 내려받기(.md)', /^datacenter-report-.*\.md$/.test(d1.suggestedFilename()) && md.includes(sel) && md.includes('/ 100**'), d1.suggestedFilename());
      const [d2]=await Promise.all([p.waitForEvent('download'), p.click('#repCSV')]);
      const csv=fs.readFileSync(await d2.path(),'utf8').replace(/^﻿/,'').split('\n');
      const top=await p.evaluate(()=>{ const c=ranked()[0]; return [c.n, c.score.toFixed(2)]; });
      check('CSV 내려받기: 머리글·1위 행', /\.csv$/.test(d2.suggestedFilename()) && csv[0].startsWith('순위,국가') && csv.length===69 && csv[1].split(',')[1]===top[0] && csv[1].split(',')[3]===top[1], csv[1].slice(0,60));
      await p.evaluate(()=>{ window.__printed=0; window.print=()=>{ window.__printed++; }; });
      await p.click('#repPDF'); await p.waitForTimeout(700);
      const pr=await p.evaluate(()=>({n:window.__printed, printing:document.body.classList.contains('printing')}));
      check('PDF 저장: 인쇄 창 호출 후 인쇄 모드 해제', pr.n===1 && !pr.printing, JSON.stringify(pr));
      await p.click('#repShare'); await p.waitForTimeout(200);
      const clip=await p.evaluate(()=>navigator.clipboard.readText());
      check('분석 결과 링크 복사', clip.includes('#') && clip.includes('c='+encodeURIComponent(sel)) && /w=\d+-\d+-\d+-\d+-\d+/.test(clip), clip.slice(-80));
      await context.close();
    }

    // 16) 안내 배너 닫기·다시 열기(새로고침해도 유지) · 간단히/직접 조절
    {
      const {p,context}=await openApp();
      await p.click('#nbClose');
      const closed=await p.evaluate(()=>({b:getComputedStyle(dataBanner).display, r:getComputedStyle(nbReopen).display}));
      await p.reload(); await p.waitForFunction(()=>typeof ranked==='function');
      const after=await p.evaluate(()=>getComputedStyle(document.getElementById('dataBanner')).display);
      // 저장이 안 됐다면 새로고침 후 배너가 열려 있어 '다시 보기' 버튼이 없다 — 그때는 누르지 않고 실패로 남긴다
      if(await p.isVisible('#nbReopen')) await p.click('#nbReopen');
      const re=await p.evaluate(()=>getComputedStyle(document.getElementById('dataBanner')).display);
      check('안내 배너: 닫으면 새로고침 후에도 닫힘, 다시 열기', closed.b==='none' && closed.r!=='none' && after==='none' && re!=='none', JSON.stringify({closed,after,re}));
      await p.click('.tab[data-t="analysis"]');
      await p.click('#modeBasic');
      const basic=await p.evaluate(()=>({w:getComputedStyle(document.getElementById('weights')).display, pr:document.getElementById('modeBasic').getAttribute('aria-pressed')}));
      await p.click('#modeAdv');
      const adv=await p.evaluate(()=>getComputedStyle(document.getElementById('weights')).display);
      check('간단히/직접 조절: 가중치 슬라이더 숨김·표시', basic.w==='none' && basic.pr==='true' && adv!=='none', JSON.stringify({basic,adv}));
      await context.close();
    }

    // 17) 공유 링크를 열면 화면도 그 상태로 (국가 선택·시나리오·슬라이더·목적)
    {
      const {p,context}=await openApp({hash:'#c='+encodeURIComponent('독일')+'&e=e50&mw=120&w=50-20-10-10-10&p=power'});
      await p.click('.tab[data-t="analysis"]');
      const ui=await p.evaluate(()=>({row:document.querySelector('.rank-row[aria-pressed="true"]')?.dataset.n,
        era:document.querySelector('[data-e][aria-pressed="true"]')?.dataset.e, pur:document.querySelector('[data-p][aria-pressed="true"]')?.dataset.p,
        sliders:[...document.querySelectorAll('#weights input[type=range]')].map(r=>r.value).join('-'), detail:document.querySelector('.detail h3')?.textContent}));
      check('공유 링크 열기: 화면이 링크 상태로', ui.row==='독일' && ui.era==='e50' && ui.pur==='power' && ui.sliders==='50-20-10-10-10' && ui.detail==='독일', JSON.stringify(ui));
      await context.close();
    }

    // 18) 휴대폰 길게 누르기로 지점 평가
    {
      const {p,context}=await openApp({ctx:{viewport:{width:390,height:844}, hasTouch:true, isMobile:true}});
      await p.evaluate(()=>map.setView([27,3],5,{animate:false}));   // 사하라(육지, 마커 없음)
      const box=await p.evaluate(()=>{ const r=document.getElementById('map').getBoundingClientRect(); return {x:r.left+r.width/2, y:r.top+r.height/2}; });
      const cdp=await context.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart', touchPoints:[{x:box.x,y:box.y}]});
      await p.waitForTimeout(900);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd', touchPoints:[]});
      await p.waitForFunction(()=>mpanel.classList.contains('open'), null, {timeout:5000}).catch(()=>{});
      check('휴대폰: 지도를 길게 누르면 지점 평가', await p.evaluate(()=>mpanel.classList.contains('open') && !!document.querySelector('.probe-pin')));
      await context.close();
    }

    // 19) requestIdleCallback 이 없는 브라우저(Safari 등)에서도 격자를 미리 만든다
    {
      const {p,context}=await openApp({init:()=>{ try{ delete window.requestIdleCallback; }catch(e){} window.requestIdleCallback=undefined; }});
      const noRic=await p.evaluate(()=>typeof window.requestIdleCallback);
      const built=await p.waitForFunction(()=>gridRects && gridRects.length>0, null, {timeout:20000}).then(()=>true).catch(()=>false);
      check('requestIdleCallback 없는 브라우저: 격자 미리 만들기', noRic==='undefined' && built, noRic);
      await context.close();
    }

    // 21) 나머지 조작: 기후 시나리오·냉각 방식·비교 국가 검색/해제·확대 버튼·국가 카드→분석·실시간 '지금 갱신'
    {
      const {p,context}=await openApp();
      await p.click('.tab[data-t="analysis"]');
      const top0=await p.evaluate(()=>ranked()[0].score);
      await p.click('[data-e="e100"]');
      const era=await p.evaluate(()=>({era, pressed:document.querySelector('[data-e="e100"]').getAttribute('aria-pressed'),
        note:document.getElementById('eraNote').textContent, top:ranked()[0].score}));
      check('기후 시나리오 버튼: 2100년 적용·안내 문구', era.era==='e100' && era.pressed==='true' && /1위는/.test(era.note) && era.top!==top0, JSON.stringify({era:era.era, top0, top:era.top}));
      await p.click('[data-e="now"]');
      await p.click('.cool-btn[data-c="air"]'); const air=await p.evaluate(()=>parseFloat(document.getElementById('sv-pue').textContent));
      await p.click('.cool-btn[data-c="liquid"]'); const liq=await p.evaluate(()=>parseFloat(document.getElementById('sv-pue').textContent));
      check('냉각 방식 버튼: 액침이 공랭보다 PUE 낮게 표시', liq<air, `${air} → ${liq}`);
      await p.click('.tab[data-t="compare"]');
      await p.evaluate(()=>{ const d=document.querySelector('#comparePane details'); if(d) d.open=true; });
      await p.fill('#cmpPickFilter','독');
      const vis=await p.evaluate(()=>[...document.querySelectorAll('.pchip')].filter(b=>b.offsetParent!==null).map(b=>b.dataset.n));
      check('비교 국가 목록 검색', vis.length>0 && vis.every(n=>n.includes('독')), vis.join(','));
      const n0=await p.evaluate(()=>picked.length);
      await p.click('.schip >> nth=0');
      check('선택된 비교 국가 빼기', await p.evaluate(()=>picked.length)===n0-1);
      await p.click('.tab[data-t="map"]');
      const z0=await p.evaluate(()=>map.getZoom()); await p.click('#zoomIn'); await p.waitForTimeout(400);
      const z1=await p.evaluate(()=>map.getZoom()); await p.click('#zoomOut'); await p.waitForTimeout(400);
      const z2=await p.evaluate(()=>map.getZoom());
      check('확대·축소 버튼', z1>z0 && z2<z1, `${z0} → ${z1} → ${z2}`);
      await p.evaluate(()=>showCountryCard('독일',{lat:51,lng:10}));
      await p.click('#openInAnalysis');
      const oa=await p.evaluate(()=>({tab:document.querySelector('.tab[aria-selected="true"]').dataset.t, selected, h:document.querySelector('.detail h3')?.textContent}));
      check("국가 카드 '분석에서 보기': 분석 탭에서 그 국가 표시", oa.tab==='analysis' && oa.selected==='독일' && oa.h==='독일', JSON.stringify(oa));
      await p.check('#lt'); await p.waitForFunction(()=>liveState.s==='ok', null, {timeout:15000});
      const t1=await p.evaluate(()=>+liveState.at); await p.waitForTimeout(30);
      await p.click('#lr'); await p.waitForFunction(t=>liveState.s==='ok' && +liveState.at>t, t1, {timeout:15000}).catch(()=>{});
      check("실시간 '지금 갱신' 버튼으로 다시 받기", await p.evaluate(t=>+liveState.at>t, t1));
      await context.close();
    }

    // 20) OS '동작 줄이기'를 켜면 애니메이션을 끈다
    {
      const {p,context}=await openApp({ctx:{reducedMotion:'reduce'}});
      const rm=await p.evaluate(()=>{ const d=document.createElement('div'); d.className='live-dot on'; document.body.appendChild(d);
        const cs=getComputedStyle(d), r={zoomAnim:map.options.zoomAnimation, dur:cs.animationDuration, it:cs.animationIterationCount}; d.remove(); return r; });
      check("'동작 줄이기': 지도 애니메이션·깜빡임 끔", rm.zoomAnim===false && parseFloat(rm.dur)<0.01 && rm.it==='1', JSON.stringify(rm));
      await context.close();
    }

    check('페이지 런타임 오류 없음', pageErrors.length===0, pageErrors.join(' | '));
    check('CSP 위반 없음 (앱이 허용된 출처만 사용)', cspViolations.length===0, cspViolations.slice(0,3).join(' | '));
  }finally{
    await browser.close(); server.close();
  }
  results.forEach(([ok,n,d])=>console.log(`  ${ok?'✔':'✘'} ${n}${!ok&&d?'  — '+d:''}`));
  console.log(`\n[화면 점검] 통과 ${results.length-failed} / 실패 ${failed}`);
  process.exit(failed?1:0);
})().catch(e=>{ console.error('✘ 화면 점검 실행 오류:', e.message); server.close(); process.exit(1); });
