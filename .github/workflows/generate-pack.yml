name: Generate pack

on:
  workflow_dispatch:
    inputs:
      only:
        description: "Template ids, comma separated (leave empty for all)"
        default: ""
      refresh:
        description: "Ignore the cache and fetch everything again (true/false)"
        default: "false"

permissions:
  contents: write
  pull-requests: write

jobs:
  generate:
    runs-on: ubuntu-latest
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22

      - name: Refuse stray markup in the repo
        run: node scripts/wikidata/check-clean.mjs

      - name: Generate pack
        run: node scripts/wikidata/generate.mjs
        env:
          ONLY: ${{ inputs.only }}
          REFRESH: ${{ inputs.refresh == 'true' && '1' || '0' }}

      - name: Keep a copy of the results
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: wikidata-results
          path: |
            content/packs/rare-air-wikidata.json
            scripts/wikidata/report.md
            scripts/wikidata/data-cache.json

      - name: Open a pull request
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          if [ -z "$(git status --porcelain)" ]; then
            echo "Nothing changed, no pull request needed."
            exit 0
          fi
          BR="wikidata/pack-$(date -u +%Y%m%d-%H%M)"
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git checkout -b "$BR"
          git add content/packs/rare-air-wikidata.json scripts/wikidata/data-cache.json scripts/wikidata/report.md
          git commit -m "Regenerate Wikidata pack"
          git push origin "$BR"
          gh pr create --base main --head "$BR" \
            --title "Regenerate Wikidata pack" \
            --body "Open scripts/wikidata/report.md in this pull request for the full report. Nothing goes live until you merge." \
            || echo "Could not open a pull request automatically. Open one from branch $BR in the Pull requests tab."
