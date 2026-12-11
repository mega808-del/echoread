/* ============================================================================
   EchoRead v1.0.0 화면·앱 연결 구조 검증 (Node, 외부 패키지 없음)
   실행:  node test/structure.test.mjs

   - 사진 버튼이 접힌 칸(details) 밖의 위쪽 바로가기 줄에 있는지
   - 사진을 읽으면 손대지 않고 바로 문장 카드·저장까지 가는지
   - 앱(안드로이드) 다리(AndroidEcho)와 웹 대체 경로가 함께 있는지
   - 스토어 심사용 개인정보처리방침·문의처가 보이는지
   ========================================================================= */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');

let pass = 0;
const fails = [];

function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  fails.push(`${name}${detail ? '\n    ' + detail : ''}`);
}

function between(from, to) {
  const a = html.indexOf(from);
  if (a < 0) return '';
  const b = html.indexOf(to, a + from.length);
  return b < 0 ? html.slice(a) : html.slice(a, b);
}

/* ---------------- A. 바로가기 줄 (details 밖) ---------------- */
const quickStart = html.indexOf('class="quick card"');
const detailsStart = html.indexOf('id="pastePanel"');
ok('A1 바로가기 줄이 붙여넣기 칸보다 위에 있다', quickStart > 0 && quickStart < detailsStart,
  `quick=${quickStart} details=${detailsStart}`);

const quickBlock = between('class="quick card"', '<!-- ================= 직접 입력');
ok('A2 사진 찍기 버튼이 바로가기 줄에 있다', /id="ocrCameraBtn"/.test(quickBlock));
ok('A3 사진 불러오기 버튼이 바로가기 줄에 있다', /id="ocrPhotoBtn"/.test(quickBlock));
ok('A4 직접 입력 버튼이 바로가기 줄에 있다', /id="manualToggle"/.test(quickBlock));
ok('A5 사진 찍기 문구', quickBlock.includes('사진 찍어 바로 읽기'));
ok('A6 사진 불러오기 문구', quickBlock.includes('사진 불러오기'));
ok('A7 직접 입력/붙여넣기 문구', quickBlock.includes('직접 입력 / 붙여넣기'));

const pasteBlock = between('id="pastePanel"', '<!-- ================= 목록');
ok('A8 사진 버튼은 접힌 칸 안에 없다',
  !/id="ocrCameraBtn"/.test(pasteBlock) && !/id="ocrPhotoBtn"/.test(pasteBlock));
ok('A9 붙여넣기 칸은 기본으로 접혀 있다',
  /<details class="card paste" id="pastePanel">/.test(html));
ok('A10 인식 진행 표시는 바로가기 줄에서 보인다', /id="ocrStatus"/.test(quickBlock));

/* ---------------- B. 사진 → 바로 카드·저장 ---------------- */
ok('B1 사진에서 읽은 글을 바로 적용하는 함수가 있다', /function applyOcrText\(/.test(html));
const applyOcr = between('function applyOcrText(', '/* 앱(안드로이드)에서 사진을 읽은 결과');
ok('B2 읽은 글을 문장 카드로 바로 적용', /applyText\(merged\)/.test(applyOcr));
ok('B3 읽은 글을 곧바로 저장(localStorage)', /writeStore\(KEY_TEXT, merged\)/.test(applyOcr));
ok('B4 웹 인식 경로도 같은 함수로 끝난다',
  /applyOcrText\(result && result\.data \? result\.data\.text : ''\)/.test(html));
ok('B5 "문장 나누기 · 적용"을 다시 누르라는 안내가 사라졌다',
  !/확인·수정한 뒤/.test(html) && !/\[문장 나누기 · 적용\]을 눌러/.test(html));
ok('B6 빈 화면에서 사진 찍기 1번', /emptyPhoto[\s\S]{0,400}startOcr\('camera'\)/.test(html));
ok('B7 빈 화면에 샘플 불러오기 1번', /id="emptySample"/.test(html) && /emptySample[\s\S]{0,300}sampleBtn/.test(html));

/* ---------------- C. 앱(안드로이드) 연결 + 웹 대체 ---------------- */
ok('C1 앱 다리 존재 확인', /var NATIVE = !!window\.AndroidEcho;/.test(html));
ok('C2 음성 speak(text, rate, id) 호출', /window\.AndroidEcho\.speak\(String\(text\), Number\(rate\) \|\| 1, String\(id\)\)/.test(html));
ok('C3 음성 정지 stopSpeak', /window\.AndroidEcho\.stopSpeak/.test(html));
ok('C4 음성 끝 이벤트 수신', /window\.__onAndroidTtsEvent = function/.test(html));
ok('C5 끝 상태 done/error 구분', /status === 'done'\) p\.finish\(\);\s*\n\s*else p\.fail\(\);/.test(html));
ok('C6 사진 pickImageOcr(camera|gallery)', /pickImageOcr\(camera \? 'camera' : 'gallery'\)/.test(html));
ok('C7 사진 결과 이벤트 수신', /window\.__onAndroidOcrResult = function/.test(html));
ok('C8 화면 켜 두기 setKeepScreenOn(true)', /setKeepScreenOn\(true\)/.test(html));
ok('C9 화면 켜 두기 해제 setKeepScreenOn(false)', /setKeepScreenOn\(false\)/.test(html));
ok('C10 웹 음성 대체 경로 유지', /new SpeechSynthesisUtterance\(/.test(html));
ok('C11 웹 사진 인식 대체 경로 유지', /createWorker\('eng'/.test(html) && /TESSERACT_SRC/.test(html));
ok('C12 앱에서는 기기 음성 안내로 바뀐다', /기기 음성/.test(html));

/* ---------------- D. 스토어 심사용 안내 ---------------- */
ok('D1 개인정보처리방침 링크', html.includes('https://mega808-del.github.io/cozypick-privacy/'));
ok('D2 개발자 연락처', html.includes('mega70707@gmail.com'));
ok('D3 코지픽 이름', html.includes('CozyPick'));
ok('D4 버전 표시', html.includes('v1.0.0'));
ok('D5 설정 안에도 앱 정보', /appinfo-line/.test(html));

/* ---------------- E. 캐시·파일 ---------------- */
const m = sw.match(/var CACHE = 'echoread-v(\d+)';/);
ok('E1 서비스 워커 캐시 버전을 올렸다', !!m && Number(m[1]) >= 5, m && m[0]);
ok('E2 서비스 워커가 index.html·lib를 캐시한다',
  /'\.\/index\.html'/.test(sw) && /'\.\/lib\/text\.js'/.test(sw));

/* ---------------- F. 개인정보 없음 ---------------- */
const leaks = ['5663', '1966-11-15', 'toseu1', '010-5663'];
ok('F1 개인정보 문자열 없음', leaks.every((s) => !html.includes(s)));

/* ---------------- 결과 ---------------- */
const total = pass + fails.length;
if (fails.length) {
  console.log(`\n❌ 실패 ${fails.length} / ${total}\n`);
  fails.forEach((f, i) => console.log(`${i + 1}) ${f}\n`));
  process.exit(1);
}
console.log(`✅ 통과 ${pass} / ${total} — v1.0.0 화면·앱 연결 구조 정상`);
