#!/usr/bin/env node
/* 모듈 조각을 하나의 HTML 로 합친다.
   결과물은 브라우저에서 파일을 바로 열어도 동작하는 단일 파일이다. */
const fs=require('fs'), path=require('path'), crypto=require('crypto');

/* 모든 파일이 하나의 스크립트로 합쳐져 전역을 공유하므로, 이 순서가 곧 의존 관계다.
   테스트(tests/run.js)도 이 배열을 그대로 가져다 쓴다 — 순서를 두 곳에 따로 적어 두면
   한쪽만 고쳤을 때 테스트가 실제 빌드와 다른 코드를 검사하게 된다.
     00-helpers → core/geo(순수 계산) → data(모델·국가·지점) → core/state-and-scoring
     → ui → tests → boot */
const ORDER=[
  'src/00-helpers.js',
  'src/core/geo.js',
  'src/data/model.js',
  'src/data/countries.js',
  'src/data/sites.js',
  'src/core/state-and-scoring.js',
  'src/ui/tabs.js',
  'src/ui/map.js',
  'src/ui/live-temp.js',
  'src/ui/explain.js',
  'src/ui/simulator.js',
  'src/ui/breakdown.js',
  'src/ui/data-sync.js',
  'src/ui/analysis.js',
  'src/tests/selftest.js',
  'src/boot.js',
];
const ROOT=__dirname;
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const concatScript=()=>ORDER.map(read).join('');

/* ---- 배포용 압축 ----
   소스에는 주석과 들여쓰기를 그대로 두고, 결과물(index.html)만 압축한다.
   - 스크립트: terser 로 주석·공백 제거, 지역 변수 이름 단축, 죽은 코드 제거.
     모든 파일이 전역을 공유하고 HTML 의 onclick 등에서 전역 함수를 부르므로
     최상위 이름(toplevel)은 절대 바꾸지 않는다.
   - 스타일: clean-css 로 규칙 병합·단축.
   - HTML 틀: 주석과 태그 사이 공백 제거. 글자 사이 공백은 한 칸 남겨 화면이 바뀌지 않게 한다.
   도구 버전은 package-lock.json 으로 고정해, 누가 빌드해도 같은 결과가 나온다(CI 가 이를 검사한다). */
function loadMinifiers(){
  try{
    return { terser:require('terser'), CleanCSS:require('clean-css'), html:require('html-minifier-terser') };
  }catch(e){
    // 설치가 안 된 경우만 설치 안내를 띄운다. 그 밖의 오류(도구 내부 오류 등)는 원래 메시지를 그대로 보여 줘야
    // 엉뚱하게 재설치만 반복하지 않는다.
    if(e && e.code==='MODULE_NOT_FOUND' && /'(terser|clean-css|html-minifier-terser)'/.test(e.message)){
      console.error("✘ 압축 도구가 없습니다. 먼저 'npm ci' (또는 npm install) 를 실행하세요.");
      process.exit(1);
    }
    throw e;
  }
}
async function minifyAll(script, styles, template){
  const {terser, CleanCSS, html}=loadMinifiers();
  const js = await terser.minify(script, {
    ecma:2020, toplevel:false,
    compress:{passes:2}, mangle:true, format:{comments:false},
  });
  const css = new CleanCSS({level:2}).minify(styles);
  if(css.errors.length){ console.error('✘ CSS 압축 오류:', css.errors.join('\n')); process.exit(1); }
  const page = await html.minify(template, {
    collapseWhitespace:true, conservativeCollapse:true, removeComments:true,
    removeRedundantAttributes:true, removeScriptTypeAttributes:true, removeStyleLinkTypeAttributes:true,
    useShortDoctype:true, collapseBooleanAttributes:true,
    ignoreCustomFragments:[/\{\{[A-Z]+\}\}/],   // {{STYLES}} {{SCRIPT}} 자리는 그대로 둔다
  });
  return {js:js.code, css:css.styles, page};
}

/* ---- 콘텐츠 보안 정책(CSP) ----
   GitHub Pages 는 응답 헤더를 지정할 수 없어 <meta> 로 넣는다. 앱이 실제로 쓰는 출처만 허용한다.
   - 스크립트: 이 페이지에 박힌 앱 스크립트(빌드 결과의 해시)와 Leaflet(cdnjs, SRI 로도 검증)만.
     HTML 삽입 버그가 생겨도 주입된 <script>·onerror 같은 인라인 코드는 실행되지 않는다.
   - 스타일: 화면 곳곳의 style="" 속성 때문에 'unsafe-inline' 이 필요하다(스크립트보다 위험이 훨씬 작다).
   - 통신: Open-Meteo 두 곳뿐. 이미지: 지도 타일(Esri·OSM)과 빈 타일(data:).
   외부 출처를 새로 쓰면 여기에 더해야 한다 — 안 그러면 브라우저가 막는다(화면 점검이 'CSP 위반'으로 잡는다). */
function cspFor(script){
  const hash=crypto.createHash('sha256').update(script,'utf8').digest('base64');
  return [
    "default-src 'none'",
    `script-src 'sha256-${hash}' https://cdnjs.cloudflare.com`,
    "style-src 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data: https://server.arcgisonline.com https://tile.openstreetmap.org https://cdnjs.cloudflare.com",
    "connect-src https://api.open-meteo.com https://archive-api.open-meteo.com",
    "base-uri 'none'", "form-action 'none'", "object-src 'none'",
  ].join('; ');
}

async function build(){
  const script = concatScript();
  // 구문 검사는 주석이 그대로 있는 원본 기준으로 한다 — 오류가 나면 줄 번호가 소스와 일치해야 하니까.
  try{ new Function(script); }
  catch(e){ console.error('✘ 구문 오류:', e.message); process.exit(1); }

  const {js, css, page} = await minifyAll(script, read('src/styles/app.css'), read('src/index.template.html'));
  // 압축 후에도 구문이 멀쩡한지 한 번 더 확인한다
  try{ new Function(js); }
  catch(e){ console.error('✘ 압축 후 구문 오류:', e.message); process.exit(1); }

  // replace 의 두 번째 인자를 문자열로 주면 $& 같은 패턴이 치환돼 내용이 바뀐다.
  // 함수 형태로 넘겨 원문을 그대로 삽입한다.
  const out = page.replace('{{CSP}}', ()=>cspFor(js))
    .replace('{{STYLES}}', ()=>css).replace('{{SCRIPT}}', ()=>js);

  // GitHub Pages 는 저장소 루트의 index.html 을 그대로 서빙한다 — 결과물은 이 파일 하나다.
  fs.writeFileSync(path.join(ROOT,'index.html'), out);

  const gz=require('zlib').gzipSync(out,{level:9}).length;
  console.log('✔ 빌드 완료  index.html  ' + (Buffer.byteLength(out,'utf8')/1024).toFixed(1) + 'KB'
    + '  (gzip ' + (gz/1024).toFixed(1) + 'KB)');
  ORDER.forEach(f=>console.log('   ' + f.padEnd(36) + (fs.statSync(path.join(ROOT,f)).size/1024).toFixed(1) + 'KB'));
}

module.exports = {ORDER, concatScript};
if(require.main===module) build().catch(e=>{ console.error('✘ 빌드 실패:', e.message); process.exit(1); });
