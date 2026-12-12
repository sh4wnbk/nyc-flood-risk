# Sources

| Data | Where it came from | License |
| --- | --- | --- |
| NOAA NCEI Daily Summaries — Central Park (Station `USW00094728`, daily precipitation `PRCP`, 2015–2026) | Dataset page: https://www.ncei.noaa.gov/cdo-web/datasets/GHCND/stations/GHCND:USW00094728/detail — API endpoint (used for download): https://www.ncei.noaa.gov/access/services/data/v1 | U.S. Government Work (Public Domain) |
| NYC Open Data — 311 Service Requests from 2010 to 2019 (`76ig-c548`, `Sewer / Street Flooding (SJ)`) | Dataset page: https://data.cityofnewyork.us/d/76ig-c548 — API endpoint (used for download): https://data.cityofnewyork.us/resource/76ig-c548.json | NYC Open Data Terms of Use (Public Data) |
| NYC Open Data — 311 Service Requests from 2020 to Present (`erm2-nwe9`, `Street Flooding (SJ)` & `Flooding on Street`) | Dataset page: https://data.cityofnewyork.us/d/erm2-nwe9 — API endpoint (used for download): https://data.cityofnewyork.us/resource/erm2-nwe9.json | NYC Open Data Terms of Use (Public Data) |
| NYC Department of City Planning — Borough Boundaries (`gthc-hcne`, water excluded) | Dataset page: https://data.cityofnewyork.us/d/gthc-hcne — API endpoint (used for download): https://data.cityofnewyork.us/resource/gthc-hcne.geojson | NYC Open Data Terms of Use (Public Data) |
| `app/flood_model.json` | Derived locally via `scripts/fetch_and_split.py`, `scripts/fit_and_validate.py`, and `scripts/evaluate_and_export.py` | Project output (MIT / Public) |
| `app/nyc_map.json` | Simplified EPSG:26918 SVG borough paths & Central Park station coordinates derived via `scripts/build_nyc_map.py` | Project output (MIT / Public) |
