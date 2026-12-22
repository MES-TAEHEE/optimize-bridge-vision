# Optimize Bridge Vision Inspection

[한국어](README.md) | English

Product site and working demo for a local AI vision inspection system built from cameras and a PC. Operators teach the pass/fail criteria with photos and sentences.

- Product: https://mes-taehee.github.io/optimize-bridge-vision/en.html
- Demo: https://mes-taehee.github.io/optimize-bridge-vision/demo-en.html

## What works in the demo

- Learns from photos of good parts, then finds where a new part differs and how large the difference is.
- Decides using names given by the operator and rules such as "Allow stains up to 5mm". Anything it has not been taught is put on hold.
- Runs each new rule against validation photos first. A rule that would let a defect through, or break a verdict that was right, is not applied.
- Accepts your own camera or photo files. Photos are processed in the browser.
- Can ask a vision model in Ollama on your PC for an opinion (optional).

## Limits

- The default product photos are computer-generated and do not indicate detection performance on real products.
- The demo engine is a statistical detector working at 256×256 pixels. Deep-learning anomaly detection (PatchCore family) is planned for commercial deployments.
- Size measurements are within 1.3mm on flat areas of the simulated photos. Scratches crossing a groove or edge have low contrast and can measure up to about 5mm short.
- Industrial camera triggers, PLC and MES integration, and user roles are not implemented yet.

## Run

```
npm test
npx http-server -p 8080
```

© 2026 Optimize Bridge. All rights reserved.
