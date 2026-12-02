
// 지도 타일 등 외부 리소스의 크로스오리진 잡음만 걸러내고, 코드 오류는 콘솔에 남긴다.
let __xoCount=0, __resCount=0;

// 오류를 세 종류로 나눠 처리한다. 핸들러를 두 개로 나누면 먼저 등록된 쪽이
// 걸러내기 전에 로그를 남겨버리므로 반드시 하나로 합쳐야 한다.
window.addEventListener('error', e=>{
  // (1) 이미지·스크립트·스타일시트 로딩 실패 — e.target 이 엘리먼트다.
  //     message 가 비어 있어 '[Atlas] 오류:  ?:?' 처럼 찍히던 원인.
  const el = e.target;
  if(el && el !== window && el.tagName){
    __resCount++;
    if(__resCount===1){
      console.warn('[Atlas] 외부 리소스(지도 타일 등)를 불러오지 못했습니다. 분석 기능은 정상입니다.');
    }
    e.preventDefault(); e.stopImmediatePropagation();
    return false;
  }

  // (2) 크로스오리진 스크립트 오류 — 브라우저가 내용을 감춰 "Script error." 로만 온다.
  if(e.message==='Script error.' && !e.filename && !e.lineno){
    __xoCount++;
    if(__xoCount===1) console.warn('[Atlas] 외부 지도 서버에 연결하지 못했습니다.');
    e.preventDefault(); e.stopImmediatePropagation();
    return false;
  }

  // (3) 그 밖의 진짜 오류는 콘솔에 남긴다. 메시지가 비어도 위치 정보가 있으면
  //     같은 origin 에서 난 진짜 오류일 수 있으므로 debug 로는 남겨 둔다.
  if(!e.message){
    if(e.filename || e.lineno) console.debug('[Atlas] 메시지 없는 오류:', (e.filename||'?')+':'+(e.lineno||'?'));
    e.preventDefault(); return false;
  }
  console.error('[Atlas] 오류:', e.message, (e.filename||'?')+':'+(e.lineno||'?'));
}, true);

/* ---- 공용 헬퍼 ----
   화살표 상수로 두면 선언 위치보다 먼저 호출될 때 TDZ 오류가 난다.
   앱 전역에서 쓰이므로 호이스팅되는 함수 선언으로 둔다. */
function $(id){ return document.getElementById(id); }
const ESC_MAP={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
function esc(v){ return String(v).replace(/[&<>"']/g, ch => ESC_MAP[ch]); }

// 국가명 등 마지막 글자 받침 유무에 따라 "로/으로", "은/는", "이/가" 같은 조사를
// 고른다. 완성형 한글이 아니면(영문 등) 받침이 있는 쪽 조사를 기본값으로 쓴다.
function josa(word, withBatchim, withoutBatchim){
  const code = String(word).charCodeAt(String(word).length-1) - 0xAC00;
  if(code<0 || code>11171) return withBatchim;
  return (code%28)!==0 ? withBatchim : withoutBatchim;
}

// 외부 API 호출에 타임아웃을 건다. 응답이 아예 안 오면(에러도 완료도 아닌 상태)
// "불러오는 중…" 화면이 영원히 멈추므로, 일정 시간 뒤 강제로 실패 처리한다.
async function fetchTimeout(url, ms=12000){
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(), ms);
  try{ return await fetch(url, {signal: ctrl.signal}); }
  finally{ clearTimeout(timer); }
}

window.addEventListener('unhandledrejection', e=>{
  console.error('[Atlas] 처리되지 않은 Promise 오류:', e.reason);
});


/* ---- 접근성 공용 도구 ---- */
// 화면 낭독기에 짧은 문장을 알린다(#srStatus, aria-live="polite").
// 같은 문장을 연달아 넣으면 읽지 않는 낭독기가 있어, 한 번 비운 뒤 잠시 후 넣는다.
// 짧은 시간에 여러 번 불리면 마지막 문장만 읽는다(슬라이더를 연달아 움직일 때 등).
let _announceTimer=null;
function announce(msg){
  const box=document.getElementById('srStatus'); if(!box) return;
  clearTimeout(_announceTimer);
  box.textContent='';
  _announceTimer=setTimeout(()=>{ box.textContent=msg; }, 120);
}
// OS 의 '동작 줄이기' 설정 — 켜져 있으면 지도 비행·부드러운 스크롤 같은 움직임을 생략한다
function reducedMotion(){
  try{ return typeof window.matchMedia==='function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch(e){ return false; }
}

// 웹폰트 CSS 를 print 로 받아 두었다가(첫 화면을 막지 않게) 다 받으면 화면에 적용한다.
// 예전엔 <link onload> 로 했지만 CSP 는 인라인 이벤트 속성을 막으므로 여기서 처리한다.
(function applyWebfont(){
  const l=document.getElementById('webfont'); if(!l || !l.addEventListener) return;
  const on=()=>{ l.media='all'; };
  if(l.sheet) on(); else l.addEventListener('load', on);
})();
