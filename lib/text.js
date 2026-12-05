/* ============================================================================
   EchoRead 텍스트 엔진
   - 영어 지문 → 문장 분리 (splitSentences)
   - 영어 문장 → 한글 발음 가이드 (buildPron / linkWords)
   브라우저에서는 window.EchoText, Node에서는 module.exports 로 쓸 수 있다.
   ========================================================================= */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EchoText = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ============================================================
     1. 문장 분리
     ============================================================ */

  // 마침표 뒤에서 끊지 않는 약어 (소문자 비교). 대문자로 시작할 때만 적용된다.
  var ABBREV = new Set([
    'mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'jr', 'sr', 'vs', 'etc',
    'fig', 'inc', 'ltd', 'co', 'mt', 'capt', 'col', 'gen', 'lt', 'rev', 'hon',
    'sgt', 'dept', 'univ', 'est', 'pl', 'p', 'pp', 'approx', 'appt',
    'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec'
  ]);

  // 대소문자와 관계없이 약어로 보는 표기 (a.m. / p.m. / U.S. / Ph.D. …)
  var ABBREV_ANY_CASE = new Set([
    'a.m', 'p.m', 'u.s', 'u.s.a', 'a.k.a', 'aka', 'ph.d', 'b.a', 'm.a', 'e.g', 'i.e'
  ]);

  // 로마 숫자·이니셜처럼 점이 붙는 짧은 토막 (U.S / J.K)
  var MULTI_DOT = /^([A-Z]\.)+[A-Z]$/;

  function splitSentences(raw) {
    var clean = String(raw)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00A0/g, ' ')
      .replace(/[ \t]+/g, ' ');

    var lines = clean.split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var result = [];

    lines.forEach(function (line) {
      var buf = '';
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        buf += ch;
        if (ch !== '.' && ch !== '!' && ch !== '?') continue;

        var dotIndex = i;

        // 닫는 따옴표·괄호는 앞 문장에 붙인다
        var j = i + 1;
        while (j < line.length && /["'\u201D\u2019)\]]/.test(line[j])) { buf += line[j]; j++; }

        var k = j;
        while (k < line.length && line[k] === ' ') k++;
        var atEnd = k >= line.length;
        var next = atEnd ? '' : line[k];
        var startsNew = atEnd || /[A-Z0-9"\u201C'(\[]/.test(next);

        var canBreak = true;
        if (ch === '.') {
          var before = line.slice(0, dotIndex);

          // 소수점: 3.5 / 1.25
          if (/\d$/.test(before) && /^\d/.test(next)) canBreak = false;

          // 번호 목록 접두어: "1. Introduction"
          if (/(?:^|[\s(\[])\d{1,3}$/.test(before)) canBreak = false;

          // 점 바로 뒤에 공백 없이 글자가 이어지면 한 낱말의 일부 (Ph.D / U.S.A / a.m / 3.5)
          if (k === j && /[A-Za-z0-9]/.test(next)) canBreak = false;

          var m = before.match(/([A-Za-z][A-Za-z.]*)$/);
          if (m) {
            var rawWord = m[1];
            var lw = rawWord.toLowerCase();
            if (ABBREV_ANY_CASE.has(lw)) canBreak = false;
            else if (/^[A-Z]/.test(rawWord) && ABBREV.has(lw)) canBreak = false;
            if (/^[A-Z]$/.test(rawWord)) canBreak = false;          // J. K. Rowling
            if (MULTI_DOT.test(rawWord)) canBreak = false;          // U.S / Ph.D
          }

          // "Chapter 3." / "No. 5" 같은 머리말
          if (/\b(chapter|part|lesson|unit|step|page|no)\.?\s*\d+$/i.test(before)) canBreak = false;
        }

        if (canBreak && startsNew) {
          result.push(buf.trim());
          buf = '';
        }
        // 이미 버퍼에 넣은 닫는 부호를 다시 읽지 않는다
        i = j - 1;
      }
      if (buf.trim()) result.push(buf.trim());
    });

    return result
      .map(function (s) { return s.replace(/\s+/g, ' ').trim(); })
      .filter(Boolean);
  }

  /* ============================================================
     2. 한글 음절 조합 도구
     ============================================================ */
  var CHO_IDX = { 'ㄱ':0,'ㄲ':1,'ㄴ':2,'ㄷ':3,'ㄸ':4,'ㄹ':5,'ㅁ':6,'ㅂ':7,'ㅃ':8,'ㅅ':9,'ㅆ':10,'ㅇ':11,'ㅈ':12,'ㅉ':13,'ㅊ':14,'ㅋ':15,'ㅌ':16,'ㅍ':17,'ㅎ':18 };
  var JUNG_IDX = { 'ㅏ':0,'ㅐ':1,'ㅑ':2,'ㅒ':3,'ㅓ':4,'ㅔ':5,'ㅕ':6,'ㅖ':7,'ㅗ':8,'ㅘ':9,'ㅙ':10,'ㅚ':11,'ㅛ':12,'ㅜ':13,'ㅝ':14,'ㅞ':15,'ㅟ':16,'ㅠ':17,'ㅡ':18,'ㅢ':19,'ㅣ':20 };
  var JONG_IDX = { '':0,'ㄱ':1,'ㄲ':2,'ㄳ':3,'ㄴ':4,'ㄵ':5,'ㄶ':6,'ㄷ':7,'ㄹ':8,'ㄺ':9,'ㄻ':10,'ㄼ':11,'ㄽ':12,'ㄾ':13,'ㄿ':14,'ㅀ':15,'ㅁ':16,'ㅂ':17,'ㅄ':18,'ㅅ':19,'ㅆ':20,'ㅇ':21,'ㅈ':22,'ㅊ':23,'ㅋ':24,'ㅌ':25,'ㅍ':26,'ㅎ':27 };
  var CHO_NAME = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
  var JUNG_NAME = ['ㅏ','ㅐ','ㅑ','ㅒ','ㅓ','ㅔ','ㅕ','ㅖ','ㅗ','ㅘ','ㅙ','ㅚ','ㅛ','ㅜ','ㅝ','ㅞ','ㅟ','ㅠ','ㅡ','ㅢ','ㅣ'];
  var JONG_NAME = ['','ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];

  function composeSyllable(cho, jung, jong) {
    var c = CHO_IDX[cho] === undefined ? 11 : CHO_IDX[cho];
    var v = JUNG_IDX[jung] === undefined ? 0 : JUNG_IDX[jung];
    var j = JONG_IDX[jong || ''] === undefined ? 0 : JONG_IDX[jong || ''];
    return String.fromCharCode(0xAC00 + (c * 21 + v) * 28 + j);
  }

  function decomposeHangul(ch) {
    if (!ch) return null;
    var code = ch.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) return null;
    return {
      cho: CHO_NAME[Math.floor(code / 588)],
      jung: JUNG_NAME[Math.floor((code % 588) / 28)],
      jong: JONG_NAME[code % 28]
    };
  }

  /* ============================================================
     3. 철자 → 발음 단위 변환
     ============================================================ */
  var LE_SYL = { b:'블', p:'플', t:'틀', d:'들', g:'글', k:'클', f:'플', v:'블',
    s:'슬', z:'즐', m:'믈', n:'늘', c:'클', r:'를', l:'를' };
  var LONG_TOKEN = { a:'EY', e:'IY', i:'AY', o:'OH', u:'YU' };
  var PRON_VOWEL = {
    IY:['ㅣ'], EY:['ㅔ','ㅣ'], AY:['ㅏ','ㅣ'], OY:['ㅗ','ㅣ'], OW:['ㅗ','ㅜ'], AW:['ㅏ','ㅜ'],
    AO:['ㅗ'], OH:['ㅗ'], AA:['ㅏ'], AE:['ㅐ'], EH:['ㅔ'], IH:['ㅣ'],
    AH:['ㅓ'], UW:['ㅜ'], ER:['ㅓ'], YU:['ㅠ']
  };
  var PRON_LONG = { EY:1, AY:1, IY:1, YU:1, OH:1, OW:1, AW:1, OY:1 };
  var PRON_CONS = { b:'ㅂ', c:'ㅋ', d:'ㄷ', f:'F', g:'ㄱ', h:'ㅎ', j:'ㅈ', k:'ㅋ', l:'ㄹ',
    m:'ㅁ', n:'ㄴ', p:'ㅍ', q:'ㅋ', r:'ㄹ', s:'ㅅ', t:'ㅌ', v:'V', w:'W', y:'Y', z:'ㅈ',
    W:'W', Y:'Y', S:'ㅅ', C:'ㅊ', T:'ㅆ', F:'F', V:'V', K:'ㅋ', G:'ㅇ', J:'ㅈ' };
  var PRON_GLIDE = {
    W: { 'ㅏ':'ㅝ', 'ㅐ':'ㅝ', 'ㅔ':'ㅞ', 'ㅣ':'ㅟ', 'ㅓ':'ㅝ', 'ㅗ':'ㅝ', 'ㅜ':'ㅝ' },
    Y: { 'ㅏ':'ㅑ', 'ㅐ':'ㅒ', 'ㅔ':'ㅖ', 'ㅣ':'ㅣ', 'ㅗ':'ㅛ', 'ㅜ':'ㅠ', 'ㅓ':'ㅕ' }
  };

  // 발음 표기용 내부 표기로 바꾼다 (묵음·장모음·이중모음 규칙 적용)
  function prepareWord(word) {
    var w = String(word).toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return '';
    var tail = '';

    // 자음 + le (apple, table)
    var le = w.match(/^(.+?)([b-df-hj-np-tv-z])le$/);
    if (le) {
      var body = le[1], c = le[2], hadDouble = false;
      if (body.slice(-1) === c) { body = body.slice(0, -1); hadDouble = true; }
      if (!hadDouble && /[aeiou]$/.test(body)) {
        body = body.slice(0, -1) + LONG_TOKEN[body.slice(-1)];
      }
      tail = LE_SYL[c] || '';
      w = body;
    }

    w = w.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/^gn/, 'n')
         .replace(/^ps/, 's').replace(/^pn/, 'n');

    // 연성 c/g: city, page
    w = w.replace(/c([eiy])/g, 'S$1').replace(/g([eiy])/g, 'J$1');

    // 불규칙 철자
    w = w.replace(/eigh/g, 'EY').replace(/igh/g, 'AY');
    w = w.replace(/a(?=tion$)/g, 'EY').replace(/a(?=sion$)/g, 'EY');
    w = w.replace(/a(?=ture$)/g, 'EY').replace(/u(?=ture$)/g, 'YU');
    w = w.replace(/tion$/, '션').replace(/sion$/, '전').replace(/cious$/, '셔스')
         .replace(/tious$/, '셔스').replace(/ture$/, '처').replace(/sure$/, '셔');
    w = w.replace(/ought/g, 'AO트').replace(/aught/g, 'AO트')
         .replace(/ough/g, 'AO').replace(/augh/g, 'AO').replace(/alk/g, 'AO크');
    w = w.replace(/ear(?=[a-z])/g, 'ER').replace(/ear$/g, 'IY어');
    w = w.replace(/air/g, '에어').replace(/eer/g, '이어')
         .replace(/oor/g, '오어').replace(/our/g, '아워');

    // 마지막 e: 묵음으로 두고 앞 모음을 길게 (make, note, huge)
    w = w.replace(/a([b-df-hj-np-tv-zSJ])e$/, 'EY$1')
         .replace(/i([b-df-hj-np-tv-zSJ])e$/, 'AY$1')
         .replace(/o([b-df-hj-np-tv-zSJ])e$/, 'OH$1')
         .replace(/u([b-df-hj-np-tv-zSJ])e$/, 'YU$1')
         .replace(/e([b-df-hj-np-tv-zSJ])e$/, 'IY$1');
    w = w.replace(/e$/, '');

    // 모음 앞뒤 철자에 따른 소리
    w = w.replace(/i(?=nd(?!o)|ld|gn|mb)/g, 'AY');
    w = w.replace(/o(?=ld|st|ll|ng)/g, 'AO');
    w = w.replace(/a(?=ll)/g, 'AO').replace(/u(?=ll)/g, 'UW');
    w = w.replace(/a(?=l[b-df-hj-np-tv-z])/g, 'AO');

    // 묵음 자음
    w = w.replace(/mb/g, 'm').replace(/mn$/, 'm').replace(/gh/g, '');
    w = w.replace(/([b-df-hj-km-oq-z])\1/g, '$1');

    // 자음 이중자
    w = w.replace(/wh/g, 'W').replace(/ph/g, 'F').replace(/tch/g, 'C')
         .replace(/ch/g, 'C').replace(/sh/g, 'S').replace(/ck/g, 'K')
         .replace(/ng/g, 'G').replace(/qu/g, 'KW').replace(/th/g, 'T').replace(/x/g, 'KS');

    // 모음 + r
    w = w.replace(/ar(?![aeiou])/g, 'AA').replace(/or(?![aeiou])/g, 'AO')
         .replace(/er(?![aeiou])/g, 'ER').replace(/ir(?![aeiou])/g, 'ER')
         .replace(/ur(?![aeiou])/g, 'ER').replace(/yr(?![aeiou])/g, 'ER');

    // 모음 이중자
    w = w.replace(/ee|ea/g, 'IY').replace(/oo/g, 'UW').replace(/ou/g, 'AW')
         .replace(/ow/g, 'AO').replace(/ai|ay/g, 'EY').replace(/oa/g, 'AO')
         .replace(/oi|oy/g, 'OY').replace(/au|aw/g, 'AO').replace(/ei|ey/g, 'EY')
         .replace(/ie/g, 'AY').replace(/ue|ui/g, 'YU');

    // 마지막 y
    w = w.replace(/y$/, function (match, offset, full) {
      var rest = full.slice(0, offset);
      return rest.length >= 3 ? 'IY' : 'AY';
    });

    // 남은 단음 모음
    w = w.replace(/^y/, 'Y');
    w = w.replace(/a/g, 'AE').replace(/e/g, 'EH').replace(/i/g, 'IH')
         .replace(/o/g, 'AO').replace(/u/g, 'AH').replace(/y/g, 'IH');

    return w + tail;
  }

  function tokenizePron(s) {
    var tokens = [];
    var names = [];
    for (var key in PRON_VOWEL) { if (PRON_VOWEL.hasOwnProperty(key)) names.push(key); }
    names.sort(function (a, b) { return b.length - a.length; });
    var upper = ['NG', 'KW', 'KS', 'S', 'C', 'T', 'F', 'V', 'K', 'G', 'J', 'W', 'Y'];
    function hit(list, at) {
      for (var n = 0; n < list.length; n++) {
        if (s.substr(at, list[n].length) === list[n]) return list[n];
      }
      return '';
    }
    var i = 0;
    while (i < s.length) {
      var ch = s.charAt(i);
      if (/[\uAC00-\uD7A3]/.test(ch)) { tokens.push({ t: 'lit', v: ch }); i++; continue; }
      var vowel = hit(names, i);
      if (vowel) { tokens.push({ t: 'v', v: vowel }); i += vowel.length; continue; }
      var cons = hit(upper, i);
      if (cons) { tokens.push({ t: 'c', v: PRON_CONS[cons] }); i += cons.length; continue; }
      if (/[a-z]/.test(ch)) { tokens.push({ t: 'c', v: PRON_CONS[ch] }); i++; continue; }
      i++;
    }
    return tokens;
  }

  // 음절 구조로 나누고 받침·자음군을 처리한다
  function syllablesToHangul(s) {
    var tokens = tokenizePron(s);
    var sylls = [];
    var pending = [];
    var lastLong = false;

    function addSyl(cho, jung, jong) {
      sylls.push({ cho: cho || 'ㅇ', jung: jung, jong: jong || '', lit: '' });
    }
    function epenthesis(c) {
      if (c === 'W' || c === 'Y') return;
      addSyl(c === 'F' ? 'ㅍ' : c === 'V' ? 'ㅂ' : c, 'ㅡ', '');
    }
    function lastSyl() { return sylls[sylls.length - 1]; }
    function attach(jong) {
      if (!jong) return;
      var target = lastSyl();
      if (!target) { epenthesis(jong); return; }
      if (!target.jong) { target.jong = jong; return; }
      epenthesis(jong);
    }
    function codaOf(c) {
      if (c === 'F' || c === 'V' || c === 'ㅍ') return 'ㅂ';
      if (c === 'T' || c === 'ㅆ' || c === 'ㅌ') return 'ㅅ';
      if (c === 'ㄷ' || c === 'ㅈ' || c === 'ㅊ' || c === 'ㅎ') return 'ㄷ';
      if (c === 'ㅋ' || c === 'ㄱ') return 'ㄱ';
      if (c === 'ㅂ') return 'ㅂ';
      if (c === 'ㅅ') return 'ㅅ';
      return c;
    }
    function finalSingle(c) {
      if (c === 'W' || c === 'Y') return;
      if (c === 'ㅅ' || c === 'ㅆ' || c === 'T') { epenthesis('ㅅ'); return; }
      if (c === 'ㅈ' || c === 'J') { epenthesis('ㅈ'); return; }
      if (c === 'ㅊ' || c === 'C') { epenthesis('ㅊ'); return; }
      if (c === 'F') { epenthesis('F'); return; }
      if (c === 'V') { epenthesis('V'); return; }
      if (c === 'ㅌ') { if (lastLong) epenthesis('ㅌ'); else attach('ㅅ'); return; }
      if (c === 'ㄷ') { epenthesis('ㄷ'); return; }
      if (c === 'ㅋ') { if (lastLong) epenthesis('ㅋ'); else attach('ㄱ'); return; }
      if (c === 'ㅍ') { if (lastLong) epenthesis('ㅍ'); else attach('ㅂ'); return; }
      if (c === 'ㅂ' || c === 'ㄱ' || c === 'ㄴ' || c === 'ㅁ' || c === 'ㄹ' || c === 'ㅇ') {
        attach(c);
      }
    }
    function finalRun(run) {
      run = run.filter(function (c) { return c !== 'W' && c !== 'Y'; });
      if (!run.length) return;
      if (run.length === 1) { finalSingle(run[0]); return; }
      if (run.length === 2 && run[0] === 'ㄹ' && run[1] === 'ㄹ') { attach('ㄹ'); return; }
      if (run[0] === 'ㄹ' && run.length === 2 && run[1] === 'ㅁ') {
        attach('ㄹ');
        addSyl('ㄹ', 'ㅡ', 'ㅁ');
        return;
      }
      if (run[0] === 'ㄴ' && /^[ㄱㅋ]$/.test(run[1])) { attach('ㅇ'); }
      else if (run[0] === 'ㅅ' && /^[ㅋㅌㅍㄱㄷㅂ]$/.test(run[1])) epenthesis('ㅅ');
      else attach(codaOf(run[0]));
      for (var n = 1; n < run.length; n++) epenthesis(run[n]);
    }

    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      if (tk.t === 'c') { pending.push(tk.v); continue; }

      if (tk.t === 'lit') {
        if (pending.length && sylls.length) attach(codaOf(pending[0]));
        pending = [];
        var target = lastSyl();
        if (target) target.lit += tk.v;
        else sylls.push({ cho: '', jung: '', jong: '', lit: tk.v });
        continue;
      }

      var jungs = PRON_VOWEL[tk.v].slice();
      lastLong = !!PRON_LONG[tk.v];

      if (pending.length && (pending[pending.length - 1] === 'W' || pending[pending.length - 1] === 'Y')) {
        var glide = pending.pop();
        jungs[0] = PRON_GLIDE[glide][jungs[0]] || jungs[0];
      }

      var onset = pending.length ? pending.pop() : 'ㅇ';
      // -er/-ir 뒤의 l은 앞 음절 받침으로도 (early → 얼리)
      if (onset === 'ㄹ' && lastSyl() && lastSyl().jung === 'ㅓ' && !pending.length) {
        attach('ㄹ');
      }
      if (!sylls.length) {
        if (onset === 'ㄹ' && pending.length === 1 && 'ㅍㅂㅋㄱㅁ'.indexOf(pending[0]) >= 0) {
          addSyl(pending[0], 'ㅡ', 'ㄹ');
        } else {
          for (var k = 0; k < pending.length; k++) epenthesis(pending[k]);
        }
      } else if (pending.length === 1) {
        attach(codaOf(pending[0]));
      } else if (pending.length >= 2) {
        attach(codaOf(pending[0]));
        for (var k2 = 1; k2 < pending.length; k2++) epenthesis(pending[k2]);
      }
      pending = [];

      if (onset === 'F') onset = 'ㅍ'; else if (onset === 'V') onset = 'ㅂ';
      addSyl(onset, jungs[0]);
      for (var j = 1; j < jungs.length; j++) addSyl('ㅇ', jungs[j]);
    }

    if (pending.length) finalRun(pending);

    return sylls.map(function (s) {
      return (s.cho && s.jung ? composeSyllable(s.cho, s.jung, s.jong) : '') + s.lit;
    }).join('');
  }

  // 사전에 없는 단어의 근사 표기
  function roughPron(word) {
    var w = String(word).toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return '';
    return syllablesToHangul(prepareWord(w));
  }

  // 이어 읽는 부분(연음) 표시: 받침이 있고 다음 음절이 ㅇ+단모음일 때만
  var SIMPLE_JUNG = 'ㅏㅐㅓㅔㅗㅜㅡㅣ';
  var LINKABLE_JONG = 'ㄱㄴㄷㄹㅁㅂㅅㅈㅊㅋㅌㅍㅎ';

  function linkWords(prev, word) {
    if (!prev || !word) return null;
    var a = decomposeHangul(prev.charAt(prev.length - 1));
    var b = decomposeHangul(word.charAt(0));
    if (!a || !b || !a.jong || b.cho !== 'ㅇ') return null;
    // ㅑ·ㅕ·ㅛ·ㅠ·ㅘ·ㅝ 같은 반모음은 받침을 넘겨받으면 소리가 망가진다
    if (SIMPLE_JUNG.indexOf(b.jung) < 0) return null;
    if (LINKABLE_JONG.indexOf(a.jong) < 0) return null;
    var head = prev.slice(0, -1) + composeSyllable(a.cho, a.jung, '');
    var tail = composeSyllable(a.jong, b.jung, b.jong) + word.slice(1);
    return head + '\u203F' + tail;
  }

  /* ============================================================
     4. 문장 → 발음 가이드
     ============================================================ */
  var WORD_TOKEN = /[A-Za-z][A-Za-z'\u2019-]*|\d+(?:[.,]\d+)*/g;

  function buildPron(text, dict) {
    var D = dict || {};
    var raw = String(text);
    var pieces = raw.split(/([,;:]|\u2014|\u2013)/);
    var chunks = [];
    var current = [];
    var approximate = false;
    var missing = 0;
    var linked = false;

    function flush() {
      if (current.length) { chunks.push(current.join(' ')); current = []; }
    }

    pieces.forEach(function (piece) {
      if (/^[,;:]$/.test(piece) || piece === '\u2014' || piece === '\u2013') {
        flush();
        chunks.push('\uFF0F');
        return;
      }
      var words = piece.match(WORD_TOKEN) || [];
      words.forEach(function (word) {
        // 숫자는 그대로 보여 준다 (Chapter 3 → 챕터 3)
        if (/^\d/.test(word)) {
          if (current.length) current.push(word);
          else current.push(word);
          return;
        }
        var key = word.toLowerCase().replace(/[\u2019']/g, '').replace(/[^a-z]/g, '');
        if (!key) return;
        var hangul = D[key];
        if (!hangul) {
          hangul = roughPron(key);
          if (hangul) approximate = true;
        }
        if (!hangul) { missing++; return; }
        var last = current.length - 1;
        if (last >= 0) {
          var linkedText = linkWords(current[last], hangul);
          if (linkedText) { current[last] = linkedText; linked = true; return; }
        }
        current.push(hangul);
      });
    });
    flush();

    var hasWords = chunks.some(function (chunk) { return chunk !== '\uFF0F'; });
    if (!hasWords) return null;

    var textOut = '';
    chunks.forEach(function (chunk, idx) {
      if (chunk === '\uFF0F') {
        if (idx > 0 && idx < chunks.length - 1) textOut += ' / ';
      } else {
        if (textOut && textOut.slice(-1) !== ' ') textOut += ' ';
        textOut += chunk;
      }
    });

    var end = '';
    var closing = raw.trim().match(/[.!?][")'\u201D\u2019]*$/);
    if (closing) end = closing[0].charAt(0);

    var notes = [];
    if (approximate) notes.push('\u203B 사전에 없는 단어는 규칙 기반 근사 표기입니다.');
    if (missing) notes.push('\u203B 일부 단어는 발음 가이드가 없습니다.');
    if (linked || chunks.indexOf('\uFF0F') >= 0) notes.push('\u203F는 이어서, /는 잠깐 쉬어 읽습니다.');

    return { text: textOut + end, note: notes.join(' ') };
  }

  return {
    splitSentences: splitSentences,
    buildPron: buildPron,
    linkWords: linkWords,
    roughPron: roughPron,
    prepareWord: prepareWord,
    composeSyllable: composeSyllable,
    decomposeHangul: decomposeHangul
  };
});
