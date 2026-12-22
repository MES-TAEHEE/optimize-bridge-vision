# 옵티마이즈 브릿지 비전검사

한국어 | [English](README.en.md)

카메라와 PC로 구축하는 로컬 AI 비전검사 솔루션의 제품 소개 사이트와 동작 데모입니다. 판정 기준은 현장 작업자가 사진과 문장으로 가르칩니다.

- 제품 소개: https://mes-taehee.github.io/optimize-bridge-vision/
- 데모: https://mes-taehee.github.io/optimize-bridge-vision/demo.html
- 영어판: https://mes-taehee.github.io/optimize-bridge-vision/en.html, https://mes-taehee.github.io/optimize-bridge-vision/demo-en.html

## 데모에서 실제로 동작하는 것

- 양품 사진을 학습해 다른 부분의 위치와 크기를 찾습니다.
- 작업자가 붙인 이름과 "얼룩 5mm 이하 허용" 같은 문장으로 판정합니다. 배우지 않은 이상은 보류합니다.
- 새 기준은 검증 사진에 먼저 돌려 보고, 불량을 새로 통과시키거나 맞던 판정이 틀려지면 적용하지 않습니다.
- PC 카메라나 사진 파일로 직접 시험할 수 있습니다. 사진은 브라우저 안에서 처리합니다.
- PC에 설치한 Ollama 비전 모델에 연결해 소견을 받을 수 있습니다(선택).

## 한계

- 기본 제품 사진은 프로그램으로 만든 가상 이미지입니다. 실제 제품의 검출 성능을 뜻하지 않습니다.
- 데모 엔진은 256×256 픽셀의 통계 기반 검출기입니다. 상용 구축에서는 딥러닝 이상 검출(PatchCore 계열) 적용을 계획하고 있습니다.
- 크기 측정은 가상 사진의 평탄한 면에서 오차 1.3mm 이내입니다. 홈이나 모서리를 가로지르는 긁힘은 대비가 낮아 최대 5mm 가까이 짧게 측정될 수 있습니다.
- 산업용 카메라 트리거, PLC·MES 연동, 사용자 권한은 아직 구현되어 있지 않습니다.

## 실행

```
npm test
npx http-server -p 8080
```

| 파일 | 역할 |
|---|---|
| `engine.js` | 학습, 이상 검출, 크기 측정, 판정, 규칙 해석, 검증 |
| `sample.js` | 가상 제품 사진 생성 |
| `demo.html`, `demo-en.html`, `demo.js` | 데모 화면 (한국어, 영어, 공용 코드) |
| `index.html`, `en.html` | 제품 소개 (한국어, 영어) |

© 2026 옵티마이즈 브릿지. All rights reserved.
