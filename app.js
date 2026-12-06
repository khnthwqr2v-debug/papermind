(() => {
  'use strict';

  const STORAGE_KEYS = {
    memos: 'papermind_web_memos_v1',
    settings: 'papermind_web_settings_v1',
    geminiKey: 'papermind_web_gemini_key_v1',
    clusters: 'papermind_web_clusters_v1',
    ignoredTodos: 'papermind_web_ignored_todos_v1',
    onboardingDone: 'papermind_web_onboarding_done_v1'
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
      id: 'system-sans',
      label: '시스템 기본 (산세리프)',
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
    },
    {
      id: 'system-mono',
      label: '고정폭 (Monospace)',
      stack: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'
    }
  ];

  const DEFAULT_SETTINGS = {
    systemFontId: 'system-sans',
    systemFontSize: 14,
    writingFontId: 'system-sans',
    writingFontSize: 14,
    geminiModel: 'gemini-4-hydrogen'
  };

  const GEMINI_MODELS = [
    { id: 'gemini-4-hydrogen', label: 'Gemini 4 하이드로젠 (고성능)' },
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (추천 · 안정)' },
    { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (가벼움)' }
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
      '해야지', '할 것', '할것', '할 일', '할일', '잊지 말기', '잊지말기', '까먹지 말기'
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
      preferredModel || 'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-2.5-flash'
    ].filter(Boolean);
    const modelsToTry = [...new Set(candidates)];

    const attemptErrors = [];
    for (const modelId of modelsToTry) {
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
          continue;
        }
        try {
          const parsed = JSON.parse(rawText);
          state.workingGeminiModel = modelId;
          return { parsed, usedModel: modelId };
        } catch (parseErr) {
          attemptErrors.push(`${modelId}: JSON 오류(${parseErr.message})`);
          continue;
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
      '사용자가 두서없이 적은 모든 메모를 다음 두 가지 방식으로 정리해 주세요.',
      '',
      `1) classifications: 모든 메모를 빠짐없이 다음 분류 중 가장 어울리는 하나로 분류하세요. 가능한 분류: [${categoryList}]`,
      '   - \'투두리스트\'는 완료하면 끝나는 단발성 실행 과제(예: 두부 사기, 치과 예약), \'체크리스트\'는 준비물/점검 목록 또는 반복 루틴으로 구분하세요.',
      '   - \'성찰\', \'일기\', \'아이디어\'는 \'매일\'이나 \'~만들기\'가 들어가도 절대 체크리스트/투두로 오분류하지 마세요.',
      '2) groups: 내용과 맥락이 통하는 메모끼리 2~6개의 주제 그룹으로 묶고 제목과 한 줄 요약을 작성하세요.',
      '',
      '반드시 아래 JSON 형식으로만 응답하세요 (memoIDs에는 m1, m2 같은 짧은 ID를 그대로 넣으세요):',
      '{"groups":[{"themeTitle":"주제 이름","summary":"핵심 요약 한 줄","categoryTag":"대표 분류","memoIDs":["m1"]}],"classifications":[{"memoID":"m1","category":"투두리스트"}]}',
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

    return { groups, classifications: classMap, usedLocal: false, usedModel };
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

  const state = {
    activeTab: 'today',
    draftText: '',
    memos: [],
    ignoredTodoPhrases: [],
    settings: { ...DEFAULT_SETTINGS },
    geminiKey: '',
    workingGeminiModel: '',
    clusters: [],
    librarianMode: 'mindMap',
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
    selectedDayKey: toDayKey(new Date()),
    currentDayKey: toDayKey(new Date()),
    pendingFocusComposer: false
  };

  // MARK: - Persistence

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
        if (c.isCompleted || c.source === 'gemini') return true;
        if (ignoredSet.has(c.title)) return false;
        return ActionParser.isActionClause(c.title);
      });
    }

    const fallbackCat = MemoClassifier.classify(content, checklists);
    const cat = !m.migratedV2 ? fallbackCat : (m.internalCategory || m.aiCategory || fallbackCat);
    return {
      id: m.id || generateId(),
      content,
      createdAt: m.createdAt || new Date().toISOString(),
      lastViewedAt: m.lastViewedAt || m.createdAt || new Date().toISOString(),
      aiCategory: !m.migratedV2 ? fallbackCat : (m.aiCategory || cat),
      internalCategory: cat,
      categorySource: m.categorySource || 'local',
      checklistItems: checklists,
      migratedV2: true,
      isGuide: Boolean(m.isGuide)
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

    root.style.setProperty('--sys-font', sysFont.stack);
    root.style.setProperty('--sys-size', `${state.settings.systemFontSize}px`);
    root.style.setProperty('--write-font', writeFont.stack);
    root.style.setProperty('--write-size', `${state.settings.writingFontSize}px`);
  }

  function refreshLocalOrganization() {
    if (state.memos.length === 0) {
      state.clusters = [];
      safeSet(STORAGE_KEYS.clusters, '[]');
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

    const hasGeminiClusters = state.clusters.length > 0 && state.clusters.some((g) => g.source === 'gemini');
    if (hasGeminiClusters) {
      const validIds = new Set(state.memos.map((m) => m.id));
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

    safeSet(STORAGE_KEYS.clusters, JSON.stringify(state.clusters));
    ensureValidSelectedCategory();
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
        const filtered = analysis.todos.filter((t) => !ignoredSet.has(t));
        target.checklistItems = filtered.map((t) => ({
          id: generateId(),
          title: t,
          isCompleted: prevDone.get(t) || false,
          source: 'gemini'
        }));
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
    if (!cleaned) return;

    const now = customDate ? new Date(customDate) : new Date();
    const ignoredSet = new Set(state.ignoredTodoPhrases);
    const checklists = ActionParser.extractChecklists(cleaned, ignoredSet);
    const category = MemoClassifier.classify(cleaned, checklists);
    const memoId = generateId();

    const memo = {
      id: memoId,
      content: cleaned,
      createdAt: now.toISOString(),
      lastViewedAt: now.toISOString(),
      aiCategory: category,
      internalCategory: category,
      categorySource: 'local',
      checklistItems: checklists,
      migratedV2: true
    };

    state.memos.push(memo);
    state.draftText = '';
    document.body.classList.remove('is-composing');
    document.documentElement.style.removeProperty('--app-height');
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    saveMemos();
    render();
    const mainEl = document.getElementById('main-content');
    if (mainEl) {
      mainEl.scrollTo({ top: mainEl.scrollHeight, behavior: 'smooth' });
      setTimeout(updateScrollTopButton, 120);
    }

    enrichMemoWithGemini(memoId, cleaned, 'Gemini AI가 문맥과 할 일을 정확히 정리했어요.');
  }

  function updateMemo(memoId, newText) {
    const cleaned = KoreanSpellHelper.quickFix(newText);
    if (!cleaned) return;

    const memo = state.memos.find((m) => m.id === memoId);
    if (!memo) return;

    const ignoredSet = new Set(state.ignoredTodoPhrases);
    const prevMap = new Map(memo.checklistItems.map((i) => [i.title, i.isCompleted]));
    const nextItems = ActionParser.extractChecklists(cleaned, ignoredSet).map((item) => ({
      ...item,
      isCompleted: prevMap.get(item.title) || false
    }));

    const category = MemoClassifier.classify(cleaned, nextItems);
    memo.content = cleaned;
    memo.lastViewedAt = new Date().toISOString();
    memo.checklistItems = nextItems;
    memo.internalCategory = category;
    memo.aiCategory = category;
    memo.categorySource = 'local';
    memo.isGuide = false;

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

    if (item.title && !state.ignoredTodoPhrases.includes(item.title)) {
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
    showToast('할 일에서 빼고 다음부터 참고할게요.');
  }

  function markMemoReviewed(memoId) {
    const memo = state.memos.find((m) => m.id === memoId);
    if (!memo) return;
    memo.lastViewedAt = new Date().toISOString();
    saveMemos();
    render();
    showToast('오늘 다시 확인한 기록으로 옮겼어요.');
  }

  function openMemoInPaperSheet(memo) {
    state.editingMemoID = null;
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
    safeSet(STORAGE_KEYS.memos, JSON.stringify(state.memos));
    safeSet(STORAGE_KEYS.clusters, JSON.stringify(state.clusters));
    ensureValidSelectedCategory();
  }

  function createOnboardingMemos() {
    const now = new Date();
    const todayFloor = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayMinutesAgo = (mins) =>
      new Date(Math.max(todayFloor, now.getTime() - mins * 60 * 1000)).toISOString();

    const guideDrafts = [
      {
        content:
          '오늘 한 장에 오신 걸 환영해요! 두서없이 적어 내려가도 괜찮아요. 할 일과 주제별 정리는 오늘 한 장이 해드릴게요.\n위 동그라미를 눌러 체크박스를 직접 체험해 보고, 아래 세팅을 따라 나만의 종이 메모장을 맞춰 보세요.',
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
          "아이폰에서는 일반 Safari와 '홈 화면에 추가' 앱의 기록이 따로 저장돼요. 먼저 홈 화면에 추가해 둔 뒤 기록하면 안전해요.\n다 읽은 안내 메모는 왼쪽으로 슬라이드(←)하거나 눌러서 지울 수 있고, 아래 입력 칸에 오늘의 첫 생각을 바로 이어 적을 수 있어요.",
        createdAt: todayMinutesAgo(1),
        lastViewedAt: todayMinutesAgo(1),
        isGuide: true,
        migratedV2: true,
        checklistItems: [
          { title: '설정 탭에서 글자체·크기 취향대로 고르기', isCompleted: false, source: 'local' },
          { title: '(선택) 설정에서 무료 Gemini API 키로 AI 사서 켜기', isCompleted: false, source: 'local' }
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
    const now = new Date();
    const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
    const daysAgo = (d) => new Date(now.getTime() - d * 24 * 3600 * 1000).toISOString();

    const samples = [
      {
        content: '오전 산책길에 생각난 앱 디자인 컨셉. 종이 질감이 살아있으면 매일 열고 싶어질 것 같다.',
        createdAt: hoursAgo(4),
        lastViewedAt: hoursAgo(4)
      },
      {
        content: '집 들어가면서 두부 사기. 내일 아침 영양제 챙겨 먹기. 세탁소 들르기.',
        createdAt: hoursAgo(2),
        lastViewedAt: hoursAgo(2)
      },
      {
        content: '아이디어: 잠금 화면에서 바로 한 줄 메모를 남길 수 있는 단축어 연결하기.',
        createdAt: daysAgo(2),
        lastViewedAt: daysAgo(2)
      },
      {
        content: '요즘 너무 급하게만 달린 것 같아 아쉬웠다. 매일 10분이라도 천천히 하루를 돌아보는 성찰의 시간을 갖고 싶다.',
        createdAt: daysAgo(3),
        lastViewedAt: daysAgo(3)
      },
      {
        content: '외출 전 점검 체크리스트: 지갑 챙기기, 차 키 확인하기, 보조배터리 넣기',
        createdAt: daysAgo(5),
        lastViewedAt: daysAgo(5)
      },
      {
        content: '엄마 생신 선물 미리 알아보기',
        createdAt: daysAgo(9),
        lastViewedAt: daysAgo(9)
      }
    ];

    state.memos = samples.map((s) => normalizeMemo(s));
    saveMemos();
    render();
    showToast('예시 기록 6개를 불러왔어요.');
  }

  function exportBackupJson() {
    const payload = {
      app: '오늘 한 장 (PaperMindWeb)',
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      memos: state.memos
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
        state.memos = list.map(normalizeMemo);
        if (parsed.settings) {
          state.settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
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
          return `
            ${divider}
            <div class="entry-edit-box">
              <textarea id="inline-edit-input" class="entry-edit-textarea">${escapeHtml(state.editingText)}</textarea>
              <div class="entry-edit-buttons" style="justify-content:space-between;">
                <button type="button" class="icon-btn danger" data-action="delete-memo" data-memo-id="${escapeHtml(entry.id)}">지우기</button>
                <div style="display:flex; gap:8px;">
                  <button type="button" class="btn-secondary" data-action="cancel-edit">취소</button>
                  <button type="button" class="btn-primary" data-action="save-edit" data-memo-id="${escapeHtml(entry.id)}">저장</button>
                </div>
              </div>
            </div>
          `;
        }
        return `
          ${divider}
          <div class="entry-swipe-wrap" data-memo-id="${escapeHtml(entry.id)}">
            <div class="entry-swipe-bg">
              <button type="button" class="entry-swipe-delete-btn" data-action="swipe-delete-memo" data-memo-id="${escapeHtml(entry.id)}">지우기</button>
            </div>
            <article class="entry-item entry-tappable entry-swipe-fg" data-action="start-edit" data-memo-id="${escapeHtml(entry.id)}">
              <div class="entry-time-subtle">${escapeHtml(formatKoreanTime(entry.createdAt))}${entry.isGuide ? ' · 시작 가이드' : ''}</div>
              <div class="writing-text">${escapeHtml(entry.content)}</div>
            </article>
          </div>
        `;
      })
      .join('');

    const hasGuideMemos = sorted.some((m) => m.isGuide);

    return `
      <section class="paper-surface sheet-card">
        <div class="sheet-header">
          <h2 class="sheet-title">${escapeHtml(title)}</h2>
          <div class="sheet-header-meta">
            ${hasGuideMemos ? '<button type="button" class="sheet-mini-toggle" data-action="clear-guide-memos">가이드 비우기</button>' : ''}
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
    const todayEntries = state.memos.filter((m) => isToday(m.createdAt));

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
        <div class="empty-sub">두서없이 적어 내려가도 괜찮아요. 할 일과 주제별 정리는 오늘 한 장이 해드릴게요.</div>
        ${sampleAction}
      </section>
    `;
  }

  function renderTodayComposerSlot() {
    const todayEntries = state.memos.filter((m) => isToday(m.createdAt));
    const scrollTopHtml = todayEntries.length > 0
      ? `
        <div id="scroll-top-row" class="scroll-top-row is-hidden">
          <button type="button" class="scroll-top-mini" data-action="scroll-to-top" aria-label="맨 위로 올라가기" title="맨 위로">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>
          </button>
        </div>
      `
      : '';

    return `
      <div class="composer-dock">
        ${scrollTopHtml}
        <section class="paper-surface composer-card">
          <div class="composer-inline-row">
            <textarea
              id="composer-input"
              class="composer-textarea"
              rows="1"
              enterkeyhint="enter"
              placeholder="오늘의 종이에 이어서 적기..."
            >${escapeHtml(state.draftText)}</textarea>
            <button type="button" id="btn-submit-memo" class="btn-primary composer-submit-btn" ${state.draftText.trim() ? '' : 'disabled'}>기록</button>
          </div>
          <div class="composer-foot">
            <span class="composer-hint">${escapeHtml(formatKoreanDate(new Date()))} · 오늘의 종이 아래로 차곡차곡 이어집니다</span>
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

    const recordDays = new Set(state.memos.map((m) => toDayKey(m.createdAt)));
    const todayKey = toDayKey(new Date());

    let cellsHtml = '';
    for (let i = 0; i < startWeekday; i++) {
      cellsHtml += '<div></div>';
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSel = key === state.selectedDayKey;
      const isT = key === todayKey;
      const hasRec = recordDays.has(key);
      cellsHtml += `
        <button type="button" class="cal-day ${isSel ? 'selected' : ''} ${isT ? 'today' : ''}" data-action="select-day" data-day-key="${key}">
          <span>${d}</span>
          ${hasRec ? '<span class="cal-dot"></span>' : '<span style="height:5px;"></span>'}
        </button>
      `;
    }

    const selectedEntries = state.memos.filter((m) => toDayKey(m.createdAt) === state.selectedDayKey);
    const selectedDateObj = parseDayKey(state.selectedDayKey);

    const calendarHtml = `
      <section class="plain-card calendar-card">
        <div class="cal-header">
          <button type="button" class="cal-nav-btn" data-action="prev-month" aria-label="이전 달">‹</button>
          <span class="sys-title">${year}년 ${month + 1}월</span>
          <button type="button" class="cal-nav-btn" data-action="next-month" aria-label="다음 달">›</button>
        </div>
        <div class="cal-weekdays">
          <div class="cal-weekday">일</div><div class="cal-weekday">월</div><div class="cal-weekday">화</div>
          <div class="cal-weekday">수</div><div class="cal-weekday">목</div><div class="cal-weekday">금</div><div class="cal-weekday">토</div>
        </div>
        <div class="cal-grid">${cellsHtml}</div>
      </section>
    `;

    const sheetHtml = selectedEntries.length
      ? renderDailyPaperSheet(selectedEntries, { date: selectedDateObj })
      : `
        <section class="plain-card empty-card">
          <div class="empty-title">${escapeHtml(formatKoreanDate(selectedDateObj, true))}</div>
          <div class="empty-sub">이 날에는 아직 작성된 종이가 없어요.</div>
        </section>
      `;

    return calendarHtml + sheetHtml;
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

  function renderMindMapHtml() {
    const rx = 35;
    const ry = 36;
    const cx = 50;
    const cy = 50;
    const activeMemos = state.memos.filter(isActiveLibrarianMemo);

    const nodes = CATEGORIES.map((cat, idx) => {
      const angle = (idx / CATEGORIES.length) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;
      const count = activeMemos.filter((m) => m.internalCategory === cat).length;
      const isSelected = state.selectedCategory === cat;
      return { cat, x, y, count, isSelected };
    });

    const linesSvg = nodes
      .map((n) => {
        const stroke = n.isSelected
          ? 'rgba(217, 93, 57, 0.95)'
          : n.count > 0
            ? 'rgba(255, 255, 255, 0.28)'
            : 'rgba(255, 255, 255, 0.1)';
        const width = n.isSelected ? 2 : 1;
        return `<line x1="${cx}%" y1="${cy}%" x2="${n.x}%" y2="${n.y}%" stroke="${stroke}" stroke-width="${width}" />`;
      })
      .join('');

    const nodeButtons = nodes
      .map(
        (n) => `
        <button
          type="button"
          class="mindmap-node ${n.count > 0 ? 'has-items' : ''} ${n.isSelected ? 'selected' : ''}"
          style="left: ${n.x}%; top: ${n.y}%;"
          data-action="select-category"
          data-category="${escapeHtml(n.cat)}"
        >
          <span class="mindmap-node-dot"></span>
          <span>${escapeHtml(n.cat)}</span>
          ${n.count > 0 ? `<span style="opacity:.85;">${n.count}</span>` : ''}
        </button>
      `
      )
      .join('');

    return `
      <div class="mindmap-box">
        <svg class="mindmap-svg">${linesSvg}</svg>
        <div class="mindmap-center">
          <div class="mindmap-center-title">오늘 한 장</div>
          <div class="mindmap-center-count">${activeMemos.length}</div>
        </div>
        ${nodeButtons}
      </div>
    `;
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
    const headerHtml = `
      <section class="plain-card librarian-header">
        <div class="librarian-top">
          <h2 class="sys-title" style="margin:0;">AI 사서의 메모 서가</h2>
          <button type="button" class="btn-primary" style="padding:6px 12px; font-size:12px;" data-action="run-librarian" ${state.isClustering ? 'disabled' : ''}>
            ${state.isClustering ? '정리 중...' : '✨ AI 심화 정리'}
          </button>
        </div>
        <div class="sys-label">
          적은 즉시 투두·체크리스트·아이디어·성찰·일기·잡생각 등으로 자동 정리됩니다. 노드를 눌러 내용을 확인하고 바로 해결해 보세요.
        </div>
        <div class="segmented">
          <button type="button" class="seg-btn ${state.librarianMode === 'mindMap' ? 'active' : ''}" data-action="set-lib-mode" data-mode="mindMap">마인드맵</button>
          <button type="button" class="seg-btn ${state.librarianMode === 'themes' ? 'active' : ''}" data-action="set-lib-mode" data-mode="themes">주제별 묶음</button>
        </div>
      </section>
    `;

    const banners = [
      state.librarianStatus ? `<div class="status-banner">${escapeHtml(state.librarianStatus)}</div>` : '',
      state.librarianError ? `<div class="status-banner error">${escapeHtml(state.librarianError)}</div>` : ''
    ].join('');

    let bodyHtml = '';
    if (state.librarianMode === 'mindMap') {
      const catMemos = state.memos
        .filter((m) => isActiveLibrarianMemo(m) && m.internalCategory === state.selectedCategory)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const drawerHtml = `
        <section class="plain-card drawer-card">
          <div class="librarian-memo-top">
            <span class="tag-badge">${escapeHtml(state.selectedCategory)}</span>
            <span class="sys-label">${catMemos.length}개의 기록</span>
          </div>
          ${
            catMemos.length
              ? catMemos.map(renderLibrarianMemoRow).join('')
              : `<div class="sys-label" style="padding:8px 0;">${state.selectedCategory === '투두리스트' ? '남아 있는 미완료 할 일이 없어요.' : '이 분류에 해당하는 기록이 아직 없어요.'}</div>`
          }
        </section>
      `;

      bodyHtml = renderMindMapHtml() + drawerHtml;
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

  function getDormantMemos() {
    const now = new Date();
    return state.memos
      .filter((m) => daysBetween(m.lastViewedAt, now) >= 7)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  function renderDormantView() {
    const dormant = getDormantMemos();
    if (dormant.length === 0) {
      return `
        <section class="plain-card empty-card">
          <div class="empty-title">놓친 기록이 없어요</div>
          <div class="empty-sub">7일 이상 다시 열어보지 않은 기록이나 미완료 할 일이 여기에 조용히 모여요.</div>
        </section>
      `;
    }

    return `
      <div class="status-banner">일주일 이상 확인하지 않은 기록 ${dormant.length}개를 모았어요. 확인하거나 해당 날짜 종이로 돌아가 해결해 보세요.</div>
      ${dormant
        .map(
          (memo) => `
          <section class="paper-surface sheet-card">
            <div class="librarian-memo-top">
              <span class="tag-badge">${escapeHtml(memo.internalCategory)}</span>
              <span class="sys-label">${escapeHtml(formatKoreanDate(memo.createdAt, true))}</span>
            </div>
            ${memo.checklistItems.length > 0 ? '' : `<div class="writing-text">${escapeHtml(memo.content)}</div>`}
            ${
              memo.checklistItems.length
                ? `
                <div class="sheet-checklist-box">
                  ${memo.checklistItems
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
                : ''
            }
            <div style="display:flex; justify-content:flex-end; gap:8px;">
              <button type="button" class="btn-secondary" data-action="mark-reviewed" data-memo-id="${escapeHtml(memo.id)}">확인 완료</button>
              <button type="button" class="btn-primary" style="padding:6px 13px; font-size:12px;" data-action="jump-memo" data-memo-id="${escapeHtml(memo.id)}">이 종이로 이동</button>
            </div>
          </section>
        `
        )
        .join('')}
    `;
  }

  function renderSettingsView() {
    const fontOptsHtml = (selectedId) =>
      FONT_OPTIONS.map(
        (f) => `<option value="${escapeHtml(f.id)}" ${f.id === selectedId ? 'selected' : ''}>${escapeHtml(f.label)}</option>`
      ).join('');

    return `
      <section class="paper-surface sheet-card">
        <div class="sys-label" style="font-weight:700;">오늘의 종이 · ${escapeHtml(formatKoreanDate(new Date()))}</div>
        <div class="writing-text">오늘 적은 생각: 아무렇게나 적어도 AI 사서가 깔끔하게 정리해 줘서 마음이 편하다.</div>
      </section>

      <section class="plain-card settings-group">
        <h2 class="sys-title" style="margin:0;">글자체 &amp; 글자 크기</h2>

        <div class="settings-row">
          <div class="settings-inline">
            <label for="sel-sys-font" class="sys-label" style="font-weight:700; color:var(--ink);">시스템 글자체 (메뉴·제목)</label>
            <span id="lbl-sys-size" class="sys-label">${state.settings.systemFontSize}pt</span>
          </div>
          <select id="sel-sys-font" class="settings-select">${fontOptsHtml(state.settings.systemFontId)}</select>
          <input id="rng-sys-size" class="range-slider" type="range" min="11" max="19" step="1" value="${state.settings.systemFontSize}" />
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
          <button type="button" class="btn-secondary" style="color:var(--accent);" data-action="clear-all">전체 기록 비우기</button>
        </div>
      </section>

      <section class="plain-card settings-group">
        <h2 class="sys-title" style="margin:0;">아이폰 홈 화면 &amp; 단축어 팁</h2>
        <div class="sys-label" style="line-height:1.6;">
          • <strong>홈 화면 앱으로 쓰기</strong>: Safari 하단 공유 버튼 → <em>홈 화면에 추가</em><br/>
          • <strong>잠금 화면 바로 쓰기</strong>: 단축어 앱에서 <em>URL 열기</em>에 현재 주소 뒤에 <code>?compose=1</code>을 붙여 잠금 화면 위젯으로 두면 바로 입력 칸이 열립니다.
        </div>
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

    if (state.activeTab === 'today') {
      topActionsEl.innerHTML = `<button type="button" class="pill-action-btn" data-action="focus-composer">+ 빠른 쓰기</button>`;
    } else {
      topActionsEl.innerHTML = '';
    }

    document.querySelectorAll('.tab-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });

    const dormantCount = getDormantMemos().length;
    const badgeEl = document.getElementById('dormant-badge');
    if (dormantCount > 0) {
      badgeEl.textContent = dormantCount > 99 ? '99+' : String(dormantCount);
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
    if (composerSlotEl) {
      composerSlotEl.innerHTML = state.activeTab === 'today' ? renderTodayComposerSlot() : '';
    }
    updateScrollTopButton();

    if (state.activeTab === 'today') {
      const comp = document.getElementById('composer-input');
      const submitBtn = document.getElementById('btn-submit-memo');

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
          state.draftText = e.target.value;
          if (submitBtn) submitBtn.disabled = !state.draftText.trim();
          autoResizeComposer();
          if (document.body.classList.contains('is-composing')) {
            scrollComposerAboveKeyboard();
          }
        });

        comp.addEventListener('keydown', (e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && comp.value.trim()) {
            e.preventDefault();
            addMemo(comp.value);
          }
        });

        if (state.pendingFocusComposer) {
          state.pendingFocusComposer = false;
          setTimeout(() => comp.focus(), 60);
        }
      }

      if (submitBtn) {
        submitBtn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
        });
        submitBtn.addEventListener('click', () => {
          if (comp?.value.trim()) {
            addMemo(comp.value);
          }
        });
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
        state.searchQuery = e.target.value;
        if (clearBtn) clearBtn.classList.toggle('hidden', !state.searchQuery);
        if (bodyEl) bodyEl.innerHTML = renderAllRecordsBody();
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
      const target = e.target.closest('[data-action]');
      if (!target) return;

      const action = target.dataset.action;
      const memoId = target.dataset.memoId;

      switch (action) {
        case 'focus-composer': {
          const comp = document.getElementById('composer-input');
          comp?.focus();
          break;
        }
        case 'scroll-to-top': {
          document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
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
          const searchInp = document.getElementById('all-search-input');
          const clearBtn = document.getElementById('btn-clear-search');
          const bodyEl = document.getElementById('all-records-body');
          if (searchInp) searchInp.value = '';
          if (clearBtn) clearBtn.classList.add('hidden');
          if (bodyEl) bodyEl.innerHTML = renderAllRecordsBody();
          searchInp?.focus();
          break;
        }
        case 'cancel-edit': {
          state.editingMemoID = null;
          state.editingText = '';
          render();
          break;
        }
        case 'save-edit': {
          updateMemo(memoId, state.editingText);
          break;
        }
        case 'delete-memo': {
          if (confirm('이 기록을 지울까요?')) {
            deleteMemo(memoId);
          }
          break;
        }
        case 'select-day': {
          state.selectedDayKey = target.dataset.dayKey;
          state.editingMemoID = null;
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
        case 'set-lib-mode': {
          state.librarianMode = target.dataset.mode;
          render();
          break;
        }
        case 'select-category': {
          state.selectedCategory = target.dataset.category;
          render();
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
        case 'mark-reviewed': {
          markMemoReviewed(memoId);
          break;
        }
        case 'reset-fonts': {
          state.settings = { ...DEFAULT_SETTINGS };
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
        case 'clear-all': {
          if (confirm('저장된 모든 기록을 삭제할까요? 이 작업은 되돌릴 수 없습니다.')) {
            state.memos = [];
            state.lastDeleted = null;
            state.searchQuery = '';
            state.editingMemoID = null;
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
    const sf = params.get('sf');
    const ss = Number(params.get('ss'));
    const wf = params.get('wf');
    const ws = Number(params.get('ws'));
    const gm = params.get('gm');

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

    render();

    if ('serviceWorker' in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let swReloading = false;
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
