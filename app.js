(() => {
  'use strict';

  const STORAGE_KEYS = {
    memos: 'papermind_web_memos_v1',
    settings: 'papermind_web_settings_v1',
    geminiKey: 'papermind_web_gemini_key_v1',
    clusters: 'papermind_web_clusters_v1',
    links: 'papermind_web_links_v1',
    ignoredTodos: 'papermind_web_ignored_todos_v1',
    onboardingDone: 'papermind_web_onboarding_done_v1',
    lastMemoryId: 'papermind_web_last_memory_id_v1'
  };

  const CATEGORIES = [
    '투두리스트',
    '체크리스트',
    '아이디어',
    '성찰',
    '일기',
    '잡생각',
    '정보·기록',
    '관계·약속'
  ];

  const FONT_OPTIONS = [
    {
      id: 'system-mono',
      label: '시스템 기본 (Monospace)',
      stack: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'
    },
    {
      id: 'system-sans',
      label: '산세리프 (고딕)',
      stack: '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif'
    },
    {
      id: 'system-rounded',
      label: '부드러운 둥근체 (Rounded)',
      stack: '"ui-rounded", "SF Pro Rounded", "Gowun Dodum", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
    },
    {
      id: 'gowun-dodum',
      label: '고운 돋움 (손글씨 느낌)',
      stack: '"Gowun Dodum", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
    },
    {
      id: 'noto-sans',
      label: '본고딕 (Noto Sans KR)',
      stack: '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
    },
    {
      id: 'gowun-batang',
      label: '고운 바탕 (부드러운 명조)',
      stack: '"Gowun Batang", "AppleMyungjo", "Noto Serif KR", serif'
    },
    {
      id: 'noto-serif',
      label: '본명조 (Noto Serif KR)',
      stack: '"Noto Serif KR", "AppleMyungjo", Georgia, serif'
    },
    {
      id: 'hahmlet',
      label: '함렛 (단정한 책 본문체)',
      stack: '"Hahmlet", "Noto Serif KR", serif'
    }
  ];

  const THEME_OPTIONS = [
    { id: 'classic-paper', label: '종이 카드', desc: '기본 따뜻한 카드', bg: '#F9F6F0', accent: '#D95D39', metaColor: '#F9F6F0', graphHighlight: '#D95D39' },
    { id: 'warm-flat', label: '따뜻한 백지', desc: '기본 색감 · 풀스크린', bg: '#F9F6F0', accent: '#D95D39', metaColor: '#F9F6F0', graphHighlight: '#D95D39' },
    { id: 'mono-ink', label: '모노크롬', desc: '순백 · 먹색 잉크', bg: '#FFFFFF', accent: '#18181B', metaColor: '#FFFFFF', graphHighlight: '#FFFFFF' },
    { id: 'cobalt-white', label: '딥 블루', desc: '순백 · 코발트 포인트', bg: '#FFFFFF', accent: '#1D4ED8', metaColor: '#FFFFFF', graphHighlight: '#3B82F6' },
    { id: 'mustard-white', label: '머스타드', desc: '순백 · 머스타드 포인트', bg: '#FFFFFF', accent: '#C88A00', metaColor: '#FFFFFF', graphHighlight: '#EAB308' }
  ];

  const DEFAULT_SETTINGS = {
    themeId: 'warm-flat',
    systemFontId: 'system-mono',
    systemFontSize: 14,
    writingFontId: 'system-mono',
    writingFontSize: 14,
    geminiModel: 'gemini-3.5-flash-lite'
  };

  const GEMINI_MODELS = [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (추천 · 빠르고 안정)' },
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (균형)' },
    { id: 'gemini-4-hydrogen', label: 'Gemini 4 하이드로젠 (고성능)' }
  ];

  // MARK: - Utilities

  function generateId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return 'id-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toDayKey(dateInput) {
    const d = new Date(dateInput);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseDayKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function isSameDay(a, b) {
    return toDayKey(a) === toDayKey(b);
  }

  function isToday(dateInput) {
    return toDayKey(dateInput) === toDayKey(new Date());
  }

  function daysBetween(olderDate, newerDate) {
    const d1 = new Date(olderDate);
    const d2 = new Date(newerDate);
    d1.setHours(0, 0, 0, 0);
    d2.setHours(0, 0, 0, 0);
    return Math.floor((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
  }

  function addDaysToDayKey(dayKey, days) {
    const d = parseDayKey(dayKey);
    d.setDate(d.getDate() + days);
    return toDayKey(d);
  }

  function getMemoDaySpan(memo) {
    const startKey = toDayKey(memo.createdAt);
    const endKey = memo.endDayKey && typeof memo.endDayKey === 'string' && memo.endDayKey > startKey
      ? memo.endDayKey
      : startKey;
    return { startKey, endKey };
  }

  function memoCoversDay(memo, dayKey) {
    const { startKey, endKey } = getMemoDaySpan(memo);
    return dayKey >= startKey && dayKey <= endKey;
  }

  function formatDayRangeBadge(startKey, endKey) {
    if (!startKey || !endKey || endKey <= startKey) return '';
    const s = parseDayKey(startKey);
    const e = parseDayKey(endKey);
    const sm = s.getMonth() + 1;
    const sd = s.getDate();
    const em = e.getMonth() + 1;
    const ed = e.getDate();
    if (s.getFullYear() === e.getFullYear() && sm === em) {
      return `${sm}/${sd} ~ ${ed}`;
    }
    return `${sm}/${sd} ~ ${em}/${ed}`;
  }

  function isValidCalendarDate(year, month1, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month1) || !Number.isInteger(day)) return false;
    if (month1 < 1 || month1 > 12 || day < 1 || day > 31) return false;
    const d = new Date(year, month1 - 1, day);
    return d.getFullYear() === year && d.getMonth() === month1 - 1 && d.getDate() === day;
  }

  function parseDateRangeFromText(text, contextDate = new Date()) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const base = contextDate instanceof Date ? contextDate : new Date(contextDate);
    const baseYear = base.getFullYear();
    const baseMonth = base.getMonth() + 1;

    const buildSpan = (sy, sm, sd, ey, em, ed) => {
      if (!isValidCalendarDate(sy, sm, sd) || !isValidCalendarDate(ey, em, ed)) return null;
      const startKey = `${sy}-${String(sm).padStart(2, '0')}-${String(sd).padStart(2, '0')}`;
      const endKey = `${ey}-${String(em).padStart(2, '0')}-${String(ed).padStart(2, '0')}`;
      if (endKey <= startKey) return null;
      const spanDays = daysBetween(parseDayKey(startKey), parseDayKey(endKey));
      if (spanDays < 1 || spanDays > 90) return null;
      return { startKey, endKey };
    };

    // 1) Explicit month/day ~ month/day: "12/18~12/20", "12.18 - 1.3", "12월 18일 ~ 1월 3일"
    const m1 = raw.match(/(?:^|[\s(])(\d{1,2})\s*(?:[/.]|월\s*)(\d{1,2})\s*일?\s*(?:~|-|–|—|부터)\s*(\d{1,2})\s*(?:[/.]|월\s*)(\d{1,2})\s*일?(?:까지)?(?=$|[\s),.!?:])/);
    if (m1) {
      const sm = Number(m1[1]), sd = Number(m1[2]), em = Number(m1[3]), ed = Number(m1[4]);
      const sy = baseYear;
      const ey = em < sm ? baseYear + 1 : baseYear;
      const res = buildSpan(sy, sm, sd, ey, em, ed);
      if (res) return res;
    }

    // 2) Explicit start month/day ~ end day: "12/18~20", "12/21-17", "12월 18일~20일"
    const m2 = raw.match(/(?:^|[\s(])(\d{1,2})\s*(?:[/.]|월\s*)(\d{1,2})\s*일?\s*(?:~|-|–|—|부터)\s*(\d{1,2})\s*일?(?:까지)?(?=$|[\s),.!?:])/);
    if (m2) {
      const sm = Number(m2[1]), sd = Number(m2[2]), ed = Number(m2[3]);
      if (ed > sd) {
        const res = buildSpan(baseYear, sm, sd, baseYear, sm, ed);
        if (res) return res;
      } else if (ed < sd) {
        // Handle month-crossing like "12/28~2" (next month) or reversed range like "12/21-17" -> 12/17~12/21
        if (sd >= 20 && ed <= 12) {
          const nextM = sm === 12 ? 1 : sm + 1;
          const nextY = sm === 12 ? baseYear + 1 : baseYear;
          const res = buildSpan(baseYear, sm, sd, nextY, nextM, ed);
          if (res) return res;
        } else {
          const res = buildSpan(baseYear, sm, ed, baseYear, sm, sd);
          if (res) return res;
        }
      }
    }

    // 3) Day ~ Day in current context month: "12~15 워크샵", "12일~15일 출장", "28~2일 여행"
    // Exclude time/price/unit suffixes (시, 분, 초, 명, 개, 원, 만, 천, %, km, cm, kg, 시간, 층, 번)
    const m3 = raw.match(/(?:^|[\s(])(\d{1,2})\s*(일)?\s*(?:~|-|–|—|부터)\s*(\d{1,2})\s*(일)?(?:까지)?(?![0-9.:/시분초명개원만천%층번]|시간|km|cm|kg|ml|mg|pt|px)(?=$|[\s),.!?:])/i);
    if (m3) {
      const sd = Number(m3[1]), ed = Number(m3[3]);
      if (sd >= 1 && sd <= 31 && ed >= 1 && ed <= 31 && sd !== ed) {
        if (ed > sd) {
          const res = buildSpan(baseYear, baseMonth, sd, baseYear, baseMonth, ed);
          if (res) return res;
        } else if (sd >= 20 && ed <= 12) {
          const nextM = baseMonth === 12 ? 1 : baseMonth + 1;
          const nextY = baseMonth === 12 ? baseYear + 1 : baseYear;
          const res = buildSpan(baseYear, baseMonth, sd, nextY, nextM, ed);
          if (res) return res;
        }
      }
    }

    return null;
  }

  function formatKoreanDate(dateInput, includeYear = false) {
    const d = new Date(dateInput);
    const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
    const wd = weekdays[d.getDay()];
    const m = d.getMonth() + 1;
    const day = d.getDate();
    if (includeYear) {
      return `${d.getFullYear()}년 ${m}월 ${day}일 (${wd})`;
    }
    return `${m}월 ${day}일 (${wd})`;
  }

  function formatKoreanTime(dateInput) {
    const d = new Date(dateInput);
    return d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  }

  // MARK: - Korean Spell Helper

  const KoreanSpellHelper = {
    replacements: [
      ['챙겨먹기', '챙겨 먹기'],
      ['사오 기', '사오기'],
      ['할수있', '할 수 있'],
      ['할수없', '할 수 없'],
      ['할수 ', '할 수 '],
      ['할꺼', '할 거'],
      ['될꺼', '될 거'],
      ['갈꺼', '갈 거'],
      ['볼꺼', '볼 거'],
      ['먹을꺼', '먹을 거'],
      ['안되 ', '안 돼 '],
      ['안돼요', '안 돼요'],
      ['안되요', '안 돼요'],
      ['됬', '됐'],
      ['몇일', '며칠'],
      ['어의없', '어이없'],
      ['금새', '금세'],
      ['오랫만에', '오랜만에'],
      ['어떡해 해야', '어떻게 해야'],
      ['웬지', '왠지'],
      ['부딪히', '부딪치'],
      ['바램', '바람']
    ],
    quickFix(text) {
      const lines = String(text || '').split(/\r?\n/).map((line) => {
        let res = line.trim().replace(/ {2,}/g, ' ');
        for (const [wrong, right] of this.replacements) {
          res = res.split(wrong).join(right);
        }
        return res;
      });
      return lines.join('\n').trim();
    }
  };

  // MARK: - ActionParser & MemoClassifier (exact parity with Models.swift)

  const ActionParser = {
    actionSuffixes: [
      '하기', '해두기', '해보기', '사기', '사오기', '먹기', '챙겨먹기', '마시기',
      '챙기기', '보내기', '확인하기', '신청하기', '예약하기', '정리하기',
      '만들기', '쓰기', '적기', '읽기', '가기', '오기', '다녀오기', '들르기',
      '보기', '찾아보기', '알아보기', '물어보기', '살펴보기', '찾기', '받기',
      '내기', '넣기', '빼기', '두기', '놓기', '남기기', '고치기', '바꾸기',
      '씻기', '닦기', '치우기', '버리기', '빨기', '끄기', '켜기', '열기', '닫기',
      '주기', '갖다주기', '돌려주기', '찍기', '묻기', '말기',
      '확인', '신청', '예약', '정리', '주문', '결제', '이체', '송금',
      '연락', '전화', '준비', '제출', '반납', '검토', '체크', '구매', '구입',
      '청소', '운동', '산책',
      '해야함', '해야 함', '해야됨', '해야 됨', '해야해', '해야 해', '해야돼', '해야 돼',
      '야함', '야 함', '야됨', '야 됨', '야해', '야 해', '야돼', '야 돼', '야지',
      '할 것', '할것', '할 일', '할일', '살 것', '살것', '잊지 말기', '잊지말기', '까먹지 말기',
      '업데이트', '수정', '발송', '수령', '픽업', '방문'
    ],
    explicitPrefixes: ['todo:', '할일:', '할 일:', '- [ ]', '[ ]', '☐', '□'],
    nonTodoPrefixes: ['아이디어:', '작은 아이디어:', '성찰:', '일기:', '감상:', '생각:', '느낌:', '영감:', '메모:'],
    nonTodoNouns: new Set([
      '일기', '이야기', '분위기', '향기', '용기', '고기', '딸기', '아기', '감기',
      '청소기', '세탁기', '선풍기', '비행기', '전화기', '사진기', '무기', '유기',
      '인기', '경기', '시기', '위기', '정기', '장기', '단기'
    ]),
    auxiliaryEndings: ['먹기', '마시기', '오기', '가기', '보기', '주기', '두기', '놓기', '내기', '넣기', '하기'],

    cleanLeadingMarker(raw) {
      let s = raw.trim();
      for (const prefix of ['- [ ]', '[ ]', '☐', '□', '- ', '• ', '* ']) {
        if (s.startsWith(prefix)) {
          s = s.slice(prefix.length).trim();
        }
      }
      return s;
    },

    isActionClause(clause) {
      const lower = clause.toLowerCase();
      if (this.explicitPrefixes.some((p) => lower.startsWith(p))) return true;
      if (this.nonTodoPrefixes.some((p) => clause.startsWith(p))) return false;
      if (clause.includes('아이디어:') || clause.includes('작은 아이디어')) return false;

      const words = clause.split(/\s+/).filter(Boolean);
      const lastWord = words[words.length - 1] || clause;
      if (this.nonTodoNouns.has(lastWord)) return false;

      // 서술·설명·전치 어미로 끝나는 문장('~베타 테스트로', '~만들었다', '~좋은')은 할 일로 오인식하지 않음
      const nonActionEndings = ['로', '으로', '에서', '에게', '부터', '까지', '보다', '처럼', '만큼', '전', '후', '위해', '다', '요', '네', '군', '구나', '듯'];
      if (nonActionEndings.some((end) => lastWord.endsWith(end)) && !this.actionSuffixes.some((sfx) => clause.endsWith(sfx))) {
        return false;
      }

      if (this.actionSuffixes.some((sfx) => clause.endsWith(sfx))) {
        return true;
      }

      if (this.auxiliaryEndings.some((end) => lastWord.length >= 2 && lastWord.endsWith(end))) {
        return true;
      }

      return false;
    },

    extractChecklists(text, ignoredSet = null) {
      const segments = String(text || '')
        .split(/[\n.!?,;·]+/)
        .map((s) => this.cleanLeadingMarker(s))
        .filter(Boolean);

      const items = [];
      const seen = new Set();

      for (const seg of segments) {
        const trimmed = seg.replace(/^[~\u2026\s]+|[~\u2026\s]+$/g, '');
        if (!trimmed || seen.has(trimmed)) continue;
        if (ignoredSet && ignoredSet.has(trimmed)) continue;
        if (this.isActionClause(trimmed)) {
          seen.add(trimmed);
          items.push({
            id: generateId(),
            title: trimmed,
            isCompleted: false,
            source: 'local'
          });
        }
      }
      return items;
    }
  };

  const MemoClassifier = {
    containsAny(text, keywords) {
      const lower = text.toLowerCase();
      return keywords.some((kw) => lower.includes(kw.toLowerCase()));
    },

    classify(text, checklists = []) {
      const trimmed = String(text || '').trim();
      const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);

      if (trimmed.startsWith('아이디어') || trimmed.startsWith('작은 아이디어') || trimmed.includes('아이디어:')) {
        return '아이디어';
      }
      if (
        checklists.length === 0 &&
        this.containsAny(trimmed, ['성찰', '반성', '깨달', '느꼈', '돌아보', '다짐', '후회', '성장', '배웠', '의미'])
      ) {
        return '성찰';
      }

      const explicitListCues = ['체크리스트', '준비물', '챙길', '점검', '짐', '패킹', '외출 전', '자기 전', '- [ ]'];
      const routineCues = ['매일', '아침마다', '루틴'];
      const hasExplicitList = this.containsAny(trimmed, explicitListCues);
      const hasRoutineAction = checklists.length > 0 && this.containsAny(trimmed, routineCues);
      const hasColonChecklist =
        trimmed.includes(':') &&
        (trimmed.split(',').length >= 2 || lines.length >= 2) &&
        !this.containsAny(trimmed, ['아이디어', '성찰', '일기', '플레이리스트', '책', '노래']);

      if ((hasExplicitList && (checklists.length > 0 || hasColonChecklist)) || hasRoutineAction || hasColonChecklist || checklists.length >= 3) {
        return '체크리스트';
      }

      if (checklists.length > 0) {
        return '투두리스트';
      }

      if (this.containsAny(trimmed, ['아이디어', '기획', '만들면', '컨셉', '디자인', '기능', '서비스', '앱', '프로젝트', '영감', '떠오름'])) {
        return '아이디어';
      }
      if (this.containsAny(trimmed, ['성찰', '반성', '깨달', '느꼈', '돌아보', '다짐', '앞으로', '후회', '성장', '배웠', '의미'])) {
        return '성찰';
      }
      if (this.containsAny(trimmed, ['오늘', '기분', '행복', '피곤', '하루', '날씨', '아침', '저녁', '점심', '카페', '산책', '좋았다', '아쉬웠'])) {
        return '일기';
      }
      if (this.containsAny(trimmed, ['생신', '생일', '선물', '엄마', '아빠', '친구', '약속', '모임', '연락', '답장'])) {
        return '관계·약속';
      }
      if (this.containsAny(trimmed, ['책', '문장', '노래', '플레이리스트', '링크', '주소', '번호', '레시피', '비밀번호', '메모'])) {
        return '정보·기록';
      }

      return '잡생각';
    }
  };

  // MARK: - Local & Gemini Librarian

  const CATEGORY_SUMMARY_MAP = {
    '투두리스트': ['지금 챙길 투두리스트', '바로 실행해야 할 행동 메모를 모았어요.'],
    '체크리스트': ['챙겨야 할 체크리스트', '여러 항목을 함께 확인해야 하는 목록입니다.'],
    '아이디어': ['반짝이는 아이디어 서가', '만들고 싶거나 발전시켜 볼 영감 기록입니다.'],
    '성찰': ['성찰 & 다짐의 기록', '스스로를 돌아보며 남긴 생각들입니다.'],
    '일기': ['하루의 일기 조각', '그날의 기분과 장면을 담은 일상 기록입니다.'],
    '관계·약속': ['사람 & 약속 메모', '소중한 사람과 일정에 관한 메모입니다.'],
    '정보·기록': ['꺼내 볼 정보·기록', '책, 음악, 참고 정보를 모아둔 서가입니다.'],
    '잡생각': ['스쳐 간 잡생각 모음', '자유롭게 떠오른 단상들을 정리했어요.']
  };

  function organizeLocally(memos) {
    const classMap = {};
    const grouped = {};

    for (const memo of memos) {
      const cat = MemoClassifier.classify(memo.content, memo.checklistItems);
      classMap[memo.id] = cat;
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(memo);
    }

    const groups = [];
    for (const cat of CATEGORIES) {
      const items = grouped[cat];
      if (!items || items.length === 0) continue;
      const [themeTitle, summary] = CATEGORY_SUMMARY_MAP[cat] || [cat, '분류된 메모 모음입니다.'];
      groups.push({
        id: generateId(),
        themeTitle,
        summary,
        categoryTag: cat,
        memoIDs: items.map((m) => m.id)
      });
    }

    return { groups, classifications: classMap, usedLocal: true };
  }

  function extractJsonObject(text) {
    let s = String(text || '').trim();
    if (s.startsWith('```')) {
      s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    }
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return s.slice(start, end + 1);
    }
    return s;
  }

  async function callGeminiJSON(prompt, rawApiKey, preferredModel, temperature = 0.2) {
    const apiKey = String(rawApiKey || '').trim().replace(/^["']|["']$/g, '');
    const candidates = [
      state.workingGeminiModel,
      preferredModel || 'gemini-3.5-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-hydrogen'
    ].filter(Boolean);
    const modelsToTry = [...new Set(candidates)];

    const attemptErrors = [];
    const triedSet = new Set();

    async function tryModel(modelId) {
      triedSet.add(modelId);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature,
              maxOutputTokens: 4096,
              responseMimeType: 'application/json'
            }
          })
        }
      );

      if (res.ok) {
        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const answerText = parts
          .filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('\n')
          .trim();
        const fallbackText = parts
          .filter((p) => typeof p.text === 'string')
          .map((p) => p.text)
          .pop()?.trim() || '';
        const rawText = extractJsonObject(answerText || fallbackText);
        if (!rawText) {
          attemptErrors.push(`${modelId}: 빈 응답`);
          return null;
        }
        try {
          const parsed = JSON.parse(rawText);
          state.workingGeminiModel = modelId;
          return { parsed, usedModel: modelId };
        } catch (parseErr) {
          attemptErrors.push(`${modelId}: JSON 오류(${parseErr.message})`);
          return null;
        }
      }

      let apiErrMsg = '';
      try {
        const errJson = await res.json();
        apiErrMsg = errJson?.error?.message || '';
      } catch {
        // ignore
      }
      const errDetail = apiErrMsg ? `${modelId}(${res.status}): ${apiErrMsg}` : `${modelId}(HTTP ${res.status})`;
      attemptErrors.push(errDetail);

      const isInvalidKey = apiErrMsg.toLowerCase().includes('api key not valid');
      if (isInvalidKey || ![400, 403, 404, 429, 500, 503].includes(res.status)) {
        throw new Error(errDetail);
      }
      return null;
    }

    for (const modelId of modelsToTry) {
      const ok = await tryModel(modelId);
      if (ok) return ok;
    }

    // Auto-discover active generateContent models enabled for this API key
    try {
      const listRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      if (listRes.ok) {
        const listJson = await listRes.json();
        const liveModels = (listJson?.models || [])
          .filter((m) => Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map((m) => String(m.name || '').replace(/^models\//, ''))
          .filter((id) =>
            id.startsWith('gemini-') &&
            !/(embedding|imagen|veo|tts|audio|robotics|computer-use|image)/i.test(id) &&
            !triedSet.has(id)
          )
          .sort((a, b) => {
            const score = (id) => (id.includes('flash-lite') ? 3 : id.includes('flash') ? 2 : 1);
            return score(b) - score(a) || b.localeCompare(a);
          })
          .slice(0, 3);

        for (const modelId of liveModels) {
          const ok = await tryModel(modelId);
          if (ok) return ok;
        }
      }
    } catch {
      // ignore discovery error and fall through to attemptErrors
    }

    throw new Error(attemptErrors.join(' | ') || '연결 실패');
  }

  async function organizeWithGemini(memos, apiKey, modelId) {
    const categoryList = CATEGORIES.join(', ');
    const aliasToId = new Map();
    const memoListText = memos
      .map((m, idx) => {
        const alias = `m${idx + 1}`;
        aliasToId.set(alias, m.id);
        aliasToId.set(m.id, m.id);
        return `[${alias}] ${m.content.replace(/\n/g, ' ')}`;
      })
      .join('\n');

    const prompt = [
      '당신은 사용자의 종이 메모를 정리해 주는 똑똑한 \'AI 사서\'입니다.',
      '사용자가 두서없이 적은 모든 메모를 다음 세 가지 방식으로 정리해 주세요.',
      '',
      `1) classifications: 모든 메모를 빠짐없이 다음 분류 중 가장 어울리는 하나로 분류하세요. 가능한 분류: [${categoryList}]`,
      '   - \'투두리스트\'는 완료하면 끝나는 단발성 실행 과제(예: 두부 사기, 치과 예약), \'체크리스트\'는 준비물/점검 목록 또는 반복 루틴으로 구분하세요.',
      '   - \'성찰\', \'일기\', \'아이디어\'는 \'매일\'이나 \'~만들기\'가 들어가도 절대 체크리스트/투두로 오분류하지 마세요.',
      '2) groups: 내용과 맥락이 통하는 메모끼리 2~6개의 주제 그룹으로 묶고 제목과 한 줄 요약을 작성하세요.',
      '3) links: 옵시디언의 지식 그래프처럼, 단어가 달라도 맥락·목적·감정·주제가 이어지는 메모 쌍을 3~12개 찾아 연결하세요. reason은 12자 이내의 짧은 연결 이유(예: 앱 디자인 흐름, 가족 챙김)로 적으세요.',
      '',
      '반드시 아래 JSON 형식으로만 응답하세요 (memoIDs와 from/to에는 m1, m2 같은 짧은 ID를 그대로 넣으세요):',
      '{"groups":[{"themeTitle":"주제 이름","summary":"핵심 요약 한 줄","categoryTag":"대표 분류","memoIDs":["m1"]}],"classifications":[{"memoID":"m1","category":"투두리스트"}],"links":[{"from":"m1","to":"m2","reason":"짧은 연결 이유","strength":0.85}]}',
      '',
      '메모 목록:',
      memoListText
    ].join('\n');

    const { parsed, usedModel } = await callGeminiJSON(prompt, apiKey, modelId, 0.2);
    const classMap = {};
    for (const entry of parsed.classifications || []) {
      const resolvedId = aliasToId.get(entry?.memoID);
      if (resolvedId && entry?.category && CATEGORIES.includes(entry.category)) {
        classMap[resolvedId] = entry.category;
      }
    }
    for (const memo of memos) {
      if (!classMap[memo.id]) {
        classMap[memo.id] = MemoClassifier.classify(memo.content, memo.checklistItems);
      }
    }

    const groups = (parsed.groups || []).map((g) => ({
      id: generateId(),
      themeTitle: g.themeTitle || '주제 묶음',
      summary: g.summary || '',
      categoryTag: g.categoryTag || '정보·기록',
      memoIDs: Array.isArray(g.memoIDs)
        ? g.memoIDs.map((id) => aliasToId.get(id)).filter(Boolean)
        : []
    }));

    const seenPairs = new Set();
    const links = [];
    for (const lnk of parsed.links || []) {
      const fromId = aliasToId.get(lnk?.from);
      const toId = aliasToId.get(lnk?.to);
      if (!fromId || !toId || fromId === toId) continue;
      const pairKey = [fromId, toId].sort().join('::');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);
      const strengthNum = Number(lnk?.strength);
      links.push({
        id: pairKey,
        sourceId: fromId,
        targetId: toId,
        reason: String(lnk?.reason || '연관된 생각').trim().slice(0, 20),
        weight: Number.isFinite(strengthNum) ? Math.max(0.5, Math.min(1, strengthNum)) : 0.82,
        source: 'gemini'
      });
    }

    return { groups, classifications: classMap, links, usedLocal: false, usedModel };
  }

  async function analyzeMemoWithGemini(text, apiKey, ignoredPhrases = [], modelId = 'gemini-4-hydrogen') {
    if (!apiKey) return null;
    const categoryList = CATEGORIES.join(', ');
    const ignoredSection = ignoredPhrases.length
      ? `\n사용자가 '할 일이 아니다'라고 직접 제외했던 표현 예시 (비슷한 어조는 할 일로 뽑지 마세요):\n- ${ignoredPhrases.slice(-15).join('\n- ')}\n`
      : '';

    const prompt = [
      '다음 한국어 메모를 분석해 JSON으로 응답하세요.',
      '1) proofreadText: 맞춤법과 띄어쓰기만 자연스럽게 고친 본문 (말투, 끝맺음, 줄바꿈은 그대로 유지)',
      `2) category: 다음 분류 중 가장 어울리는 하나 [${categoryList}]`,
      '3) todos: 사용자가 실제로 나중에 해야 할 행동/준비물/할 일 항목만 문자열 배열로 추출하세요.',
      '   - 단순 감상, 일기, 과거에 이미 한 일("만들었다"), 상황 설명("베타 테스트로", "조합으로"), 아이디어/다짐은 절대 todos에 넣지 마세요.',
      '   - 할 일이 없으면 빈 배열 []을 반환하세요.',
      ignoredSection,
      '반드시 JSON 객체로만 출력:',
      '{"proofreadText":"...","category":"...","todos":["..."]}',
      '',
      '원문:',
      text
    ].join('\n');

    try {
      const { parsed } = await callGeminiJSON(prompt, apiKey, modelId, 0.1);
      return {
        proofreadText: typeof parsed.proofreadText === 'string' && parsed.proofreadText.trim()
          ? parsed.proofreadText.trim()
          : text,
        category: CATEGORIES.includes(parsed.category) ? parsed.category : null,
        todos: Array.isArray(parsed.todos)
          ? parsed.todos.map((t) => String(t).trim()).filter(Boolean)
          : null
      };
    } catch {
      return null;
    }
  }

  // MARK: - App State

  const MAX_PHOTOS_PER_MEMO = 9;

  const state = {
    activeTab: 'today',
    draftText: '',
    dateDraftText: '',
    draftPhotos: [],
    draftLinks: [],
    draftEndDayKey: null,
    rangePickerOpen: false,
    attachMenuOpen: false,
    editAttachMenuOpen: false,
    editRangePickerOpen: false,
    photoPickTarget: 'composer',
    lightboxPhotoId: null,
    lightboxPhotoIds: [],
    lightboxIndex: 0,
    memos: [],
    ignoredTodoPhrases: [],
    settings: { ...DEFAULT_SETTINGS },
    geminiKey: '',
    workingGeminiModel: '',
    clusters: [],
    links: [],
    librarianMode: 'graph',
    selectedGraphMemoId: null,
    selectedCategory: '투두리스트',
    librarianStatus: '',
    librarianError: '',
    isClustering: false,
    editingMemoID: null,
    editingText: '',
    lastDeleted: null,
    searchQuery: '',
    collapseSheetChecklists: false,
    showCompletedChecks: false,
    calendarMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    calendarViewMode: 'compact',
    selectedDayKey: toDayKey(new Date()),
    currentDayKey: toDayKey(new Date()),
    pendingFocusComposer: false,
    memoryPopupMemoId: null,
    memoryBannerMemoId: null
  };

  // MARK: - Persistence & IndexedDB Photo Store

  const PhotoStore = (() => {
    const DB_NAME = 'oneul_han_jang_media_v1';
    const STORE_NAME = 'photos';
    const cache = new Map();
    let dbPromise = null;

    function openDb() {
      if (dbPromise) return dbPromise;
      if (typeof indexedDB === 'undefined') return Promise.resolve(null);
      dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open(DB_NAME, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              db.createObjectStore(STORE_NAME);
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      return dbPromise;
    }

    async function loadAll() {
      const db = await openDb();
      if (!db) return;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.openCursor();
          req.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
              cache.set(String(cursor.key), String(cursor.value));
              cursor.continue();
            } else {
              resolve();
            }
          };
          req.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    async function put(id, dataUrl) {
      if (!id || !dataUrl) return;
      cache.set(id, dataUrl);
      const db = await openDb();
      if (!db) return;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(dataUrl, id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    function get(id) {
      return cache.get(id) || '';
    }

    async function clearAll() {
      cache.clear();
      const db = await openDb();
      if (!db) return;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    function compressFile(file, maxSide = 1920, quality = 0.92) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
        reader.onload = () => {
          const rawUrl = String(reader.result || '');
          const img = new Image();
          img.onerror = () => resolve(rawUrl);
          img.onload = () => {
            try {
              let w = img.naturalWidth || img.width;
              let h = img.naturalHeight || img.height;
              if (w > maxSide || h > maxSide) {
                if (w >= h) {
                  h = Math.round((h * maxSide) / w);
                  w = maxSide;
                } else {
                  w = Math.round((w * maxSide) / h);
                  h = maxSide;
                }
              }
              const canvas = document.createElement('canvas');
              canvas.width = Math.max(1, w);
              canvas.height = Math.max(1, h);
              const ctx = canvas.getContext('2d');
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              resolve(canvas.toDataURL('image/jpeg', quality));
            } catch {
              resolve(rawUrl);
            }
          };
          img.src = rawUrl;
        };
        reader.readAsDataURL(file);
      });
    }

    return { loadAll, put, get, clearAll, compressFile };
  })();

  function normalizeLinkInput(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return null;
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const u = new URL(withProto);
      if (!u.hostname || !u.hostname.includes('.')) return null;
      const host = u.hostname.replace(/^www\./i, '');
      const path = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '';
      const combined = `${host}${path}`;
      return {
        id: generateId(),
        url: u.toString(),
        label: combined.length > 34 ? `${combined.slice(0, 34)}…` : combined
      };
    } catch {
      return null;
    }
  }

  function safeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch (e) {
      showToast('브라우저 저장 공간에 쓰기 오류가 발생했습니다.');
    }
  }

  function loadState() {
    try {
      const rawIgnored = safeGet(STORAGE_KEYS.ignoredTodos);
      if (rawIgnored) {
        const parsed = JSON.parse(rawIgnored);
        if (Array.isArray(parsed)) {
          state.ignoredTodoPhrases = parsed.map(String);
        }
      }
    } catch {
      state.ignoredTodoPhrases = [];
    }

    let hadStoredMemos = false;
    try {
      const rawMemos = safeGet(STORAGE_KEYS.memos);
      hadStoredMemos = rawMemos !== null;
      if (rawMemos) {
        const parsed = JSON.parse(rawMemos);
        if (Array.isArray(parsed)) {
          state.memos = parsed.map(normalizeMemo);
        }
      }
    } catch {
      state.memos = [];
    }

    const isFirstVisit = !hadStoredMemos && !safeGet(STORAGE_KEYS.onboardingDone);
    if (isFirstVisit) {
      state.memos = createOnboardingMemos();
      safeSet(STORAGE_KEYS.onboardingDone, '1');
    } else if (!safeGet(STORAGE_KEYS.onboardingDone)) {
      safeSet(STORAGE_KEYS.onboardingDone, '1');
    }

    try {
      const rawSettings = safeGet(STORAGE_KEYS.settings);
      if (rawSettings) {
        state.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) };
      }
    } catch {
      state.settings = { ...DEFAULT_SETTINGS };
    }
    if (!GEMINI_MODELS.some((m) => m.id === state.settings.geminiModel)) {
      state.settings.geminiModel = DEFAULT_SETTINGS.geminiModel;
    }

    state.geminiKey = safeGet(STORAGE_KEYS.geminiKey) || '';

    try {
      const rawClusters = safeGet(STORAGE_KEYS.clusters);
      if (rawClusters) {
        const parsed = JSON.parse(rawClusters);
        if (Array.isArray(parsed)) state.clusters = parsed;
      }
    } catch {
      state.clusters = [];
    }

    try {
      const rawLinks = safeGet(STORAGE_KEYS.links);
      if (rawLinks) {
        const parsed = JSON.parse(rawLinks);
        if (Array.isArray(parsed)) state.links = parsed;
      }
    } catch {
      state.links = [];
    }

    refreshLocalOrganization();
    if (isFirstVisit) {
      safeSet(STORAGE_KEYS.memos, JSON.stringify(state.memos));
    }
  }

  function normalizeMemo(m) {
    const content = String(m.content || '');
    const ignoredSet = new Set(state.ignoredTodoPhrases);
    let checklists = Array.isArray(m.checklistItems)
      ? m.checklistItems.map((c) => ({
          id: c.id || generateId(),
          title: String(c.title || ''),
          isCompleted: Boolean(c.isCompleted),
          source: c.source || 'local'
        }))
      : ActionParser.extractChecklists(content, ignoredSet);

    // 이전 v1 규칙으로 잘못 잡힌 미완료 항목("~만들기 전 베타 테스트로" 등) 자동 정리
    if (!m.migratedV2) {
      checklists = checklists.filter((c) => {
        if (c.isCompleted || c.source === 'gemini' || c.source === 'manual') return true;
        if (ignoredSet.has(c.title)) return false;
        return ActionParser.isActionClause(c.title);
      });
    }

    const fallbackCat = MemoClassifier.classify(content, checklists);
    const cat = !m.migratedV2 ? fallbackCat : (m.internalCategory || m.aiCategory || fallbackCat);
    const createdAtIso = m.createdAt || new Date().toISOString();
    const startKey = toDayKey(createdAtIso);
    const rawEndKey = typeof m.endDayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.endDayKey) && m.endDayKey > startKey
      ? m.endDayKey
      : null;
    return {
      id: m.id || generateId(),
      content,
      createdAt: createdAtIso,
      endDayKey: rawEndKey,
      lastViewedAt: m.lastViewedAt || createdAtIso,
      aiCategory: !m.migratedV2 ? fallbackCat : (m.aiCategory || cat),
      internalCategory: cat,
      categorySource: m.categorySource || 'local',
      checklistItems: checklists,
      photos: Array.isArray(m.photos)
        ? m.photos
            .map((p) => {
              if (typeof p === 'string') return { id: p };
              if (p && p.id) {
                if (p.dataUrl) PhotoStore.put(p.id, p.dataUrl);
                return { id: String(p.id) };
              }
              return null;
            })
            .filter(Boolean)
        : [],
      links: Array.isArray(m.links)
        ? m.links
            .map((l) =>
              l && l.url
                ? {
                    id: l.id || generateId(),
                    url: String(l.url),
                    label: String(l.label || l.url)
                  }
                : null
            )
            .filter(Boolean)
        : [],
      migratedV2: true,
      isGuide: Boolean(m.isGuide),
      isSample: Boolean(m.isSample)
    };
  }

  function saveMemos() {
    refreshLocalOrganization();
    safeSet(STORAGE_KEYS.memos, JSON.stringify(state.memos));
  }

  function saveSettings() {
    safeSet(STORAGE_KEYS.settings, JSON.stringify(state.settings));
    applyTypographyVars();
  }

  function applyTypographyVars() {
    const root = document.documentElement;
    const sysFont = FONT_OPTIONS.find((f) => f.id === state.settings.systemFontId) || FONT_OPTIONS[0];
    const writeFont = FONT_OPTIONS.find((f) => f.id === state.settings.writingFontId) || FONT_OPTIONS[0];
    const theme = THEME_OPTIONS.find((t) => t.id === state.settings.themeId) || THEME_OPTIONS[1];

    root.dataset.theme = theme.id;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme.metaColor);

    root.style.setProperty('--sys-font', sysFont.stack);
    root.style.setProperty('--sys-size', `${state.settings.systemFontSize}px`);
    root.style.setProperty('--write-font', writeFont.stack);
    root.style.setProperty('--write-size', `${state.settings.writingFontSize}px`);
  }

  // MARK: - Automatic Thought Link & Backlink Engine (Obsidian-inspired, Zero Manual Syntax)

  const CATEGORY_COLORS = {
    '투두리스트': '#E07A5F',
    '체크리스트': '#D48C70',
    '아이디어': '#E5A93C',
    '성찰': '#6FA686',
    '일기': '#84B59F',
    '잡생각': '#B5ABA0',
    '정보·기록': '#6C9BD2',
    '관계·약속': '#B695C0'
  };

  const ThoughtLinkEngine = {
    shortAllow: new Set(['앱', '책', '글', '집', '차', '꿈', '일', '돈', '물', '약']),
    stopwords: new Set([
      '오늘', '내일', '어제', '요즘', '진짜', '너무', '정말', '조금', '그냥', '매일',
      '항상', '바로', '미리', '다시', '계속', '모든', '이런', '저런', '그런', '있다',
      '없다', '같다', '싶다', '위해', '대한', '통해', '관련', '기록', '메모', '생각',
      '내용', '부분', '시간', '사람', '정도', '하나', '가지', '체크', '확인', '정리',
      '준비', '시작', '가이드', '안내', '체험', '완료', '표시', '아래', '문장', '입력',
      '동그라미', '것', '수', '때', '등', '좀', '더', '잘', '안', '못', '장', '한'
    ]),
    suffixPattern: /(에서는|으로는|이라는|하고|에서|으로|에게|부터|까지|처럼|보다|이랑|이다|했다|한다|하기|해보기|하는|되는|있는|없는|은|는|이|가|을|를|의|에|로|와|과|도|만|랑)$/,

    extractKeywords(text) {
      const rawTokens = String(text || '')
        .toLowerCase()
        .match(/[가-힣a-z0-9]+/g) || [];
      const set = new Set();
      for (const tok of rawTokens) {
        let stem = tok;
        if (/[가-힣]/.test(stem) && stem.length >= 3) {
          stem = stem.replace(this.suffixPattern, '');
        }
        if (this.stopwords.has(stem)) continue;
        if (stem.length >= 2 || this.shortAllow.has(stem)) {
          set.add(stem);
        }
      }
      return Array.from(set);
    },

    findSharedConcepts(kwA, kwB) {
      const shared = [];
      const seen = new Set();
      for (const a of kwA) {
        for (const b of kwB) {
          if (a === b) {
            if (!seen.has(a)) {
              seen.add(a);
              shared.push(a);
            }
          } else if (a.length >= 2 && b.length >= 2 && /[가-힣]/.test(a) && /[가-힣]/.test(b)) {
            const shorter = a.length <= b.length ? a : b;
            const longer = a.length <= b.length ? b : a;
            if (shorter.length >= 2 && longer.includes(shorter) && !this.stopwords.has(shorter)) {
              if (!seen.has(shorter)) {
                seen.add(shorter);
                shared.push(shorter);
              }
            }
          }
        }
      }
      return shared;
    },

    buildLocalLinks(memos, clusters = []) {
      if (!memos || memos.length < 2) return [];
      const kwMap = new Map();
      const df = new Map();
      for (const m of memos) {
        const text = [m.content, ...(m.checklistItems || []).map((c) => c.title)].join(' ');
        const kws = this.extractKeywords(text);
        kwMap.set(m.id, kws);
        for (const k of kws) {
          df.set(k, (df.get(k) || 0) + 1);
        }
      }

      const geminiClusterMap = new Map();
      for (const g of clusters) {
        if (g.source === 'gemini' && Array.isArray(g.memoIDs)) {
          for (const id of g.memoIDs) {
            if (!geminiClusterMap.has(id)) geminiClusterMap.set(id, g.themeTitle || '');
          }
        }
      }

      const strongCandidates = [];
      const fallbackCandidates = [];

      for (let i = 0; i < memos.length; i++) {
        for (let j = i + 1; j < memos.length; j++) {
          const a = memos[i];
          const b = memos[j];
          const pairKey = [a.id, b.id].sort().join('::');
          const shared = this.findSharedConcepts(kwMap.get(a.id) || [], kwMap.get(b.id) || []);

          if (shared.length > 0) {
            shared.sort((x, y) => (df.get(x) || 99) - (df.get(y) || 99));
            const rarityBoost = shared.reduce((acc, k) => acc + 1 / Math.log2((df.get(k) || 1) + 2), 0);
            const weight = Math.max(0.56, Math.min(0.96, 0.5 + rarityBoost * 0.28));
            strongCandidates.push({
              id: pairKey,
              sourceId: a.id,
              targetId: b.id,
              reason: `키워드 · ${shared.slice(0, 2).join(', ')}`,
              weight,
              source: 'local'
            });
            continue;
          }

          const gA = geminiClusterMap.get(a.id);
          const gB = geminiClusterMap.get(b.id);
          if (gA && gB && gA === gB) {
            strongCandidates.push({
              id: pairKey,
              sourceId: a.id,
              targetId: b.id,
              reason: `같은 주제 · ${gA.slice(0, 12)}`,
              weight: 0.72,
              source: 'local'
            });
            continue;
          }

          if (a.internalCategory && a.internalCategory === b.internalCategory) {
            fallbackCandidates.push({
              id: pairKey,
              sourceId: a.id,
              targetId: b.id,
              reason: `같은 흐름 · ${a.internalCategory}`,
              weight: 0.44,
              source: 'local'
            });
          }
        }
      }

      strongCandidates.sort((a, b) => b.weight - a.weight);
      const selected = [];
      const degree = new Map();
      const usedKeys = new Set();

      const tryAdd = (edge, maxDeg) => {
        if (usedKeys.has(edge.id)) return false;
        const dA = degree.get(edge.sourceId) || 0;
        const dB = degree.get(edge.targetId) || 0;
        if (dA >= maxDeg || dB >= maxDeg) return false;
        usedKeys.add(edge.id);
        degree.set(edge.sourceId, dA + 1);
        degree.set(edge.targetId, dB + 1);
        selected.push(edge);
        return true;
      };

      for (const edge of strongCandidates) tryAdd(edge, 4);
      for (const edge of fallbackCandidates) {
        const dA = degree.get(edge.sourceId) || 0;
        const dB = degree.get(edge.targetId) || 0;
        if (dA < 2 || dB < 2) tryAdd(edge, 3);
      }

      return selected;
    },

    mergeLinks(existingLinks, localLinks, validIds) {
      const keptGemini = (existingLinks || []).filter(
        (l) => l.source === 'gemini' && validIds.has(l.sourceId) && validIds.has(l.targetId) && l.sourceId !== l.targetId
      );
      const merged = [];
      const usedKeys = new Set();
      const degree = new Map();

      const pushEdge = (edge, maxDeg) => {
        const key = [edge.sourceId, edge.targetId].sort().join('::');
        if (usedKeys.has(key)) return;
        const dA = degree.get(edge.sourceId) || 0;
        const dB = degree.get(edge.targetId) || 0;
        if (dA >= maxDeg || dB >= maxDeg) return;
        usedKeys.add(key);
        degree.set(edge.sourceId, dA + 1);
        degree.set(edge.targetId, dB + 1);
        merged.push({ ...edge, id: key });
      };

      keptGemini.sort((a, b) => (b.weight || 0.8) - (a.weight || 0.8));
      for (const e of keptGemini) pushEdge(e, 5);
      for (const e of localLinks) pushEdge(e, 4);
      return merged;
    },

    getBacklinksFor(memoId, links, memoMap) {
      const results = [];
      for (const l of links) {
        let otherId = null;
        if (l.sourceId === memoId) otherId = l.targetId;
        else if (l.targetId === memoId) otherId = l.sourceId;
        if (!otherId) continue;
        const other = memoMap.get(otherId);
        if (!other) continue;
        results.push({ memo: other, link: l });
      }
      results.sort((a, b) => (b.link.weight || 0) - (a.link.weight || 0));
      return results;
    }
  };

  function refreshLocalOrganization() {
    if (state.memos.length === 0) {
      state.clusters = [];
      state.links = [];
      state.selectedGraphMemoId = null;
      safeSet(STORAGE_KEYS.clusters, '[]');
      safeSet(STORAGE_KEYS.links, '[]');
      return;
    }

    // 로컬 분류 대상 메모만 재분류하고, Gemini가 분류한 메모(categorySource === 'gemini')는 보존
    for (const memo of state.memos) {
      if (memo.categorySource !== 'gemini') {
        const localCat = MemoClassifier.classify(memo.content, memo.checklistItems);
        memo.internalCategory = localCat;
        memo.aiCategory = localCat;
      }
    }

    const validIds = new Set(state.memos.map((m) => m.id));
    const hasGeminiClusters = state.clusters.length > 0 && state.clusters.some((g) => g.source === 'gemini');
    if (hasGeminiClusters) {
      const clusteredIds = new Set();
      state.clusters = state.clusters
        .map((g) => {
          const kept = (g.memoIDs || []).filter((id) => validIds.has(id));
          kept.forEach((id) => clusteredIds.add(id));
          return { ...g, memoIDs: kept };
        })
        .filter((g) => g.memoIDs.length > 0);

      // 새로 추가되어 아직 어떤 Gemini 그룹에도 없는 메모는 로컬 서가에 보충
      const unclustered = state.memos.filter((m) => !clusteredIds.has(m.id));
      if (unclustered.length > 0) {
        const extraGroups = organizeLocally(unclustered).groups;
        state.clusters = [...extraGroups, ...state.clusters];
      }
    } else {
      const grouped = {};
      for (const memo of state.memos) {
        const cat = memo.internalCategory || MemoClassifier.classify(memo.content, memo.checklistItems);
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(memo);
      }
      state.clusters = CATEGORIES
        .filter((cat) => grouped[cat] && grouped[cat].length > 0)
        .map((cat) => {
          const [themeTitle, summary] = CATEGORY_SUMMARY_MAP[cat] || [cat, '분류된 메모 모음입니다.'];
          return {
            id: generateId(),
            themeTitle,
            summary,
            categoryTag: cat,
            memoIDs: grouped[cat].map((m) => m.id),
            source: 'local'
          };
        });
    }

    const activeMemos = state.memos.filter(isActiveLibrarianMemo);
    const activeIds = new Set(activeMemos.map((m) => m.id));
    const localLinks = ThoughtLinkEngine.buildLocalLinks(activeMemos, state.clusters);
    state.links = ThoughtLinkEngine.mergeLinks(state.links, localLinks, activeIds);

    safeSet(STORAGE_KEYS.clusters, JSON.stringify(state.clusters));
    safeSet(STORAGE_KEYS.links, JSON.stringify(state.links));
    ensureValidSelectedCategory();
    ensureValidSelectedGraphMemo(activeMemos);
  }

  function ensureValidSelectedGraphMemo(activeMemos) {
    const list = activeMemos || state.memos.filter(isActiveLibrarianMemo);
    if (list.length === 0) {
      state.selectedGraphMemoId = null;
      return;
    }
    if (state.selectedGraphMemoId && list.some((m) => m.id === state.selectedGraphMemoId)) {
      return;
    }
    // 가장 연결이 많은 허브 메모(없으면 가장 최근 메모)를 기본 선택
    const deg = new Map();
    for (const l of state.links) {
      deg.set(l.sourceId, (deg.get(l.sourceId) || 0) + 1);
      deg.set(l.targetId, (deg.get(l.targetId) || 0) + 1);
    }
    const sorted = [...list].sort((a, b) => {
      const diff = (deg.get(b.id) || 0) - (deg.get(a.id) || 0);
      if (diff !== 0) return diff;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
    state.selectedGraphMemoId = sorted[0].id;
  }

  function ensureValidSelectedCategory() {
    const hasSelected = state.memos.some((m) => m.internalCategory === state.selectedCategory);
    if (!hasSelected) {
      const firstActive = CATEGORIES.find((cat) =>
        state.memos.some((m) => m.internalCategory === cat)
      );
      if (firstActive) {
        state.selectedCategory = firstActive;
      }
    }
  }

  // MARK: - Actions

  function enrichMemoWithGemini(memoId, text, toastMessage) {
    const apiKey = state.geminiKey.trim();
    if (!apiKey) return;
    const ignoredSet = new Set(state.ignoredTodoPhrases);

    analyzeMemoWithGemini(text, apiKey, state.ignoredTodoPhrases, state.settings.geminiModel).then((analysis) => {
      if (!analysis) return;
      const target = state.memos.find((m) => m.id === memoId);
      if (!target) return;

      let changed = false;
      if (analysis.proofreadText && analysis.proofreadText !== target.content) {
        target.content = analysis.proofreadText;
        changed = true;
      }
      if (Array.isArray(analysis.todos)) {
        const prevDone = new Map(target.checklistItems.map((c) => [c.title, c.isCompleted]));
        const manualItems = target.checklistItems.filter((c) => c.source === 'manual');
        const manualTitles = new Set(manualItems.map((c) => c.title));
        const filtered = analysis.todos.filter((t) => !ignoredSet.has(t) && !manualTitles.has(t));
        target.checklistItems = [
          ...manualItems,
          ...filtered.map((t) => ({
            id: generateId(),
            title: t,
            isCompleted: prevDone.get(t) || false,
            source: 'gemini'
          }))
        ];
        changed = true;
      }
      if (analysis.category) {
        target.internalCategory = analysis.category;
        target.aiCategory = analysis.category;
        target.categorySource = 'gemini';
        changed = true;
      }
      if (changed) {
        saveMemos();
        render();
        if (toastMessage) showToast(toastMessage);
      }
    });
  }

  function addMemo(rawText, customDate = null) {
    const cleaned = KoreanSpellHelper.quickFix(rawText);
    const attachedPhotos = state.draftPhotos.map((p) => ({ id: p.id }));
    const attachedLinks = state.draftLinks.map((l) => ({ ...l }));
    if (!cleaned && attachedPhotos.length === 0 && attachedLinks.length === 0) return;

    const realNow = new Date();
    let now = customDate ? new Date(customDate) : new Date(realNow);
    const todayKey = toDayKey(realNow);
    let targetDayKey = toDayKey(now);
    let endDayKey = state.draftEndDayKey && state.draftEndDayKey > targetDayKey ? state.draftEndDayKey : null;

    // Auto-detect natural-language date range when manual endDayKey is not set
    let autoDetectedRange = null;
    if (!endDayKey && cleaned) {
      const contextDate = customDate
        ? now
        : (state.activeTab === 'all' ? state.calendarMonth : realNow);
      const parsedRange = parseDateRangeFromText(cleaned, contextDate);
      if (parsedRange) {
        autoDetectedRange = parsedRange;
        const startObj = parseDayKey(parsedRange.startKey);
        now = new Date(
          startObj.getFullYear(),
          startObj.getMonth(),
          startObj.getDate(),
          realNow.getHours(),
          realNow.getMinutes(),
          realNow.getSeconds()
        );
        targetDayKey = parsedRange.startKey;
        endDayKey = parsedRange.endKey;
      }
    }

    const isMultiDay = Boolean(endDayKey && endDayKey > targetDayKey);
    const isFutureSchedule = Boolean((customDate && targetDayKey > todayKey) || isMultiDay || targetDayKey > todayKey);

    const ignoredSet = new Set(state.ignoredTodoPhrases);
    let checklists = cleaned ? ActionParser.extractChecklists(cleaned, ignoredSet) : [];
    if (isFutureSchedule && checklists.length === 0 && cleaned) {
      checklists = cleaned
        .split(/\r?\n/)
        .map((line) => ActionParser.cleanLeadingMarker(line).trim())
        .filter(Boolean)
        .map((title) => ({
          id: generateId(),
          title,
          isCompleted: false,
          source: 'manual'
        }));
    }
    const category = isFutureSchedule && checklists.length > 0
      ? '체크리스트'
      : cleaned
        ? MemoClassifier.classify(cleaned, checklists)
        : '정보·기록';
    const memoId = generateId();

    const memo = {
      id: memoId,
      content: cleaned,
      createdAt: now.toISOString(),
      endDayKey,
      lastViewedAt: now.toISOString(),
      aiCategory: category,
      internalCategory: category,
      categorySource: 'local',
      checklistItems: checklists,
      photos: attachedPhotos,
      links: attachedLinks,
      migratedV2: true
    };

    state.memos.push(memo);
    if (customDate) state.dateDraftText = '';
    else state.draftText = '';
    state.draftPhotos = [];
    state.draftLinks = [];
    state.draftEndDayKey = null;
    state.rangePickerOpen = false;
    state.attachMenuOpen = false;
    if (autoDetectedRange && state.activeTab === 'all') {
      state.selectedDayKey = autoDetectedRange.startKey;
      const startObj = parseDayKey(autoDetectedRange.startKey);
      state.calendarMonth = new Date(startObj.getFullYear(), startObj.getMonth(), 1);
    }
    document.body.classList.remove('is-composing');
    document.documentElement.style.removeProperty('--app-height');
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    saveMemos();
    render();
    if (isMultiDay) {
      showToast(`${formatDayRangeBadge(targetDayKey, endDayKey)} 연속 일정을 기록했어요.`);
    } else if (state.activeTab === 'today') {
      const mainEl = document.getElementById('main-content');
      if (mainEl) {
        mainEl.scrollTo({ top: mainEl.scrollHeight, behavior: 'smooth' });
        setTimeout(updateScrollTopButton, 120);
      }
    } else if (isFutureSchedule) {
      showToast(`${formatKoreanDate(now)} 일정으로 등록했어요.`);
    }

    if (cleaned) {
      enrichMemoWithGemini(memoId, cleaned, 'Gemini AI가 문맥과 할 일을 정확히 정리했어요.');
    }
  }

  function addMemoForSelectedDay(rawText) {
    const cleaned = KoreanSpellHelper.quickFix(rawText);
    if (!cleaned && state.draftPhotos.length === 0 && state.draftLinks.length === 0) return;
    const todayKey = toDayKey(new Date());
    const dayKey = state.selectedDayKey || todayKey;
    let targetDate = new Date();
    if (dayKey !== todayKey) {
      const parsed = parseDayKey(dayKey);
      const now = new Date();
      targetDate = new Date(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate(),
        now.getHours(),
        now.getMinutes(),
        now.getSeconds()
      );
    }
    addMemo(cleaned, targetDate);
  }

  function getUpcomingSchedules() {
    const todayKey = toDayKey(new Date());
    return state.memos
      .filter((m) => {
        const { startKey, endKey } = getMemoDaySpan(m);
        const isMulti = endKey > startKey;
        const isOngoingOrFuture = endKey >= todayKey && (startKey > todayKey || isMulti);
        if (!isOngoingOrFuture) return false;
        if (m.checklistItems.length > 0 && m.checklistItems.every((c) => c.isCompleted)) return false;
        return true;
      })
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  function updateMemo(memoId, newText) {
    const memo = state.memos.find((m) => m.id === memoId);
    if (!memo) return;

    const cleaned = KoreanSpellHelper.quickFix(newText);
    const hasAttachments = (memo.photos && memo.photos.length > 0) || (memo.links && memo.links.length > 0);
    if (!cleaned && !hasAttachments) return;
    state.editAttachMenuOpen = false;
    state.editRangePickerOpen = false;

    const ignoredSet = new Set(state.ignoredTodoPhrases);
    const prevMap = new Map(memo.checklistItems.map((i) => [i.title, i.isCompleted]));
    const manualItems = memo.checklistItems.filter((i) => i.source === 'manual');
    const manualTitles = new Set(manualItems.map((i) => i.title));
    const autoItems = ActionParser.extractChecklists(cleaned, ignoredSet)
      .filter((item) => !manualTitles.has(item.title))
      .map((item) => ({
        ...item,
        isCompleted: prevMap.get(item.title) || false
      }));
    const nextItems = [...manualItems, ...autoItems];

    const category = MemoClassifier.classify(cleaned, nextItems);
    memo.content = cleaned;
    memo.lastViewedAt = new Date().toISOString();
    memo.checklistItems = nextItems;
    memo.internalCategory = category;
    memo.aiCategory = category;
    memo.categorySource = 'local';
    memo.isGuide = false;
    memo.isSample = false;

    state.editingMemoID = null;
    state.editingText = '';
    saveMemos();
    render();

    enrichMemoWithGemini(memoId, cleaned, '수정한 내용을 Gemini AI가 다듬었어요.');
  }

  function deleteMemo(memoId) {
    const idx = state.memos.findIndex((m) => m.id === memoId);
    if (idx === -1) return;
    const removed = state.memos[idx];
    state.lastDeleted = {
      memo: JSON.parse(JSON.stringify(removed)),
      index: idx
    };
    state.memos.splice(idx, 1);
    if (state.editingMemoID === memoId) {
      state.editingMemoID = null;
    }
    if (state.memoryPopupMemoId === memoId) {
      closeMemoryPopup();
    }
    if (state.memoryBannerMemoId === memoId) {
      dismissMemoryBanner();
    }
    saveMemos();
    render();
    showToast('기록을 지웠어요.', {
      actionLabel: '실행 취소',
      onAction: undoDeleteMemo,
      durationMs: 4200
    });
  }

  function undoDeleteMemo() {
    if (!state.lastDeleted?.memo) return;
    const { memo, index } = state.lastDeleted;
    state.lastDeleted = null;
    const insertAt = Math.max(0, Math.min(index, state.memos.length));
    state.memos.splice(insertAt, 0, memo);
    saveMemos();
    render();
    showToast('삭제를 취소했어요.');
  }

  function toggleChecklistItem(memoId, itemId) {
    const memo = state.memos.find((m) => m.id === memoId);
    if (!memo) return;
    const item = memo.checklistItems.find((i) => i.id === itemId);
    if (!item) return;
    item.isCompleted = !item.isCompleted;
    memo.lastViewedAt = new Date().toISOString();
    saveMemos();
    render();
  }

  function dismissChecklistItem(memoId, itemId) {
    const memo = state.memos.find((m) => m.id === memoId);
    if (!memo) return;
    const item = memo.checklistItems.find((i) => i.id === itemId);
    if (!item) return;

    if (item.source !== 'manual' && item.title && !state.ignoredTodoPhrases.includes(item.title)) {
      state.ignoredTodoPhrases.push(item.title);
      if (state.ignoredTodoPhrases.length > 60) {
        state.ignoredTodoPhrases = state.ignoredTodoPhrases.slice(-60);
      }
      safeSet(STORAGE_KEYS.ignoredTodos, JSON.stringify(state.ignoredTodoPhrases));
    }

    memo.checklistItems = memo.checklistItems.filter((i) => i.id !== itemId);
    const recat = MemoClassifier.classify(memo.content, memo.checklistItems);
    memo.internalCategory = recat;
    memo.aiCategory = recat;
    saveMemos();
    render();
    showToast(item.source === 'manual' ? '수동 체크박스를 지웠어요.' : '할 일에서 빼고 다음부터 참고할게요.');
  }

  function removeIgnoredTodoPhrase(phrase) {
    const idx = state.ignoredTodoPhrases.indexOf(phrase);
    if (idx !== -1) {
      state.ignoredTodoPhrases.splice(idx, 1);
      safeSet(STORAGE_KEYS.ignoredTodos, JSON.stringify(state.ignoredTodoPhrases));
    }
  }

  function addManualChecklistItem(memoId, rawTitle) {
    const title = ActionParser.cleanLeadingMarker(String(rawTitle || '')).trim();
    if (!title) return;
    const memo = state.memos.find((m) => m.id === memoId);
    if (!memo) return;
    if (memo.checklistItems.some((c) => c.title === title)) {
      showToast('이미 체크박스에 등록된 항목이에요.');
      return;
    }
    removeIgnoredTodoPhrase(title);
    memo.checklistItems.push({
      id: generateId(),
      title,
      isCompleted: false,
      source: 'manual'
    });
    const recat = MemoClassifier.classify(memo.content, memo.checklistItems);
    memo.internalCategory = recat;
    memo.aiCategory = recat;
    memo.categorySource = 'local';
    saveMemos();
    render();
    showToast('체크박스에 직접 추가했어요.');
  }

  function convertMemoToChecklist(memoId) {
    const memo = state.memos.find((m) => m.id === memoId);
    if (!memo) return;
    const sourceText = String(state.editingMemoID === memoId ? state.editingText : memo.content || '').trim();
    const lines = sourceText
      .split(/\r?\n/)
      .map((l) => ActionParser.cleanLeadingMarker(l).trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    let added = 0;
    for (const line of lines) {
      if (memo.checklistItems.some((c) => c.title === line)) continue;
      removeIgnoredTodoPhrase(line);
      memo.checklistItems.push({
        id: generateId(),
        title: line,
        isCompleted: false,
        source: 'manual'
      });
      added++;
    }
    if (added === 0) {
      showToast('이미 체크박스에 등록되어 있어요.');
      return;
    }
    const recat = MemoClassifier.classify(memo.content, memo.checklistItems);
    memo.internalCategory = recat;
    memo.aiCategory = recat;
    memo.categorySource = 'local';
    saveMemos();
    render();
    showToast(added > 1 ? `${added}개 항목을 체크박스로 등록했어요.` : '이 기록을 체크박스로 등록했어요.');
  }

  function removeEditChecklistItem(memoId, itemId) {
    const memo = state.memos.find((m) => m.id === memoId);
    if (!memo) return;
    memo.checklistItems = memo.checklistItems.filter((i) => i.id !== itemId);
    const recat = MemoClassifier.classify(memo.content, memo.checklistItems);
    memo.internalCategory = recat;
    memo.aiCategory = recat;
    memo.categorySource = 'local';
    saveMemos();
    render();
  }

  function openMemoInPaperSheet(memo) {
    state.editingMemoID = null;
    state.searchQuery = '';
    if (isToday(memo.createdAt)) {
      state.activeTab = 'today';
    } else {
      const d = new Date(memo.createdAt);
      state.calendarMonth = new Date(d.getFullYear(), d.getMonth(), 1);
      state.selectedDayKey = toDayKey(d);
      state.activeTab = 'all';
    }
    memo.lastViewedAt = new Date().toISOString();
    saveMemos();
    render();
    document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function runLibrarianClustering() {
    if (state.memos.length === 0 || state.isClustering) return;
    state.isClustering = true;
    state.librarianError = '';
    state.librarianStatus = '';
    render();

    const key = state.geminiKey.trim();
    if (!key) {
      const local = organizeLocally(state.memos);
      applyLibrarianResult(local);
      state.librarianStatus = `로컬 AI 사서가 모든 기록을 ${local.groups.length}개 서가로 정리했어요. (설정에서 Gemini API Key를 넣으면 문맥 심화 분류를 이용할 수 있어요.)`;
      state.isClustering = false;
      render();
      return;
    }

    try {
      const remote = await organizeWithGemini(state.memos, key, state.settings.geminiModel);
      applyLibrarianResult(remote);
      state.librarianStatus = `Gemini(${remote.usedModel}) AI 사서가 모든 기록을 분류하고 ${remote.groups.length}개 주제로 정리했어요.`;
    } catch (err) {
      const local = organizeLocally(state.memos);
      applyLibrarianResult(local);
      state.librarianError = `Gemini 연결 오류(${err.message})로 로컬 AI 사서 정리 결과를 표시합니다.`;
    } finally {
      state.isClustering = false;
      render();
    }
  }

  async function testGeminiConnection() {
    const inp = document.getElementById('inp-gemini-key');
    const out = document.getElementById('gemini-test-result');
    const btn = document.getElementById('btn-test-gemini');
    const key = String(inp?.value || state.geminiKey || '').trim().replace(/^["']|["']$/g, '');

    if (!key) {
      if (out) {
        out.textContent = '먼저 API Key를 붙여 넣어 주세요.';
        out.style.color = 'var(--accent)';
      }
      return;
    }

    state.geminiKey = key;
    safeSet(STORAGE_KEYS.geminiKey, key);
    if (btn) btn.disabled = true;
    if (out) {
      out.textContent = '연결 확인 중...';
      out.style.color = 'var(--ink-sub)';
    }

    try {
      const { usedModel } = await callGeminiJSON(
        '{"ok":true} 형식으로만 짧게 답하세요.',
        key,
        state.settings.geminiModel,
        0
      );
      if (out) {
        out.textContent = `연결 성공! (사용 모델: ${usedModel})`;
        out.style.color = '#2E7D32';
      }
      showToast(`연결 성공 (${usedModel})`);
    } catch (err) {
      if (out) {
        out.textContent = `연결 실패: ${err.message}`;
        out.style.color = 'var(--accent)';
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function applyLibrarianResult(result) {
    const catSource = result.usedLocal ? 'local' : 'gemini';
    for (const memo of state.memos) {
      if (result.classifications[memo.id]) {
        memo.internalCategory = result.classifications[memo.id];
        memo.aiCategory = result.classifications[memo.id];
        memo.categorySource = catSource;
      }
    }
    state.clusters = (result.groups || []).map((g) => ({
      ...g,
      source: catSource
    }));
    const activeMemos = state.memos.filter(isActiveLibrarianMemo);
    const activeIds = new Set(activeMemos.map((m) => m.id));
    const localLinks = ThoughtLinkEngine.buildLocalLinks(activeMemos, state.clusters);
    if (!result.usedLocal && Array.isArray(result.links) && result.links.length > 0) {
      state.links = ThoughtLinkEngine.mergeLinks(result.links, localLinks, activeIds);
    } else {
      state.links = localLinks;
    }
    safeSet(STORAGE_KEYS.memos, JSON.stringify(state.memos));
    safeSet(STORAGE_KEYS.clusters, JSON.stringify(state.clusters));
    safeSet(STORAGE_KEYS.links, JSON.stringify(state.links));
    ensureValidSelectedCategory();
    ensureValidSelectedGraphMemo(activeMemos);
  }

  function createOnboardingMemos() {
    const now = new Date();
    const todayFloor = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayMinutesAgo = (mins) =>
      new Date(Math.max(todayFloor, now.getTime() - mins * 60 * 1000)).toISOString();

    const guideDrafts = [
      {
        content:
          '오늘 한 장에 오신 걸 환영해요!\n두서없이 적어 내려가도 괜찮아요.\n할 일과 주제별 정리는 오늘 한 장이 해드릴게요.\n\n위 동그라미를 눌러 체크박스를 직접 체험해 보고,\n아래 세팅을 따라 나만의 종이 메모장을 맞춰 보세요.',
        createdAt: todayMinutesAgo(2),
        lastViewedAt: todayMinutesAgo(2),
        isGuide: true,
        migratedV2: true,
        checklistItems: [
          { title: '이 동그라미를 눌러 완료 체크 체험해보기', isCompleted: false, source: 'local' },
          { title: "아이폰 Safari 공유 → '홈 화면에 추가' 하기", isCompleted: false, source: 'local' }
        ]
      },
      {
        content:
          "아이폰에서는 일반 Safari와 '홈 화면에 추가' 앱의\n기록이 따로 저장돼요.\n먼저 홈 화면에 추가해 둔 뒤 기록하면 안전해요.\n\n다 읽은 안내 메모는 왼쪽으로 밀거나(←)\n눌러서 바로 지울 수 있고,\n아래 입력 칸에 오늘의 첫 생각을 이어 적을 수 있어요.",
        createdAt: todayMinutesAgo(1),
        lastViewedAt: todayMinutesAgo(1),
        isGuide: true,
        migratedV2: true,
        checklistItems: [
          { title: '설정 탭에서 글자체·크기 취향대로 고르기', isCompleted: false, source: 'local' },
          { title: '(선택) 설정에서 무료 Gemini API 키로 AI 사서 업그레이드하기', isCompleted: false, source: 'local' }
        ]
      }
    ];

    return guideDrafts.map((draft) => normalizeMemo(draft));
  }

  function clearGuideMemos() {
    const before = state.memos.length;
    state.memos = state.memos.filter((m) => !m.isGuide);
    if (state.memos.length === before) return;
    if (state.editingMemoID && !state.memos.some((m) => m.id === state.editingMemoID)) {
      state.editingMemoID = null;
      state.editingText = '';
    }
    saveMemos();
    render();
    showToast('시작 가이드를 비웠어요. 이제 오늘의 기록을 적어보세요!');
  }

  function showOnboardingGuide() {
    const nonGuideMemos = state.memos.filter((m) => !m.isGuide);
    state.memos = [...createOnboardingMemos(), ...nonGuideMemos];
    state.activeTab = 'today';
    state.editingMemoID = null;
    safeSet(STORAGE_KEYS.onboardingDone, '1');
    saveMemos();
    render();
    showToast('오늘의 종이에 시작 가이드를 불러왔어요.');
  }

  function loadSampleMemos() {
    const nonSampleMemos = state.memos.filter((m) => !m.isSample);
    if (nonSampleMemos.length > 0) {
      const ok = confirm(
        '기존에 작성한 기록은 그대로 유지하고 예시 기록 6개를 함께 추가할까요?\n(예시 기록은 나중에 한 번에 비울 수 있어요.)'
      );
      if (!ok) return;
    }

    const now = new Date();
    const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
    const daysAgo = (d) => new Date(now.getTime() - d * 24 * 3600 * 1000).toISOString();

    const samples = [
      {
        content: '오전 산책길에 생각난 앱 디자인 컨셉. 종이 질감이 살아있으면 매일 열고 싶어질 것 같다.',
        createdAt: hoursAgo(4),
        lastViewedAt: hoursAgo(4),
        isSample: true
      },
      {
        content: '집 들어가면서 두부 사기. 내일 아침 영양제 챙겨 먹기. 세탁소 들르기.',
        createdAt: hoursAgo(2),
        lastViewedAt: hoursAgo(2),
        isSample: true
      },
      {
        content: '아이디어: 잠금 화면에서 바로 한 줄 메모를 남길 수 있는 단축어 연결하기.',
        createdAt: daysAgo(8),
        lastViewedAt: daysAgo(8),
        isSample: true
      },
      {
        content: '요즘 너무 급하게만 달린 것 같아 아쉬웠다. 매일 10분이라도 천천히 하루를 돌아보는 성찰의 시간을 갖고 싶다.',
        createdAt: daysAgo(11),
        lastViewedAt: daysAgo(11),
        isSample: true
      },
      {
        content: '외출 전 점검 체크리스트: 지갑 챙기기, 차 키 확인하기, 보조배터리 넣기',
        createdAt: daysAgo(5),
        lastViewedAt: daysAgo(5),
        isSample: true
      },
      {
        content: '엄마 생신 선물 미리 알아보기',
        createdAt: daysAgo(9),
        lastViewedAt: daysAgo(9),
        isSample: true
      }
    ];

    state.memos = [...nonSampleMemos, ...samples.map((s) => normalizeMemo(s))];
    state.activeTab = 'today';
    saveMemos();
    render();
    showToast(
      nonSampleMemos.length > 0
        ? '기존 기록을 유지한 채 예시 기록 6개를 추가했어요.'
        : '예시 기록 6개를 불러왔어요.'
    );
  }

  function clearSampleMemos() {
    const before = state.memos.length;
    state.memos = state.memos.filter((m) => !m.isSample);
    if (state.memos.length === before) return;
    if (state.editingMemoID && !state.memos.some((m) => m.id === state.editingMemoID)) {
      state.editingMemoID = null;
      state.editingText = '';
    }
    saveMemos();
    render();
    showToast('예시 기록만 깔끔하게 비웠어요.');
  }

  function exportBackupJson() {
    const photoMap = {};
    for (const m of state.memos) {
      for (const p of m.photos || []) {
        const dataUrl = PhotoStore.get(p.id);
        if (dataUrl) photoMap[p.id] = dataUrl;
      }
    }
    const payload = {
      app: '오늘 한 장 (PaperMindWeb)',
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      memos: state.memos,
      photos: photoMap
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `오늘한장_백업_${toDayKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('백업 JSON 파일을 저장했어요.');
  }

  function importBackupFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const list = Array.isArray(parsed) ? parsed : parsed.memos;
        if (!Array.isArray(list)) {
          throw new Error('유효한 백업 형식이 아닙니다.');
        }
        if (parsed.photos && typeof parsed.photos === 'object') {
          for (const [pid, dataUrl] of Object.entries(parsed.photos)) {
            if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
              PhotoStore.put(pid, dataUrl);
            }
          }
        }
        state.memos = list.map(normalizeMemo);
        if (parsed.settings) {
          state.settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
          if (!GEMINI_MODELS.some((m) => m.id === state.settings.geminiModel)) {
            state.settings.geminiModel = DEFAULT_SETTINGS.geminiModel;
          }
          saveSettings();
        }
        saveMemos();
        render();
        showToast(`${state.memos.length}개의 기록을 복원했어요.`);
      } catch (err) {
        showToast('복원 실패: ' + err.message);
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  let toastTimer = null;
  function showToast(msg, options = {}) {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    const { actionLabel = '', onAction = null, durationMs = 2800 } = options;

    el.innerHTML = '';
    const msgSpan = document.createElement('span');
    msgSpan.textContent = msg;
    el.appendChild(msgSpan);

    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action-btn';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        clearTimeout(toastTimer);
        el.classList.add('hidden');
        onAction();
      });
      el.appendChild(btn);
    }

    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, durationMs);
  }

  // MARK: - Midnight Auto-Rollover

  function checkDayRollover() {
    const latestKey = toDayKey(new Date());
    if (latestKey !== state.currentDayKey) {
      state.currentDayKey = latestKey;
      state.selectedDayKey = latestKey;
      state.calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      render();
      showToast('자정이 지나 오늘의 새 종이를 펼쳤어요.');
    }
  }

  // MARK: - Shared Card Renderers

  function renderDailyPaperSheet(entries, { date, titleOverride = null }) {
    const sorted = [...entries].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const title = titleOverride || formatKoreanDate(date, true);
    const checklists = sorted.flatMap((memo) =>
      memo.checklistItems.map((item) => ({ memoId: memo.id, item }))
    );
    const pendingChecks = checklists.filter((p) => !p.item.isCompleted);
    const completedChecks = checklists.filter((p) => p.item.isCompleted);
    const visibleChecks = state.showCompletedChecks ? checklists : pendingChecks;

    const checklistHtml = checklists.length
      ? `
        <div class="sheet-checklist-box">
          <div class="sheet-checklist-top">
            <span class="sheet-checklist-heading">이 종이에서 챙길 일 · ${pendingChecks.length ? `${pendingChecks.length}개 남음` : '모두 완료'}</span>
            <button type="button" class="sheet-mini-toggle" data-action="toggle-sheet-checks-collapse">
              ${state.collapseSheetChecklists ? '펼치기' : '접기'}
            </button>
          </div>
          ${
            state.collapseSheetChecklists
              ? ''
              : `
                ${visibleChecks
                  .map(
                    ({ memoId, item }) => `
                    <div class="check-item-wrap">
                      <button type="button" class="check-row ${item.isCompleted ? 'done' : ''}" data-action="toggle-check" data-memo-id="${escapeHtml(memoId)}" data-item-id="${escapeHtml(item.id)}">
                        <span class="check-circle">${item.isCompleted ? '✓' : ''}</span>
                        <span class="check-text">${escapeHtml(item.title)}</span>
                      </button>
                      <button type="button" class="check-dismiss-btn" title="할 일 아님 (제외)" aria-label="챙길 일에서 제외" data-action="dismiss-check" data-memo-id="${escapeHtml(memoId)}" data-item-id="${escapeHtml(item.id)}">×</button>
                    </div>
                  `
                  )
                  .join('')}
                ${
                  completedChecks.length > 0
                    ? `<button type="button" class="sheet-completed-toggle" data-action="toggle-show-completed-checks">
                        ${state.showCompletedChecks ? '완료된 일 숨기기' : `완료된 일 ${completedChecks.length}개 보기`}
                      </button>`
                    : ''
                }
              `
          }
        </div>
      `
      : '';

    const entriesHtml = sorted
      .map((entry, idx) => {
        const divider = idx > 0 ? '<div class="entry-divider"></div>' : '';
        if (state.editingMemoID === entry.id) {
          const editPreview = String(state.editingText || entry.content || '')
            .replace(/\s+/g, ' ')
            .trim();
          const shortEditPreview = editPreview.length > 22 ? `${editPreview.slice(0, 22)}…` : editPreview;
          const chipsHtml = entry.checklistItems.length
            ? `
              <div class="entry-check-chips">
                ${entry.checklistItems
                  .map(
                    (item) => `
                  <span class="entry-check-chip ${item.isCompleted ? 'done' : ''}" data-action="toggle-check" data-memo-id="${escapeHtml(entry.id)}" data-item-id="${escapeHtml(item.id)}">
                    <span>${item.isCompleted ? '✓' : '☐'} ${escapeHtml(item.title)}</span>
                    <button type="button" class="entry-check-chip-del" aria-label="체크박스 제거" data-action="remove-edit-check" data-memo-id="${escapeHtml(entry.id)}" data-item-id="${escapeHtml(item.id)}">×</button>
                  </span>
                `
                  )
                  .join('')}
              </div>
            `
            : shortEditPreview
              ? `
                <div class="entry-check-chips">
                  <button type="button" class="entry-check-chip is-add-chip" data-action="convert-memo-to-check" data-memo-id="${escapeHtml(entry.id)}">
                    <span>☐ ${escapeHtml(shortEditPreview)} · 체크박스 추가</span>
                  </button>
                </div>
              `
              : '';

          const editPhotosHtml = (entry.photos || []).length
            ? `
              <div class="entry-edit-attachments">
                ${entry.photos
                  .map((p) => {
                    const src = PhotoStore.get(p.id);
                    return src
                      ? `<span class="draft-photo-wrap"><img src="${src}" alt="첨부 사진" class="draft-photo-thumb" /><button type="button" class="draft-remove-btn" aria-label="사진 삭제" data-action="remove-memo-photo" data-memo-id="${escapeHtml(entry.id)}" data-photo-id="${escapeHtml(p.id)}">×</button></span>`
                      : '';
                  })
                  .join('')}
              </div>
            `
            : '';

          const editLinksHtml = (entry.links || []).length
            ? `
              <div class="entry-check-chips">
                ${entry.links
                  .map(
                    (l) => `
                  <span class="entry-check-chip">
                    <span>${escapeHtml(l.label)}</span>
                    <button type="button" class="entry-check-chip-del" aria-label="링크 삭제" data-action="remove-memo-link" data-memo-id="${escapeHtml(entry.id)}" data-link-id="${escapeHtml(l.id)}">×</button>
                  </span>
                `
                  )
                  .join('')}
              </div>
            `
            : '';

          const editAttachMenuHtml = state.editAttachMenuOpen
            ? `
              <div class="composer-attach-menu edit-attach-menu" role="menu">
                <button type="button" class="composer-attach-item" data-action="pick-edit-memo-photo" data-memo-id="${escapeHtml(entry.id)}" role="menuitem">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
                  <span>사진 추가</span>
                </button>
                <button type="button" class="composer-attach-item" data-action="add-edit-memo-link" data-memo-id="${escapeHtml(entry.id)}" role="menuitem">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                  <span>링크 추가</span>
                </button>
              </div>
            `
            : '';

          const editStartKey = toDayKey(entry.createdAt);
          const editEndKey = entry.endDayKey && entry.endDayKey > editStartKey ? entry.endDayKey : '';
          const editRangeLabel = editEndKey ? formatDayRangeBadge(editStartKey, editEndKey) : '';
          const editMinEnd = addDaysToDayKey(editStartKey, 1);
          const editRangeBarHtml = state.editRangePickerOpen
            ? `
              <div class="range-picker-bar is-inline-edit">
                <span class="range-picker-label">종료일</span>
                <input type="date" id="edit-end-date-input" class="range-date-input" value="${escapeHtml(editEndKey)}" min="${editMinEnd}" data-memo-id="${escapeHtml(entry.id)}" />
                <div class="range-quick-group">
                  <button type="button" class="range-quick-btn" data-action="set-edit-quick-range" data-memo-id="${escapeHtml(entry.id)}" data-days="1">+1일</button>
                  <button type="button" class="range-quick-btn" data-action="set-edit-quick-range" data-memo-id="${escapeHtml(entry.id)}" data-days="2">+2일</button>
                  <button type="button" class="range-quick-btn" data-action="set-edit-quick-range" data-memo-id="${escapeHtml(entry.id)}" data-days="3">+3일</button>
                  ${editEndKey ? `<button type="button" class="range-quick-btn is-clear" data-action="clear-edit-range" data-memo-id="${escapeHtml(entry.id)}">해제</button>` : ''}
                </div>
              </div>
            `
            : '';

          return `
            ${divider}
            <div class="entry-edit-box">
              <div class="entry-edit-input-wrap">
                ${editAttachMenuHtml}
                <textarea id="inline-edit-input" class="entry-edit-textarea">${escapeHtml(state.editingText)}</textarea>
                <button
                  type="button"
                  class="composer-attach-btn${state.editAttachMenuOpen ? ' is-open' : ''}"
                  data-action="toggle-edit-attach-menu"
                  data-memo-id="${escapeHtml(entry.id)}"
                  aria-label="사진 또는 링크 추가"
                  aria-expanded="${state.editAttachMenuOpen ? 'true' : 'false'}"
                >+</button>
              </div>
              ${editRangeBarHtml}
              ${editPhotosHtml}
              ${editLinksHtml}
              ${chipsHtml}
              <div class="entry-edit-buttons" style="justify-content:space-between; align-items:center;">
                <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
                  <button type="button" class="icon-btn danger" data-action="delete-memo" data-memo-id="${escapeHtml(entry.id)}">지우기</button>
                  <button type="button" class="icon-btn" data-action="prompt-manual-check" data-memo-id="${escapeHtml(entry.id)}">+ 체크박스</button>
                  <button type="button" class="icon-btn${editEndKey ? ' is-range-active' : ''}" data-action="toggle-edit-range-picker" data-memo-id="${escapeHtml(entry.id)}">${editRangeLabel ? editRangeLabel : '+ 기간'}</button>
                </div>
                <div style="display:flex; gap:8px;">
                  <button type="button" class="btn-secondary" data-action="cancel-edit">취소</button>
                  <button type="button" class="btn-primary" data-action="save-edit" data-memo-id="${escapeHtml(entry.id)}">저장</button>
                </div>
              </div>
            </div>
          `;
        }
        const validPhotos = (entry.photos || []).filter((p) => Boolean(PhotoStore.get(p.id)));
        const entryPhotosHtml = validPhotos.length
          ? `
            <div class="entry-photos-row${validPhotos.length === 1 ? ' is-single' : ''}">
              ${validPhotos
                .map((p) => {
                  const src = PhotoStore.get(p.id);
                  return `<button type="button" class="entry-photo-btn" data-action="open-photo-lightbox" data-memo-id="${escapeHtml(entry.id)}" data-photo-id="${escapeHtml(p.id)}" aria-label="사진 크게 보기"><img src="${src}" alt="첨부 사진" class="entry-photo-thumb" loading="lazy" /></button>`;
                })
                .join('')}
            </div>
          `
          : '';
        const entryLinksHtml = (entry.links || []).length
          ? `
            <div class="entry-links-row">
              ${entry.links
                .map(
                  (l) => `
                <a class="entry-link-chip" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" data-action="open-external-link">
                  <svg class="entry-link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                  <span class="entry-link-label">${escapeHtml(l.label)}</span>
                </a>
              `
                )
                .join('')}
            </div>
          `
          : '';
        const { startKey: entryStartKey, endKey: entryEndKey } = getMemoDaySpan(entry);
        const entryRangeHtml = entryEndKey > entryStartKey
          ? `<span class="entry-range-pill">${escapeHtml(formatDayRangeBadge(entryStartKey, entryEndKey))}</span>`
          : '';
        return `
          ${divider}
          <div class="entry-swipe-wrap" data-memo-id="${escapeHtml(entry.id)}">
            <div class="entry-swipe-bg">
              <button type="button" class="entry-swipe-delete-btn" data-action="swipe-delete-memo" data-memo-id="${escapeHtml(entry.id)}">지우기</button>
            </div>
            <article class="entry-item entry-tappable entry-swipe-fg" data-action="start-edit" data-memo-id="${escapeHtml(entry.id)}">
              <div class="entry-time-subtle">${escapeHtml(formatKoreanTime(entry.createdAt))}${entryRangeHtml}${entry.isGuide ? ' · 시작 가이드' : entry.isSample ? ' · 예시' : ''}</div>
              ${entry.content ? `<div class="writing-text">${escapeHtml(entry.content)}</div>` : ''}
              ${entryPhotosHtml}
              ${entryLinksHtml}
            </article>
          </div>
        `;
      })
      .join('');

    const hasGuideMemos = sorted.some((m) => m.isGuide);
    const hasSampleMemos = sorted.some((m) => m.isSample);

    return `
      <section class="paper-surface sheet-card">
        <div class="sheet-header">
          <h2 class="sheet-title">${escapeHtml(title)}</h2>
          <div class="sheet-header-meta">
            ${hasGuideMemos ? '<button type="button" class="sheet-mini-toggle" data-action="clear-guide-memos">가이드 비우기</button>' : ''}
            ${hasSampleMemos ? '<button type="button" class="sheet-mini-toggle" data-action="clear-sample-memos">예시 비우기</button>' : ''}
            <span class="sheet-count">${sorted.length}개의 기록</span>
          </div>
        </div>
        ${checklistHtml}
        <div class="entries-list">${entriesHtml}</div>
      </section>
    `;
  }

  // MARK: - View Renderers

  function renderTodayView() {
    const todayKey = toDayKey(new Date());
    const todayEntries = state.memos.filter((m) => memoCoversDay(m, todayKey));

    if (todayEntries.length > 0) {
      return renderDailyPaperSheet(todayEntries, {
        date: new Date(),
        titleOverride: '오늘의 종이'
      });
    }
    const sampleAction =
      state.memos.length === 0
        ? `<button type="button" class="btn-secondary" style="margin-top:6px;" data-action="load-sample">예시 기록 체험하기</button>`
        : '';
    return `
      <section class="plain-card empty-card">
        <div class="empty-title">오늘의 종이가 아직 비어 있어요</div>
        <div class="empty-sub">두서없이 적어 내려가도 괜찮아요.<br/>할 일과 주제별 정리는 오늘 한 장이 해드릴게요.</div>
        ${sampleAction}
      </section>
    `;
  }

  function renderBottomComposerSlot() {
    const isAllTab = state.activeTab === 'all';
    if (isAllTab && state.searchQuery.trim()) return '';

    const todayKey = toDayKey(new Date());
    const activeDayKey = isAllTab ? (state.selectedDayKey || todayKey) : todayKey;
    const activeDate = isAllTab ? parseDayKey(activeDayKey) : new Date();
    const isFuture = isAllTab && activeDayKey > todayKey;
    const draftVal = isAllTab ? state.dateDraftText : state.draftText;

    const placeholder = isAllTab
      ? `${formatKoreanDate(activeDate)} ${isFuture ? '일정·할 일 적기...' : '종이에 이어서 적기...'}`
      : '오늘의 종이에 이어서 적기...';
    const hintText = isAllTab
      ? `${formatKoreanDate(activeDate)} · ${isFuture ? '예정된 일정으로 등록됩니다' : '선택한 날짜의 종이'}`
      : `${formatKoreanDate(new Date())} · 오늘의 종이`;

    const todayEntries = !isAllTab ? state.memos.filter((m) => isToday(m.createdAt)) : [];
    const scrollTopHtml = !isAllTab && todayEntries.length > 0
      ? `
        <div id="scroll-top-row" class="scroll-top-row is-hidden">
          <button type="button" class="scroll-top-mini" data-action="scroll-to-top" aria-label="맨 위로 올라가기" title="맨 위로">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>
          </button>
        </div>
      `
      : '';

    const draftAttachmentsHtml =
      state.draftPhotos.length > 0 || state.draftLinks.length > 0
        ? `
          <div class="composer-attachments-bar">
            ${state.draftPhotos
              .map(
                (p) => `
              <span class="draft-photo-wrap">
                <img src="${p.dataUrl}" alt="첨부 미리보기" class="draft-photo-thumb" />
                <button type="button" class="draft-remove-btn" aria-label="사진 제거" data-action="remove-draft-photo" data-photo-id="${escapeHtml(p.id)}">×</button>
              </span>
            `
              )
              .join('')}
            ${state.draftLinks
              .map(
                (l) => `
              <span class="draft-link-pill">
                <span class="draft-link-text">${escapeHtml(l.label)}</span>
                <button type="button" class="draft-link-remove" aria-label="링크 제거" data-action="remove-draft-link" data-link-id="${escapeHtml(l.id)}">×</button>
              </span>
            `
              )
              .join('')}
          </div>
        `
        : '';

    const attachMenuHtml = state.attachMenuOpen
      ? `
        <div class="composer-attach-menu" role="menu">
          <button type="button" class="composer-attach-item" role="menuitem" data-action="pick-memo-photo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
            <span>사진 추가</span>
          </button>
          <button type="button" class="composer-attach-item" role="menuitem" data-action="add-draft-link">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
            <span>링크 추가</span>
          </button>
        </div>
      `
      : '';

    const canSubmit = Boolean(draftVal.trim() || state.draftPhotos.length > 0 || state.draftLinks.length > 0);

    const baseStartKey = isAllTab ? (state.selectedDayKey || todayKey) : todayKey;
    const activeEndKey = state.draftEndDayKey && state.draftEndDayKey > baseStartKey ? state.draftEndDayKey : '';
    const activeRangeLabel = activeEndKey ? formatDayRangeBadge(baseStartKey, activeEndKey) : '';
    const minEndKey = addDaysToDayKey(baseStartKey, 1);

    const rangePickerHtml = state.rangePickerOpen
      ? `
        <div class="range-picker-bar">
          <span class="range-picker-label">${isAllTab ? '달력에서 종료일 선택' : '종료일'}</span>
          <input type="date" id="composer-end-date-input" class="range-date-input" value="${escapeHtml(activeEndKey)}" min="${minEndKey}" />
          <div class="range-quick-group">
            <button type="button" class="range-quick-btn" data-action="set-quick-range" data-days="1">+1일</button>
            <button type="button" class="range-quick-btn" data-action="set-quick-range" data-days="2">+2일</button>
            <button type="button" class="range-quick-btn" data-action="set-quick-range" data-days="3">+3일</button>
            ${activeEndKey ? `<button type="button" class="range-quick-btn is-clear" data-action="clear-draft-range">해제</button>` : ''}
          </div>
        </div>
      `
      : '';

    const rangeFootControlHtml = activeRangeLabel
      ? `
        <span class="composer-range-chip">
          <button type="button" class="composer-range-chip-btn" data-action="toggle-range-picker">${escapeHtml(activeRangeLabel)}</button>
          <button type="button" class="composer-range-chip-x" data-action="clear-draft-range" aria-label="기간 해제">×</button>
        </span>
      `
      : `<button type="button" class="composer-range-trigger${state.rangePickerOpen ? ' is-open' : ''}" data-action="toggle-range-picker">기간 설정</button>`;

    return `
      <div class="composer-dock">
        ${scrollTopHtml}
        <section class="paper-surface composer-card">
          ${rangePickerHtml}
          ${draftAttachmentsHtml}
          <div class="composer-inline-row">
            <div class="composer-input-wrap">
              <textarea
                id="composer-input"
                class="composer-textarea"
                rows="1"
                enterkeyhint="enter"
                placeholder="${escapeHtml(placeholder)}"
              >${escapeHtml(draftVal)}</textarea>
              ${attachMenuHtml}
              <button
                type="button"
                class="composer-attach-btn ${state.attachMenuOpen ? 'is-open' : ''}"
                data-action="toggle-attach-menu"
                aria-label="사진 또는 링크 추가"
                title="사진·링크 추가"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
              </button>
            </div>
            <button type="button" id="btn-submit-memo" class="btn-primary composer-submit-btn" ${canSubmit ? '' : 'disabled'}>기록</button>
          </div>
          <div class="composer-foot">
            <span class="composer-hint">${escapeHtml(hintText)}</span>
            ${rangeFootControlHtml}
          </div>
        </section>
      </div>
    `;
  }

  function renderAllRecordsBody() {
    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      const matched = state.memos.filter((m) => {
        if (m.content.toLowerCase().includes(q)) return true;
        return m.checklistItems.some((c) => c.title.toLowerCase().includes(q));
      });

      if (matched.length === 0) {
        return `
          <section class="plain-card empty-card">
            <div class="empty-title">일치하는 기록이 없어요</div>
            <div class="empty-sub">"${escapeHtml(state.searchQuery.trim())}"에 해당하는 메모나 할 일을 찾지 못했습니다.</div>
          </section>
        `;
      }

      const byDay = new Map();
      for (const m of matched) {
        const key = toDayKey(m.createdAt);
        if (!byDay.has(key)) byDay.set(key, []);
        byDay.get(key).push(m);
      }
      const sortedDays = [...byDay.keys()].sort((a, b) => (a < b ? 1 : -1));

      return `
        <div class="status-banner">검색 결과 · ${matched.length}개의 기록</div>
        ${sortedDays
          .map((dayKey) => renderDailyPaperSheet(byDay.get(dayKey), { date: parseDayKey(dayKey) }))
          .join('')}
      `;
    }

    const year = state.calendarMonth.getFullYear();
    const month = state.calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const recordDays = new Set();
    const priorityDays = new Set();
    const scheduleLabelsByDay = new Map();
    const multiDaySpans = [];
    const todayKey = toDayKey(new Date());
    const monthStartKey = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const monthEndKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    for (const m of state.memos) {
      const { startKey, endKey } = getMemoDaySpan(m);
      const pendingItems = m.checklistItems.filter((c) => !c.isCompleted);
      const isMulti = endKey > startKey;
      const cleanTitle = (pendingItems[0]?.title || m.content || '').replace(/\s+/g, ' ').trim();

      if (isMulti) {
        if (endKey >= monthStartKey && startKey <= monthEndKey) {
          multiDaySpans.push({ startKey, endKey, title: cleanTitle || '연속 일정' });
        }
        let cur = startKey < monthStartKey ? monthStartKey : startKey;
        const cap = endKey > monthEndKey ? monthEndKey : endKey;
        let guard = 0;
        while (cur <= cap && guard < 40) {
          recordDays.add(cur);
          priorityDays.add(cur);
          cur = addDaysToDayKey(cur, 1);
          guard++;
        }
      } else {
        recordDays.add(startKey);
        const isFuture = startKey > todayKey;
        if (isFuture || pendingItems.length > 0) {
          priorityDays.add(startKey);
          if (!scheduleLabelsByDay.has(startKey)) scheduleLabelsByDay.set(startKey, []);
          if (pendingItems.length > 0) {
            for (const item of pendingItems) {
              scheduleLabelsByDay.get(startKey).push(item.title);
            }
          } else if (isFuture && cleanTitle) {
            scheduleLabelsByDay.get(startKey).push(cleanTitle);
          }
        }
      }
    }

    const isScheduleMode = state.calendarViewMode === 'schedule';

    let cellsHtml = '';
    for (let i = 0; i < startWeekday; i++) {
      cellsHtml += '<div></div>';
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const col = (startWeekday + d - 1) % 7;
      const isSel = key === state.selectedDayKey;
      const isT = key === todayKey;
      const isPrio = priorityDays.has(key);
      const hasRec = recordDays.has(key);

      const coveringSpans = multiDaySpans.filter((sp) => key >= sp.startKey && key <= sp.endKey);
      const primarySpan = coveringSpans[0] || null;
      let spanPosClass = '';
      if (primarySpan) {
        const connectsLeft = key > primarySpan.startKey && col > 0 && d > 1;
        const connectsRight = key < primarySpan.endKey && col < 6 && d < daysInMonth;
        if (connectsLeft && connectsRight) spanPosClass = 'is-mid';
        else if (connectsRight) spanPosClass = 'is-start';
        else if (connectsLeft) spanPosClass = 'is-end';
        else spanPosClass = 'is-solo';
      }

      // Preview span when user has selected a draft multi-day range on the calendar
      const draftStartKey = state.selectedDayKey || todayKey;
      const draftEndKey = state.draftEndDayKey && state.draftEndDayKey > draftStartKey ? state.draftEndDayKey : null;
      const inDraftRange = Boolean(draftEndKey && key >= draftStartKey && key <= draftEndKey);
      let draftSpanPosClass = '';
      if (inDraftRange) {
        const cL = key > draftStartKey && col > 0 && d > 1;
        const cR = key < draftEndKey && col < 6 && d < daysInMonth;
        if (cL && cR) draftSpanPosClass = 'is-mid';
        else if (cR) draftSpanPosClass = 'is-start';
        else if (cL) draftSpanPosClass = 'is-end';
        else draftSpanPosClass = 'is-solo';
      }

      if (isScheduleMode) {
        const labels = scheduleLabelsByDay.get(key) || [];
        let scheduleContentHtml = '';
        if (primarySpan) {
          const showSpanTitle = key === primarySpan.startKey || col === 0 || d === 1;
          const extraSingle = labels.length + (coveringSpans.length - 1);
          if (showSpanTitle) {
            scheduleContentHtml = `
              <span class="cal-sched-chip is-span-chip ${spanPosClass}">${escapeHtml(primarySpan.title)}</span>
              ${extraSingle > 0 ? `<span class="cal-sched-more">+${extraSingle}</span>` : ''}
            `;
          } else {
            scheduleContentHtml = `
              <span class="cal-sched-span-cont ${spanPosClass}" aria-hidden="true"></span>
              ${labels[0] ? `<span class="cal-sched-chip">${escapeHtml(labels[0])}</span>` : ''}
            `;
          }
        } else {
          const firstLabel = labels[0] || '';
          const extraCount = labels.length > 1 ? labels.length - 1 : 0;
          scheduleContentHtml = firstLabel
            ? `
              <span class="cal-sched-chip">${escapeHtml(firstLabel)}</span>
              ${extraCount > 0 ? `<span class="cal-sched-more">+${extraCount}</span>` : ''}
            `
            : hasRec
              ? '<span class="cal-dot is-subtle" style="margin-top:4px;"></span>'
              : '';
        }

        cellsHtml += `
          <button type="button" class="cal-day is-schedule-cell ${isSel ? 'selected' : ''} ${isT ? 'today' : ''}" data-action="select-day" data-day-key="${key}">
            <span class="cal-day-num">${d}</span>
            ${scheduleContentHtml}
          </button>
        `;
      } else {
        const indicatorHtml = primarySpan
          ? `<span class="cal-span-slot"><span class="cal-span-bar ${spanPosClass}"></span></span>`
          : inDraftRange
            ? `<span class="cal-span-slot"><span class="cal-span-bar is-draft ${draftSpanPosClass}"></span></span>`
            : isPrio
              ? '<span class="cal-dot is-priority"></span>'
              : hasRec
                ? '<span class="cal-dot is-subtle"></span>'
                : '<span style="height:6px;"></span>';
        const isRangePickable = state.rangePickerOpen && key > draftStartKey;
        cellsHtml += `
          <button type="button" class="cal-day ${isSel ? 'selected' : ''} ${isT ? 'today' : ''} ${inDraftRange && !isSel ? 'in-draft-range' : ''} ${isRangePickable ? 'is-range-pickable' : ''}" data-action="select-day" data-day-key="${key}">
            <span class="cal-day-num">${d}</span>
            ${indicatorHtml}
          </button>
        `;
      }
    }

    const selectedEntries = state.memos.filter((m) => memoCoversDay(m, state.selectedDayKey));
    const selectedDateObj = parseDayKey(state.selectedDayKey);
    const isSelectedFuture = state.selectedDayKey > todayKey;

    const calendarHtml = `
      <section class="plain-card calendar-card">
        <div class="cal-header">
          <div class="cal-nav-group">
            <button type="button" class="cal-nav-btn" data-action="prev-month" aria-label="이전 달">‹</button>
            <span class="sys-title">${year}년 ${month + 1}월</span>
            <button type="button" class="cal-nav-btn" data-action="next-month" aria-label="다음 달">›</button>
          </div>
          <button type="button" class="cal-mode-toggle ${isScheduleMode ? 'active' : ''}" data-action="toggle-cal-mode">
            ${isScheduleMode ? '간단히' : '일정 보기'}
          </button>
        </div>
        <div class="cal-weekdays">
          <div class="cal-weekday">일</div><div class="cal-weekday">월</div><div class="cal-weekday">화</div>
          <div class="cal-weekday">수</div><div class="cal-weekday">목</div><div class="cal-weekday">금</div><div class="cal-weekday">토</div>
        </div>
        <div class="cal-grid ${isScheduleMode ? 'is-schedule' : ''}">${cellsHtml}</div>
      </section>
    `;

    const upcoming = getUpcomingSchedules();
    const upcomingHtml = upcoming.length
      ? `
        <section class="plain-card upcoming-strip">
          <div class="upcoming-strip-head">
            <span class="upcoming-strip-title">다가오는 일정</span>
            <span class="sys-label">${upcoming.length}개</span>
          </div>
          <div class="upcoming-list">
            ${upcoming
              .slice(0, 6)
              .map((m) => {
                const { startKey: mKey, endKey: mEndKey } = getMemoDaySpan(m);
                const isOngoing = mKey <= todayKey && mEndKey >= todayKey;
                const dLeft = Math.max(1, daysBetween(new Date(), parseDayKey(mKey)));
                const badgeText = isOngoing ? '진행 중' : `D-${dLeft}`;
                const dateLabel = mEndKey > mKey
                  ? formatDayRangeBadge(mKey, mEndKey)
                  : formatKoreanDate(parseDayKey(mKey));
                const title = m.content.replace(/\s+/g, ' ').trim();
                const shortTitle = title.length > 24 ? `${title.slice(0, 24)}…` : title;
                return `
                  <button type="button" class="upcoming-row" data-action="select-day" data-day-key="${mKey}">
                    <span class="dday-pill${isOngoing ? ' is-ongoing' : ''}">${badgeText}</span>
                    <span class="upcoming-title">${escapeHtml(shortTitle)}</span>
                    <span class="upcoming-date">${escapeHtml(dateLabel)}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </section>
      `
      : '';

    const sheetHtml = selectedEntries.length
      ? renderDailyPaperSheet(selectedEntries, { date: selectedDateObj })
      : `
        <section class="plain-card empty-card">
          <div class="empty-title">${escapeHtml(formatKoreanDate(selectedDateObj, true))}</div>
          <div class="empty-sub">${isSelectedFuture ? '아래 입력 칸에 예정된 일정이나 할 일을 적어둘 수 있어요.' : '이 날에는 아직 작성된 종이가 없어요.'}</div>
        </section>
      `;

    return calendarHtml + upcomingHtml + sheetHtml;
  }

  function renderAllRecordsView() {
    const searchHtml = `
      <div class="plain-card search-bar-card">
        <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input
          id="all-search-input"
          class="search-input"
          type="search"
          placeholder="기록 내용이나 할 일 검색..."
          value="${escapeHtml(state.searchQuery)}"
        />
        <button
          type="button"
          id="btn-clear-search"
          class="search-clear-btn ${state.searchQuery ? '' : 'hidden'}"
          data-action="clear-search"
          aria-label="검색어 지우기"
        >×</button>
      </div>
    `;

    return `${searchHtml}<div id="all-records-body" class="all-records-body">${renderAllRecordsBody()}</div>`;
  }

  function isActiveLibrarianMemo(memo) {
    if (
      memo.internalCategory === '투두리스트' &&
      memo.checklistItems.length > 0 &&
      memo.checklistItems.every((c) => c.isCompleted)
    ) {
      return false;
    }
    return true;
  }

  function shortNodeLabel(memo) {
    const firstLine = String(memo?.content || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!firstLine) return '메모';
    return firstLine.length > 11 ? `${firstLine.slice(0, 11)}…` : firstLine;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const ThoughtGraph = (() => {
    const savedPositions = new Map();
    let canvas = null;
    let ctx = null;
    let width = 340;
    let height = 340;
    let dpr = 1;
    let nodes = [];
    let nodeMap = new Map();
    let edges = [];
    let rafId = null;
    let cam = { x: 0, y: 0, scale: 1 };
    let targetCam = null;
    let isSettled = false;

    const activePointers = new Map();
    let dragMode = null; // 'node' | 'pan' | 'pinch'
    let dragNode = null;
    let pointerDownPos = null;
    let pointerMoved = false;
    let panStartCam = null;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let pinchWorldMid = null;
    let cleanupListeners = null;

    function screenToWorld(sx, sy) {
      return {
        x: (sx - width / 2) / cam.scale + cam.x,
        y: (sy - height / 2) / cam.scale + cam.y
      };
    }

    function worldToScreen(wx, wy) {
      return {
        x: (wx - cam.x) * cam.scale + width / 2,
        y: (wy - cam.y) * cam.scale + height / 2
      };
    }

    function hitTestNode(sx, sy) {
      const w = screenToWorld(sx, sy);
      const pad = 14 / cam.scale;
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const dx = w.x - n.x;
        const dy = w.y - n.y;
        const r = n.radius + pad;
        if (dx * dx + dy * dy <= r * r) return n;
      }
      return null;
    }

    function wake() {
      isSettled = false;
      if (!rafId && canvas) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function stepPhysics() {
      const count = nodes.length;
      if (count === 0) return 0;

      // Node-node repulsion
      for (let i = 0; i < count; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < count; j++) {
          const b = nodes[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let distSq = dx * dx + dy * dy;
          if (distSq < 1) {
            dx = (Math.random() - 0.5) * 2;
            dy = (Math.random() - 0.5) * 2;
            distSq = 4;
          }
          const dist = Math.sqrt(distSq);
          const force = 2800 / Math.max(180, distSq);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          if (a !== dragNode) {
            a.vx -= fx;
            a.vy -= fy;
          }
          if (b !== dragNode) {
            b.vx += fx;
            b.vy += fy;
          }
        }
      }

      // Spring attraction along automatic links
      for (const e of edges) {
        const a = nodeMap.get(e.sourceId);
        const b = nodeMap.get(e.targetId);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ideal = 112 - (e.weight || 0.6) * 28;
        const k = 0.022 + (e.weight || 0.6) * 0.015;
        const pull = (dist - ideal) * k;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        if (a !== dragNode) {
          a.vx += fx;
          a.vy += fy;
        }
        if (b !== dragNode) {
          b.vx -= fx;
          b.vy -= fy;
        }
      }

      // Gentle center gravity + velocity damping
      let maxSpeed = 0;
      for (const n of nodes) {
        if (n === dragNode) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx += -n.x * 0.0042;
        n.vy += -n.y * 0.0042;
        n.vx *= 0.82;
        n.vy *= 0.82;
        n.x += n.vx;
        n.y += n.vy;
        savedPositions.set(n.id, { x: n.x, y: n.y });
        const spd = Math.abs(n.vx) + Math.abs(n.vy);
        if (spd > maxSpeed) maxSpeed = spd;
      }
      return maxSpeed;
    }

    function draw() {
      if (!ctx || !canvas) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const selectedId = state.selectedGraphMemoId;
      const neighborIds = new Set();
      if (selectedId) {
        neighborIds.add(selectedId);
        for (const e of edges) {
          if (e.sourceId === selectedId) neighborIds.add(e.targetId);
          else if (e.targetId === selectedId) neighborIds.add(e.sourceId);
        }
      }

      // Draw edges
      const activeEdgeLabels = [];
      for (const e of edges) {
        const a = nodeMap.get(e.sourceId);
        const b = nodeMap.get(e.targetId);
        if (!a || !b) continue;
        const pa = worldToScreen(a.x, a.y);
        const pb = worldToScreen(b.x, b.y);
        const isConnected = selectedId && (e.sourceId === selectedId || e.targetId === selectedId);
        const dimmed = selectedId && !isConnected;

        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        if (isConnected) {
          ctx.strokeStyle = e.source === 'gemini' ? 'rgba(96, 165, 250, 0.92)' : 'rgba(255, 255, 255, 0.78)';
          ctx.lineWidth = 1.8;
          activeEdgeLabels.push({
            x: (pa.x + pb.x) / 2,
            y: (pa.y + pb.y) / 2,
            text: e.reason.replace(/^(키워드|같은 주제|같은 흐름)\s*·\s*/, '')
          });
        } else {
          ctx.strokeStyle = dimmed ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = 1;
        }
        ctx.stroke();
      }

      // Draw edge reason pills on active edges (up to 4 for clarity)
      if (cam.scale >= 0.72 && activeEdgeLabels.length > 0 && activeEdgeLabels.length <= 4) {
        ctx.font = '600 9.5px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const lbl of activeEdgeLabels) {
          const short = lbl.text.length > 10 ? `${lbl.text.slice(0, 10)}…` : lbl.text;
          const tw = ctx.measureText(short).width + 10;
          ctx.fillStyle = 'rgba(30, 29, 28, 0.86)';
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(lbl.x - tw / 2, lbl.y - 8, tw, 16, 8);
          } else {
            ctx.rect(lbl.x - tw / 2, lbl.y - 8, tw, 16);
          }
          ctx.fill();
          ctx.fillStyle = 'rgba(249, 246, 240, 0.88)';
          ctx.fillText(short, lbl.x, lbl.y + 0.5);
        }
      }

      // Draw nodes
      ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      for (const n of nodes) {
        const p = worldToScreen(n.x, n.y);
        const isSel = n.id === selectedId;
        const isNear = !selectedId || neighborIds.has(n.id);
        const r = Math.max(5.5, n.radius * Math.min(1.25, Math.max(0.8, cam.scale)));

        const activeTheme = THEME_OPTIONS.find((t) => t.id === state.settings.themeId) || THEME_OPTIONS[1];
        if (isSel) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? activeTheme.graphHighlight : n.color;
        ctx.globalAlpha = isNear ? 1 : 0.26;
        ctx.fill();

        if (isSel || isNear) {
          ctx.lineWidth = isSel ? 2 : 1;
          ctx.strokeStyle = isSel ? '#FFFFFF' : 'rgba(255, 255, 255, 0.42)';
          ctx.stroke();
        }

        // Node label
        if (isSel || isNear || cam.scale >= 0.85) {
          ctx.fillStyle = isSel ? '#FFFFFF' : isNear ? 'rgba(249, 246, 240, 0.92)' : 'rgba(249, 246, 240, 0.55)';
          ctx.fillText(n.label, p.x, p.y + r + 5);
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    function tick() {
      const maxSpeed = stepPhysics();
      let camMoving = false;
      if (targetCam) {
        cam.x += (targetCam.x - cam.x) * 0.16;
        cam.y += (targetCam.y - cam.y) * 0.16;
        cam.scale += (targetCam.scale - cam.scale) * 0.16;
        if (
          Math.abs(targetCam.x - cam.x) < 0.4 &&
          Math.abs(targetCam.y - cam.y) < 0.4 &&
          Math.abs(targetCam.scale - cam.scale) < 0.005
        ) {
          cam = { ...targetCam };
          targetCam = null;
        } else {
          camMoving = true;
        }
      }

      draw();

      if (!dragNode && !camMoving && maxSpeed < 0.05) {
        isSettled = true;
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(tick);
    }

    function fitAll(animate = true) {
      if (nodes.length === 0) return;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const n of nodes) {
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
      }
      const spanX = Math.max(120, maxX - minX + 110);
      const spanY = Math.max(120, maxY - minY + 110);
      const nextScale = Math.max(0.55, Math.min(1.25, Math.min(width / spanX, height / spanY)));
      const nextCam = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, scale: nextScale };
      if (animate) {
        targetCam = nextCam;
        wake();
      } else {
        cam = nextCam;
        targetCam = null;
        draw();
      }
    }

    function focusNode(memoId) {
      const n = nodeMap.get(memoId);
      if (!n) return;
      targetCam = { x: n.x, y: n.y, scale: Math.max(cam.scale, 1.05) };
      wake();
    }

    function zoomBy(factor) {
      const nextScale = Math.max(0.45, Math.min(2.4, (targetCam ? targetCam.scale : cam.scale) * factor));
      targetCam = {
        x: targetCam ? targetCam.x : cam.x,
        y: targetCam ? targetCam.y : cam.y,
        scale: nextScale
      };
      wake();
    }

    function destroy() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (cleanupListeners) {
        cleanupListeners();
        cleanupListeners = null;
      }
      activePointers.clear();
      dragMode = null;
      dragNode = null;
      canvas = null;
      ctx = null;
    }

    function mount(canvasEl, activeMemos, activeLinks) {
      destroy();
      if (!canvasEl) return;
      canvas = canvasEl;
      ctx = canvas.getContext('2d');
      const rect = canvas.getBoundingClientRect();
      width = Math.max(260, Math.round(rect.width || 340));
      height = Math.max(240, Math.round(rect.height || 340));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const deg = new Map();
      for (const e of activeLinks) {
        deg.set(e.sourceId, (deg.get(e.sourceId) || 0) + 1);
        deg.set(e.targetId, (deg.get(e.targetId) || 0) + 1);
      }

      nodes = activeMemos.map((m, idx) => {
        const cached = savedPositions.get(m.id);
        let x, y;
        if (cached) {
          x = cached.x;
          y = cached.y;
        } else {
          const h = hashString(m.id);
          const angle = idx * 2.39996 + (h % 100) * 0.01;
          const radius = 36 + Math.sqrt(idx + 1) * 44;
          x = Math.cos(angle) * radius;
          y = Math.sin(angle) * radius;
        }
        const d = deg.get(m.id) || 0;
        return {
          id: m.id,
          label: shortNodeLabel(m),
          color: CATEGORY_COLORS[m.internalCategory] || '#B5ABA0',
          radius: Math.min(11.5, 6.5 + d * 1.15),
          x,
          y,
          vx: 0,
          vy: 0
        };
      });
      nodeMap = new Map(nodes.map((n) => [n.id, n]));
      edges = activeLinks.filter((e) => nodeMap.has(e.sourceId) && nodeMap.has(e.targetId));

      // Warm-start physics so initial frame already looks like a clean constellation
      for (let i = 0; i < 45; i++) stepPhysics();
      fitAll(false);

      const getLocalPoint = (e) => {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };

      const onPointerDown = (e) => {
        if (!canvas) return;
        const pt = getLocalPoint(e);
        activePointers.set(e.pointerId, pt);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        targetCam = null;

        if (activePointers.size === 2) {
          const pts = Array.from(activePointers.values());
          dragMode = 'pinch';
          dragNode = null;
          pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
          pinchStartScale = cam.scale;
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          pinchWorldMid = screenToWorld(midX, midY);
          return;
        }

        pointerDownPos = pt;
        pointerMoved = false;
        const hit = hitTestNode(pt.x, pt.y);
        if (hit) {
          dragMode = 'node';
          dragNode = hit;
        } else {
          dragMode = 'pan';
          dragNode = null;
          panStartCam = { ...cam };
        }
      };

      const onPointerMove = (e) => {
        if (!activePointers.has(e.pointerId)) return;
        const pt = getLocalPoint(e);
        activePointers.set(e.pointerId, pt);

        if (dragMode === 'pinch' && activePointers.size >= 2) {
          const pts = Array.from(activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
          const nextScale = Math.max(0.45, Math.min(2.4, pinchStartScale * (dist / pinchStartDist)));
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          cam.scale = nextScale;
          cam.x = pinchWorldMid.x - (midX - width / 2) / cam.scale;
          cam.y = pinchWorldMid.y - (midY - height / 2) / cam.scale;
          draw();
          return;
        }

        if (!pointerDownPos) return;
        const dx = pt.x - pointerDownPos.x;
        const dy = pt.y - pointerDownPos.y;
        if (Math.hypot(dx, dy) > 6) pointerMoved = true;

        if (dragMode === 'node' && dragNode && pointerMoved) {
          const w = screenToWorld(pt.x, pt.y);
          dragNode.x = w.x;
          dragNode.y = w.y;
          savedPositions.set(dragNode.id, { x: w.x, y: w.y });
          wake();
        } else if (dragMode === 'pan' && panStartCam) {
          cam.x = panStartCam.x - dx / cam.scale;
          cam.y = panStartCam.y - dy / cam.scale;
          draw();
        }
      };

      const onPointerUp = (e) => {
        activePointers.delete(e.pointerId);
        if (dragMode === 'node' && dragNode && !pointerMoved) {
          state.selectedGraphMemoId = dragNode.id;
          updateGraphDrawer();
          draw();
        }
        if (activePointers.size === 0) {
          dragMode = null;
          dragNode = null;
          panStartCam = null;
          pointerDownPos = null;
          if (!isSettled) wake();
        }
      };

      const onWheel = (e) => {
        e.preventDefault();
        const pt = getLocalPoint(e);
        const before = screenToWorld(pt.x, pt.y);
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        cam.scale = Math.max(0.45, Math.min(2.4, cam.scale * factor));
        cam.x = before.x - (pt.x - width / 2) / cam.scale;
        cam.y = before.y - (pt.y - height / 2) / cam.scale;
        targetCam = null;
        draw();
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
      canvas.addEventListener('wheel', onWheel, { passive: false });

      cleanupListeners = () => {
        canvasEl.removeEventListener('pointerdown', onPointerDown);
        canvasEl.removeEventListener('pointermove', onPointerMove);
        canvasEl.removeEventListener('pointerup', onPointerUp);
        canvasEl.removeEventListener('pointercancel', onPointerUp);
        canvasEl.removeEventListener('wheel', onWheel);
      };

      wake();
    }

    return { mount, destroy, focusNode, zoomBy, resetView: () => fitAll(true), redraw: draw };
  })();

  function renderThoughtGraphHtml() {
    const activeMemos = state.memos.filter(isActiveLibrarianMemo);
    const activeIds = new Set(activeMemos.map((m) => m.id));
    const activeLinks = state.links.filter((l) => activeIds.has(l.sourceId) && activeIds.has(l.targetId));

    if (activeMemos.length === 0) {
      return `
        <section class="plain-card empty-card">
          <div class="empty-title">아직 연결할 생각이 없어요</div>
          <div class="empty-sub">오늘 피드에 생각을 두 줄 이상 남기면 비슷한 기록끼리 자동으로 선이 이어집니다.</div>
        </section>
      `;
    }

    return `
      <div class="graph-box">
        <canvas id="thought-graph-canvas" class="graph-canvas"></canvas>
        <div class="graph-hud">생각 ${activeMemos.length}개 · 자동 연결 ${activeLinks.length}개</div>
        <div class="graph-controls">
          <button type="button" class="graph-ctrl-btn" data-action="graph-zoom-in" aria-label="확대">+</button>
          <button type="button" class="graph-ctrl-btn" data-action="graph-zoom-out" aria-label="축소">−</button>
          <button type="button" class="graph-ctrl-btn" data-action="graph-reset" aria-label="전체 보기" title="전체 보기">⌖</button>
        </div>
      </div>
    `;
  }

  function renderGraphDrawerHtml() {
    const activeMemos = state.memos.filter(isActiveLibrarianMemo);
    if (activeMemos.length === 0) return '';
    ensureValidSelectedGraphMemo(activeMemos);

    const memoMap = new Map(activeMemos.map((m) => [m.id, m]));
    const selected = memoMap.get(state.selectedGraphMemoId) || activeMemos[0];
    if (!selected) return '';

    const backlinks = ThoughtLinkEngine.getBacklinksFor(selected.id, state.links, memoMap);
    const backlinksHtml = backlinks.length
      ? `
        <div class="backlinks-list">
          ${backlinks
            .map(({ memo, link }) => {
              const preview = memo.content.replace(/\s+/g, ' ').trim();
              const badgePrefix = link.source === 'gemini' ? 'AI 연결 · ' : '';
              return `
                <div class="backlink-card" data-action="focus-graph-node" data-memo-id="${escapeHtml(memo.id)}">
                  <div class="backlink-top">
                    <span class="backlink-reason ${link.source === 'gemini' ? 'is-ai' : ''}">${badgePrefix}${escapeHtml(link.reason)}</span>
                    <button type="button" class="jump-link-btn" data-action="jump-memo" data-memo-id="${escapeHtml(memo.id)}">종이 →</button>
                  </div>
                  <div class="backlink-preview">${escapeHtml(preview.length > 74 ? `${preview.slice(0, 74)}…` : preview)}</div>
                  <div class="backlink-meta">${escapeHtml(formatKoreanDate(memo.createdAt, true))} · ${escapeHtml(memo.internalCategory)}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : `<div class="sys-label" style="padding:4px 0;">아직 이 생각과 이어진 다른 기록이 없어요. 비슷한 주제의 메모가 쌓이거나 '✨ AI 심화 정리'를 누르면 자동으로 선이 이어집니다.</div>`;

    return `
      <section class="plain-card drawer-card">
        <div class="librarian-memo-top">
          <span class="tag-badge">${escapeHtml(selected.internalCategory)}</span>
          <span class="sys-label">선택한 생각</span>
        </div>
        ${renderLibrarianMemoRow(selected)}
        <div class="backlinks-section">
          <div class="backlinks-heading">자동 연결 · 백링크 (${backlinks.length})</div>
          ${backlinksHtml}
        </div>
      </section>
    `;
  }

  function updateGraphDrawer() {
    const slot = document.getElementById('graph-drawer-slot');
    if (slot) {
      slot.innerHTML = renderGraphDrawerHtml();
    }
  }

  function renderLibrarianMemoRow(memo) {
    const isTodoStyle = memo.checklistItems.length > 0;
    const displayChecks =
      memo.internalCategory === '투두리스트'
        ? memo.checklistItems.filter((item) => !item.isCompleted)
        : memo.checklistItems;

    const checksHtml = displayChecks.length
      ? `
        <div style="display:flex; flex-direction:column; gap:6px; margin-top:2px;">
          ${displayChecks
            .map(
              (item) => `
            <button type="button" class="check-row ${item.isCompleted ? 'done' : ''}" data-action="toggle-check" data-memo-id="${escapeHtml(memo.id)}" data-item-id="${escapeHtml(item.id)}">
              <span class="check-circle">${item.isCompleted ? '✓' : ''}</span>
              <span class="check-text">${escapeHtml(item.title)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      `
      : '';

    const bodyContentHtml = isTodoStyle
      ? ''
      : `<div class="writing-text">${escapeHtml(memo.content)}</div>`;

    return `
      <div class="librarian-memo-item">
        <div class="librarian-memo-top">
          <span class="sys-label">${escapeHtml(formatKoreanDate(memo.createdAt, true))}</span>
          <button type="button" class="jump-link-btn" data-action="jump-memo" data-memo-id="${escapeHtml(memo.id)}">이 종이로 이동 →</button>
        </div>
        ${bodyContentHtml}
        ${checksHtml}
      </div>
    `;
  }

  function renderLibrarianView() {
    const isGraphMode = state.librarianMode !== 'themes';
    const headerHtml = `
      <section class="plain-card librarian-header">
        <div class="librarian-top">
          <h2 class="sys-title" style="margin:0;">생각 서가</h2>
          <button type="button" class="btn-primary" style="padding:6px 12px; font-size:12px;" data-action="run-librarian" ${state.isClustering ? 'disabled' : ''}>
            ${state.isClustering ? '정리 중...' : 'AI 심화 정리'}
          </button>
        </div>
        <div class="sys-label">
          적은 기록을 자동으로 연결하고 주제별로 묶어 둡니다.
        </div>
        <div class="segmented">
          <button type="button" class="seg-btn ${isGraphMode ? 'active' : ''}" data-action="set-lib-mode" data-mode="graph">생각 그래프</button>
          <button type="button" class="seg-btn ${!isGraphMode ? 'active' : ''}" data-action="set-lib-mode" data-mode="themes">주제별 묶음</button>
        </div>
      </section>
    `;

    const banners = [
      state.librarianStatus ? `<div class="status-banner">${escapeHtml(state.librarianStatus)}</div>` : '',
      state.librarianError ? `<div class="status-banner error">${escapeHtml(state.librarianError)}</div>` : ''
    ].join('');

    let bodyHtml = '';
    if (isGraphMode) {
      bodyHtml = `${renderThoughtGraphHtml()}<div id="graph-drawer-slot">${renderGraphDrawerHtml()}</div>`;
    } else {
      const activeGroups = state.clusters
        .map((group) => ({
          ...group,
          matched: group.memoIDs
            .map((id) => state.memos.find((m) => m.id === id))
            .filter((m) => m && isActiveLibrarianMemo(m))
        }))
        .filter((g) => g.matched.length > 0);

      if (activeGroups.length === 0) {
        bodyHtml = `
          <section class="plain-card empty-card">
            <div class="empty-title">아직 정리된 묶음이 없어요</div>
            <div class="empty-sub">오늘 피드에서 기록을 남기면 자동으로 주제별 묶음이 만들어집니다.</div>
          </section>
        `;
      } else {
        bodyHtml = activeGroups
          .map((group) => `
              <section class="plain-card cluster-card">
                <div class="librarian-memo-top">
                  <h3 class="sys-title" style="margin:0; font-size:calc(var(--sys-size) + 0.5px);">${escapeHtml(group.themeTitle)}</h3>
                  ${group.categoryTag ? `<span class="tag-badge">${escapeHtml(group.categoryTag)}</span>` : ''}
                </div>
                <div class="sys-label">${escapeHtml(group.summary)}</div>
                ${group.matched.map(renderLibrarianMemoRow).join('')}
              </section>
            `)
          .join('');
      }
    }

    return headerHtml + banners + bodyHtml;
  }

  function getPendingTodoMemos() {
    const todayKey = toDayKey(new Date());
    return state.memos
      .filter((m) => toDayKey(m.createdAt) <= todayKey && Array.isArray(m.checklistItems) && m.checklistItems.some((c) => !c.isCompleted))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function getPendingTodoCount() {
    const todayKey = toDayKey(new Date());
    let total = 0;
    for (const m of state.memos) {
      if (toDayKey(m.createdAt) > todayKey || !Array.isArray(m.checklistItems)) continue;
      for (const c of m.checklistItems) {
        if (!c.isCompleted) total++;
      }
    }
    return total;
  }

  function getDormantReflectionMemos() {
    const now = new Date();
    return state.memos
      .filter((m) => daysBetween(m.lastViewedAt, now) >= 7 && (!m.checklistItems || m.checklistItems.length === 0))
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  function pickNextDormantReflection(excludeId = null) {
    const list = getDormantReflectionMemos();
    if (list.length === 0) return null;
    if (list.length === 1) {
      safeSet(STORAGE_KEYS.lastMemoryId, list[0].id);
      return list[0];
    }
    const lastId = excludeId || safeGet(STORAGE_KEYS.lastMemoryId);
    const pool = list.filter((m) => m.id !== lastId);
    const chosen = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length ? pool.length : list.length))];
    safeSet(STORAGE_KEYS.lastMemoryId, chosen.id);
    return chosen;
  }

  let memoryBannerTimer = null;
  let memoryBannerOutsideCleanup = null;

  function dismissMemoryBanner() {
    clearTimeout(memoryBannerTimer);
    memoryBannerTimer = null;
    if (memoryBannerOutsideCleanup) {
      memoryBannerOutsideCleanup();
      memoryBannerOutsideCleanup = null;
    }
    if (!state.memoryBannerMemoId) return;
    state.memoryBannerMemoId = null;
    renderMemoryModal();
  }

  function showMemoryBanner(excludeId = null) {
    const picked = pickNextDormantReflection(excludeId);
    if (!picked) return;
    dismissMemoryBanner();
    state.memoryPopupMemoId = null;
    state.memoryBannerMemoId = picked.id;
    renderMemoryModal();

    memoryBannerTimer = setTimeout(dismissMemoryBanner, 6500);
    setTimeout(() => {
      if (!state.memoryBannerMemoId) return;
      const onOutsideTap = (ev) => {
        const toastEl = document.querySelector('.memory-top-toast');
        if (toastEl && toastEl.contains(ev.target)) return;
        dismissMemoryBanner();
      };
      document.addEventListener('pointerdown', onOutsideTap, true);
      memoryBannerOutsideCleanup = () => {
        document.removeEventListener('pointerdown', onOutsideTap, true);
      };
    }, 80);
  }

  function openMemoryPopup(excludeId = null) {
    dismissMemoryBanner();
    const picked = pickNextDormantReflection(excludeId);
    if (!picked) return;
    state.memoryPopupMemoId = picked.id;
    renderMemoryModal();
  }

  function closeMemoryPopup() {
    state.memoryPopupMemoId = null;
    renderMemoryModal();
  }

  function closeLightbox() {
    state.lightboxPhotoId = null;
    state.lightboxPhotoIds = [];
    state.lightboxIndex = 0;
    renderPhotoLightbox();
  }

  function getLightboxViewport() {
    return document.querySelector('.photo-lightbox-viewport');
  }

  function updateLightboxCounterAndNav() {
    const slot = document.getElementById('photo-lightbox-slot');
    if (!slot) return;
    const counterEl = slot.querySelector('.photo-lightbox-counter');
    const prevBtn = slot.querySelector('.photo-lightbox-nav.is-prev');
    const nextBtn = slot.querySelector('.photo-lightbox-nav.is-next');
    const total = state.lightboxPhotoIds.length;
    if (counterEl) {
      counterEl.textContent = `${state.lightboxIndex + 1} / ${total}`;
    }
    if (prevBtn) {
      prevBtn.classList.toggle('is-hidden', state.lightboxIndex <= 0);
    }
    if (nextBtn) {
      nextBtn.classList.toggle('is-hidden', state.lightboxIndex >= total - 1);
    }
  }

  function syncLightboxControls(animated = true) {
    const viewport = getLightboxViewport();
    if (viewport) {
      const vw = viewport.clientWidth || window.innerWidth || 390;
      const targetLeft = state.lightboxIndex * vw;
      if (animated && typeof viewport.scrollTo === 'function') {
        viewport.scrollTo({ left: targetLeft, behavior: 'smooth' });
      } else {
        viewport.scrollLeft = targetLeft;
      }
    }
    updateLightboxCounterAndNav();
  }

  function stepLightboxPhoto(delta) {
    if (!state.lightboxPhotoIds || state.lightboxPhotoIds.length <= 1) return;
    const nextIdx = state.lightboxIndex + delta;
    if (nextIdx < 0 || nextIdx >= state.lightboxPhotoIds.length) return;
    state.lightboxIndex = nextIdx;
    state.lightboxPhotoId = state.lightboxPhotoIds[nextIdx];
    syncLightboxControls(true);
  }

  function bindLightboxSwipe(backdrop, viewport, closeBtn, counterEl) {
    if (!backdrop || !viewport) return;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let mode = ''; // 'vertical' | 'locked'
    let currentDy = 0;
    let activeImg = null;
    let rafId = 0;
    let scrollRafId = 0;

    const getActiveImg = () => {
      const slides = viewport.querySelectorAll('.photo-lightbox-slide');
      const slide = slides[state.lightboxIndex];
      return slide ? slide.querySelector('.photo-lightbox-img') : null;
    };

    // Sync active index passively from native 120Hz horizontal scroll-snap
    viewport.addEventListener('scroll', () => {
      if (scrollRafId) return;
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = 0;
        const vw = viewport.clientWidth || window.innerWidth || 390;
        if (vw <= 0) return;
        const idx = Math.max(
          0,
          Math.min(state.lightboxPhotoIds.length - 1, Math.round(viewport.scrollLeft / vw))
        );
        if (idx !== state.lightboxIndex) {
          state.lightboxIndex = idx;
          state.lightboxPhotoId = state.lightboxPhotoIds[idx];
          updateLightboxCounterAndNav();
        }
      });
    }, { passive: true });

    const flushVerticalFrame = () => {
      rafId = 0;
      if (mode !== 'vertical' || !activeImg) return;
      const progress = Math.min(1, currentDy / 320);
      const scale = Math.max(0.84, 1 - progress * 0.16);
      const alpha = Math.max(0.12, 0.9 * (1 - progress * 0.9));
      activeImg.style.transform = `translate3d(0, ${currentDy}px, 0) scale(${scale})`;
      backdrop.style.backgroundColor = `rgba(14, 14, 15, ${alpha.toFixed(3)})`;
      const fade = String(Math.max(0, 1 - progress * 2.2));
      if (closeBtn) closeBtn.style.opacity = fade;
      if (counterEl) counterEl.style.opacity = fade;
    };

    const resetVertical = () => {
      if (activeImg) {
        activeImg.style.transition = 'transform 0.24s cubic-bezier(0.2, 0.9, 0.2, 1), opacity 0.2s ease';
        activeImg.style.transform = 'translate3d(0, 0, 0) scale(1)';
        activeImg.style.opacity = '1';
      }
      backdrop.style.transition = 'background-color 0.24s ease';
      backdrop.style.backgroundColor = 'rgba(14, 14, 15, 0.9)';
      if (closeBtn) {
        closeBtn.style.transition = 'opacity 0.2s ease';
        closeBtn.style.opacity = '1';
      }
      if (counterEl) {
        counterEl.style.transition = 'opacity 0.2s ease';
        counterEl.style.opacity = '1';
      }
    };

    // Only intercept clear downward vertical drags; horizontal gestures stay 100% native scroll-snap
    backdrop.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      if (e.target && (e.target.closest('.photo-lightbox-close') || e.target.closest('.photo-lightbox-nav'))) return;
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      startTime = Date.now();
      mode = '';
      currentDy = 0;
      activeImg = getActiveImg();
      delete backdrop.dataset.justDragged;
    }, { passive: true });

    backdrop.addEventListener('touchmove', (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (!mode) {
        if (Math.abs(dy) > 8 || Math.abs(dx) > 8) {
          if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2) {
            mode = 'vertical';
            if (activeImg) {
              activeImg.style.transition = 'none';
              backdrop.style.transition = 'none';
              if (closeBtn) closeBtn.style.transition = 'none';
              if (counterEl) counterEl.style.transition = 'none';
            }
          } else {
            mode = 'locked';
          }
        }
      }

      if (mode === 'vertical' && activeImg) {
        e.preventDefault();
        currentDy = Math.max(0, dy);
        if (!rafId) rafId = requestAnimationFrame(flushVerticalFrame);
      }
    }, { passive: false });

    const finishSwipe = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (mode !== 'vertical') return;
      mode = '';
      const dt = Math.max(1, Date.now() - startTime);
      backdrop.dataset.justDragged = '1';
      setTimeout(() => { delete backdrop.dataset.justDragged; }, 260);

      const velocity = currentDy / dt;
      const shouldClose = currentDy >= 88 || (currentDy >= 32 && velocity >= 0.45);
      if (shouldClose && activeImg) {
        activeImg.style.transition = 'transform 0.2s cubic-bezier(0.2, 0.9, 0.2, 1), opacity 0.2s ease';
        activeImg.style.transform = 'translate3d(0, 100vh, 0) scale(0.82)';
        activeImg.style.opacity = '0';
        backdrop.style.transition = 'background-color 0.2s ease';
        backdrop.style.backgroundColor = 'rgba(14, 14, 15, 0)';
        if (closeBtn) {
          closeBtn.style.transition = 'opacity 0.15s ease';
          closeBtn.style.opacity = '0';
        }
        if (counterEl) {
          counterEl.style.transition = 'opacity 0.15s ease';
          counterEl.style.opacity = '0';
        }
        setTimeout(closeLightbox, 190);
      } else {
        resetVertical();
      }
    };

    backdrop.addEventListener('touchend', finishSwipe, { passive: true });
    backdrop.addEventListener('touchcancel', finishSwipe, { passive: true });
  }

  function renderPhotoLightbox() {
    const slot = document.getElementById('photo-lightbox-slot');
    if (!slot) return;
    if (!state.lightboxPhotoId) {
      slot.innerHTML = '';
      return;
    }
    const validIds = (state.lightboxPhotoIds || []).filter((id) => Boolean(PhotoStore.get(id)));
    if (validIds.length === 0) {
      state.lightboxPhotoId = null;
      state.lightboxPhotoIds = [];
      state.lightboxIndex = 0;
      slot.innerHTML = '';
      return;
    }
    state.lightboxPhotoIds = validIds;
    if (state.lightboxIndex < 0 || state.lightboxIndex >= validIds.length) {
      state.lightboxIndex = Math.max(0, validIds.indexOf(state.lightboxPhotoId));
    }
    state.lightboxPhotoId = validIds[state.lightboxIndex];

    const total = validIds.length;
    const hasMulti = total > 1;
    const counterHtml = hasMulti
      ? `<div class="photo-lightbox-counter" aria-live="polite">${state.lightboxIndex + 1} / ${total}</div>`
      : '';
    const prevBtnHtml = hasMulti
      ? `<button type="button" class="photo-lightbox-nav is-prev${state.lightboxIndex <= 0 ? ' is-hidden' : ''}" data-action="lightbox-prev" aria-label="이전 사진">‹</button>`
      : '';
    const nextBtnHtml = hasMulti
      ? `<button type="button" class="photo-lightbox-nav is-next${state.lightboxIndex >= total - 1 ? ' is-hidden' : ''}" data-action="lightbox-next" aria-label="다음 사진">›</button>`
      : '';
    const slidesHtml = validIds
      .map((id) => {
        const src = PhotoStore.get(id);
        return `<div class="photo-lightbox-slide"><img src="${src}" alt="첨부 사진 원본" class="photo-lightbox-img" decoding="async" draggable="false" /></div>`;
      })
      .join('');

    slot.innerHTML = `
      <div class="photo-lightbox-backdrop" data-action="close-photo-lightbox" role="dialog" aria-modal="true" aria-label="사진 크게 보기">
        ${counterHtml}
        <button type="button" class="photo-lightbox-close" data-action="close-photo-lightbox" aria-label="닫기">×</button>
        ${prevBtnHtml}
        <div class="photo-lightbox-viewport">
          ${slidesHtml}
        </div>
        ${nextBtnHtml}
      </div>
    `;
    const backdrop = slot.querySelector('.photo-lightbox-backdrop');
    const viewport = slot.querySelector('.photo-lightbox-viewport');
    const closeBtn = slot.querySelector('.photo-lightbox-close');
    const counterEl = slot.querySelector('.photo-lightbox-counter');
    if (viewport && state.lightboxIndex > 0) {
      const vw = viewport.clientWidth || window.innerWidth || 390;
      viewport.scrollLeft = state.lightboxIndex * vw;
    }
    bindLightboxSwipe(backdrop, viewport, closeBtn, counterEl);
  }

  async function handlePhotoFilesSelected(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith('image/'));
    if (files.length === 0) return;

    const isEditMode = state.photoPickTarget === 'edit' && Boolean(state.editingMemoID);
    state.photoPickTarget = 'composer';

    if (isEditMode) {
      const memo = state.memos.find((m) => m.id === state.editingMemoID);
      if (!memo) return;
      if (!Array.isArray(memo.photos)) memo.photos = [];
      const remaining = Math.max(0, MAX_PHOTOS_PER_MEMO - memo.photos.length);
      if (remaining === 0) {
        showToast(`한 기록당 사진은 최대 ${MAX_PHOTOS_PER_MEMO}장까지 첨부할 수 있어요.`);
        return;
      }
      const toProcess = files.slice(0, remaining);
      for (const file of toProcess) {
        try {
          const dataUrl = await PhotoStore.compressFile(file);
          const id = generateId();
          await PhotoStore.put(id, dataUrl);
          memo.photos.push({ id });
        } catch {
          showToast('일부 사진을 불러오지 못했어요.');
        }
      }
      state.editAttachMenuOpen = false;
      saveMemos();
      render();
      if (files.length > remaining) {
        showToast(`최대 ${MAX_PHOTOS_PER_MEMO}장까지만 첨부했어요.`);
      }
      return;
    }

    const remaining = Math.max(0, MAX_PHOTOS_PER_MEMO - state.draftPhotos.length);
    if (remaining === 0) {
      showToast(`한 기록당 사진은 최대 ${MAX_PHOTOS_PER_MEMO}장까지 첨부할 수 있어요.`);
      return;
    }
    const toProcess = files.slice(0, remaining);
    for (const file of toProcess) {
      try {
        const dataUrl = await PhotoStore.compressFile(file);
        const id = generateId();
        await PhotoStore.put(id, dataUrl);
        state.draftPhotos.push({ id, dataUrl });
      } catch {
        showToast('일부 사진을 불러오지 못했어요.');
      }
    }
    state.attachMenuOpen = false;
    render();
    if (files.length > remaining) {
      showToast(`최대 ${MAX_PHOTOS_PER_MEMO}장까지만 첨부했어요.`);
    }
  }

  function renderMemoryModal() {
    const slot = document.getElementById('memory-modal-slot');
    if (!slot) return;

    if (state.memoryPopupMemoId) {
      const memo = state.memos.find((m) => m.id === state.memoryPopupMemoId);
      if (!memo) {
        state.memoryPopupMemoId = null;
        slot.innerHTML = '';
        return;
      }
      const reflections = getDormantReflectionMemos();
      const ageDays = Math.max(7, daysBetween(memo.createdAt, new Date()));

      slot.innerHTML = `
        <div class="memory-modal-backdrop" data-action="close-memory-popup-backdrop">
          <section class="paper-surface memory-modal-card" role="dialog" aria-modal="true" aria-label="잠든 기록 꺼내보기">
            <div class="memory-modal-eyebrow">
              <span class="memory-modal-kicker">${ageDays}일 전의 생각</span>
              <span class="tag-badge">${escapeHtml(memo.internalCategory)}</span>
            </div>
            <div class="sys-label">${escapeHtml(formatKoreanDate(memo.createdAt, true))}</div>
            <div class="memory-modal-body">
              <div class="writing-text">${escapeHtml(memo.content)}</div>
            </div>
            <div class="memory-modal-actions">
              <div>
                ${
                  reflections.length > 1
                    ? `<button type="button" class="btn-secondary" data-action="rotate-memory-popup">다른 기록</button>`
                    : ''
                }
              </div>
              <div style="display:flex; gap:8px;">
                <button type="button" class="btn-secondary" data-action="close-memory-popup">닫기</button>
                <button type="button" class="btn-primary" style="padding:6px 13px; font-size:12px;" data-action="jump-from-memory-popup" data-memo-id="${escapeHtml(memo.id)}">종이로 이동</button>
              </div>
            </div>
          </section>
        </div>
      `;
      return;
    }

    if (state.memoryBannerMemoId) {
      const memo = state.memos.find((m) => m.id === state.memoryBannerMemoId);
      if (!memo) {
        state.memoryBannerMemoId = null;
        slot.innerHTML = '';
        return;
      }
      const ageDays = Math.max(7, daysBetween(memo.createdAt, new Date()));
      const preview = memo.content.replace(/\s+/g, ' ').trim();

      slot.innerHTML = `
        <div class="memory-top-toast" role="status" data-action="expand-memory-banner" data-memo-id="${escapeHtml(memo.id)}">
          <div class="memory-top-toast-head">
            <span class="memory-top-toast-kicker">${ageDays}일 전의 생각 · ${escapeHtml(memo.internalCategory)}</span>
            <button type="button" class="memory-top-toast-close" aria-label="알림 닫기" data-action="dismiss-memory-banner">×</button>
          </div>
          <div class="memory-top-toast-preview">${escapeHtml(preview.length > 68 ? `${preview.slice(0, 68)}…` : preview)}</div>
        </div>
      `;
      return;
    }

    slot.innerHTML = '';
  }

  function maybeAutoOpenMemoryPopup() {
    try {
      if (sessionStorage.getItem('papermind_memory_popup_shown') === '1') return;
    } catch {
      // ignore
    }
    const reflections = getDormantReflectionMemos();
    if (reflections.length === 0) return;
    try {
      sessionStorage.setItem('papermind_memory_popup_shown', '1');
    } catch {
      // ignore
    }
    showMemoryBanner();
  }

  function renderDormantView() {
    const pendingMemos = getPendingTodoMemos();
    const pendingCount = getPendingTodoCount();
    const reflections = getDormantReflectionMemos();

    const reflectionBannerHtml = reflections.length
      ? `
        <section class="plain-card memory-banner-card">
          <div class="memory-banner-text">
            <div class="memory-banner-title">7일 넘게 잠든 생각 ${reflections.length}개</div>
            <div class="memory-banner-sub">오래전에 남긴 단상·성찰·일기를 꺼내 볼 수 있어요.</div>
          </div>
          <button type="button" class="btn-secondary" style="white-space:nowrap;" data-action="open-memory-popup">꺼내보기</button>
        </section>
      `
      : '';

    if (pendingMemos.length === 0) {
      return `
        ${reflectionBannerHtml}
        <section class="plain-card empty-card">
          <div class="empty-title">남은 할 일이 없어요</div>
          <div class="empty-sub">미완료 할 일이 생기면 여기에 모이고,<br/>7일 넘게 다시 열어보지 않은 단상이나 일기는<br/>가끔 팝업으로 꺼내 드려요.</div>
        </section>
      `;
    }

    return `
      ${reflectionBannerHtml}
      <div class="status-banner">아직 완료하지 않은 할 일 ${pendingCount}개를 모았어요.<br/>여기서 바로 체크해 해결해 보세요.</div>
      ${pendingMemos
        .map((memo) => {
          const pendingItems = memo.checklistItems.filter((item) => !item.isCompleted);
          return `
          <section class="paper-surface sheet-card dormant-item-card">
            <div class="librarian-memo-top">
              <div class="dormant-item-meta">
                <span class="tag-badge">${escapeHtml(memo.internalCategory)}</span>
                <span class="sys-label">${escapeHtml(formatKoreanDate(memo.createdAt, true))}</span>
              </div>
              <button type="button" class="jump-link-btn" data-action="jump-memo" data-memo-id="${escapeHtml(memo.id)}">이 종이로 이동 →</button>
            </div>
            <div class="dormant-checklist-list">
              ${pendingItems
                .map(
                  (item) => `
                <button type="button" class="check-row" data-action="toggle-check" data-memo-id="${escapeHtml(memo.id)}" data-item-id="${escapeHtml(item.id)}">
                  <span class="check-circle"></span>
                  <span class="check-text">${escapeHtml(item.title)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </section>
        `;
        })
        .join('')}
    `;
  }

  function renderSettingsView() {
    const fontOptsHtml = (selectedId) =>
      FONT_OPTIONS.map(
        (f) => `<option value="${escapeHtml(f.id)}" ${f.id === selectedId ? 'selected' : ''}>${escapeHtml(f.label)}</option>`
      ).join('');

    const themeGridHtml = THEME_OPTIONS.map((t) => {
      const active = (state.settings.themeId || 'warm-flat') === t.id;
      return `
        <button type="button" class="theme-option-btn ${active ? 'active' : ''}" data-action="select-theme" data-theme-id="${escapeHtml(t.id)}">
          <span class="theme-swatch" style="background:${t.bg};">
            <span class="theme-swatch-dot" style="background:${t.accent};"></span>
          </span>
          <span class="theme-option-text">
            <span class="theme-option-name">${escapeHtml(t.label)}</span>
            <span class="theme-option-desc">${escapeHtml(t.desc)}</span>
          </span>
        </button>
      `;
    }).join('');

    return `
      <section class="paper-surface sheet-card">
        <div class="sys-label" style="font-weight:700;">오늘의 종이 · ${escapeHtml(formatKoreanDate(new Date()))}</div>
        <div class="writing-text">오늘 적은 생각: 아무렇게나 적어도 AI 사서가 깔끔하게 정리해 줘서 마음이 편하다.</div>
      </section>

      <section class="plain-card settings-group">
        <h2 class="sys-title" style="margin:0;">테마</h2>
        <div class="theme-grid">${themeGridHtml}</div>
      </section>

      <section class="plain-card settings-group">
        <h2 class="sys-title" style="margin:0;">글자체 &amp; 글자 크기</h2>

        <div class="settings-row">
          <div class="settings-inline">
            <label for="sel-sys-font" class="sys-label" style="font-weight:700; color:var(--ink);">시스템 글자체 (메뉴·제목)</label>
            <span id="lbl-sys-size" class="sys-label">${state.settings.systemFontSize}pt</span>
          </div>
          <select id="sel-sys-font" class="settings-select">${fontOptsHtml(state.settings.systemFontId)}</select>
          <input id="rng-sys-size" class="range-slider" type="range" min="11" max="20" step="1" value="${state.settings.systemFontSize}" />
        </div>

        <div class="entry-divider"></div>

        <div class="settings-row">
          <div class="settings-inline">
            <label for="sel-write-font" class="sys-label" style="font-weight:700; color:var(--ink);">기록 글자체 (내가 쓴 메모)</label>
            <span id="lbl-write-size" class="sys-label">${state.settings.writingFontSize}pt</span>
          </div>
          <select id="sel-write-font" class="settings-select">${fontOptsHtml(state.settings.writingFontId)}</select>
          <input id="rng-write-size" class="range-slider" type="range" min="11" max="20" step="1" value="${state.settings.writingFontSize}" />
        </div>

        <div style="display:flex; justify-content:flex-end;">
          <button type="button" class="btn-secondary" data-action="reset-fonts">글꼴 기본값으로 되돌리기</button>
        </div>
      </section>

      <section class="plain-card settings-group">
        <h2 class="sys-title" style="margin:0;">Gemini AI 사서 설정 (선택)</h2>
        <div class="settings-row">
          <label for="sel-gemini-model" class="sys-label" style="font-weight:700; color:var(--ink);">AI 모델</label>
          <select id="sel-gemini-model" class="settings-select">
            ${GEMINI_MODELS.map((m) => `<option value="${escapeHtml(m.id)}" ${m.id === state.settings.geminiModel ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
          </select>
        </div>
        <div class="settings-row">
          <label for="inp-gemini-key" class="sys-label" style="font-weight:700; color:var(--ink);">Google AI Studio API Key</label>
          <div style="display:flex; gap:8px; align-items:center;">
            <input id="inp-gemini-key" type="password" class="settings-input" style="flex:1;" placeholder="AIza... (미입력 시 로컬 규칙 동작)" value="${escapeHtml(state.geminiKey)}" />
            <button type="button" id="btn-test-gemini" class="btn-secondary" data-action="test-gemini" style="white-space:nowrap;">연결 테스트</button>
          </div>
          <div id="gemini-test-result" class="sys-label"></div>
        </div>
        <div class="sys-label">입력한 API Key는 현재 브라우저 기기 내부(localStorage)에만 저장되며, <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--accent); font-weight:600;">Google AI Studio</a>에서 무료 발급받을 수 있습니다.</div>
      </section>

      <section class="plain-card settings-group">
        <h2 class="sys-title" style="margin:0;">앱 공유 &amp; 데이터 백업</h2>
        <div class="sys-label">
          다른 사람에게 앱을 공유할 때 내 글자체·크기 세팅만 주소에 담아 전달할 수 있습니다. (내 메모와 API Key는 절대 포함되지 않습니다.)
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          <button type="button" class="btn-primary" style="padding:7px 14px; font-size:12.5px;" data-action="copy-share-link">내 세팅 포함 공유 링크 복사</button>
          <button type="button" class="btn-secondary" data-action="export-backup">JSON 백업 저장</button>
          <button type="button" class="btn-secondary" data-action="import-backup">백업 불러오기</button>
          <button type="button" class="btn-secondary" data-action="show-guide">시작 가이드 보기</button>
          <button type="button" class="btn-secondary" data-action="load-sample">예시 기록 채우기</button>
          ${state.memos.some((m) => m.isSample) ? '<button type="button" class="btn-secondary" data-action="clear-sample-memos">예시 기록만 비우기</button>' : ''}
          <button type="button" class="btn-secondary" style="color:var(--accent);" data-action="clear-all">전체 기록 비우기</button>
        </div>
      </section>

      <section class="plain-card settings-group">
        <h2 class="sys-title" style="margin:0;">아이폰 홈 화면 &amp; 단축어 팁</h2>
        <div class="sys-label" style="line-height:1.6;">
          • <strong>홈 화면 앱으로 쓰기</strong>: Safari 하단 공유 버튼 → <em>홈 화면에 추가</em><br/>
          • <strong>잠금 화면 바로 쓰기 (추후 제공 예정)</strong>: 단축어 앱의 <em>URL 열기</em>는 일반 Safari로 열려 홈 화면 앱의 기록과 연동되지 않습니다. 홈 화면 앱과 연동되는 빠른 쓰기 기능은 추후 업데이트로 제공될 예정입니다.
        </div>
        <div class="sys-label" style="opacity:0.65; text-align:right;">오늘 한 장 · v57</div>
      </section>
    `;
  }

  // MARK: - Main Render

  function render() {
    const titleEl = document.getElementById('nav-title');
    const mainEl = document.getElementById('main-content');
    const composerSlotEl = document.getElementById('bottom-composer-slot');
    const topActionsEl = document.getElementById('top-actions');

    const titleMap = {
      today: '오늘 한 장',
      all: '전체 기록',
      librarian: 'AI 사서',
      dormant: '놓친 기록',
      settings: '설정'
    };
    titleEl.textContent = titleMap[state.activeTab] || '오늘 한 장';

    const pendingTodoCount = getPendingTodoCount();
    if (state.activeTab === 'today' || state.activeTab === 'all' || state.activeTab === 'librarian') {
      topActionsEl.innerHTML =
        pendingTodoCount > 0
          ? `<button type="button" class="pill-action-btn has-pending" data-action="open-pending-todos"><span class="pill-dot"></span>남은 할 일 ${pendingTodoCount}</button>`
          : `<button type="button" class="pill-action-btn" data-action="open-pending-todos">남은 할 일 0</button>`;
    } else {
      topActionsEl.innerHTML = '';
    }

    document.querySelectorAll('.tab-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });

    const badgeEl = document.getElementById('dormant-badge');
    if (pendingTodoCount > 0) {
      badgeEl.textContent = pendingTodoCount > 99 ? '99+' : String(pendingTodoCount);
      badgeEl.classList.remove('hidden');
    } else {
      badgeEl.classList.add('hidden');
    }

    let html = '';
    if (state.activeTab === 'today') html = renderTodayView();
    else if (state.activeTab === 'all') html = renderAllRecordsView();
    else if (state.activeTab === 'librarian') html = renderLibrarianView();
    else if (state.activeTab === 'dormant') html = renderDormantView();
    else if (state.activeTab === 'settings') html = renderSettingsView();

    mainEl.innerHTML = html;
    const hasBottomComposer =
      state.activeTab === 'today' || (state.activeTab === 'all' && !state.searchQuery.trim());
    if (composerSlotEl) {
      composerSlotEl.classList.toggle('hidden', !hasBottomComposer);
      composerSlotEl.innerHTML = hasBottomComposer ? renderBottomComposerSlot() : '';
    }
    updateScrollTopButton();

    if (state.activeTab === 'librarian' && state.librarianMode !== 'themes') {
      const graphCanvas = document.getElementById('thought-graph-canvas');
      if (graphCanvas) {
        const activeMemos = state.memos.filter(isActiveLibrarianMemo);
        const activeIds = new Set(activeMemos.map((m) => m.id));
        const activeLinks = state.links.filter((l) => activeIds.has(l.sourceId) && activeIds.has(l.targetId));
        ThoughtGraph.mount(graphCanvas, activeMemos, activeLinks);
      }
    } else {
      ThoughtGraph.destroy();
    }

    if (hasBottomComposer) {
      const comp = document.getElementById('composer-input');
      const submitBtn = document.getElementById('btn-submit-memo');
      const submitFromSlot = () => {
        const val = comp?.value || '';
        if (!val.trim() && state.draftPhotos.length === 0 && state.draftLinks.length === 0) return;
        if (state.activeTab === 'all') addMemoForSelectedDay(val);
        else addMemo(val);
      };

      const autoResizeComposer = () => {
        if (!comp) return;
        comp.style.height = 'auto';
        comp.style.height = Math.min(128, Math.max(42, comp.scrollHeight)) + 'px';
      };

      if (comp) {
        let blurTimer = null;

        autoResizeComposer();

        comp.addEventListener('focus', () => {
          clearTimeout(blurTimer);
          document.body.classList.add('is-composing');
          scrollComposerAboveKeyboard();
          setTimeout(scrollComposerAboveKeyboard, 80);
          setTimeout(scrollComposerAboveKeyboard, 220);
          setTimeout(scrollComposerAboveKeyboard, 380);
        });

        comp.addEventListener('blur', () => {
          clearTimeout(blurTimer);
          blurTimer = setTimeout(() => {
            document.body.classList.remove('is-composing');
            document.documentElement.style.removeProperty('--app-height');
            updateScrollTopButton();
          }, 180);
        });

        comp.addEventListener('input', (e) => {
          if (state.activeTab === 'all') state.dateDraftText = e.target.value;
          else state.draftText = e.target.value;
          const endDateInput = document.getElementById('composer-end-date-input');
      if (endDateInput) {
        endDateInput.addEventListener('change', (e) => {
          const val = e.target.value;
          const baseKey = state.activeTab === 'all' ? (state.selectedDayKey || toDayKey(new Date())) : toDayKey(new Date());
          if (val && val > baseKey) {
            state.draftEndDayKey = val;
            state.rangePickerOpen = false;
          } else {
            state.draftEndDayKey = null;
          }
          render();
        });
      }

      if (submitBtn) {
            submitBtn.disabled = !e.target.value.trim() && state.draftPhotos.length === 0 && state.draftLinks.length === 0;
          }
          autoResizeComposer();
          if (document.body.classList.contains('is-composing')) {
            scrollComposerAboveKeyboard();
          }
        });

        comp.addEventListener('keydown', (e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && comp.value.trim()) {
            e.preventDefault();
            submitFromSlot();
          }
        });

        if (state.pendingFocusComposer) {
          state.pendingFocusComposer = false;
          setTimeout(() => comp.focus(), 60);
        }
      }

      const endDateInput = document.getElementById('composer-end-date-input');
      if (endDateInput) {
        endDateInput.addEventListener('change', (e) => {
          const val = e.target.value;
          const baseKey = state.activeTab === 'all' ? (state.selectedDayKey || toDayKey(new Date())) : toDayKey(new Date());
          if (val && val > baseKey) {
            state.draftEndDayKey = val;
            state.rangePickerOpen = false;
          } else {
            state.draftEndDayKey = null;
          }
          render();
        });
      }

      if (submitBtn) {
        submitBtn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
        });
        submitBtn.addEventListener('click', submitFromSlot);
      }
    } else {
      document.body.classList.remove('is-composing');
      document.documentElement.style.removeProperty('--app-height');
    }

    if (state.activeTab === 'all') {
      const searchInp = document.getElementById('all-search-input');
      const clearBtn = document.getElementById('btn-clear-search');
      const bodyEl = document.getElementById('all-records-body');
      searchInp?.addEventListener('input', (e) => {
        const hadQuery = Boolean(state.searchQuery.trim());
        state.searchQuery = e.target.value;
        const hasQuery = Boolean(state.searchQuery.trim());
        if (clearBtn) clearBtn.classList.toggle('hidden', !state.searchQuery);
        if (bodyEl) bodyEl.innerHTML = renderAllRecordsBody();
        if (composerSlotEl && hadQuery !== hasQuery) {
          if (!hasQuery && !composerSlotEl.innerHTML.trim()) {
            render();
            document.getElementById('all-search-input')?.focus();
          } else {
            composerSlotEl.classList.toggle('hidden', hasQuery);
          }
        }
      });
    }

    if (state.editingMemoID) {
      const editInput = document.getElementById('inline-edit-input');
      if (editInput) {
        editInput.addEventListener('input', (e) => {
          state.editingText = e.target.value;
        });
        setTimeout(() => editInput.focus(), 40);
      }
      const editEndInput = document.getElementById('edit-end-date-input');
      if (editEndInput) {
        editEndInput.addEventListener('change', (e) => {
          const val = e.target.value;
          const targetMemoId = e.target.dataset.memoId || state.editingMemoID;
          const memo = state.memos.find((m) => m.id === targetMemoId);
          if (memo) {
            const startKey = toDayKey(memo.createdAt);
            memo.endDayKey = val && val > startKey ? val : null;
            state.editRangePickerOpen = false;
            saveMemos();
            render();
          }
        });
      }
    }

    if (state.activeTab === 'settings') {
      const selSys = document.getElementById('sel-sys-font');
      const rngSys = document.getElementById('rng-sys-size');
      const selWrite = document.getElementById('sel-write-font');
      const rngWrite = document.getElementById('rng-write-size');
      const selGeminiModel = document.getElementById('sel-gemini-model');
      const keyInp = document.getElementById('inp-gemini-key');

      selSys?.addEventListener('change', (e) => {
        state.settings.systemFontId = e.target.value;
        saveSettings();
        render();
      });
      rngSys?.addEventListener('input', (e) => {
        state.settings.systemFontSize = Number(e.target.value);
        saveSettings();
        const lbl = document.getElementById('lbl-sys-size');
        if (lbl) lbl.textContent = `${state.settings.systemFontSize}pt`;
      });
      selWrite?.addEventListener('change', (e) => {
        state.settings.writingFontId = e.target.value;
        saveSettings();
        render();
      });
      rngWrite?.addEventListener('input', (e) => {
        state.settings.writingFontSize = Number(e.target.value);
        saveSettings();
        const lbl = document.getElementById('lbl-write-size');
        if (lbl) lbl.textContent = `${state.settings.writingFontSize}pt`;
      });
      selGeminiModel?.addEventListener('change', (e) => {
        state.settings.geminiModel = e.target.value;
        state.workingGeminiModel = '';
        saveSettings();
        showToast('AI 모델을 변경했어요.');
      });
      keyInp?.addEventListener('input', (e) => {
        state.geminiKey = e.target.value.trim().replace(/^["']|["']$/g, '');
        state.workingGeminiModel = '';
        safeSet(STORAGE_KEYS.geminiKey, state.geminiKey);
      });
      keyInp?.addEventListener('change', (e) => {
        state.geminiKey = e.target.value.trim().replace(/^["']|["']$/g, '');
        state.workingGeminiModel = '';
        safeSet(STORAGE_KEYS.geminiKey, state.geminiKey);
        showToast(state.geminiKey ? 'Gemini API Key를 저장했어요.' : 'API Key를 비웠어요.');
      });
    }
  }

  // MARK: - Event Delegation

  let suppressNextTapUntil = 0;

  function closeAllSwipes(exceptWrap = null) {
    document.querySelectorAll('.entry-swipe-wrap.is-open').forEach((w) => {
      if (w === exceptWrap) return;
      w.classList.remove('is-open', 'is-swiping');
      const fg = w.querySelector('.entry-swipe-fg');
      if (fg) fg.style.transform = '';
    });
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.tab-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.tab;
        state.editingMemoID = null;
        if (state.activeTab === 'all') {
          state.selectedDayKey = state.selectedDayKey || toDayKey(new Date());
        }
        render();
        document.getElementById('main-content')?.scrollTo({ top: 0 });
      });
    });

    const mainEl = document.getElementById('main-content');
    mainEl?.addEventListener('scroll', () => {
      updateScrollTopButton();
      closeAllSwipes();
    }, { passive: true });

    let activeSwipe = null;
    mainEl?.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      const fg = e.target.closest('.entry-swipe-fg');
      if (!fg) {
        if (!e.target.closest('.entry-swipe-delete-btn')) {
          closeAllSwipes();
        }
        return;
      }
      const wrap = fg.closest('.entry-swipe-wrap');
      if (!wrap) return;
      const isOpen = wrap.classList.contains('is-open');
      const baseOffset = isOpen ? -76 : 0;
      activeSwipe = {
        wrap,
        fg,
        memoId: wrap.dataset.memoId,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startOffset: baseOffset,
        currentX: baseOffset,
        axis: null
      };
    });

    mainEl?.addEventListener('pointermove', (e) => {
      if (!activeSwipe || e.pointerId !== activeSwipe.pointerId) return;
      const dx = e.clientX - activeSwipe.startX;
      const dy = e.clientY - activeSwipe.startY;

      if (!activeSwipe.axis) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
          activeSwipe = null;
          return;
        }
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          activeSwipe.axis = 'x';
          closeAllSwipes(activeSwipe.wrap);
          activeSwipe.wrap.classList.add('is-swiping');
          try {
            activeSwipe.fg.setPointerCapture?.(e.pointerId);
          } catch {
            // ignore
          }
        } else {
          return;
        }
      }

      if (activeSwipe.axis === 'x') {
        const nextX = Math.max(-145, Math.min(0, activeSwipe.startOffset + dx));
        activeSwipe.currentX = nextX;
        activeSwipe.fg.style.transform = `translateX(${nextX}px)`;
      }
    });

    const finishSwipe = (e) => {
      if (!activeSwipe || e.pointerId !== activeSwipe.pointerId) return;
      const swipe = activeSwipe;
      activeSwipe = null;

      if (swipe.axis !== 'x') return;
      suppressNextTapUntil = Date.now() + 260;
      swipe.wrap.classList.remove('is-swiping');

      if (swipe.currentX <= -122) {
        swipe.fg.style.transform = 'translateX(-100%)';
        setTimeout(() => {
          deleteMemo(swipe.memoId);
        }, 120);
      } else if (swipe.currentX <= -36) {
        swipe.wrap.classList.add('is-open');
        swipe.fg.style.transform = 'translateX(-76px)';
      } else {
        swipe.wrap.classList.remove('is-open');
        swipe.fg.style.transform = '';
      }
    };

    mainEl?.addEventListener('pointerup', finishSwipe);
    mainEl?.addEventListener('pointercancel', finishSwipe);

    document.getElementById('app-shell').addEventListener('click', (e) => {
      if (Date.now() < suppressNextTapUntil) return;
      if (
        (state.attachMenuOpen || state.editAttachMenuOpen) &&
        !e.target.closest('.composer-attach-menu') &&
        !e.target.closest('.composer-attach-btn')
      ) {
        state.attachMenuOpen = false;
        state.editAttachMenuOpen = false;
        render();
      }
      const target = e.target.closest('[data-action]');
      if (!target) return;

      const action = target.dataset.action;
      const memoId = target.dataset.memoId;

      switch (action) {
        case 'scroll-to-top': {
          document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
          break;
        }
        case 'toggle-range-picker': {
          state.rangePickerOpen = !state.rangePickerOpen;
          state.attachMenuOpen = false;
          render();
          break;
        }
        case 'set-quick-range': {
          const days = Number(target.dataset.days || 1);
          const baseKey = state.activeTab === 'all' ? (state.selectedDayKey || toDayKey(new Date())) : toDayKey(new Date());
          if (days > 0) {
            state.draftEndDayKey = addDaysToDayKey(baseKey, days);
            state.rangePickerOpen = false;
            render();
          }
          break;
        }
        case 'clear-draft-range': {
          state.draftEndDayKey = null;
          state.rangePickerOpen = false;
          render();
          break;
        }
        case 'toggle-edit-range-picker': {
          state.editRangePickerOpen = !state.editRangePickerOpen;
          state.editAttachMenuOpen = false;
          render();
          break;
        }
        case 'set-edit-quick-range': {
          const days = Number(target.dataset.days || 1);
          const memo = state.memos.find((m) => m.id === (memoId || state.editingMemoID));
          if (memo && days > 0) {
            memo.endDayKey = addDaysToDayKey(toDayKey(memo.createdAt), days);
            state.editRangePickerOpen = false;
            saveMemos();
            render();
          }
          break;
        }
        case 'clear-edit-range': {
          const memo = state.memos.find((m) => m.id === (memoId || state.editingMemoID));
          if (memo) {
            memo.endDayKey = null;
            state.editRangePickerOpen = false;
            saveMemos();
            render();
          }
          break;
        }
        case 'toggle-attach-menu': {
          state.attachMenuOpen = !state.attachMenuOpen;
          state.editAttachMenuOpen = false;
          render();
          break;
        }
        case 'toggle-edit-attach-menu': {
          state.editAttachMenuOpen = !state.editAttachMenuOpen;
          state.attachMenuOpen = false;
          render();
          break;
        }
        case 'pick-memo-photo': {
          state.attachMenuOpen = false;
          state.photoPickTarget = 'composer';
          render();
          document.getElementById('memo-photo-input')?.click();
          break;
        }
        case 'pick-edit-memo-photo': {
          state.editAttachMenuOpen = false;
          state.photoPickTarget = 'edit';
          render();
          document.getElementById('memo-photo-input')?.click();
          break;
        }
        case 'add-edit-memo-link': {
          state.editAttachMenuOpen = false;
          const memo = state.memos.find((m) => m.id === (memoId || state.editingMemoID));
          if (!memo) {
            render();
            break;
          }
          if (!Array.isArray(memo.links)) memo.links = [];
          if (memo.links.length >= 4) {
            render();
            showToast('한 기록당 링크는 최대 4개까지 추가할 수 있어요.');
            break;
          }
          const rawUrl = prompt('첨부할 링크 주소를 입력하세요 (예: https://...)');
          if (rawUrl && rawUrl.trim()) {
            const parsed = normalizeLinkInput(rawUrl);
            if (!parsed) {
              showToast('올바른 링크 주소를 입력해 주세요.');
            } else {
              memo.links.push(parsed);
              saveMemos();
            }
          }
          render();
          break;
        }
        case 'add-draft-link': {
          state.attachMenuOpen = false;
          if (state.draftLinks.length >= 4) {
            render();
            showToast('한 기록당 링크는 최대 4개까지 추가할 수 있어요.');
            break;
          }
          const rawUrl = prompt('첨부할 링크 주소를 입력하세요 (예: https://...)');
          if (rawUrl && rawUrl.trim()) {
            const parsed = normalizeLinkInput(rawUrl);
            if (!parsed) {
              showToast('올바른 링크 주소를 입력해 주세요.');
            } else {
              state.draftLinks.push(parsed);
            }
          }
          render();
          break;
        }
        case 'remove-draft-photo': {
          const pid = target.dataset.photoId;
          state.draftPhotos = state.draftPhotos.filter((p) => p.id !== pid);
          render();
          break;
        }
        case 'remove-draft-link': {
          const lid = target.dataset.linkId;
          state.draftLinks = state.draftLinks.filter((l) => l.id !== lid);
          render();
          break;
        }
        case 'remove-memo-photo': {
          const pid = target.dataset.photoId;
          const memo = state.memos.find((m) => m.id === memoId);
          if (memo && Array.isArray(memo.photos)) {
            memo.photos = memo.photos.filter((p) => p.id !== pid);
            saveMemos();
            render();
          }
          break;
        }
        case 'remove-memo-link': {
          const lid = target.dataset.linkId;
          const memo = state.memos.find((m) => m.id === memoId);
          if (memo && Array.isArray(memo.links)) {
            memo.links = memo.links.filter((l) => l.id !== lid);
            saveMemos();
            render();
          }
          break;
        }
        case 'open-photo-lightbox': {
          const pid = target.dataset.photoId;
          if (pid && PhotoStore.get(pid)) {
            const memo = state.memos.find((m) => m.id === memoId);
            const ids = memo && Array.isArray(memo.photos)
              ? memo.photos.map((p) => p.id).filter((id) => Boolean(PhotoStore.get(id)))
              : [pid];
            const idx = Math.max(0, ids.indexOf(pid));
            state.lightboxPhotoIds = ids.length ? ids : [pid];
            state.lightboxIndex = idx;
            state.lightboxPhotoId = state.lightboxPhotoIds[idx];
            renderPhotoLightbox();
          }
          break;
        }
        case 'lightbox-prev': {
          stepLightboxPhoto(-1);
          break;
        }
        case 'lightbox-next': {
          stepLightboxPhoto(1);
          break;
        }
        case 'close-photo-lightbox': {
          const lbBackdrop = document.querySelector('.photo-lightbox-backdrop');
          if (lbBackdrop && lbBackdrop.dataset.justDragged === '1') break;
          closeLightbox();
          break;
        }
        case 'open-external-link': {
          // Allow native <a> navigation without triggering parent start-edit
          break;
        }
        case 'toggle-sheet-checks-collapse': {
          state.collapseSheetChecklists = !state.collapseSheetChecklists;
          render();
          break;
        }
        case 'toggle-show-completed-checks': {
          state.showCompletedChecks = !state.showCompletedChecks;
          render();
          break;
        }
        case 'toggle-check': {
          toggleChecklistItem(memoId, target.dataset.itemId);
          break;
        }
        case 'dismiss-check': {
          dismissChecklistItem(memoId, target.dataset.itemId);
          break;
        }
        case 'start-edit': {
          const wrap = target.closest('.entry-swipe-wrap');
          if (wrap && wrap.classList.contains('is-open')) {
            closeAllSwipes();
            break;
          }
          closeAllSwipes();
          const memo = state.memos.find((m) => m.id === memoId);
          if (memo) {
            state.editingMemoID = memo.id;
            state.editingText = memo.content;
            state.editAttachMenuOpen = false;
            state.editRangePickerOpen = false;
            render();
          }
          break;
        }
        case 'swipe-delete-memo': {
          deleteMemo(memoId);
          break;
        }
        case 'clear-search': {
          state.searchQuery = '';
          render();
          document.getElementById('all-search-input')?.focus();
          break;
        }
        case 'open-pending-todos': {
          state.activeTab = 'dormant';
          state.editingMemoID = null;
          render();
          document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
          break;
        }
        case 'open-memory-popup': {
          openMemoryPopup();
          break;
        }
        case 'expand-memory-banner': {
          const targetId = memoId || state.memoryBannerMemoId;
          dismissMemoryBanner();
          if (targetId && state.memos.some((m) => m.id === targetId)) {
            state.memoryPopupMemoId = targetId;
            renderMemoryModal();
          }
          break;
        }
        case 'dismiss-memory-banner': {
          dismissMemoryBanner();
          break;
        }
        case 'rotate-memory-popup': {
          openMemoryPopup(state.memoryPopupMemoId);
          break;
        }
        case 'close-memory-popup': {
          closeMemoryPopup();
          break;
        }
        case 'close-memory-popup-backdrop': {
          if (e.target === target) {
            closeMemoryPopup();
          }
          break;
        }
        case 'jump-from-memory-popup': {
          const memo = state.memos.find((m) => m.id === memoId);
          closeMemoryPopup();
          if (memo) openMemoInPaperSheet(memo);
          break;
        }
        case 'cancel-edit': {
          state.editingMemoID = null;
          state.editingText = '';
          state.editAttachMenuOpen = false;
          state.editRangePickerOpen = false;
          render();
          break;
        }
        case 'save-edit': {
          updateMemo(memoId, state.editingText);
          break;
        }
        case 'convert-memo-to-check': {
          convertMemoToChecklist(memoId);
          break;
        }
        case 'prompt-manual-check': {
          const val = prompt('체크박스에 추가할 할 일을 입력하세요:');
          if (val && val.trim()) {
            addManualChecklistItem(memoId, val);
          }
          break;
        }
        case 'remove-edit-check': {
          removeEditChecklistItem(memoId, target.dataset.itemId);
          break;
        }
        case 'delete-memo': {
          if (confirm('이 기록을 지울까요?')) {
            deleteMemo(memoId);
          }
          break;
        }
        case 'select-day': {
          const clickedKey = target.dataset.dayKey;
          if (!clickedKey) break;

          // If user is currently picking an end date on the calendar, apply it directly!
          if (state.rangePickerOpen && state.activeTab === 'all') {
            const startKey = state.selectedDayKey || toDayKey(new Date());
            if (clickedKey > startKey) {
              state.draftEndDayKey = clickedKey;
              state.rangePickerOpen = false;
              render();
              showToast(`${formatDayRangeBadge(startKey, clickedKey)} 기간을 선택했어요.`);
              break;
            } else if (clickedKey < startKey) {
              state.selectedDayKey = clickedKey;
              state.draftEndDayKey = startKey;
              state.rangePickerOpen = false;
              render();
              showToast(`${formatDayRangeBadge(clickedKey, startKey)} 기간을 선택했어요.`);
              break;
            } else {
              state.draftEndDayKey = null;
              state.rangePickerOpen = false;
              render();
              break;
            }
          }

          state.selectedDayKey = clickedKey;
          const selDate = parseDayKey(state.selectedDayKey);
          state.calendarMonth = new Date(selDate.getFullYear(), selDate.getMonth(), 1);
          state.editingMemoID = null;
          state.editRangePickerOpen = false;
          state.editAttachMenuOpen = false;
          state.rangePickerOpen = false;
          if (state.draftEndDayKey && state.draftEndDayKey <= state.selectedDayKey) {
            state.draftEndDayKey = null;
          }
          render();
          break;
        }
        case 'prev-month': {
          state.calendarMonth = new Date(
            state.calendarMonth.getFullYear(),
            state.calendarMonth.getMonth() - 1,
            1
          );
          render();
          break;
        }
        case 'next-month': {
          state.calendarMonth = new Date(
            state.calendarMonth.getFullYear(),
            state.calendarMonth.getMonth() + 1,
            1
          );
          render();
          break;
        }
        case 'toggle-cal-mode': {
          state.calendarViewMode = state.calendarViewMode === 'schedule' ? 'compact' : 'schedule';
          render();
          break;
        }
        case 'set-lib-mode': {
          state.librarianMode = target.dataset.mode;
          render();
          break;
        }
        case 'focus-graph-node': {
          if (memoId) {
            state.selectedGraphMemoId = memoId;
            updateGraphDrawer();
            ThoughtGraph.focusNode(memoId);
          }
          break;
        }
        case 'graph-zoom-in': {
          ThoughtGraph.zoomBy(1.24);
          break;
        }
        case 'graph-zoom-out': {
          ThoughtGraph.zoomBy(0.8);
          break;
        }
        case 'graph-reset': {
          ThoughtGraph.resetView();
          break;
        }
        case 'run-librarian': {
          runLibrarianClustering();
          break;
        }
        case 'test-gemini': {
          testGeminiConnection();
          break;
        }
        case 'jump-memo': {
          const memo = state.memos.find((m) => m.id === memoId);
          if (memo) openMemoInPaperSheet(memo);
          break;
        }
        case 'select-theme': {
          const nextTheme = target.dataset.themeId;
          if (nextTheme && THEME_OPTIONS.some((t) => t.id === nextTheme)) {
            state.settings.themeId = nextTheme;
            saveSettings();
            render();
            const chosen = THEME_OPTIONS.find((t) => t.id === nextTheme);
            showToast(`'${chosen.label}' 테마를 적용했어요.`);
          }
          break;
        }
        case 'reset-fonts': {
          state.settings = {
            ...DEFAULT_SETTINGS,
            themeId: state.settings.themeId || DEFAULT_SETTINGS.themeId
          };
          saveSettings();
          render();
          showToast('글꼴 설정을 기본값으로 되돌렸어요.');
          break;
        }
        case 'copy-share-link': {
          copySettingsShareLink();
          break;
        }
        case 'export-backup': {
          exportBackupJson();
          break;
        }
        case 'import-backup': {
          document.getElementById('import-file-input')?.click();
          break;
        }
        case 'clear-guide-memos': {
          clearGuideMemos();
          break;
        }
        case 'show-guide': {
          showOnboardingGuide();
          break;
        }
        case 'load-sample': {
          loadSampleMemos();
          break;
        }
        case 'clear-sample-memos': {
          clearSampleMemos();
          break;
        }
        case 'clear-all': {
          if (confirm('저장된 모든 기록을 삭제할까요? 이 작업은 되돌릴 수 없습니다.')) {
            state.memos = [];
            state.lastDeleted = null;
            state.searchQuery = '';
            state.draftText = '';
            state.dateDraftText = '';
            state.draftPhotos = [];
            state.draftLinks = [];
            state.attachMenuOpen = false;
            state.lightboxPhotoId = null;
            state.editingMemoID = null;
            dismissMemoryBanner();
            closeMemoryPopup();
            renderPhotoLightbox();
            PhotoStore.clearAll();
            saveMemos();
            render();
            showToast('모든 기록을 비웠어요.');
          }
          break;
        }
      }
    });

    document.getElementById('import-file-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) importBackupFile(file);
      e.target.value = '';
    });

    document.getElementById('memo-photo-input')?.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handlePhotoFilesSelected(e.target.files);
      }
      e.target.value = '';
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkDayRollover();
      }
    });

    setInterval(checkDayRollover, 30000);

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        syncViewportHeight();
        if (document.body.classList.contains('is-composing')) {
          scrollComposerAboveKeyboard();
        }
      });
    }

    document.querySelector('.brand-lockup')?.addEventListener('click', () => {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  function updateScrollTopButton() {
    const row = document.getElementById('scroll-top-row');
    const mainEl = document.getElementById('main-content');
    if (!row || !mainEl) return;
    const isScrolledDown = mainEl.scrollTop > 36;
    row.classList.toggle('is-hidden', !isScrolledDown);
  }

  function syncViewportHeight() {
    if (document.body.classList.contains('is-composing') && window.visualViewport) {
      document.documentElement.style.setProperty('--app-height', `${window.visualViewport.height}px`);
    } else {
      document.documentElement.style.removeProperty('--app-height');
    }
  }

  function scrollComposerAboveKeyboard() {
    if (!document.body.classList.contains('is-composing')) return;
    syncViewportHeight();
    window.scrollTo(0, 0);
    const mainEl = document.getElementById('main-content');
    if (mainEl) {
      mainEl.scrollTop = mainEl.scrollHeight;
    }
  }

  // MARK: - Boot

  function copySettingsShareLink() {
    const url = new URL(window.location.href.split('?')[0]);
    url.searchParams.set('tm', state.settings.themeId || DEFAULT_SETTINGS.themeId);
    url.searchParams.set('sf', state.settings.systemFontId);
    url.searchParams.set('ss', String(state.settings.systemFontSize));
    url.searchParams.set('wf', state.settings.writingFontId);
    url.searchParams.set('ws', String(state.settings.writingFontSize));
    url.searchParams.set('gm', state.settings.geminiModel);
    const shareUrl = url.toString();

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl)
        .then(() => showToast('내 세팅이 담긴 공유 링크를 복사했어요!'))
        .catch(() => prompt('아래 링크를 복사해 공유하세요:', shareUrl));
    } else {
      prompt('아래 링크를 복사해 공유하세요:', shareUrl);
    }
  }

  function init() {
    loadState();

    const params = new URLSearchParams(window.location.search);
    let appliedSharedSettings = false;
    const tm = params.get('tm');
    const sf = params.get('sf');
    const ss = Number(params.get('ss'));
    const wf = params.get('wf');
    const ws = Number(params.get('ws'));
    const gm = params.get('gm');

    if (tm && THEME_OPTIONS.some((t) => t.id === tm)) {
      state.settings.themeId = tm;
      appliedSharedSettings = true;
    }

    if (sf && FONT_OPTIONS.some((f) => f.id === sf)) {
      state.settings.systemFontId = sf;
      appliedSharedSettings = true;
    }
    if (ss >= 11 && ss <= 20) {
      state.settings.systemFontSize = ss;
      appliedSharedSettings = true;
    }
    if (wf && FONT_OPTIONS.some((f) => f.id === wf)) {
      state.settings.writingFontId = wf;
      appliedSharedSettings = true;
    }
    if (ws >= 11 && ws <= 20) {
      state.settings.writingFontSize = ws;
      appliedSharedSettings = true;
    }
    if (gm && GEMINI_MODELS.some((m) => m.id === gm)) {
      state.settings.geminiModel = gm;
      appliedSharedSettings = true;
    }
    if (appliedSharedSettings) {
      saveSettings();
    }

    applyTypographyVars();
    bindGlobalEvents();

    if (params.get('compose') === '1') {
      state.activeTab = 'today';
      state.pendingFocusComposer = true;
    }

    let swReloading = false;
    render();
    PhotoStore.loadAll().then(() => {
      if (state.memos.some((m) => m.photos && m.photos.length > 0)) {
        render();
      }
    });
    if (params.get('compose') !== '1') {
      setTimeout(() => {
        if (!swReloading) maybeAutoOpenMemoryPopup();
      }, 950);
    }

    if ('serviceWorker' in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !swReloading) {
          swReloading = true;
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
