/*
 * 긴 글 가져오기: 붙여 넣은 글을 다듬어서 긴글 연습에 더함
 *
 *   openImportDialog()         목록 패널에서 "긴 글 가져오기" 클릭 → 창을 엶
 *     ↓ 제목과 글을 넣고 "다듬기"
 *   previewText()              makeSentences()로 다듬은 문장을 한 줄에 하나씩 보여 줌
 *     ↓ 잘못 나뉜 곳을 고치고 "저장하기"
 *   saveImportedText()         myTexts에 더하고 localStorage에 저장
 *     ↓
 *   긴글 연습의 "연습할 글"에 나옴 (script.js의 getAllTexts가 기본 글 뒤에 붙임)
 *
 * myTexts 변수는 script.js에 있음. 모양은 data.js의 LONG_TEXTS와 같음: [{ title, sentences }, ...]
 */

/* ==================== 13. 긴 글 가져오기 ==================== */

/* ---------- 글 다듬기 (화면과 상관없이 글자만 다룸) ---------- */

/** 붙여 넣은 글 전체를 연습할 문장들로 바꿈
 *  예: '안녕!  반가워요…' → ['안녕!', '반가워요...'] */
function makeSentences(rawText) {
    const sentences = [];
    for (const line of cleanText(rawText).split('\n')) {
        for (const sentence of splitAtSentenceEnd(line)) {
            sentences.push(...splitLongSentence(sentence));   // ...은 배열을 풀어서 하나씩 넣음
        }
    }
    return sentences;
}

/** 키보드로 치기 어려운 글자를 바꾸거나 지우고, 공백을 정리함 */
function cleanText(text) {
    let result = text.normalize('NFC');   // 맥에서 복사한 글은 'ㅎㅏㄴ'처럼 풀려 있을 수 있어서 '한'으로 합침

    for (const [hard, easy] of Object.entries(EASY_SYMBOLS)) {
        result = result.replaceAll(hard, easy);
    }
    return result
        .replace(/[^\S\n]+/g, ' ')                 // 줄바꿈이 아닌 공백(탭 등)이 이어지면 한 칸으로
        .replace(/[^\n -~가-힣ㄱ-ㅎㅏ-ㅣ]/g, '')     // 한글·영어·숫자·기본 기호가 아니면 지움 (이모지, 한자)
        .replace(/\( *\)/g, '')                    // 한자를 지우고 남은 빈 괄호
        .replace(/ {2,}/g, ' ');                   // 글자를 지운 자리에 남은 겹친 공백
}

/** 한 줄을 문장이 끝나는 곳(. ? !)에서 나눔
 *  기호 뒤에 띄어쓰기가 있을 때만 나눔 → '3.5'는 그대로
 *  숫자 뒤의 마침표도 나누지 않음 → '2026. 12. 13.'은 그대로 */
function splitAtSentenceEnd(line) {
    // $1은 괄호 ( )로 묶은 부분, 곧 '요.'나 '요."' → 그 뒤의 띄어쓰기만 줄바꿈으로 바뀜
    return line.replace(/([^\d\s][.?!]+["')]*) +/g, '$1\n').split('\n');
}

/** 문장이 MAX_SENTENCE_LENGTH보다 길면 띄어쓰기에서 나눔. 빈 문장이면 [] */
function splitLongSentence(sentence) {
    const pieces = [];
    let piece = '';   // 지금 모으고 있는 조각

    for (const word of sentence.split(' ')) {
        const longer = (piece + ' ' + word).trim();
        if (longer.length <= MAX_SENTENCE_LENGTH) {
            piece = longer;   // 아직 들어가니까 낱말을 붙임
            continue;
        }

        // 더는 안 들어감 → 모은 조각을 넣고 이 낱말부터 새로 모음
        if (piece !== '') {
            pieces.push(piece);
        }
        piece = word;
        while (piece.length > MAX_SENTENCE_LENGTH) {   // 띄어쓰기 없이 긴 낱말(주소 등)은 글자 수로 자름
            pieces.push(piece.slice(0, MAX_SENTENCE_LENGTH));
            piece = piece.slice(MAX_SENTENCE_LENGTH);
        }
    }

    if (piece !== '') {
        pieces.push(piece);   // 마지막에 모으던 조각
    }
    return pieces;
}

/* ---------- 저장하고 불러오기 (localStorage) ---------- */

/** 저장된 글을 불러옴. 없거나 망가졌으면 빈 목록 */
function loadMyTexts() {
    try {
        const saved = JSON.parse(localStorage.getItem(MY_TEXTS_KEY));
        return Array.isArray(saved) ? saved.filter(isValidText) : [];
    } catch (error) {
        return [];   // 저장이 막혔거나 내용이 망가짐
    }
}

function isValidText(text) {
    return text !== null
        && typeof text.title === 'string'
        && Array.isArray(text.sentences)
        && text.sentences.length > 0
        && text.sentences.every(function (sentence) { return typeof sentence === 'string'; });
}

/** 가져온 글 전체를 저장함. 저장이 막혀 있으면 false */
function storeMyTexts() {
    try {
        localStorage.setItem(MY_TEXTS_KEY, JSON.stringify(myTexts));
        return true;
    } catch (error) {
        return false;
    }
}

/* ---------- 가져오기 창 ---------- */

/** 창의 버튼과 함수를 연결함 (script.js의 init이 부름) */
function connectImportDialog() {
    getElement('importButton').addEventListener('click', openImportDialog);
    getElement('importForm').addEventListener('submit', previewText);
    getElement('previewForm').addEventListener('submit', saveImportedText);
    getElement('importBackButton').addEventListener('click', function () {
        showImportStep('write');
        getElement('importText').focus();   // 누른 버튼이 사라지니까 포커스를 옮겨 줌
    });
}

/** 목록 패널에서 "긴 글 가져오기"를 누르면 창을 엶 (쓰던 글은 지우지 않음) */
function openImportDialog() {
    renderMyTexts();
    clearImportMessage();
    getElement('importDialog').showModal();
}

/** 창 안의 두 단계 중 하나만 보여 줌: 'write'(글 넣기) / 'preview'(나뉜 문장 확인) */
function showImportStep(step) {
    getElement('importForm').hidden = step !== 'write';
    getElement('previewForm').hidden = step !== 'preview';
    clearImportMessage();
}

/** 잘못 넣었을 때: 무엇이 틀렸고 어떻게 고치는지 글로 알리고, 그 칸으로 포커스를 옮김 */
function showImportError(fieldId, text) {
    const field = getElement(fieldId);
    field.setAttribute('aria-invalid', 'true');   // 화면 낭독기에 '잘못된 칸'이라고 알려 줌
    setText('importMessage', '오류: ' + text);
    field.focus();
}

/** 안내 글과 오류 표시를 지움 */
function clearImportMessage() {
    setText('importMessage', '');
    getElement('importText').removeAttribute('aria-invalid');
    getElement('previewText').removeAttribute('aria-invalid');
}

/** "다듬기": 글을 문장으로 나눠서 미리 보여 줌 */
function previewText(event) {
    event.preventDefault();   // form을 제출하면 페이지가 새로고침되는 것을 막음

    const sentences = makeSentences(getElement('importText').value);
    if (sentences.length === 0) {
        showImportError('importText', '연습할 글이 없어요. 한글이나 영어로 된 글을 넣고 다듬기를 눌러 주세요.');
        return;
    }

    showImportStep('preview');
    getElement('previewText').value = sentences.slice(0, MAX_SENTENCE_COUNT).join('\n');
    if (sentences.length > MAX_SENTENCE_COUNT) {
        setText('importMessage', '문장이 ' + sentences.length + '개라서 앞의 ' + MAX_SENTENCE_COUNT + '개만 남겼어요.');
    }
    getElement('previewText').focus();
}

/** "저장하기": 미리 보기의 문장들을 긴글 목록에 더함 */
function saveImportedText(event) {
    event.preventDefault();

    const sentences = readPreviewSentences();
    if (sentences.length === 0) {
        showImportError('previewText', '저장할 문장이 없어요. 한 줄에 한 문장씩 써 주세요.');
        return;
    }
    if (sentences.length > MAX_SENTENCE_COUNT) {
        showImportError('previewText', '문장은 ' + MAX_SENTENCE_COUNT + '개까지 저장할 수 있어요. 지금 ' + sentences.length + '개니까 ' + (sentences.length - MAX_SENTENCE_COUNT) + '개를 지워 주세요.');
        return;
    }

    const title = getElement('importTitle').value.trim() || sentences[0].slice(0, 12);   // 제목이 없으면 첫 문장에서 따옴
    myTexts.push({ title: title, sentences: sentences });
    const isStored = storeMyTexts();
    chooseText(getAllTexts().length - 1);   // 방금 더한 글(맨 뒤)을 골라 둠

    // 다음 글을 넣을 수 있게 첫 단계로 돌아감
    getElement('importForm').reset();
    showImportStep('write');
    renderMyTexts();
    getElement('importTitle').focus();   // 누른 버튼이 사라지니까 포커스를 옮겨 줌
    setText('importMessage', isStored
        ? '저장했어요! 긴글 연습에서 칠 수 있어요.'
        : '브라우저에 저장하지 못했어요. 페이지를 닫으면 이 글이 사라져요.');
}

/** 미리 보기 칸의 글을 문장 배열로 바꿈 (한 줄 = 한 문장)
 *  사용자가 정한 줄을 지켜야 해서 splitAtSentenceEnd는 쓰지 않고, 너무 긴 줄만 나눔 */
function readPreviewSentences() {
    return cleanText(getElement('previewText').value).split('\n').flatMap(splitLongSentence);
}

/** 가져온 글 목록을 다시 그림 */
function renderMyTexts() {
    const list = getElement('myTextList');
    list.innerHTML = '';
    for (const text of myTexts) {
        list.appendChild(createMyTextItem(text));
    }
    getElement('myTexts').hidden = myTexts.length === 0;
}

/** 목록 한 줄을 만듦: 제목, 문장 수, 지우기 버튼 */
function createMyTextItem(text) {
    const item = document.createElement('li');

    const name = document.createElement('span');
    name.textContent = text.title + ' (' + text.sentences.length + '문장)';

    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '지우기';
    button.setAttribute('aria-label', text.title + ' 지우기');
    button.addEventListener('click', function () {
        deleteMyText(text);
    });

    item.append(name, button);
    return item;
}

/** 가져온 글 하나를 지움 */
function deleteMyText(text) {
    if (!confirm("'" + text.title + "' 글을 지울까요? 되돌릴 수 없어요.")) {
        return;
    }
    myTexts.splice(myTexts.indexOf(text), 1);   // 그 자리에서 1개를 뺌
    const isStored = storeMyTexts();
    chooseText(0);   // 글 번호가 당겨지니까 첫 글로 되돌림
    renderMyTexts();
    getElement('importTitle').focus();
    setText('importMessage', isStored ? '지웠어요.' : '브라우저에 저장하지 못했어요. 페이지를 다시 열면 글이 남아 있을 수 있어요.');
}
