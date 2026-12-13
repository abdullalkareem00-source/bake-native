---
'@bake-native/core': minor
'@bake-native/react': patch
---

`<table>`, `<caption>`, `<thead>`, `<tbody>`, `<tfoot>`, `<tr>`, `<td>` and `<th>` run on native targets. The core lays a table out as Chromium does (auto column widths from the cells' min- and max-content, rows as tall as their tallest cell, `vertical-align` in the row, the first `<thead>` on top and the first `<tfoot>` at the bottom, captions above or below, `colSpan`, kept in the baked first screen), paints collapsed borders on the CSS pixels Chromium paints them on, and exposes the table named by its caption with its rows, column headers and cells named by their contents. What it does not lay out fails closed: `<col>`, `<colgroup>`, `rowSpan` and `scope` and the properties `table-layout` and `border-spacing` when the app builds; `border-collapse: separate`, cells aligned by baseline, percentage or min / max sizes on cells, a table height, a `<th>` in a row with `<td>` cells (Chromium exposes it as a row header), collapsed borders on the table's outer edge or not solid, and `colSpan` cells wider than their columns when the page renders.
