/* ============ 1-B. 국가 원자료 ============ */
// rank:true → 순위·비교에 등장 / rank:false → 지도 색상 계산에만 사용하는 보조 기준점
const DATA = [
  {n:'아이슬란드',rank:1,region:'북유럽',dc:0,lat:64.9,lng:-18.5,temp:99,power:95,renew:100,grid:88,net:78,risk:62,land:88,water:98,tc:5,ci:28,iso:'IS'},
  {n:'노르웨이',rank:1,region:'북유럽',dc:1,lat:62.5,lng:9.5,temp:94,power:93,renew:99,grid:94,net:88,risk:88,land:72,water:96,tc:6,ci:30,iso:'NO'},
  {n:'핀란드',rank:1,region:'북유럽',dc:1,lat:63.5,lng:26.0,temp:95,power:88,renew:88,grid:93,net:90,risk:92,land:78,water:94,tc:5,ci:79,iso:'FI'},
  {n:'스웨덴',rank:1,region:'북유럽',dc:1,lat:62.0,lng:15.5,temp:92,power:87,renew:92,grid:92,net:91,risk:90,land:76,water:93,tc:7,ci:41,iso:'SE'},
  {n:'덴마크',rank:1,region:'북유럽',dc:1,lat:56.0,lng:9.6,temp:87,power:74,renew:96,grid:93,net:90,risk:89,land:64,water:82,tc:9,ci:151,iso:'DK'},
  {n:'에스토니아',rank:1,region:'북유럽',dc:0,lat:58.7,lng:25.6,temp:88,power:79,renew:62,grid:84,net:88,risk:90,land:86,water:88,tc:6.5,ci:464,iso:'EE'},
  {n:'캐나다',rank:1,region:'북미',dc:1,lat:56.1,lng:-106.3,temp:90,power:86,renew:81,grid:90,net:86,risk:82,land:84,water:95,tc:7,ci:120,iso:'CA'},
  {n:'아일랜드',rank:1,region:'서유럽',dc:1,lat:53.2,lng:-8.0,temp:89,power:70,renew:72,grid:78,net:89,risk:91,land:60,water:92,tc:10,ci:300,iso:'IE'},
  {n:'네덜란드',rank:1,region:'서유럽',dc:1,lat:52.2,lng:5.5,temp:83,power:72,renew:74,grid:91,net:96,risk:84,land:48,water:80,tc:11,ci:268,iso:'NL'},
  {n:'오스트리아',rank:1,region:'서유럽',dc:1,lat:47.6,lng:14.1,temp:0,power:58,renew:78,grid:93,net:88,risk:82,land:50,water:88,tc:9,ci:158,iso:'AT'},
  {n:'체코',rank:1,region:'동유럽',dc:1,lat:49.8,lng:15.4,temp:0,power:62,renew:18,grid:88,net:86,risk:88,land:70,water:72,tc:9,ci:437,iso:'CZ'},
  {n:'헝가리',rank:1,region:'동유럽',dc:1,lat:47.1,lng:19.4,temp:0,power:64,renew:20,grid:84,net:84,risk:84,land:74,water:66,tc:11,ci:223,iso:'HU'},
  {n:'불가리아',rank:1,region:'동유럽',dc:1,lat:42.7,lng:25.4,temp:0,power:72,renew:24,grid:78,net:86,risk:80,land:82,water:70,tc:11.5,ci:372,iso:'BG'},
  {n:'리투아니아',rank:1,region:'북유럽',dc:1,lat:55.3,lng:23.9,temp:0,power:66,renew:30,grid:82,net:88,risk:88,land:84,water:80,tc:7,ci:174,iso:'LT'},
  {n:'라트비아',rank:1,region:'북유럽',dc:0,lat:56.9,lng:24.7,temp:0,power:68,renew:52,grid:82,net:86,risk:88,land:84,water:84,tc:6.5,ci:110,iso:'LV'},
  {n:'룩셈부르크',rank:1,region:'서유럽',dc:1,lat:49.6,lng:6.1,temp:0,power:60,renew:14,grid:96,net:94,risk:90,land:32,water:76,tc:10,ci:98,iso:'LU'},
  {n:'이스라엘',rank:1,region:'중동',dc:1,lat:31.4,lng:35.0,temp:0,power:66,renew:12,grid:84,net:86,risk:52,land:40,water:20,tc:20,ci:537,iso:'IL'},
  {n:'카타르',rank:1,region:'중동',dc:1,lat:25.3,lng:51.2,temp:0,power:84,renew:2,grid:90,net:88,risk:84,land:56,water:4,tc:28,ci:490,iso:'QA'},
  {n:'홍콩',rank:1,region:'동아시아',dc:1,lat:22.3,lng:114.2,temp:0,power:58,renew:2,grid:92,net:97,risk:52,land:14,water:56,tc:23.5,ci:700,iso:'HK'},
  {n:'벨기에',rank:1,region:'서유럽',dc:1,lat:50.6,lng:4.6,temp:82,power:60,renew:40,grid:92,net:94,risk:88,land:50,water:74,tc:11,ci:138,iso:'BE'},
  {n:'영국',rank:1,region:'서유럽',dc:1,lat:54.0,lng:-2.5,temp:84,power:63,renew:70,grid:85,net:92,risk:88,land:52,water:88,tc:10,ci:238,iso:'GB'},
  {n:'독일',rank:1,region:'서유럽',dc:1,lat:51.2,lng:10.4,temp:80,power:52,renew:68,grid:94,net:90,risk:86,land:54,water:82,tc:10.5,ci:381,iso:'DE'},
  {n:'프랑스',rank:1,region:'서유럽',dc:1,lat:46.6,lng:2.2,temp:76,power:74,renew:52,grid:91,net:89,risk:84,land:58,water:78,tc:12,ci:56,iso:'FR'},
  {n:'스위스',rank:1,region:'서유럽',dc:1,lat:46.8,lng:8.2,temp:82,power:64,renew:79,grid:95,net:92,risk:80,land:40,water:94,tc:10,ci:41,iso:'CH'},
  {n:'폴란드',rank:1,region:'동유럽',dc:1,lat:52.0,lng:19.4,temp:80,power:68,renew:38,grid:80,net:85,risk:88,land:76,water:70,tc:9,ci:662,iso:'PL'},
  {n:'스페인',rank:1,region:'서유럽',dc:1,lat:40.0,lng:-3.7,temp:66,power:68,renew:64,grid:86,net:88,risk:78,land:66,water:46,tc:15,ci:156,iso:'ES'},
  {n:'뉴질랜드',rank:1,region:'오세아니아',dc:0,lat:-41.5,lng:172.8,temp:86,power:78,renew:90,grid:85,net:79,risk:58,land:74,water:94,tc:13,ci:112,iso:'NZ'},
  {n:'칠레',rank:1,region:'남미',dc:0,lat:-33.5,lng:-71.0,temp:84,power:73,renew:76,grid:76,net:74,risk:52,land:82,water:62,tc:14.5,ci:332,iso:'CL'},
  {n:'미국',rank:1,region:'북미',dc:1,lat:39.5,lng:-98.4,temp:66,power:80,renew:48,grid:82,net:94,risk:66,land:70,water:70,tc:11,ci:369,iso:'US'},
  {n:'대한민국',rank:1,region:'동아시아',dc:1,lat:36.5,lng:127.9,temp:70,power:72,renew:22,grid:95,net:98,risk:78,land:38,water:72,tc:12.5,ci:437,iso:'KR'},
  {n:'일본',rank:1,region:'동아시아',dc:1,lat:36.2,lng:138.3,temp:68,power:54,renew:32,grid:93,net:95,risk:38,land:36,water:86,tc:16,ci:462,iso:'JP'},
  {n:'중국',rank:1,region:'동아시아',dc:1,lat:35.0,lng:103.0,temp:64,power:76,renew:42,grid:82,net:82,risk:60,land:66,water:52,tc:17,ci:538,iso:'CN'},
  {n:'대만',rank:1,region:'동아시아',dc:1,lat:23.7,lng:121.0,temp:48,power:70,renew:16,grid:80,net:93,risk:40,land:38,water:78,tc:23,ci:561,iso:'TW'},
  {n:'호주',rank:1,region:'오세아니아',dc:1,lat:-25.3,lng:133.8,temp:58,power:62,renew:46,grid:79,net:80,risk:62,land:78,water:44,tc:18,ci:549,iso:'AU'},
  {n:'브라질',rank:1,region:'남미',dc:1,lat:-10.8,lng:-52.9,temp:52,power:70,renew:84,grid:70,net:72,risk:74,land:80,water:92,tc:20,ci:110,iso:'BR'},
  {n:'인도',rank:1,region:'남아시아',dc:1,lat:22.6,lng:79.0,temp:36,power:78,renew:34,grid:58,net:70,risk:56,land:84,water:40,tc:27,ci:713,iso:'IN'},
  {n:'멕시코',rank:1,region:'북미',dc:1,lat:23.6,lng:-102.5,temp:58,power:72,renew:30,grid:66,net:70,risk:58,land:78,water:46,tc:16,ci:431,iso:'MX'},
  {n:'남아프리카공화국',rank:1,region:'아프리카',dc:1,lat:-29.0,lng:24.7,temp:66,power:74,renew:20,grid:42,net:66,risk:76,land:82,water:32,tc:16,ci:709,iso:'ZA'},
  {n:'싱가포르',rank:1,region:'동남아',dc:1,lat:1.35,lng:103.8,temp:32,power:56,renew:12,grid:92,net:99,risk:86,land:24,water:38,tc:28,ci:486,iso:'SG'},
  {n:'인도네시아',rank:1,region:'동남아',dc:1,lat:-2.5,lng:118.0,temp:34,power:74,renew:26,grid:62,net:64,risk:36,land:80,water:90,tc:27,ci:686,iso:'ID'},
  {n:'아랍에미리트',rank:1,region:'중동',dc:1,lat:24.0,lng:54.0,temp:24,power:80,renew:22,grid:90,net:88,risk:82,land:62,water:8,tc:28,ci:402,iso:'AE'},
  {n:'바레인',rank:1,region:'중동',dc:1,lat:26.07,lng:50.56,temp:26,power:78,renew:4,grid:86,net:84,risk:84,land:52,water:6,tc:27,ci:470,iso:'BH'},
  {n:'파라과이',rank:1,region:'남미',dc:0,lat:-23.4,lng:-58.4,temp:46,power:88,renew:100,grid:64,net:56,risk:78,land:88,water:90,tc:23,ci:25,iso:'PY'},
  {n:'우루과이',rank:1,region:'남미',dc:0,lat:-32.5,lng:-55.8,temp:62,power:66,renew:88,grid:76,net:78,risk:84,land:82,water:86,tc:17,ci:128,iso:'UY'},

  // --- 지도 색상 계산용 보조 기준점 ---
  {n:'러시아',rank:1,region:'동유럽',dc:1,lat:61.5,lng:90.0,temp:88,power:88,renew:34,grid:74,net:70,risk:82,land:88,water:88,tc:-1,ci:360,iso:'RU'},
  {n:'시베리아 동부',rank:0,lat:62.0,lng:129.7,temp:90,power:88,renew:24,grid:50,net:44,risk:80,land:94,water:90,tc:-8,ci:400},
  {n:'알래스카',rank:0,lat:64.2,lng:-149.5,temp:92,power:74,renew:36,grid:60,net:58,risk:62,land:92,water:94,tc:-3,ci:480},
  {n:'그린란드',rank:0,lat:72.0,lng:-42.0,temp:98,power:70,renew:90,grid:48,net:34,risk:78,land:95,water:96,tc:-15,ci:60},
  {n:'카자흐스탄',rank:1,region:'중앙아시아',dc:1,lat:48.0,lng:66.9,temp:78,power:84,renew:12,grid:66,net:62,risk:80,land:90,water:34,tc:6,ci:620,iso:'KZ'},
  {n:'우즈베키스탄',rank:0,lat:41.4,lng:64.6,temp:68,power:80,renew:16,grid:58,net:54,risk:70,land:88,water:22,tc:13,ci:520},
  {n:'몽골',rank:1,region:'동아시아',dc:0,lat:46.9,lng:103.8,temp:82,power:76,renew:14,grid:52,net:48,risk:76,land:94,water:30,tc:0,ci:700,iso:'MN'},
  {n:'이란',rank:1,region:'중동',dc:0,lat:32.4,lng:53.7,temp:50,power:86,renew:8,grid:60,net:52,risk:52,land:84,water:18,tc:17,ci:550,iso:'IR'},
  {n:'이라크',rank:0,lat:33.2,lng:43.7,temp:44,power:82,renew:6,grid:44,net:46,risk:56,land:86,water:20,tc:22,ci:640},
  {n:'튀르키예',rank:1,region:'중동',dc:1,lat:39.0,lng:35.2,temp:64,power:66,renew:44,grid:74,net:76,risk:48,land:74,water:50,tc:12,ci:440,iso:'TR'},
  {n:'우크라이나',rank:1,region:'동유럽',dc:0,lat:48.4,lng:31.2,temp:76,power:78,renew:22,grid:56,net:74,risk:62,land:88,water:64,tc:8,ci:260,iso:'UA'},
  {n:'벨라루스',rank:0,lat:53.7,lng:27.9,temp:82,power:76,renew:10,grid:72,net:70,risk:86,land:88,water:80,tc:7,ci:420},
  {n:'루마니아',rank:1,region:'동유럽',dc:1,lat:45.9,lng:25.0,temp:74,power:70,renew:48,grid:78,net:88,risk:76,land:82,water:70,tc:9.5,ci:260,iso:'RO'},
  {n:'그리스',rank:1,region:'서유럽',dc:1,lat:39.0,lng:22.0,temp:60,power:60,renew:46,grid:76,net:80,risk:58,land:72,water:48,tc:16,ci:350,iso:'GR'},
  {n:'이탈리아',rank:1,region:'서유럽',dc:1,lat:42.8,lng:12.6,temp:70,power:58,renew:56,grid:84,net:85,risk:64,land:56,water:62,tc:14,ci:330,iso:'IT'},
  {n:'포르투갈',rank:1,region:'서유럽',dc:1,lat:39.5,lng:-8.2,temp:66,power:64,renew:70,grid:84,net:86,risk:70,land:70,water:56,tc:16,ci:180,iso:'PT'},
  {n:'모로코',rank:1,region:'아프리카',dc:1,lat:31.9,lng:-7.1,temp:52,power:70,renew:38,grid:62,net:62,risk:66,land:86,water:30,tc:18,ci:610,iso:'MA'},
  {n:'알제리',rank:0,lat:28.1,lng:2.6,temp:42,power:88,renew:4,grid:58,net:52,risk:74,land:90,water:14,tc:23,ci:490},
  {n:'리비아',rank:0,lat:26.5,lng:17.5,temp:38,power:88,renew:2,grid:38,net:40,risk:76,land:92,water:6,tc:22,ci:720},
  {n:'이집트',rank:1,region:'아프리카',dc:1,lat:26.8,lng:30.0,temp:40,power:80,renew:24,grid:64,net:62,risk:74,land:84,water:10,tc:22,ci:470,iso:'EG'},
  {n:'수단',rank:0,lat:15.5,lng:30.3,temp:26,power:72,renew:34,grid:34,net:36,risk:60,land:92,water:22,tc:29,ci:380},
  {n:'차드',rank:0,lat:15.5,lng:18.7,temp:26,power:58,renew:12,grid:24,net:28,risk:66,land:94,water:20,tc:27,ci:700},
  {n:'니제르',rank:0,lat:17.6,lng:8.1,temp:28,power:64,renew:14,grid:26,net:30,risk:66,land:94,water:14,tc:28,ci:690},
  {n:'말리',rank:0,lat:17.6,lng:-4.0,temp:28,power:62,renew:30,grid:28,net:32,risk:64,land:94,water:24,tc:28,ci:480},
  {n:'나이지리아',rank:1,region:'아프리카',dc:1,lat:9.1,lng:8.7,temp:30,power:66,renew:20,grid:32,net:48,risk:68,land:86,water:72,tc:27,ci:400,iso:'NG'},
  {n:'에티오피아',rank:0,lat:9.2,lng:39.6,temp:48,power:74,renew:96,grid:44,net:40,risk:62,land:90,water:52,tc:18,ci:30},
  {n:'케냐',rank:1,region:'아프리카',dc:1,lat:0.2,lng:37.9,temp:44,power:66,renew:88,grid:52,net:56,risk:66,land:86,water:44,tc:19,ci:90,iso:'KE'},
  {n:'콩고',rank:0,lat:-2.9,lng:23.6,temp:32,power:70,renew:96,grid:26,net:30,risk:64,land:92,water:96,tc:25,ci:30},
  {n:'앙골라',rank:0,lat:-11.2,lng:17.9,temp:40,power:68,renew:70,grid:40,net:44,risk:74,land:88,water:72,tc:21,ci:200},
  {n:'탄자니아',rank:0,lat:-6.4,lng:34.9,temp:40,power:66,renew:62,grid:40,net:44,risk:70,land:90,water:60,tc:22,ci:320},
  {n:'모잠비크',rank:0,lat:-18.7,lng:35.5,temp:44,power:70,renew:80,grid:38,net:40,risk:56,land:92,water:70,tc:24,ci:130},
  {n:'보츠와나',rank:0,lat:-22.3,lng:24.7,temp:56,power:72,renew:10,grid:48,net:50,risk:80,land:92,water:26,tc:21,ci:720},
  {n:'마다가스카르',rank:0,lat:-18.8,lng:46.9,temp:48,power:60,renew:38,grid:30,net:34,risk:44,land:92,water:74,tc:22,ci:480},
  {n:'사우디아라비아',rank:1,region:'중동',dc:1,lat:24.0,lng:45.1,temp:28,power:82,renew:14,grid:88,net:82,risk:82,land:70,water:6,tc:26,ci:600,iso:'SA'},
  {n:'파키스탄',rank:1,region:'남아시아',dc:1,lat:30.4,lng:69.3,temp:48,power:74,renew:30,grid:44,net:50,risk:54,land:88,water:28,tc:22,ci:400,iso:'PK'},
  {n:'방글라데시',rank:1,region:'남아시아',dc:1,lat:23.7,lng:90.4,temp:38,power:78,renew:4,grid:50,net:56,risk:34,land:74,water:84,tc:26,ci:570,iso:'BD'},
  {n:'미얀마',rank:0,lat:21.9,lng:96.0,temp:36,power:72,renew:50,grid:36,net:42,risk:44,land:88,water:86,tc:26,ci:320},
  {n:'태국',rank:1,region:'동남아',dc:1,lat:15.9,lng:100.9,temp:30,power:68,renew:18,grid:74,net:78,risk:64,land:76,water:78,tc:27,ci:500,iso:'TH'},
  {n:'베트남',rank:1,region:'동남아',dc:1,lat:14.1,lng:108.3,temp:32,power:78,renew:44,grid:66,net:74,risk:44,land:80,water:84,tc:25,ci:400,iso:'VN'},
  {n:'말레이시아',rank:1,region:'동남아',dc:1,lat:4.2,lng:102.0,temp:30,power:74,renew:20,grid:78,net:82,risk:80,land:70,water:92,tc:27,ci:552,iso:'MY'},
  {n:'필리핀',rank:1,region:'동남아',dc:1,lat:12.9,lng:121.8,temp:30,power:56,renew:24,grid:54,net:60,risk:30,land:76,water:86,tc:26,ci:590,iso:'PH'},
  {n:'파푸아뉴기니',rank:0,lat:-6.3,lng:143.9,temp:32,power:56,renew:40,grid:30,net:32,risk:34,land:90,water:96,tc:26,ci:550},
  {n:'페루',rank:1,region:'남미',dc:1,lat:-9.2,lng:-75.0,temp:44,power:72,renew:58,grid:60,net:60,risk:48,land:86,water:64,tc:19,ci:240,iso:'PE'},
  {n:'콜롬비아',rank:1,region:'남미',dc:1,lat:4.6,lng:-74.3,temp:38,power:70,renew:72,grid:62,net:64,risk:54,land:84,water:92,tc:24,ci:180,iso:'CO'},
  {n:'베네수엘라',rank:0,lat:6.4,lng:-66.6,temp:34,power:80,renew:70,grid:30,net:44,risk:66,land:88,water:84,tc:26,ci:220},
  {n:'볼리비아',rank:0,lat:-16.3,lng:-63.6,temp:48,power:74,renew:34,grid:52,net:52,risk:66,land:90,water:66,tc:15,ci:400},
  {n:'아르헨티나',rank:1,region:'남미',dc:1,lat:-35.4,lng:-64.2,temp:72,power:74,renew:40,grid:64,net:70,risk:76,land:86,water:64,tc:15,ci:340,iso:'AR'},
  {n:'쿠바',rank:0,lat:21.5,lng:-79.5,temp:34,power:58,renew:12,grid:38,net:38,risk:38,land:84,water:74,tc:25,ci:640},
  {n:'과테말라',rank:0,lat:15.8,lng:-90.2,temp:38,power:62,renew:60,grid:50,net:52,risk:36,land:82,water:82,tc:23,ci:300},
];
// 16개 지표 중 나라마다 직접 적힌 값(실측)을 기록해 둔다 — 아래 추정 단계가 덮어쓰지 않고,
// 데이터 연동 표에도 "실측 입력"으로 표시된다. 기온은 tc 에 적으므로 tempC 는 제외한다.
// 내륙 보조 기준점은 부모를 복사하므로 이 목록도 함께 물려받는다.
DATA.forEach(c=>{ c._given = FKEYS.filter(k=>k!=='tempC' && typeof c[k]==='number'); });

// ---- 내륙 보조 기준점: 큰 나라 내부의 빈 칸을 메운다 (부모 국가 지표를 상속) ----
const INTERIOR = [
  ['러시아',60,60],['러시아',56,80],['러시아',64,105],['러시아',67,145],['러시아',52,105],
  ['카자흐스탄',50,75],['카자흐스탄',44,60],['몽골',44,95],
  ['캐나다',60,-120],['캐나다',54,-75],['캐나다',65,-95],['캐나다',50,-95],['캐나다',68,-130],
  ['알래스카',68,-155],['그린란드',68,-45],['그린란드',77,-35],
  ['미국',40,-115],['미국',35,-95],['미국',45,-100],['미국',37,-80],
  ['멕시코',28,-108],['멕시코',18,-95],
  ['중국',40,90],['중국',31,95],['중국',45,122],['중국',25,105],
  ['인도',26,76],['인도',15,77],
  ['호주',-25,120],['호주',-20,145],['호주',-30,142],['호주',-28,118],
  ['브라질',-5,-60],['브라질',-15,-45],['브라질',-25,-50],['브라질',-8,-40],
  ['아르헨티나',-45,-69],['아르헨티나',-28,-64],['페루',-13,-72],['볼리비아',-19,-64],
  ['알제리',24,4],['알제리',30,-2],['리비아',24,20],['이집트',24,28],
  ['말리',20,-3],['니제르',20,10],['차드',20,18],['수단',18,28],
  ['에티오피아',6,42],['콩고',0,20],['콩고',-6,25],['앙골라',-14,20],
  ['탄자니아',-4,33],['모잠비크',-15,37],['남아프리카공화국',-25,25],
  ['사우디아라비아',22,44],['사우디아라비아',28,42],['이란',30,58],
  ['카자흐스탄',46,72],['우즈베키스탄',42,60],['파키스탄',27,66],
  ['인도네시아',-1,113],['인도네시아',-4,140],['미얀마',20,95],
  ['스웨덴',66,18],['핀란드',67,27],['노르웨이',69,22],['러시아',69,88],
  ['튀르키예',38,38],['우크라이나',49,35],['프랑스',45,4],['스페인',41,-4],
];
INTERIOR.forEach(([parent,lat,lng])=>{
  const src=DATA.find(d=>d.n===parent);
  if(!src) return;
  const tc = src.tc + (estTemp(lat) - estTemp(src.lat));   // 위도 차이만큼 기온 보정
  DATA.push({...src, lat, lng, tc, rank:0, _parent:parent});
});

// ---- 바다 기준점: 가장 가까운 것이 바다면 색을 칠하지 않는다 ----
const SEA = [
  [36,18],[38,5],[34,28],[40,16],[43,34],[41,51],[57,19],[56,3],[66,2],[45,-6],   // 유럽 주변
  [40,135],[36,123],[28,125],[16,114],[8,110],[15,88],[18,63],[27,51],[20,38],[12,52], // 아시아 주변
  [-18,41],[-6,116],[-8,128],[2,3],[-4,-32],                                          // 인도양·대서양
  [-16,152],[-38,158],[-38,132],[-12,120],[-25,110],                                  // 오세아니아 주변
  [25,-90],[15,-75],[58,-85],[58,-55],[72,-65],[30,-70],                              // 북미 주변
  [58,-178],[56,-145],[55,148],[74,40],[74,70],[76,125],[73,165],[72,-135],           // 북극·베링
  [45,-40],[55,-25],[30,-45],[10,-40],[-20,-25],[-35,-45],[-45,-60],                  // 대서양
  [0,-140],[20,-160],[-20,-120],[30,-150],[-40,-100],[10,-95],[-15,-85],[40,-170],    // 태평양
  [-20,75],[-35,80],[0,70],[-45,60],[-10,60],[5,90],                                  // 인도양
];

const RANKED_SET = DATA.filter(c=>c.rank);

/* ---- 16개 지표 원자료 채우기 ----
   나라마다 실측값을 직접 적어 두면(예: humidity:78, quakes:4) 그 값을 그대로 쓰고,
   적히지 않은 지표만 아래 규칙으로 추정한다. 기온은 tc(°C) 필드에 적는다.

   추정 규칙: 옛 8개 지표 점수(temp/power/renew/grid/water/net/risk/land, 0~100)는
   선형 변환으로 새 지표 단위(¢/kWh·분/년·km·$/㎡ 등)로 되돌린다. 옛 자료에 대응점이
   없는 지표(상대습도·해저케이블 거리·지진·정치안정성·세금감면)는 아래 집합과 공식으로
   거칠게 추정한다 — 전부 "학습용 추정값"이며 실측이 아니다. */
const LANDLOCKED = new Set(['스위스','오스트리아','헝가리','체코','룩셈부르크','벨라루스',
  '몽골','카자흐스탄','우즈베키스탄','차드','니제르','말리','파라과이','볼리비아']);
const HIGH_SEISMIC = new Set(['일본','대만','인도네시아','필리핀','칠레','뉴질랜드','튀르키예',
  '멕시코','파푸아뉴기니','과테말라']);
const MED_SEISMIC = new Set(['미국','중국','그리스','이탈리아','이란','파키스탄','콜롬비아',
  '페루','아르헨티나','인도']);
const WGI_HIGH = new Set(['아이슬란드','노르웨이','핀란드','스웨덴','덴마크','스위스','뉴질랜드',
  '싱가포르','캐나다','아일랜드','네덜란드','룩셈부르크','독일','오스트리아','호주','일본',
  '대한민국','영국']);
const WGI_LOW = new Set(['수단','차드','니제르','말리','이라크','리비아','베네수엘라','미얀마',
  '파키스탄','나이지리아','러시아','벨라루스','이란','에티오피아']);
// 옛 8개 지표 점수는 추정의 재료로만 쓰고 지운다. 남겨 두면 영역 점수 'power' 와
// 이름이 겹쳐, 같은 c.power 가 데이터 단계와 점수 단계에서 다른 뜻이 된다.
const LEGACY_KEYS = ['temp','power','renew','grid','water','net','risk','land'];

DATA.forEach(c=>{
  const est=(k,fn)=>{ if(!c._given.includes(k)) c[k]=fn(); };

  // 전력 — 전기요금·정전시간은 옛 power/grid 점수(높을수록 좋음)를 역산한다
  est('elecPrice', ()=>+(15 - (c.power/100)*10).toFixed(2));    // 100점→5¢, 0점→15¢
  est('outage',    ()=>Math.round(300 - (c.grid/100)*290));     // 100점→10분, 0점→300분
  est('renewPct',  ()=>c.renew);                                // 이미 %다

  // 냉각 — 외기냉각 비율은 기온에서 파생된다(setTempC). 물스트레스는 water 역변환.
  setTempC(c, c.tc);
  est('waterWRI', ()=>+((100-c.water)/100*5).toFixed(2));
  // 상대습도: 덥고 물이 부족하면 건조(사막), 물이 아주 풍부하면 습하다고 본 거친 근사다.
  est('humidity', ()=>Math.round(Math.max(15, Math.min(90,
    55 + Math.max(0,c.tc-22)*1.1 - Math.max(0,35-c.water)*0.9 + Math.max(0,c.water-70)*0.3))));

  // 네트워크 — 내륙국은 이웃나라 통신망을 경유해야 하므로 해저케이블이 더 멀다고 가정한다.
  // 반경 100km 데이터센터 수는 지점 목록(sites.js)이 정의된 뒤 직접 센다.
  est('netSpeed', ()=>Math.round(30 + (c.net/100)*170));        // 100점→200Mbps, 0점→30Mbps
  est('cableDist', ()=>LANDLOCKED.has(c.n)
    ? Math.round(600 - Math.min(300, c.net*2))
    : Math.round(Math.max(20, 400 - c.net*3.8)));

  // 안정성
  est('wri',    ()=>+(30 - (c.risk/100)*25).toFixed(1));        // 100점→5, 0점→30
  est('quakes', ()=>HIGH_SEISMIC.has(c.n) ? 32 : MED_SEISMIC.has(c.n) ? 12 : 2);
  est('wgi',    ()=>WGI_HIGH.has(c.n) ? 1.6 : WGI_LOW.has(c.n) ? -1.1 : +((c.risk-50)/50).toFixed(2));

  // 경제 — 이미 데이터센터를 유치한 나라라면 유치 인센티브가 있다고 가정한다
  est('landPrice', ()=>Math.round(1000 - (c.land/100)*900));    // 100점→$100/㎡, 0점→$1000/㎡
  est('buildCost', ()=>+(14 - ((c.power+c.land)/200)*6).toFixed(2)); // 평균 100점→$8/W, 0점→$14/W
  est('taxBreak',  ()=>c.dc ? 100 : 0);

  LEGACY_KEYS.forEach(k=>{ delete c[k]; });
});
