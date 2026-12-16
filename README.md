# 한글 타자 연습

한글 두벌식 자판의 글쇠 자리를 익히는 웹 타자 연습 프로그램입니다.
빌드 도구나 서버, 외부 라이브러리 없이 HTML·CSS·JavaScript만으로 동작합니다.

## 주요 기능

| 모드 | 내용 | 끝나는 조건 |
|---|---|---|
| 자리 연습 | 화면에 나온 자모(이중모음 포함)의 글쇠를 누름 | 40개 |
| 낱말 연습 | 무작위 낱말을 치고 Enter 또는 Space | 40개 |
| 긴글 연습 | 고른 글을 한 문장씩 침. 틀린 글자는 빨갛게 표시 | 글의 문장 수만큼 |

- **기록**: 모드별 최고 기록과 최근 5판을 브라우저(localStorage)에 저장합니다. 정확도 70% 미만인 판은 최고 기록에서 빠집니다.
- **긴 글 가져오기**: 붙여 넣은 글을 문장 단위(최대 26자, 15문장)로 나누고, 치기 어려운 기호(`“ ” … —` 등)를 쉬운 기호로 바꿔 긴글 연습에 추가합니다.
- **입력 보정**: 한/영 전환을 잊고 영문으로 쳐도 한글로 바꿔 채점하고, 꾹 누른 키의 반복 입력은 무시합니다.
- **화면 키보드**: 눌러야 할 글쇠와 Shift를 표시하며, 버튼으로 숨길 수 있습니다.
- **웹 접근성**: `lang="ko"`, 지금 칠 글자를 화면 낭독기가 읽도록 `aria-live`를 쓰고, 버튼에 `aria-label`을 붙였습니다.

## 실행 방법

```bash
git clone https://github.com/jjeaho023/jaecom.git
cd jaecom
```

`index.html`을 브라우저로 열면 바로 실행됩니다. 설치나 로그인은 필요 없습니다.

- 권장 브라우저: 최신 Chrome / Edge
- 기록은 브라우저별로 저장되므로 다른 브라우저나 시크릿 창에서는 보이지 않습니다.

## 폴더 구조

```
├── index.html        화면 뼈대 (스크립트를 아래 순서대로 불러옴)
├── css/
│   └── style.css     화면 모양
└── js/
    ├── data.js       연습 데이터와 설정값
    ├── records.js    기록 저장과 기록 창
    ├── texts.js      긴 글 가져오기
    └── script.js     연습 진행 (반드시 마지막에 불러야 함)
```

전체 동작 흐름은 `js/script.js` 맨 위 주석에 정리되어 있습니다.

```
init → selectMode → startCountdown(3초) → startPractice
     → 입력 채점(handleJamoKey / handleTextSubmit) → recordAnswer
     → goToNextQuestion → finishPractice(saveRecord, showResult)
```

## 설정 바꾸기

연습 내용과 설정값은 모두 `js/data.js`에 모여 있어서 이 파일만 고치면 됩니다.

| 상수 | 기본값 | 뜻 |
|---|---|---|
| `WORDS` | 낱말 30개 | 낱말 연습에 나오는 낱말 |
| `LONG_TEXTS` | | 긴글 연습 기본 글 (`{ title, sentences }`) |
| `GOALS` | 자리 40, 낱말 40 | 한 판에 칠 문제 수 |
| `COUNTDOWN_SECONDS` | 3 | 시작 전 카운트다운 |
| `MIN_BEST_ACCURACY` | 70 | 최고 기록으로 인정하는 최소 정확도(%) |
| `RECENT_COUNT` | 5 | 남길 최근 기록 수 |
| `MAX_SENTENCE_LENGTH` | 26 | 가져온 글의 한 문장 최대 글자 수 |
| `MAX_SENTENCE_COUNT` | 15 | 가져온 글 하나의 최대 문장 수 |

긴글을 추가할 때는 한 문장을 26자 안쪽으로 맞추는 것이 좋습니다. 더 길면 문장 칸에서 두 줄로 넘어갑니다.

## 저장 데이터

| localStorage 키 | 내용 |
|---|---|
| `typingRecords` | 모드별 최고 기록과 최근 기록 |
| `typingMyTexts` | 가져온 긴글 |

기록을 지우려면 브라우저 개발자 도구 → Application → Local Storage에서 위 키를 삭제하면 됩니다.

## 채점 기준

- **타수(타/분)**: 맞게 친 자모 수를 걸린 시간(분)으로 나눈 값입니다. 자모 하나가 1타입니다.
- **오타**: 틀린 글자 수입니다.
- **정확도**: (채점한 글자 수 - 오타) ÷ 채점한 글자 수입니다.
