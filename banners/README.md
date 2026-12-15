# 미싱도사 메인 배너 제작 규격

| 화면 너비 | 제작 크기 | 비율 | 파일명 |
| --- | --- | --- | --- |
| 720px 초과 | 1920 × 800px | 12:5 | 이름-pc.jpg |
| 720px 이하 | 1080 × 1080px | 1:1 | 이름-mobile.jpg |

## 배치와 안전 여백

- PC용은 양옆 7%씩(약 135px), 위아래 6%씩(48px)을 비운다. 화살표는 양쪽 중앙에 위치한다. 검정 미싱과 가정용 미싱은 왼쪽에, 바느질 사진은 오른쪽에 HTML 제목과 링크를 표시한다.
- 모바일용은 좌우 6%씩(약 65px), 상하 5%씩(54px)을 기본 여백으로 잡는다. 양쪽 하단 가로 16%, 세로 17% 안에는 버튼이 놓이므로 중요한 내용은 피한다. 일반 사진의 하단 30%는 제목과 링크를 위한 공간이다.
- 세 장 모두 같은 영역을 채운다. 메뉴나 버튼에 닿는 글자, 얼굴, 마크가 없는지 320·390·720·721·1920px에서 확인한다. 문구는 app.js의 slides에서 수정한다.

## 현재 시안의 실사진

배너 제작에 사용한 원본은 Unsplash에서 받은 가로 2600px 사진이다. PC와 모바일용은 원본에서 각각 구도를 맞춰 내보냈다. [Unsplash 사용 조건](https://unsplash.com/license)을 따르며 미싱도사의 실제 매장이나 판매 물품을 촬영한 사진은 아니다.

1. vintage — [Claudio Schwarz, 나무 작업대의 검정 미싱](https://unsplash.com/photos/black-sewing-machine-on-brown-wooden-table-E6O183wB5zc)
2. ivory — [T, 천을 끼운 가정용 미싱](https://unsplash.com/photos/a-vintage-sewing-machine-with-fabric-on-the-needle-D-b-b-yk2gg)
3. craft — [Phil Hearing, 노루발 아래로 원단을 이끄는 손](https://unsplash.com/photos/hands-operating-a-sewing-machine-on-fabric-9m6eykr9_vU)

2초마다 다음 사진으로 전환한다. 화살표를 누르면 2초를 다시 센다.

인증 일러스트는 미싱도사 소개 상단에 고정 표시한다. 사용자 제공 brand/banner-pc.png 및 brand/banner-mobile.png 원본을 사용한다.
