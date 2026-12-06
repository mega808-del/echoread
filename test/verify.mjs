/* ============================================================================
   EchoRead 텍스트 엔진 검증 (Node)
   실행:  node test/verify.mjs
   - 문장 분리 20케이스 + 발음 가이드 12케이스 = 32케이스
   - 개인정보 없음 (샘플 문장만 사용)
   ========================================================================= */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const T = require('../lib/text.js');

let pass = 0;
const fails = [];

function eq(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; return; }
  fails.push(`${name}\n    기대: ${e}\n    실제: ${a}`);
}

function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  fails.push(`${name}\n    ${detail || ''}`);
}

function split(s) { return T.splitSentences(s); }

/* ---------------- A. 문장 분리 ---------------- */

eq('A1 기본 두 문장',
  split('He is a boy. She is a girl.'),
  ['He is a boy.', 'She is a girl.']);

eq('A2 Mr. 약어는 끊지 않음',
  split('Mr. Smith went home. He was tired.'),
  ['Mr. Smith went home.', 'He was tired.']);

eq('A3 Mrs. / Dr. 약어',
  split('Mrs. Lynde met Dr. Kim yesterday. They talked long.'),
  ['Mrs. Lynde met Dr. Kim yesterday.', 'They talked long.']);

eq('A4 이니셜 J. K.',
  split('J. K. Rowling wrote it. I read it.'),
  ['J. K. Rowling wrote it.', 'I read it.']);

eq('A5 다중 점 약어 U.S.',
  split('The U.S. Army came. We left.'),
  ['The U.S. Army came.', 'We left.']);

eq('A6 다중 점 약어 U.S.A. 뒤는 끊지 않음',
  split('I live in the U.S.A. It is large.'),
  ['I live in the U.S.A. It is large.']);

eq('A7 a.m. 소문자 약어 뒤는 끊지 않음',
  split('He woke at 6 a.m. She was still asleep.'),
  ['He woke at 6 a.m. She was still asleep.']);

eq('A8 p.m. 소문자 약어 뒤는 끊지 않음',
  split('We met at 7 p.m. Then we ate.'),
  ['We met at 7 p.m. Then we ate.']);

eq('A9 Ph.D. 학위 뒤는 끊지 않음',
  split('She has a Ph.D. He does not.'),
  ['She has a Ph.D. He does not.']);

eq('A10 B.A. / M.A. 뒤는 끊지 않음',
  split('He earned a B.A. last year. Then a M.A. He stopped.'),
  ['He earned a B.A. last year.', 'Then a M.A. He stopped.']);

eq('A11 소문자 etc.는 대문자 시작 규칙으로 끊는다',
  split('apples, pears, etc. Then we left.'),
  ['apples, pears, etc.', 'Then we left.']);

eq('A12 No.는 약어에서 제외',
  split("No. I won't go."),
  ["No.", "I won't go."]);

eq('A13 소수점은 끊지 않음',
  split('It costs 3.50 dollars. I paid.'),
  ['It costs 3.50 dollars.', 'I paid.']);

eq('A14 번호 목록 접두어 1. ',
  split('1. Introduction\n2. Body'),
  ['1. Introduction', '2. Body']);

eq('A15 번호 목록 접두어 (줄 안에서)',
  split('1. Introduction to English. It is easy.'),
  ['1. Introduction to English.', 'It is easy.']);

eq('A16 Chapter 3. 머리말',
  split('Chapter 3. The Storm. It began.'),
  ['Chapter 3. The Storm.', 'It began.']);

eq('A17 닫는 따옴표는 앞 문장에',
  split('He said, "Hello." Then he left.'),
  ['He said, "Hello."', 'Then he left.']);

eq('A18 물음표·느낌표 연속',
  split('Really?! I cannot believe it.'),
  ['Really?!', 'I cannot believe it.']);

eq('A19 말줄임표',
  split('Wait... What happened?'),
  ['Wait...', 'What happened?']);

eq('A20 소문자로 이어지면 끊지 않음',
  split('Mr. smith went home. then he slept.'),
  ['Mr. smith went home. then he slept.']);

eq('A21 줄바꿈도 문장 경계',
  split('First line here\nSecond line here'),
  ['First line here', 'Second line here']);

eq('A22 약어로 끝나는 문장은 그대로',
  split('It was Dr.'),
  ['It was Dr.']);

ok('A23 빈 문자열은 빈 배열', split('   \n  ').length === 0);
ok('A24 모든 조각에 앞뒤 공백 없음',
  split('  A cat sat.  A dog ran.  ').every(s => s === s.trim() && s.length > 0));

/* ---------------- B. 연음 표시(linkWords) ---------------- */

const LW = T.linkWords;

ok('B1 타임 + 어브 → 타이머브 (연음)',
  LW('타임', '어브') === '타이\u203F머브',
  String(LW('타임', '어브')));

ok('B2 앤 + 어 → 애너 (연음)',
  LW('앤', '어') === '애\u203F너', String(LW('앤', '어')));

ok('B3 앤 + 워즈 → 연음 금지 (반모음 ㅝ)',
  LW('앤', '워즈') === null, String(LW('앤', '워즈')));

ok('B4 앤 + 야 → 연음 금지 (반모음 ㅑ)',
  LW('앤', '야') === null, String(LW('앤', '야')));

ok('B5 받침 없는 글자 뒤에는 연음 없음',
  LW('더', '어') === null, String(LW('더', '어')));

ok('B6 다음 음절 첫소리가 ㅇ이 아니면 연음 없음',
  LW('앤', '고') === null, String(LW('앤', '고')));

ok('B7 겹받침 ㄳ은 연음하지 않음',
  LW('앉', '아') === null, String(LW('앉', '아')));

ok('B8 숫자·기호는 연음 대상 아님',
  LW('3', '어') === null && LW('타임', '3') === null);

/* ---------------- C. 발음 가이드(buildPron) ---------------- */

const DICT = {
  chapter: '챕터', three: '쓰리', is: '이즈', fun: '펀',
  anne: '앤', was: '워즈', here: '히어', time: '타임', of: '어브',
  the: '더', good: '굿', day: '데이', well: '웰', hello: '헬로'
};

const p1 = T.buildPron('Chapter 3 is fun.', DICT);
ok('C1 숫자가 발음 가이드에 남는다', !!p1 && p1.text.indexOf('3') >= 0, p1 && p1.text);
ok('C2 문장 끝 마침표 유지', !!p1 && /\.$/.test(p1.text), p1 && p1.text);
ok('C3 사전 단어는 사전 표기 사용', !!p1 && p1.text.indexOf('챕터') === 0, p1 && p1.text);

const p2 = T.buildPron('Anne was here.', DICT);
ok('C4 "Anne was" 연음이 깨지지 않는다',
  !!p2 && p2.text === '앤 워즈 히어.', p2 && p2.text);

const p3 = T.buildPron('time of the day', DICT);
ok('C5 "time of" 는 연음 표시',
  !!p3 && p3.text.indexOf('\u203F') >= 0, p3 && p3.text);

const p4 = T.buildPron('Hello, good day.', DICT);
ok('C6 쉼표는 / 로 표시', !!p4 && p4.text.indexOf(' / ') >= 0, p4 && p4.text);

const p5 = T.buildPron('zzzqqq good', DICT);
ok('C7 사전에 없는 단어도 조용히 규칙으로 표기 (근사 안내 없음)',
  !!p5 && p5.text.length > 0 && p5.note.indexOf('근사') < 0, p5 && p5.text + ' / ' + p5.note);

const p5b = T.buildPron('time of zzzqqq', DICT);
ok('C8 사전에 없는 단어가 있어도 연음 안내는 그대로 나온다',
  !!p5b && p5b.note.indexOf('\u203F') >= 0 && p5b.note.indexOf('근사') < 0, p5b && p5b.note);

ok('C9 글자가 없으면 null', T.buildPron('... !!!', DICT) === null);

const p6 = T.buildPron('Anne was here.', {});
ok('C10 사전이 비어도 규칙 기반으로 만든다', !!p6 && p6.text.length > 0, p6 && p6.text);

const p7 = T.buildPron("Don't stop.", { dont: '돈트', stop: '스탑' });
ok('C11 아포스트로피 단어 처리', !!p7 && p7.text.indexOf('돈트') >= 0, p7 && p7.text);

/* ---------------- 결과 ---------------- */
const total = pass + fails.length;
if (fails.length) {
  console.log(`\n❌ 실패 ${fails.length} / ${total}\n`);
  fails.forEach((f, i) => console.log(`${i + 1}) ${f}\n`));
  process.exit(1);
}
console.log(`✅ 통과 ${pass} / ${total} — 문장 분리·연음·발음 가이드 모두 정상`);
