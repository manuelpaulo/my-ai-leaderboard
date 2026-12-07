# Your results go here

Make one folder per test, named like the test's `id` in `ranking.yaml`
(`pelican-bicycle` is already here), and put one file per model inside,
named after the model: `results/pelican-bicycle/fable.svg`.

Then run `npm run add`: every file becomes an attempt in `runs/`, and new
models are added to `ranking.yaml` (fix their `model` ids there afterwards).
Running it again is safe: files already added are skipped.
