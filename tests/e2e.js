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

async function routes(page, base){
  // 외부 의존(타일·폰트·기상)은 막는다 — 앱은 이 상태에서도 동작해야 한다
  await page.route(/basemaps|arcgisonline|arcgis\.com|openstreetmap|fonts\.(googleapis|gstatic)|open-meteo/, r=>r.abort());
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

    check('페이지 런타임 오류 없음', pageErrors.length===0, pageErrors.join(' | '));
    check('CSP 위반 없음 (앱이 허용된 출처만 사용)', cspViolations.length===0, cspViolations.slice(0,3).join(' | '));
  }finally{
    await browser.close(); server.close();
  }
  results.forEach(([ok,n,d])=>console.log(`  ${ok?'✔':'✘'} ${n}${!ok&&d?'  — '+d:''}`));
  console.log(`\n[화면 점검] 통과 ${results.length-failed} / 실패 ${failed}`);
  process.exit(failed?1:0);
})().catch(e=>{ console.error('✘ 화면 점검 실행 오류:', e.message); server.close(); process.exit(1); });
