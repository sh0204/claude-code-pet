![claude-code-pet](assets/banner.svg)

# claude-code-pet

Claude Code의 작업 상태를 보여주고, 권한 요청에 바로 답할 수 있는 작은 바탕화면 펫입니다.

`Windows` · `macOS` · `Electron`

## 상태

| 상태 | 언제 | 이미지 이름 |
|---|---|---|
| 대기 | 진행 중인 작업이 없을 때 | `idle` |
| 작업 중 | Claude가 일하고 있을 때 | `working` |
| 확인 필요 | 허용이나 답변을 기다릴 때 | `waiting` |
| 완료 | 작업이 막 끝났을 때 | `done` |

권한 요청이 오면 말풍선에 실행할 내용 전체와 **허용 / 거절** 버튼이 나타납니다.

## 시작하기

1. [Actions](../../actions)의 최근 빌드에서 운영체제에 맞는 파일을 받아 압축을 풉니다.
2. Claude Pet을 실행합니다.
3. 펫을 우클릭하고 **Claude Code에 연결**을 누릅니다.

연결하면 `~/.claude/settings.json`에 펫 훅만 추가하고, 기존 파일은 백업합니다. 같은 메뉴에서 해제할 수 있습니다.

- Windows에는 Git Bash가 필요합니다.
- macOS 앱은 서명되어 있지 않아 처음 실행할 때 **시스템 설정 > 개인정보 보호 및 보안**에서 허용해야 할 수 있습니다.

## 캐릭터 바꾸기

우클릭 > **이미지 폴더 열기**에서 PNG, GIF, WebP 파일을 넣고 **이미지 새로고침**을 누릅니다. 파일 이름은 위 표를 따르고, 끌 때 쓸 이미지는 `drag`로 저장합니다. 한 장만 넣어도 됩니다.

## 동작 방식

```text
Claude Code  →  hook  →  127.0.0.1  →  pet
             ←  허용 / 거절  ←
```

- 펫은 이 컴퓨터 안에서만 통신합니다.
- 자동으로 허용하지 않습니다. 직접 버튼을 눌렀을 때만 답합니다.
- 펫이 꺼져 있거나 응답이 없으면 Claude Code가 평소처럼 물어봅니다.

## 개발

```sh
npm install
npm start
npm test
npm run build -- --platform=win32 --arch=x64
```

Anthropic과 관련 없는 개인 프로젝트입니다.
