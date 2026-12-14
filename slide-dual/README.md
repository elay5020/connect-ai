# SlideDual

듀얼 모니터용 슬라이드 선택 송출기. 내 모니터에는 **모든 슬라이드 썸네일**이 한꺼번에 보이고,
**하나를 클릭하면 확장 모니터에 그 슬라이드가 즉시 전체화면으로** 뜹니다.

## 실행
```bash
cd slide-dual
npm install
npm start                 # 또는: npm start -- 파일.pptx
npm run dist              # 설치 파일(exe/dmg) 만들기
```
PPT 변환에는 **PowerPoint(Windows)** 또는 **LibreOffice** 중 하나가 필요합니다 (PDF 파일은 그대로 열림).

## 사용법
| 동작 | 방법 |
|---|---|
| 파일 열기 | 「파일 열기」 또는 창에 끌어다 놓기 |
| 확장 모니터 켜기/끄기 | 「확장 모니터 켜기」 (모니터 선택 드롭다운 제공, Esc로도 끔) |
| 슬라이드 송출 | 썸네일 클릭 |
| 이동 | ←/→, Space, Home/End (확장 모니터 창에서도 동일) |
| 화면 끄기(검정) | B 또는 . |

모니터가 1개뿐이면 확장 모니터 대신 창 모드 미리보기로 열립니다.

## 구조
- `main.js` PPT→PDF 변환, 모니터 감지, 프로젝터 창 관리, 상태 중계
- `renderer/controller.js` 썸네일 격자(pdf.js, 화면에 보일 때만 렌더링)
- `renderer/projector.js` 선택한 슬라이드를 모니터 해상도에 맞춰 렌더링
