/*
 * 한글 타자 연습 - 전체 흐름
 *
 *   init()                     페이지를 열면 한 번 실행
 *     ↓ 모드 버튼 클릭
 *   selectMode()               연습 화면으로 전환
 *     ↓ 자리·낱말은 바로, 긴글은 글을 고르고 시작 버튼
 *   startCountdown()           3, 2, 1
 *     ↓
 *   startPractice()            기록을 0으로 하고 입력을 세기 시작
 *     ↓ 글쇠 입력
 *   handleJamoKey()            자리: 글쇠를 누를 때마다 채점
 *   handleTextSubmit()         낱말·긴글: Enter나 스페이스를 치면 채점 (긴글 스페이스는 문장을 다 쳤을 때만)
 *     ↓
 *   recordAnswer()             타수·오타·정확도 갱신
 *     ↓
 *   goToNextQuestion() ─ 남았으면 → 다음 문제 (다시 입력으로)
 *     ↓ 다 쳤으면
 *   finishPractice()           saveRecord()로 저장하고 showResult()로 결과 창
 *     ↓
 *   retry() 다시 하기  /  goHome() 그만하기
 *
 * 파일 네 개를 index.html이 이 순서로 불러옴
 *   data.js      1번 구역: 연습 데이터와 설정
 *   records.js   10번 구역: 기록 저장과 기록 창
 *   texts.js     13번 구역: 긴 글 가져오기
 *   script.js    나머지 구역: 연습 진행 (맨 마지막에 불러야 함)
 */

/* ==================== 2. 화면 요소와 상태 ==================== */

// 글자 칸 5개. 가운데(currentKey)가 지금 쳐야 할 것
const keyCells = ['key0', 'key1', 'key2', 'key3', 'key4'].map(getElement);
const currentKey = keyCells[2];
const lastKey = keyCells[4];

const typingInput = getElement('typingInput');
const startButton = getElement('startButton');
const textSelect = getElement('textSelect');
const resultDialog = getElement('resultDialog');
const keyboardDock = getElement('keyboardDock');

// 지금 무엇을 하고 있는지
let currentMode = 'consonants';   // consonants(자리) / words(낱말) / sentences(긴글)
let isPlaying = false;            // 카운트다운부터 결과 창을 닫을 때까지 true
let isTyping = false;             // 입력을 세는 동안만 true
let textIndex = 0;                // 고른 긴글 번호
let sentenceIndex = 0;            // 긴글에서 지금 칠 문장 번호
let typedLetters = '';            // 자리 연습에서 지금까지 누른 글쇠 (이중모음은 두 개를 모아야 함)

// 이번 판 기록
let answerCount = 0;              // 친 문제 수 (자모·낱말·문장)
let checkedCharCount = 0;         // 채점한 글자 수
let errorCount = 0;               // 틀린 글자 수
let correctStrokes = 0;           // 맞게 친 타 수 (자모 하나 = 1타)
let cpm = 0;                      // 타수 (타/분)
let startTime = 0;                // 연습을 시작한 시각

// 타이머
let countdownSeconds = COUNTDOWN_SECONDS;
let countdownTimer = null;
let statsTimer = null;

// 브라우저에 저장된 모드별 기록
const records = loadRecords();
// 브라우저에 저장된, 사용자가 가져온 긴글
const myTexts = loadMyTexts();

init();

/* ==================== 3. 처음 실행 ==================== */

/** 페이지를 열면 한 번 실행: 화면을 채우고 이벤트를 연결함 */
function init() {
    renderBestScores();
    renderTextSelect();
    fillKeys();
    connectButtons();
    connectDialogs();
    connectImportDialog();
    connectTyping();
    connectLayout();
}

/** 버튼·선택 상자와 함수를 연결함 */
function connectButtons() {
    for (const button of document.querySelectorAll('.modeButton')) {
        button.addEventListener('click', function () {
            selectMode(button.dataset.mode);
        });
    }
    textSelect.addEventListener('change', selectText);
    startButton.addEventListener('click', startCountdown);
    getElement('backButton').addEventListener('click', goHome);

    getElement('retryButton').addEventListener('click', retry);
    getElement('quitButton').addEventListener('click', goHome);
    resultDialog.addEventListener('cancel', goHome);   // 결과 창에서 Esc = 그만하기

    getElement('listButton').addEventListener('click', openListPanel);
    getElement('guideButton').addEventListener('click', openGuideDialog);
    getElement('recordsButton').addEventListener('click', openRecordsDialog);

    const keyboardToggle = getElement('keyboardToggle');
    keyboardToggle.addEventListener('click', toggleKeyboard);
    keyboardToggle.addEventListener('mousedown', function (event) {
        event.preventDefault();   // 버튼을 눌러도 입력창의 커서가 사라지지 않게
    });
}

/** 목록 패널과 그 안에서 여는 창을 닫기 버튼이나 바깥 클릭으로 닫음 (Esc는 브라우저가 해 줌) */
function connectDialogs() {
    for (const dialog of document.querySelectorAll('.closableDialog')) {
        dialog.querySelector('.closeButton').addEventListener('click', function () {
            dialog.close();
        });
        dialog.addEventListener('click', function (event) {
            if (event.target === dialog) {   // 창 안쪽이 아니라 바깥(어두운 배경)을 클릭함
                dialog.close();
            }
        });
    }
}

/** 글쇠 입력과 함수를 연결함 */
function connectTyping() {
    // 채점
    document.addEventListener('keydown', handleJamoKey);
    // keydown은 한글 마지막 글자를 조립하는 중에 두 번 오거나 글자가 빠질 수 있어서 keyup을 씀
    typingInput.addEventListener('keyup', handleTextSubmit);

    // 한/영이 영어로 되어 있어도 한글로 바꿔 줌 (아래 두 줄보다 먼저 와야 바뀐 글로 셈)
    typingInput.addEventListener('input', convertToHangul);
    typingInput.addEventListener('beforeinput', eraseOneJamo);

    // 글자를 칠 때마다 타수와 다음 글쇠, 틀린 글자 표시를 바로 바꿈
    typingInput.addEventListener('input', updateStats);
    typingInput.addEventListener('input', showNextKey);
    typingInput.addEventListener('input', markWrongChars);

    // 커서를 입력창에 붙잡아 둠
    typingInput.addEventListener('blur', function (event) {
        // relatedTarget이 있으면 Tab으로 버튼에 간 것 → 키보드만 쓰는 사람을 위해 막지 않음
        if (event.relatedTarget === null) {
            setTimeout(focusTypingInput);   // 포커스가 빠지는 처리가 끝난 뒤에 되돌림
        }
    });
    window.addEventListener('focus', focusTypingInput);
    document.addEventListener('click', focusTypingInput);

    // 실제로 누른 글쇠를 화면 키보드에도 표시
    document.addEventListener('keydown', function (event) {
        markKey(event.code, 'pressed', true);
    });
    document.addEventListener('keyup', function (event) {
        markKey(event.code, 'pressed', false);
    });
    window.addEventListener('blur', function () {
        clearKeyMarks('pressed');   // 누른 채로 다른 창에 가면 keyup이 오지 않음
    });
}

/** 글자 폭이나 창 크기가 바뀌면 위치를 다시 맞춤 */
function connectLayout() {
    document.fonts.ready.then(fitUnderline);
    window.addEventListener('resize', fitUnderline);
    window.addEventListener('resize', fitKeyboardDrop);
    currentKey.addEventListener('transitionend', fitUnderline);
    currentKey.addEventListener('transitionend', fitKeyboardDrop);
}

/* ==================== 4. 모드 선택과 화면 전환 ==================== */

/** 모드를 고르면 연습 화면으로 넘어감 */
function selectMode(mode) {
    if (isPlaying) {
        return;
    }
    currentMode = mode;
    typedLetters = '';

    // 화면 전환: CSS가 body의 data-mode, data-screen 값을 보고 모양을 바꿈
    document.body.dataset.mode = mode;
    document.body.dataset.screen = 'practice';

    for (const button of document.querySelectorAll('.modeButton')) {
        button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
    setText('modeTitle', MODE_NAMES[mode]);
    setText('message', MODE_NAMES[mode] + ' 중');
    startButton.innerText = START_LABELS[mode];

    placeInputArea();
    fillKeys();
    fitKeyboardDrop();
    updateStats();

    // 누른 모드 버튼이 화면에서 사라지니까 포커스를 새 화면으로 옮겨 줌
    // 긴글은 칠 글을 먼저 골라야 해서 시작 버튼을 기다림
    if (mode === 'sentences') {
        textSelect.focus();
    } else {
        getElement('modeTitle').focus();
        startCountdown();
    }
}

/** 긴글에서 칠 글을 고르면 첫 문장부터 보여 줌 */
function selectText() {
    if (isPlaying) {
        return;
    }
    textIndex = Number(textSelect.value);
    fillKeys();
    updateStats();   // 글마다 문장 수가 다름
}

/** 글 목록이 바뀌었을 때(가져오기, 지우기): 고르기 상자를 다시 채우고 index번 글을 골라 둠 */
function chooseText(index) {
    textIndex = index;
    renderTextSelect();
}

/** 메인 화면으로 돌아감. 연습 중이었으면 저장하지 않고 멈춤 */
function goHome() {
    if (isPlaying) {
        resetPractice();
    }
    resultDialog.close();
    document.body.dataset.screen = 'main';
    getElement('mode-' + currentMode).focus();   // 키보드만 쓰는 사람이 이어서 고를 수 있게
}

/** 목록 버튼을 누르면 목록 패널을 엶 (오른쪽에서 나오는 움직임은 CSS가 함) */
function openListPanel() {
    getElement('listPanel').showModal();
}

/** 목록 패널에서 "안내서"를 누르면 창을 엶. 정확도 기준은 설정값에서 가져와서 data.js를 고치면 안내서도 같이 바뀜 */
function openGuideDialog() {
    setText('guideAccuracy', MIN_BEST_ACCURACY);
    getElement('guideDialog').showModal();
}

/* ==================== 5. 연습 시작 ==================== */

/** 3초를 센 뒤 연습을 시작함 */
function startCountdown() {
    if (isPlaying) {
        return;
    }
    isPlaying = true;
    setControlsDisabled(true);
    countdownSeconds = COUNTDOWN_SECONDS;
    tickCountdown();
}

/** 1초마다 자기 자신을 다시 불러서 숫자를 하나씩 줄임 */
function tickCountdown() {
    if (countdownSeconds === 0) {
        startPractice();
        return;
    }
    startButton.innerText = countdownSeconds + '초 후 시작';
    countdownSeconds -= 1;
    countdownTimer = setTimeout(tickCountdown, 1000);
}

/** 여기서부터 입력을 셈 */
function startPractice() {
    clearStats();
    startTime = Date.now();
    isTyping = true;

    if (currentMode !== 'consonants') {
        typingInput.disabled = false;
        typingInput.value = '';
        focusTypingInput();
    }

    setText('message', '시작!');
    startButton.innerText = '연습 중';
    document.body.classList.add('playing');

    updateStats();
    statsTimer = setInterval(updateStats, 1000);
    showNextKey();
}

/* ==================== 6. 문제 내기 ==================== */

/** 지금 모드에서 쳐야 할 문제 수 */
function getGoal() {
    return currentMode === 'sentences' ? getSentences().length : GOALS[currentMode];
}

/** 고를 수 있는 긴글 전부: 기본 글 뒤에 가져온 글을 붙임 */
function getAllTexts() {
    return LONG_TEXTS.concat(myTexts);
}

/** 고른 긴글의 문장들 */
function getSentences() {
    return getAllTexts()[textIndex].sentences;
}

/** 글자 칸 5개를 처음부터 채움 */
function fillKeys() {
    if (currentMode === 'sentences') {
        sentenceIndex = 0;
        showSentences();
        return;
    }
    for (const cell of keyCells) {
        cell.innerText = pickRandomQuestion();
    }
}

/** 자모나 낱말을 무작위로 하나 고름 */
function pickRandomQuestion() {
    const questions = currentMode === 'words' ? WORDS : Object.keys(JAMO_KEYS);
    return questions[Math.floor(Math.random() * questions.length)];
}

/** 다음 문제로 넘어감. 다 쳤으면 연습을 끝냄 */
function goToNextQuestion() {
    if (answerCount >= getGoal()) {
        finishPractice();
        return;
    }

    if (currentMode === 'sentences') {
        moveToNextSentence();
    } else {
        shiftKeysLeft();
        fillLastKey();
    }
    showNextKey();
}

/** 자리·낱말: 글자를 한 칸씩 왼쪽으로 옮김 */
function shiftKeysLeft() {
    for (let i = 0; i < keyCells.length - 1; i++) {
        keyCells[i].innerText = keyCells[i + 1].innerText;
    }
}

/** 자리·낱말: 맨 오른쪽 칸에 새 문제를 넣음 */
function fillLastKey() {
    // 맨 오른쪽 칸은 지금 칠 칸보다 두 문제 뒤 → 남은 문제가 없으면 빈칸
    const hasQuestion = answerCount + 2 < getGoal();
    lastKey.innerText = hasQuestion ? pickRandomQuestion() : '';
}

/** 긴글: 다음 문장을 가운데로 올림 */
function moveToNextSentence() {
    const oldTops = getKeyTops();   // 글자를 바꾸기 전 위치를 재 둬야 움직임을 만들 수 있음
    sentenceIndex += 1;
    showSentences();
    animateSentencesUp(oldTops);
}

/** 긴글: 가운데는 지금 문장, 위 두 칸은 앞 문장, 아래 두 칸은 다음 문장 */
function showSentences() {
    const sentences = getSentences();
    for (let i = 0; i < keyCells.length; i++) {
        keyCells[i].innerText = sentences[sentenceIndex - 2 + i] || '';   // 문장이 없으면 빈칸
    }
    fitUnderline();
}

/* ==================== 7. 입력 채점 ==================== */

/** 자리 연습: 글쇠를 누를 때마다 실행 */
function handleJamoKey(event) {
    if (!isTyping || currentMode !== 'consonants') {
        return;
    }
    if (event.key === ' ') {
        // 스페이스는 세지 않고, 화면이 스크롤되지 않게 막음
        // Tab으로 버튼에 가 있으면 막지 않음 → 스페이스로 버튼을 누를 수 있음
        if (event.target.tagName !== 'BUTTON') {
            event.preventDefault();
        }
        return;
    }
    if (event.repeat) {
        return;   // 글쇠를 꾹 누르고 있으면 처음 한 번만 셈
    }
    const letter = getTypedLetter(event);
    if (letter === '') {
        return;
    }

    // 이중모음은 글쇠 두 개를 다 누를 때까지 기다림
    const answer = JAMO_KEYS[currentKey.innerText];   // 예: 'ㅘ' → 'hk'
    typedLetters += letter;
    if (typedLetters.length < answer.length) {
        showNextKey();
        return;
    }

    const isCorrect = typedLetters === answer;
    typedLetters = '';
    recordAnswer(1, isCorrect ? 0 : 1, isCorrect ? answer.length : 0);
    showAnswerMessage(isCorrect ? 0 : 1, currentKey.innerText);
    goToNextQuestion();
}

/** 누른 글쇠를 영문 글자로 바꿈. 셀 필요 없는 글쇠(Shift, Ctrl+C 등)면 ''
 *  event.key는 Caps Lock이나 한/영 상태에 따라 달라져서, 글쇠 위치인 event.code를 씀 */
function getTypedLetter(event) {
    if (event.ctrlKey || event.altKey || event.metaKey) {
        return '';
    }
    if (event.code.startsWith('Key')) {
        const upper = event.code.slice(3);   // 'KeyR' → 'R'
        // Shift를 눌러도 같은 글자인 글쇠(ㅁ 등)는 소문자 그대로
        const hasShiftLetter = Object.values(JAMO_KEYS).includes(upper);
        return event.shiftKey && hasShiftLetter ? upper : upper.toLowerCase();
    }
    return event.key.length === 1 ? event.key : '';   // 숫자·기호는 오타로 셈
}

/** 낱말·긴글: 입력창에서 글쇠를 뗄 때마다 실행. 다 쳤다는 글쇠면 채점하고 다음으로 넘어감 */
function handleTextSubmit(event) {
    if (!isTyping || !isSubmitKey(event)) {
        return;
    }

    const answer = currentKey.innerText;
    const typed = typingInput.value.trim();
    typingInput.value = '';   // 기록을 갱신하기 전에 비워야 같은 글자를 두 번 세지 않음
    if (typed === '') {
        return;
    }

    const wrongCount = countWrongChars(answer, typed);
    recordAnswer(answer.length, wrongCount, countMatchedStrokes(answer, typed));
    showAnswerMessage(wrongCount, answer);
    goToNextQuestion();
}

/** 다 쳤다는 뜻의 글쇠인지 알려 줌 */
function isSubmitKey(event) {
    if (event.key === 'Enter') {
        return true;
    }
    const isSpace = event.key === ' ' || event.code === 'Space';
    if (!isSpace) {
        return false;
    }
    if (currentMode === 'words') {
        return true;
    }
    // 긴글은 문장 안에도 띄어쓰기가 있음 → 문장 길이만큼 쳤을 때의 스페이스만 넘기기로 봄
    // trimEnd()는 방금 누른 스페이스를 빼고 세려는 것
    return typingInput.value.trimEnd().length >= currentKey.innerText.length;
}

/** 채점 결과를 기록에 더하고 기록판을 바꿈 */
function recordAnswer(charCount, wrongCount, strokes) {
    answerCount += 1;
    checkedCharCount += charCount;
    errorCount += wrongCount;
    correctStrokes += strokes;
    updateStats();
}

/** 맞았는지 틀렸는지를 색이 아니라 글로 알려 줌. 틀렸으면 정답도 같이 보여 줌 */
function showAnswerMessage(wrongCount, answer) {
    if (wrongCount === 0) {
        setText('message', '맞았어요');
    } else if (currentMode === 'sentences') {
        setText('message', '앞 문장에서 ' + wrongCount + '글자 틀렸어요');   // 문장은 길어서 정답은 뺌
    } else {
        setText('message', '틀렸어요. 정답은 ' + answer);
    }
}

/** 정답과 비교해서 틀린 글자 수를 셈 (정답 글자 수를 넘지 않음)
 *  두 가지로 세어 작은 쪽을 씀 → 한 글자를 빠뜨려 뒤가 밀려도 전부 오타가 되지 않음
 *  ① 같은 자리끼리 비교해서 다른 글자 수
 *  ② 앞에서부터 같은 부분과 뒤에서부터 같은 부분을 빼고 남은 글자 수 */
function countWrongChars(answer, typed) {
    const longer = Math.max(answer.length, typed.length);
    const shorter = Math.min(answer.length, typed.length);

    let samePlace = 0;
    for (let i = 0; i < shorter; i++) {
        if (answer[i] === typed[i]) {
            samePlace += 1;
        }
    }

    let front = 0;
    while (front < shorter && answer[front] === typed[front]) {
        front += 1;
    }
    let back = 0;
    while (back < shorter - front && answer.at(-1 - back) === typed.at(-1 - back)) {
        back += 1;
    }

    return Math.min(longer - samePlace, longer - front - back, answer.length);
}

/* ==================== 7-1. 영어로 친 글을 한글로 바꾸기 ==================== */

// 방금 영어를 한글로 바꿨으면 true → 지우기를 누르면 글자째가 아니라 자모 하나만 지움
let isAppComposing = false;

/** 낱말·긴글: 한/영이 영어여서 'gks'처럼 들어오면 '한'으로 바꿈
 *  브라우저는 컴퓨터의 한/영 상태를 바꿀 수 없어서, 들어온 영문을 두벌식 자리대로 한글로 조립함
 *  정답에 영어가 들어 있는 글(가져온 긴글)은 바꾸지 않음 */
function convertToHangul(event) {
    isAppComposing = false;
    if (!isTyping || event.isComposing || /[a-zA-Z]/.test(currentKey.innerText)) {
        return;
    }
    const cursor = typingInput.selectionEnd;
    const before = typingInput.value.slice(0, cursor);
    const firstLatin = before.search(/[a-zA-Z]/);
    if (firstLatin === -1) {
        return;
    }
    // 바로 앞 한글 글자도 같이 다시 조립함. 예: '하' + 's' → '한'
    const start = firstLatin > 0 && /[ㄱ-ㅣ가-힣]/.test(before[firstLatin - 1]) ? firstLatin - 1 : firstLatin;
    const converted = before.slice(0, start) + composeHangul(splitToJamo(before.slice(start)));

    typingInput.value = converted + typingInput.value.slice(cursor);
    typingInput.setSelectionRange(converted.length, converted.length);
    isAppComposing = true;
}

/** 앱이 조립 중인 글자에서 지우기를 누르면, 한글 입력기처럼 자모 하나만 지움. 예: '한' → '하' */
function eraseOneJamo(event) {
    const cursor = typingInput.selectionEnd;
    if (!isAppComposing || event.inputType !== 'deleteContentBackward' || typingInput.selectionStart !== cursor) {
        return;
    }
    const jamos = splitToJamo(typingInput.value[cursor - 1] || '');
    if (jamos.length < 2) {
        return;   // 자모 하나뿐이면 브라우저가 그냥 지우게 둠
    }
    event.preventDefault();
    const shorter = composeHangul(jamos.slice(0, -1));
    typingInput.value = typingInput.value.slice(0, cursor - 1) + shorter + typingInput.value.slice(cursor);
    typingInput.setSelectionRange(cursor - 1 + shorter.length, cursor - 1 + shorter.length);

    // preventDefault를 하면 input 이벤트가 오지 않아서 직접 불러 줌
    updateStats();
    showNextKey();
    markWrongChars();
}

/** 글을 자모 하나하나로 풀어 배열로 돌려줌. 영문은 두벌식 자리의 자모로 바꿈
 *  예: '한k' → ['ㅎ', 'ㅏ', 'ㄴ', 'ㅏ'] */
function splitToJamo(text) {
    const jamos = [];
    for (const char of text) {
        jamos.push(...toStrokes(LATIN_TO_JAMO[char] || LATIN_TO_JAMO[char.toLowerCase()] || char));
    }
    return jamos;
}

/** 자모 배열을 한글 글자로 조립함 (두벌식 자판과 같은 규칙)
 *  예: ['ㄷ', 'ㅏ', 'ㄹ', 'ㄱ', 'ㅣ'] → '달기' (받침 ㄱ이 뒤 모음을 만나 다음 글자로 넘어감) */
function composeHangul(jamos) {
    let result = '';
    let first = '';    // 첫소리
    let middle = '';   // 가운데소리 (겹모음은 'ㅗㅏ'처럼 둘)
    let last = '';     // 끝소리 (겹받침은 'ㄹㄱ'처럼 둘)

    function flush() {
        if (first && middle) {
            const code = (FIRSTS.indexOf(first) * 21 + MIDDLES.indexOf(middle)) * 28 + LASTS.indexOf(last);
            result += String.fromCharCode('가'.charCodeAt(0) + code);
        } else {
            result += first + (JAMO_OF_PAIR[middle] || middle);   // 글자가 못 된 낱자모는 그대로
        }
        first = middle = last = '';
    }

    for (const jamo of jamos) {
        if (FIRSTS.includes(jamo)) {               // 자음
            if (first && middle && LASTS.includes(last + jamo)) {
                last += jamo;                      // 받침이 되거나 겹받침이 됨
            } else {
                flush();
                first = jamo;
            }
        } else if (MIDDLES.includes(jamo)) {       // 모음
            if (first && middle && last) {
                const moved = last.slice(-1);      // 받침 끝 자음을 다음 글자 첫소리로 넘김
                last = last.slice(0, -1);
                flush();
                first = moved;
                middle = jamo;
            } else if (middle && MIDDLES.includes(middle + jamo)) {
                middle += jamo;                    // 겹모음
            } else if (first && !middle) {
                middle = jamo;
            } else {
                flush();
                middle = jamo;
            }
        } else {                                   // 띄어쓰기, 문장부호, 숫자
            flush();
            result += jamo;
        }
    }
    flush();
    return result;
}

/* ==================== 7-2. 긴글: 틀린 글자를 빨갛게 ==================== */

/** 긴글: 치는 동안 지금 문장에서 틀리게 친 글자를 빨간색과 물결 밑줄로 보여 줌
 *  마지막 글자는 아직 조립 중일 수 있어서, 정답의 앞부분과 자모가 맞으면 틀린 것으로 보지 않음 */
function markWrongChars() {
    if (currentMode !== 'sentences' || !isTyping) {
        return;
    }
    const answer = Array.from(currentKey.innerText);
    const typed = Array.from(typingInput.value);
    // 칸이 flex라서 글자를 칸에 바로 넣으면 글자마다 따로 놓여 띄어쓰기가 사라짐 → 한 덩어리로 감쌈
    const line = document.createElement('span');
    currentKey.replaceChildren(line);

    answer.forEach(function (char, i) {
        let isWrong = false;
        if (i < typed.length - 1) {
            isWrong = typed[i] !== char;
        } else if (i === typed.length - 1) {
            const answerRest = answer.slice(i).map(toStrokes).join('');
            isWrong = !answerRest.startsWith(toStrokes(typed[i]));
        }
        if (isWrong) {
            const span = document.createElement('span');
            span.className = 'wrongChar';
            span.textContent = char;
            line.append(span);
        } else {
            line.append(char);
        }
    });
}

/* ==================== 8. 타수와 정확도 계산 ==================== */

/** 왼쪽 기록판을 지금 값으로 바꿈 (연습 중에는 1초마다, 그리고 글자를 칠 때마다) */
function updateStats() {
    const seconds = isTyping ? getElapsedSeconds() : 0;
    if (isTyping) {
        cpm = calculateCpm(correctStrokes + countTypingStrokes(), seconds);
    }
    setText('statTime', Math.floor(seconds));
    setText('statCpm', cpm);
    setText('statError', errorCount);
    setText('statAccuracy', getAccuracy());
    setText('statDone', answerCount);
    setText('statGoal', getGoal());
}

/** 이번 판 기록을 모두 0으로 되돌림 */
function clearStats() {
    answerCount = 0;
    checkedCharCount = 0;
    errorCount = 0;
    correctStrokes = 0;
    cpm = 0;
    typedLetters = '';
}

/** 타수 = 맞게 친 타 수 ÷ 걸린 초 × 60 */
function calculateCpm(strokes, seconds) {
    if (seconds <= 0) {
        return 0;   // 0으로 나눌 수 없음
    }
    return Math.round(strokes / seconds * 60);
}

/** 정확도(%) = 맞게 친 글자 수 ÷ 채점한 글자 수 × 100 */
function getAccuracy() {
    if (checkedCharCount === 0) {
        return 100;
    }
    return Math.round((checkedCharCount - errorCount) / checkedCharCount * 100);
}

/** 연습을 시작하고 지난 시간(초) */
function getElapsedSeconds() {
    return (Date.now() - startTime) / 1000;
}

/** 글자 하나를 글쇠를 누르는 순서대로 자모로 나눔. 예: '과' → 'ㄱㅗㅏ', '닭' → 'ㄷㅏㄹㄱ'
 *  유니코드는 '가'~'힣'을 (첫소리 × 21 + 가운데소리) × 28 + 끝소리 순서로 저장함
 *  → 번호를 거꾸로 나누면 세 부분이 나옴 */
function toStrokes(char) {
    const code = char.charCodeAt(0) - '가'.charCodeAt(0);
    if (code < 0 || code >= 19 * 21 * 28) {
        return SINGLE_JAMO[char] || char;   // 완성된 한글이 아니면 (띄어쓰기, 문장부호, 낱자모)
    }
    const first = Math.floor(code / (21 * 28));
    const middle = Math.floor(code / 28) % 21;
    const last = code % 28;
    return FIRSTS[first] + MIDDLES[middle] + LASTS[last];
}

/** 같은 자리의 글자끼리 비교해서 맞게 친 자모 수를 셈
 *  치는 도중이면 앞에서부터 맞은 자모만 셈. 예: 정답 '한', 친 글 '하' → 2타 */
function countMatchedStrokes(answer, typed) {
    let total = 0;
    for (let i = 0; i < answer.length && i < typed.length; i++) {
        const answerStrokes = toStrokes(answer[i]);
        const typedStrokes = toStrokes(typed[i]);
        let same = 0;
        while (same < answerStrokes.length && answerStrokes[same] === typedStrokes[same]) {
            same += 1;
        }
        total += same;
    }
    return total;
}

/** 아직 채점하지 않은, 입력창에 있는 글의 맞은 자모 수 (자리 연습은 0) */
function countTypingStrokes() {
    if (currentMode === 'consonants') {
        return 0;
    }
    return countMatchedStrokes(currentKey.innerText, typingInput.value);
}

/* ==================== 9. 연습 종료와 결과 창 ==================== */

/** 문제를 다 쳤을 때: 기록을 멈추고, 저장하고, 결과 창을 엶 */
function finishPractice() {
    updateStats();   // 끝나는 순간의 타수로 확정
    const seconds = Math.round(getElapsedSeconds());
    stopTyping();
    showNextKey();

    const previousBest = records[currentMode].best;   // 저장하면 바뀌니까 먼저 적어 둠
    saveRecord(seconds);
    showResult(seconds, previousBest);
}

/** 입력을 그만 세고 입력창을 끔 */
function stopTyping() {
    isTyping = false;
    clearInterval(statsTimer);
    typingInput.disabled = true;
    typingInput.value = '';
}

/** 결과 창에 이번 판 기록을 적고 엶 */
function showResult(seconds, previousBest) {
    const accuracy = getAccuracy();
    setText('resultMode', MODE_NAMES[currentMode]);
    setText('resultCpm', cpm);
    setText('resultError', errorCount);
    setText('resultAccuracy', accuracy);
    setText('resultTime', formatTime(seconds));
    getElement('resultCpmBar').style.width = Math.min(100, cpm / FULL_CPM * 100) + '%';
    getElement('resultAccuracyBar').style.width = accuracy + '%';

    setText('resultRecord', getRecordMessage(previousBest));
    getElement('resultRecord').classList.toggle('newBest', isNewBest(previousBest));
    renderRecentRecords();

    resultDialog.showModal();
}

/** 초를 '시:분:초'로 바꿈. 예: 97 → '00:01:37' */
function formatTime(seconds) {
    const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    return parts.map(function (part) {
        return String(part).padStart(2, '0');
    }).join(':');
}

/** 다시 하기: 같은 모드를 카운트다운부터 다시 시작 */
function retry() {
    resultDialog.close();
    resetPractice();
    startCountdown();
}

/** 모든 것을 시작 전 상태로 되돌림 (다시 하기, 그만하기, 처음으로) */
function resetPractice() {
    clearTimeout(countdownTimer);
    stopTyping();
    clearStats();
    isPlaying = false;

    document.body.classList.remove('playing');
    setText('message', MODE_NAMES[currentMode] + ' 중');
    startButton.innerText = START_LABELS[currentMode];
    setControlsDisabled(false);

    fillKeys();
    showNextKey();
    updateStats();
}

/* ==================== 11. 화면 키보드 ==================== */

/** 다음에 칠 글쇠를 주황색으로 표시 (Shift가 필요하면 Shift도 같이) */
function showNextKey() {
    clearKeyMarks('next');
    if (!isTyping) {
        return;
    }

    const stroke = getNextStroke();
    if (SPECIAL_CODES[stroke]) {
        markKey(SPECIAL_CODES[stroke], 'next', true);
        return;
    }

    const letter = JAMO_KEYS[stroke] || stroke;   // 'ㄲ' → 'R', 자리 연습은 이미 영문
    const upper = letter.toUpperCase();
    markKey('Key' + upper, 'next', true);
    if (SHIFT_LETTERS.test(letter)) {
        // 글쇠를 치는 손의 반대쪽 Shift를 알려 줌
        markKey(LEFT_HAND_KEYS.includes(upper) ? 'ShiftRight' : 'ShiftLeft', 'next', true);
    }
}

/** 다음에 칠 것을 돌려줌. 틀린 글자가 있으면 'Backspace', 다 쳤으면 ' '(스페이스) */
function getNextStroke() {
    if (currentMode === 'consonants') {
        return JAMO_KEYS[currentKey.innerText][typedLetters.length];
    }

    // 정답과 친 글을 모두 자모로 풀어서 비교
    const value = currentMode === 'words' ? typingInput.value.trim() : typingInput.value;
    const answer = Array.from(currentKey.innerText).map(toStrokes).join('');
    const typed = Array.from(value).map(toStrokes).join('');
    if (!answer.startsWith(typed)) {
        return 'Backspace';
    }
    if (answer.length === typed.length) {
        return ' ';
    }
    return answer[typed.length];
}

/** 화면 키보드의 글쇠 하나에 모양(className)을 붙이거나 뗌 */
function markKey(code, className, isOn) {
    const key = document.querySelector('#practiceKeyboard [data-code="' + CSS.escape(code) + '"]');   // 따옴표 같은 기호가 선택자를 깨뜨리지 않게
    if (key) {
        key.classList.toggle(className, isOn);
    }
}

/** 화면 키보드 전체에서 모양(className)을 뗌 */
function clearKeyMarks(className) {
    for (const key of document.querySelectorAll('#practiceKeyboard .' + className)) {
        key.classList.remove(className);
    }
}

/** 키보드를 아래로 내려 숨기거나 다시 올림 */
function toggleKeyboard() {
    fitKeyboardDrop();
    const isClosed = keyboardDock.classList.toggle('closed');
    const label = isClosed ? '키보드 보이기' : '키보드 숨기기';
    const button = getElement('keyboardToggle');
    button.setAttribute('aria-label', label);
    button.title = label;
}

/** 키보드를 숨겼을 때 버튼만 바닥 16px 위에 남도록 내려갈 거리를 잼 */
function fitKeyboardDrop() {
    const buttonBottom = keyboardDock.offsetTop - 8;   // 버튼은 키보드보다 8px 위 (CSS의 bottom)
    keyboardDock.style.setProperty('--drop', (window.innerHeight - 16 - buttonBottom) + 'px');
}

/* ==================== 12. 화면 보조 ==================== */

function getElement(id) {
    return document.getElementById(id);
}

function setText(id, text) {
    getElement(id).innerText = text;
}

/** 연습 중에는 모드·글·시작 버튼을 막음. '처음으로' 버튼은 항상 열어 둠 */
function setControlsDisabled(isDisabled) {
    for (const button of document.querySelectorAll('.modeButton')) {
        button.disabled = isDisabled;
    }
    textSelect.disabled = isDisabled;
    startButton.disabled = isDisabled;
}

/** 낱말·긴글 연습 중이면 입력창에 커서를 둠 */
function focusTypingInput() {
    if (isTyping && currentMode !== 'consonants') {
        typingInput.focus();
    }
}

/** 글 고르기 상자를 긴글 제목으로 채움 */
function renderTextSelect() {
    textSelect.innerHTML = '';
    getAllTexts().forEach(function (text, index) {
        textSelect.add(new Option(text.title, index));
    });
    textSelect.value = textIndex;
}

/** 입력창 자리: 긴글은 지금 문장 바로 아래, 낱말은 글자 칸 묶음 아래 */
function placeInputArea() {
    const target = currentMode === 'sentences' ? currentKey : getElement('keys');
    target.after(getElement('inputArea'));
}

/** 긴글 입력창의 글자 시작점과 밑줄 길이를 지금 문장에 맞춤 → 밑줄 끝까지 치면 문장 끝 */
function fitUnderline() {
    if (currentMode !== 'sentences' || !currentKey.firstChild) {
        return;
    }
    const range = document.createRange();   // 칸이 아니라 글자가 차지한 자리를 잼
    range.selectNodeContents(currentKey);
    const textBox = range.getBoundingClientRect();
    if (textBox.width === 0) {
        return;   // 화면이 숨겨져 있어서 잴 수 없음
    }
    const textStart = textBox.left - typingInput.getBoundingClientRect().left;
    typingInput.style.setProperty('--line-width', textBox.width + 'px');
    typingInput.style.setProperty('--text-start', textStart + 'px');
}

/** 글자 칸 5개의 지금 세로 위치 */
function getKeyTops() {
    return keyCells.map(function (cell) {
        return cell.getBoundingClientRect().top;
    });
}

/** 긴글: 문장이 한 칸씩 위로 미끄러져 올라가게 보임
 *  글자는 이미 옮겨졌으니, 각 칸을 한 칸 아래(옛 자리)에서 출발시켜 제자리로 올림 */
function animateSentencesUp(oldTops) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;   // 컴퓨터 설정에서 움직임을 줄인 사용자
    }
    const options = { duration: 300, easing: 'ease-out' };
    const newTops = getKeyTops();

    for (let i = 0; i < keyCells.length - 1; i++) {
        const distance = oldTops[i + 1] - newTops[i];
        keyCells[i].animate(
            [{ transform: 'translateY(' + distance + 'px)' }, { transform: 'translateY(0)' }],
            options
        );
    }
    // 맨 아래 칸은 새 문장이라 아래에서 흐릿하게 올라옴
    lastKey.animate(
        [{ transform: 'translateY(30px)', opacity: 0 }, { transform: 'translateY(0)' }],
        options
    );
}
