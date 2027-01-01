# 아티클 '빠른 공을 던지는 투수는 동작이 다를까' 설계 (2027-01-01)

## 목적
공개 생체역학 자료로 투구 동작의 어떤 값이 구속, 팔꿈치 부담과 함께 움직이는지 봅니다. 생체역학을 처음 보는 독자를 기준으로 씁니다.

## 자료와 라이선스
- OpenBiomechanics Project(Driveline Baseball), https://github.com/drivelineresearch/openbiomechanics, 커밋 331af0d. 투수 100명의 패스트볼 411개입니다. 자료에 포심인지 적혀 있지 않아 글에서도 패스트볼이라고 씁니다.
- 라이선스는 CC BY-NC-SA 4.0(https://creativecommons.org/licenses/by-nc-sa/4.0/)입니다. 원자료를 가공했고, 이 글의 그림과 `data/biomechanics_article.json` 도 같은 라이선스를 따릅니다.
- 뼈 그림은 BodyParts3D(https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html, CC BY 4.0) 모형의 자세를 바꿔 그렸습니다. 자세는 투수 100명의 평균에 맞췄습니다. 필요한 표기는 그림 카드 아래에 있습니다.
- 저장소에는 요약 값만 넣습니다. 원자료와 투수별 값은 넣지 않습니다.

## 계산
- 투수별 평균 100개로 회귀했습니다. 동작 값을 하나씩 넣고 체중과 키를 함께 넣었습니다. 95% 구간은 투수 단위로 10,000번 다시 뽑아 구했습니다.
- 동작 값 여섯 개와 판단 기준은 계산 전에 정했습니다. 비교 12번을 함께 고려한 Holm 보정 p값이 0.05보다 작고, 다른 계산 방법에서도 방향이 같을 때만 뚜렷하다고 씁니다.
- 어깨 각도를 20명씩 다섯 묶음으로 나눈 그림과 분포 그림은 본 계산 뒤에 정리했습니다. 구속까지 맞춘 팔꿈치 부담은 참고 계산입니다.

## 화면
- 표 하나, 자료 그림 네 개, 뼈 그림 여덟 장입니다. 뼈 그림은 webp 위에 SVG 로 선과 각도를 겹칩니다. 새 표(DB)와 API 는 없습니다. `test/biomechanics_article.test.js` 가 글의 숫자, 주장, 출처 표시를 자료와 대조합니다.
- 자료를 만드는 스크립트는 저장소 밖에 있습니다.

## 글을 내릴 때 지울 곳
원자료의 이용 조건이 바뀌거나 더 쓸 수 없게 되면 아래를 지우고 Pages 를 배포합니다.
- 파일: `dashboard_js/js/article/biomechanics.js`, `dashboard_js/css/article-biomechanics.css`, `dashboard_js/data/biomechanics_article.json`, `dashboard_js/assets/article/thumb_biomechanics.svg`, `dashboard_js/assets/article/biomechanics/`(폴더째), `test/biomechanics_article.test.js`
- `dashboard_js/pages/article.html`: `biomechanics` 로 찾으면 나오는 곳 전부입니다. CSS 링크, 스크립트, 목록 카드, '생체역학 아티클' 주석 사이의 글 구역, `ARTICLE_IDS`, `ARTICLE_VIEWS`, `openArticle` 입니다.
- `database/lineage_writes.json` 의 `biomechanics_article.json` 을 지우고 `py scripts/build_lineage.py` 를 다시 돌립니다.

## 하지 않는 것
- 동작을 바꾸면 빨라진다고 쓰지 않습니다. 부상, 제구, KBO 투수에 대한 결론도 내지 않습니다.
