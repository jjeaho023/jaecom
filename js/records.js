/*
 * 기록 저장과 기록 보기
 * 지금 판의 값(cpm, currentMode 등)과 records 변수는 script.js에 있음
 */

/* ==================== 10. 기록 저장 (localStorage) ==================== */

/** 저장된 기록을 불러옴. 없거나 망가졌으면 빈 기록으로 시작
 *  모양: { consonants: { best: 320, recent: [{ cpm, accuracy, seconds, date }, ...] }, words: ..., sentences: ... } */
function loadRecords() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(RECORDS_KEY));
    } catch (error) {
        saved = null;   // 저장이 막혔거나 내용이 망가짐
    }

    const loaded = {};
    for (const mode of Object.keys(MODE_NAMES)) {
        const old = saved && saved[mode];
        const isValid = old && Number.isFinite(old.best) && Array.isArray(old.recent);
        loaded[mode] = {
            best: isValid ? old.best : 0,
            recent: isValid ? old.recent.filter(isValidRecord) : []
        };
    }
    return loaded;
}

function isValidRecord(record) {
    return record !== null && Number.isFinite(record.cpm);
}

/** 이번 판이 신기록인지 알려 줌. 대충 치고 넘긴 판은 빨라도 신기록이 아님 */
function isNewBest(previousBest) {
    return getAccuracy() >= MIN_BEST_ACCURACY && cpm > previousBest;
}

/** 이번 판을 저장함. 하나도 못 맞혀 0타면 저장하지 않음
 *  정확도가 낮으면 최근 기록에만 남기고 최고 기록은 그대로 둠 */
function saveRecord(seconds) {
    if (cpm === 0) {
        return;
    }

    const record = records[currentMode];
    if (isNewBest(record.best)) {
        record.best = cpm;
    }
    record.recent.push({ cpm: cpm, accuracy: getAccuracy(), seconds: seconds, date: new Date().toISOString() });
    record.recent = record.recent.slice(-RECENT_COUNT);   // 뒤에서 5개만 남김

    try {
        localStorage.setItem(RECORDS_KEY, JSON.stringify(records));   // 글자만 저장할 수 있어서 JSON으로 바꿈
    } catch (error) {
        // 저장이 막힌 브라우저: 창을 닫을 때까지만 기억하고 연습은 그대로 됨
    }
    renderBestScores();
}

/** 결과 창에 보여 줄 최고 기록 안내 글 */
function getRecordMessage(previousBest) {
    if (getAccuracy() < MIN_BEST_ACCURACY) {
        return '정확도가 ' + MIN_BEST_ACCURACY + '% 이상이어야 최고 기록이 돼요';
    }
    if (isNewBest(previousBest)) {
        return '신기록! 최고 ' + cpm + '타';
    }
    if (previousBest === 0) {
        return '아직 기록이 없어요';
    }
    if (cpm === previousBest) {
        return '최고 기록과 같아요! ' + previousBest + '타';
    }
    return '최고 ' + previousBest + '타까지 ' + (previousBest - cpm) + '타 남았어요';
}

/** 메인 화면 모드 버튼에 모드별 최고 타수를 적음 */
function renderBestScores() {
    for (const mode of Object.keys(MODE_NAMES)) {
        const best = records[mode].best;
        setText('best-' + mode, best > 0 ? '최고 ' + best + '타' : '기록 없음');
    }
}

/** 결과 창에 최근 기록을 막대로 그림 (맨 오른쪽이 가장 최근) */
function renderRecentRecords() {
    const recent = records[currentMode].recent;
    const highest = Math.max(...recent.map(function (record) { return record.cpm; }));
    const list = getElement('recentList');

    list.innerHTML = '';
    for (const record of recent) {
        const item = document.createElement('li');
        item.textContent = record.cpm;
        item.style.setProperty('--ratio', record.cpm / highest);   // 막대 높이는 CSS가 이 값으로 정함
        list.appendChild(item);
    }
    getElement('recentRecords').hidden = recent.length === 0;
}

/** 목록 패널에서 "기록 보기"를 누르면 가운데에 기록 창을 엶 */
function openRecordsDialog() {
    renderRecordsDialog();
    getElement('recordsDialog').showModal();
}

/** 기록 창을 모드별 최고 기록과 최근 기록으로 채움 */
function renderRecordsDialog() {
    const list = getElement('recordsList');
    list.innerHTML = '';
    for (const mode of Object.keys(MODE_NAMES)) {
        list.appendChild(createRecordCard(mode));
    }
}

/** 모드 하나의 기록 카드를 만듦 */
function createRecordCard(mode) {
    const { best, recent } = records[mode];
    const card = document.createElement('section');
    card.className = 'recordCard';

    const title = document.createElement('h3');
    title.textContent = MODE_NAMES[mode];
    const bestText = document.createElement('p');
    bestText.className = 'recordBest';
    bestText.textContent = best > 0 ? '최고 ' + best + '타' : '기록 없음';
    card.append(title, bestText);

    if (recent.length > 0) {
        card.appendChild(createRecordTable(recent));
    }
    return card;
}

/** 최근 기록 표를 만듦 (맨 위가 가장 최근) */
function createRecordTable(recent) {
    const table = document.createElement('table');

    const headRow = table.createTHead().insertRow();
    for (const name of ['날짜', '타수', '정확도', '시간']) {
        const cell = document.createElement('th');
        cell.scope = 'col';
        cell.textContent = name;
        headRow.appendChild(cell);
    }

    const body = table.createTBody();
    for (const record of recent.toReversed()) {
        const row = body.insertRow();
        row.insertCell().textContent = formatDate(record.date);
        row.insertCell().textContent = record.cpm + '타';
        row.insertCell().textContent = record.accuracy + '%';
        row.insertCell().textContent = record.seconds + '초';
    }
    return table;
}

/** 저장된 날짜를 '월/일 시:분'으로 바꿈. 예: '12/13 18:05' */
function formatDate(savedDate) {
    const date = new Date(savedDate);
    if (Number.isNaN(date.getTime())) {
        return '-';
    }
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return (date.getMonth() + 1) + '/' + date.getDate() + ' ' + date.getHours() + ':' + minutes;
}
