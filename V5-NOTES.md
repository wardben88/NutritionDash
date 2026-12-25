# Fitness Dashboard V5

The goal-focused Home uses existing local records. Navigation is now Home, Training,
Body and Data. Training links to performance, recovery, race estimates, and Circuit 17;
Body links to nutrition. More trend graphs and record freshness are accessible from Home.
No image nutrition analysis, calorie target changes, or new data services are introduced.

## Status rules

- Training status uses the preceding 28 completed days of TrainingPeaks plans, with each
  completed duration capped at the corresponding planned duration. At least three
  planned sessions and a recent recorded TrainingPeaks completion (within seven days)
  are required. 85% or more is on track, 60–84% needs attention, and below 60% is off
  track. Each discipline needs two planned sessions; a weak discipline can change an
  otherwise green overall training status to needs attention. Incomplete imports can
  affect the result. Seven-day recorded duration also includes Garmin activities using
  one-to-one near-match deduplication, which is heuristic.
- Weight status compares two recent seven-day means (at least three different dates
  in each period), adjusting for the spacing of measurement dates. It uses the
  user's previously stated 82 kg goal and 0.4 kg/week reference, with a +/- 0.25
  kg/week trend band and +/- 0.5 kg goal proximity band. Faster loss is not
  rewarded. Missing or stale measurements give insufficient data. This is a
  descriptive trend, not a dietary prescription or race-day weight forecast.
- The Home status combines these two assessments; it is not a race-readiness
  or medical score. Race estimates remain constant-pace scenarios based on the
  longest qualifying recent completed session per leg (56-day window). Missing
  legs suppress the total; limited endurance evidence is explicitly labelled.
- Freshness uses the latest recorded dates, not import timestamps (seven days
  for training, weight, nutrition and Garmin; 35 days for Tanita).

The legacy localStorage key, backup format, imports, confirmed Tanita report
workflow, and race-time goals are preserved. The service worker caches the
new progress module and refreshes the shell. Android release 5.0 uses the
same package, signer, native sync code, and V4.2 OCR assets as the previous APK.

Tests: `node --test tests/*.test.cjs` (pure logic, render regression tests
with a lightweight DOM stub, and existing Tanita tests).
