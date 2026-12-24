# GIS

Coverage by LGA and ward. The shapes are stored in PostGIS. When no shapes are loaded,
the coverage endpoint returns a ranked table instead of a map.

## Loading boundaries

```bash
php artisan gis:load-boundaries lga  database/data/jigawa-lga-boundaries.geojson
php artisan gis:load-boundaries ward path/to/jigawa-wards.geojson
```

The input is a GeoJSON `FeatureCollection` of polygons. Re-running updates in place.

- Each feature needs a `name`. Ward features also need `lga_name`. The property names can
  be changed in [`config/gis.php`](../../../../config/gis.php).
- The join `code` is a slug of the name, so it matches the registry's LGA and ward values.
- On PostgreSQL the loader also fills a PostGIS `geom` column.

## The LGA boundaries in the repo

`database/data/jigawa-lga-boundaries.geojson` holds the outlines of all 27 LGAs.
`ReportingSampleSeeder` loads it.

| | |
| --- | --- |
| Source | geoBoundaries `gbOpen` NGA ADM2, from GRID3 Nigeria 2022 |
| Licence | **CC BY 4.0.** Credit the source wherever the map is published |
| Projection | EPSG:4326 |

- **How the LGAs were picked.** An LGA was included if its centre falls inside Jigawa.
  Names alone don't work, because some repeat in other States: Garki is in both Jigawa
  and the FCT.
- **Checked against the registry.** The 27 picked match the `Lga` enum.
- **Left as published.** The shapes have not been edited, and `JigawaBoundariesTest`
  checks all of this.

**Ward boundaries are not included.** Never draw or estimate them by hand. When you have
a real file, load it with the `ward` command. GRID3 Nigeria and OCHA HDX publish ward
boundaries; reproject the file to EPSG:4326 first.

## Coverage endpoint

`GET /gis/coverage?level=lga|ward` needs `dashboard.view` and follows the caller's scope.

- With boundaries loaded, it returns `mode: choropleth` and a GeoJSON feature collection
  with counts on each feature.
- Without them, it returns `mode: table` and ranked `rows`.

The web maps draw the LGA outlines bundled with the app and read only `rows`, so they
need no map tiles.

Tests: `tests/Feature/Reporting/GisCoverageTest`, `JigawaBoundariesTest`.
