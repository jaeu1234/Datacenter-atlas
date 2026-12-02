/* ============ 1. 평가 모델 ============
   "데이터센터 입지 선정 알고리즘" 문서(5개 영역·16개 지표, 선형 환산식)를 그대로 구현한다.
   DOMAINS 는 사용자가 조절하는 영역 가중치(전력·냉각·네트워크·안정성·경제), FACTORS 는 그
   아래 16개 지표다. 각 지표는 100점 기준(hi)·0점 기준(lo) 사이를 선형으로 환산하고
   (hi<lo 인 지표는 "낮을수록 좋음"을 뜻한다), 영역 안에서는 share(영역 내 비중)로 가중합해
   영역 점수를, 영역 점수는 DOMAINS 의 가중치로 다시 가중합해 최종 점수를 만든다. */
const DOMAINS = [
  {id:'power',   label:'전력',     w:30, up:'높이면 <b>전기요금이 싸고 정전이 드문 나라</b>가 유리해집니다.'},
  {id:'cool',    label:'냉각',     w:25, up:'높이면 <b>서늘하고 외기 냉방이 가능한 나라</b>가 유리해집니다.'},
  {id:'network', label:'네트워크', w:20, up:'높이면 <b>해저케이블·통신 허브에 가까운 나라</b>가 유리해집니다.'},
  {id:'stability',label:'안정성',  w:15, up:'높이면 <b>재해·지진이 적고 정치가 안정된 나라</b>가 유리해집니다.'},
  {id:'economy', label:'경제',     w:10, up:'높이면 <b>부지·건설비가 싼 나라</b>가 유리해집니다.'},
];
const DKEYS = DOMAINS.map(d=>d.id);
const DLABEL = Object.fromEntries(DOMAINS.map(d=>[d.id,d.label]));

const FACTORS = [
  {key:'elecPrice',domain:'power',  share:0.40,hi:5,  lo:15,  label:'산업용 전기요금',unit:'¢/kWh'},
  {key:'outage',   domain:'power',  share:0.30,hi:10, lo:300, label:'연간 정전 시간', unit:'분/년'},
  {key:'renewPct', domain:'power',  share:0.30,hi:80, lo:0,   label:'재생에너지 비율',unit:'%'},
  {key:'tempC',    domain:'cool',   share:0.35,hi:5,  lo:25,  label:'연평균 기온',   unit:'℃'},
  {key:'freecool', domain:'cool',   share:0.30,hi:80, lo:10,  label:'외기냉각 가능 비율',unit:'%'},
  {key:'humidity', domain:'cool',   share:0.15,hi:null,lo:null,label:'연평균 상대습도',unit:'%',special:'humidity'},
  {key:'waterWRI', domain:'cool',   share:0.20,hi:1,  lo:4,   label:'물 스트레스(WRI)',unit:'0~5'},
  {key:'cableDist',domain:'network',share:0.40,hi:50, lo:1000,label:'해저케이블 상륙 거리',unit:'km'},
  {key:'netSpeed', domain:'network',share:0.30,hi:200,lo:30,  label:'평균 인터넷 속도',unit:'Mbps'},
  {key:'dcDensity',domain:'network',share:0.30,hi:50, lo:0,   label:'반경 100km 내 데이터센터 수',unit:'개'},
  {key:'wri',      domain:'stability',share:0.40,hi:5,lo:30,  label:'World Risk Index',unit:'점'},
  {key:'quakes',   domain:'stability',share:0.30,hi:0, lo:50, label:'규모 5+ 지진(30년)',unit:'회'},
  {key:'wgi',      domain:'stability',share:0.30,hi:1.0,lo:-1.0,label:'정치 안정성(WGI)',unit:'지수'},
  {key:'landPrice',domain:'economy',share:0.40,hi:100,lo:1000,label:'산업용지 가격',unit:'$/㎡'},
  {key:'buildCost',domain:'economy',share:0.40,hi:8,  lo:14,  label:'건설비',       unit:'$/W'},
  {key:'taxBreak', domain:'economy',share:0.20,hi:100,lo:0,   label:'세금 감면',     unit:'유무'},
];
const FKEYS = FACTORS.map(f=>f.key);
const FLABEL = Object.fromEntries(FACTORS.map(f=>[f.key,f.label]));
const FBY_DOMAIN = Object.fromEntries(DKEYS.map(d=>[d, FACTORS.filter(f=>f.domain===d)]));

// 문서 6절 "민감도 분석"의 가중치 시나리오 4종. 영역 내 비중(FACTORS 의 share)은
// 알고리즘 설계값으로 고정이고, 사용자가 조절하는 것은 이 5개 영역 가중치뿐이다.
const PURPOSES = [
  {id:'balanced',name:'기본',w:{power:30,cool:25,network:20,stability:15,economy:10},
   why:'전력 30%·냉각 25%·네트워크 20%·안정성 15%·경제 10%, 문서가 제시한 기본 가중치입니다.'},
  {id:'power',name:'전력 중시',w:{power:50,cool:20,network:10,stability:10,economy:10},
   why:'AI 학습·GPU 클러스터처럼 전력 소비와 발열이 큰 용도에서는 전기요금·정전시간·재생에너지 비중을 가장 크게 둡니다.'},
  {id:'network',name:'네트워크 중시',w:{power:20,cool:15,network:40,stability:15,economy:10},
   why:'지연시간이 서비스 품질인 경우, 해저케이블 거리·인터넷 속도·주변 데이터센터 밀집도를 가장 크게 둡니다.'},
  {id:'equal',name:'모두 동일',w:{power:20,cool:20,network:20,stability:20,economy:20},
   why:'다섯 영역에 같은 가중치를 두어, 특정 목적에 치우치지 않은 기준선으로 비교합니다.'},
];
