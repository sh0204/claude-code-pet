# Claude Pet

Claude Code 상태를 보여주고, 허용/거절을 바로 누를 수 있는 작은 바탕화면 펫. 윈도우와 맥용.

## 사용법

- **끌기**: 위치 이동
- **클릭**: 쓰다듬기
- **우클릭**: 크기, 이미지 폴더, Claude Code 연결/해제, 끄기

처음 한 번은 우클릭 메뉴에서 **Claude Code에 연결**을 누르세요. `~/.claude/settings.json`에 펫 훅만 추가하고, 바꾸기 전에 백업을 남깁니다. 윈도우에는 Git Bash가 필요합니다.

버튼을 누르지 않거나 펫이 꺼져 있으면 Claude Code가 평소처럼 물어봅니다. 자동으로 허용하는 기능은 없습니다.

## 내 이미지 쓰기

우클릭 > **이미지 폴더 열기**(`~/.claude-pet/images`)에 PNG, GIF, WebP를 넣고 **이미지 새로고침**을 누르세요.

`idle`(기본), `working`(작업 중), `waiting`(확인 필요), `done`(끝남), `drag`(끄는 중)이 파일 이름입니다. 한 장만 넣어도 됩니다. 캐릭터 이미지는 이 저장소에 포함하지 않습니다.

## 개발

    npm install
    npm start
    npm test
    npm run build -- --platform=win32 --arch=x64

GitHub에 올리면 Actions가 윈도우용과 맥용(Apple Silicon, Intel)을 각각 만듭니다. 맥 앱은 서명되어 있지 않아 처음 실행할 때 시스템 설정 > 개인정보 보호 및 보안에서 열기를 허용해야 할 수 있습니다.
