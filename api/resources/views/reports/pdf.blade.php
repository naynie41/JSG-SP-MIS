{{-- Branded report template (PRD FR-RPT-03). `$crest` is the state crest as a data URI --}}
{{-- (Dompdf runs with remote loading off); it is null only where PHP cannot place images. --}}
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        @page { margin: 38px 36px 58px 36px; }
        body { font-family: "Hanken Grotesk", "Space Grotesk", "DejaVu Sans", sans-serif; color: #181818; font-size: 11px; line-height: 1.05; }

        /* The letterhead runs to the edges of the first page. */
        .letterhead { margin: -38px -36px 18px -36px; padding: 22px 36px 20px 36px; background: #2C3512; border-bottom: 5px solid #C6F135; }
        .letterhead table { width: 100%; border-collapse: collapse; }
        .letterhead td { vertical-align: middle; }
        td.crest { width: 104px; }
        .crest div { width: 84px; padding: 10px 0 8px 0; background: #FFFFFF; border-radius: 10px; text-align: center; }
        .crest img { width: 68px; height: 59px; }
        .org { font-size: 11px; color: #C6F135; }
        .title { font-family: "Space Grotesk", "DejaVu Sans", sans-serif; font-size: 27px; line-height: 1.15; color: #FFFFFF; margin: 1px 0 4px 0; }
        .sub { font-size: 11px; color: #E3E7D6; }

        table.tiles { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
        td.tile { width: 25%; vertical-align: top; padding: 0 12px 10px 0; }
        .tile-value { font-family: "Space Grotesk", "DejaVu Sans", sans-serif; font-size: 27px; line-height: 1.1; color: #2C3512; }
        .tile-value.long { font-size: 17px; padding: 6px 0 4px 0; }
        .tile-label { font-size: 12px; font-weight: bold; margin-top: 3px; }
        .tile-note { font-size: 10px; color: #52564A; margin-top: 1px; }

        /* Cards are table cells, so two side by side are always the same height. */
        table.figure-row { width: 100%; border-collapse: separate; border-spacing: 0; margin-bottom: 12px; page-break-inside: avoid; }
        td.figure { width: 49%; vertical-align: top; border: 1px solid #DDE0D3; border-radius: 10px; padding: 13px 15px 12px 15px; }
        td.figure.wide { width: 100%; }
        td.gap { width: 2%; }
        .figure-title, .table-title { font-family: "Space Grotesk", "DejaVu Sans", sans-serif; font-size: 14px; line-height: 1.2; color: #2C3512; }
        .figure-sub { font-size: 10px; color: #52564A; margin-top: 2px; }
        .figure-img { display: block; margin-top: 10px; }
        table.figure-items { width: 100%; border-collapse: collapse; margin-top: 8px; }
        table.figure-items td { font-size: 10.5px; padding: 4px 0; border-top: 1px solid #E8EADF; }
        table.figure-items tr:first-child td { border-top: 0; }
        table.figure-items td.value { text-align: right; font-weight: bold; white-space: nowrap; }
        .chip { display: inline-block; width: 9px; height: 9px; margin-right: 6px; border-radius: 2px; }
        .figure-note { font-size: 9.5px; color: #52564A; margin-top: 7px; }

        table.summary { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
        table.summary td.section { width: 33%; vertical-align: top; padding: 0 22px 14px 0; }
        table.summary td.section:last-child { padding-right: 0; }
        .section-title { font-size: 12px; font-weight: bold; color: #2C3512; border-bottom: 1.5px solid #2C3512; padding-bottom: 4px; }
        table.items { width: 100%; border-collapse: collapse; }
        table.items td { padding: 4px 0; font-size: 10.5px; border-bottom: 1px solid #E8EADF; }
        table.items td.value { text-align: right; font-weight: bold; }

        .table-title { margin: 8px 0 8px 0; }
        table.data { width: 100%; border-collapse: collapse; }
        table.data th { background: #EEF1E4; color: #2C3512; text-align: left; vertical-align: bottom; padding: 8px 9px; font-size: 10px; border-bottom: 1.5px solid #2C3512; }
        table.data td { padding: 7px 9px; border-bottom: 1px solid #E8EADF; font-size: 10.5px; vertical-align: top; }
        table.data tr { page-break-inside: avoid; }
        table.data .num { text-align: right; }
        table.data td.num, table.data td.date { white-space: nowrap; }
        .cut { margin: 0 0 10px 0; padding: 9px 11px; background: #EEF1E4; border-radius: 6px; font-size: 10.5px; }
        .empty { padding: 18px 9px; color: #52564A; }

        .foot { position: fixed; bottom: -32px; left: 0; right: 0; color: #52564A; font-size: 9px; border-top: 1px solid #DDE0D3; padding-top: 7px; }
    </style>
</head>
<body>
    <div class="letterhead">
        <table>
            <tr>
                @if (! empty($crest))
                    <td class="crest"><div><img src="{{ $crest }}" alt="Jigawa State crest"></div></td>
                @endif
                <td>
                    <div class="org">Jigawa State · Social protection</div>
                    <div class="title">{{ $data->title }}</div>
                    <div class="sub">{{ $data->subtitle }}</div>
                    <div class="sub">{{ $data->scopeLabel }} · {{ $data->generatedAt->format('j F Y, H:i') }}</div>
                </td>
            </tr>
        </table>
    </div>

    @if ($data->highlights !== [])
        <table class="tiles">
            @foreach (array_chunk($data->highlights, 4) as $tiles)
                <tr>
                    @foreach ($tiles as $tile)
                        <td class="tile">
                            <div class="{{ mb_strlen($tile['value']) > 9 ? 'tile-value long' : 'tile-value' }}">{{ $tile['value'] }}</div>
                            <div class="tile-label">{{ $tile['label'] }}</div>
                            @if (! empty($tile['note']))
                                <div class="tile-note">{{ $tile['note'] }}</div>
                            @endif
                        </td>
                    @endforeach
                    @for ($i = count($tiles); $i < 4; $i++)
                        <td class="tile"></td>
                    @endfor
                </tr>
            @endforeach
        </table>
    @endif

    {{-- Chart cards, two to a row; a card is never split across a page. --}}
    @foreach ($data->figureRows() as $figures)
        <table class="figure-row">
            <tr>
                @foreach ($figures as $figure)
                    @if (! $loop->first)
                        <td class="gap"></td>
                    @endif
                    <td class="{{ $figure->wide ? 'figure wide' : 'figure' }}">
                        <div class="figure-title">{{ $figure->title }}</div>
                        @if ($figure->subtitle)
                            <div class="figure-sub">{{ $figure->subtitle }}</div>
                        @endif
                        @if ($figure->image)
                            <img class="figure-img" src="{{ $figure->image }}" width="{{ $figure->imageWidth }}" height="{{ $figure->imageHeight }}" alt="">
                        @endif
                        @if ($figure->items !== [])
                            <table class="figure-items">
                                @foreach ($figure->items as $item)
                                    <tr>
                                        <td>
                                            @if (! empty($item['color']))
                                                <span class="chip" style="background: {{ $item['color'] }};"></span>
                                            @endif
                                            {{ $item['label'] }}
                                        </td>
                                        <td class="value">{{ $item['value'] }}</td>
                                    </tr>
                                @endforeach
                            </table>
                        @endif
                        @if ($figure->note)
                            <div class="figure-note">{{ $figure->note }}</div>
                        @endif
                    </td>
                @endforeach
                @if (count($figures) === 1 && ! $figures[0]->wide)
                    <td class="gap"></td>
                    <td style="width: 49%;"></td>
                @endif
            </tr>
        </table>
    @endforeach

    {{-- A short table under the charts starts whole on the next page rather than leaving
         a few orphan rows; a long one flows across pages as usual. --}}
    @php($keepTogether = $data->figures !== [] && $data->summary === [] && $data->rowCount() <= 10)
    @if ($keepTogether)
        <div style="page-break-inside: avoid;">
    @endif
    @if ($data->summary !== [])
        {{-- Three sections to a row: Dompdf lays out tables reliably, flex not at all. A long --}}
        {{-- one is run in three columns of its own, since a row cannot break across pages. --}}
        @php([$long, $short] = collect($data->summary)->partition(fn ($section) => count($section->items) > 12)->map->values())
        <table class="summary">
            @foreach ($short->chunk(3)->map->values() as $sections)
                <tr>
                    @foreach ($sections as $section)
                        <td class="section">
                            <div class="section-title">{{ $section->title }}</div>
                            <table class="items">
                                @foreach ($section->items as $item)
                                    <tr>
                                        <td>{{ $item['label'] }}</td>
                                        <td class="value">{{ $item['value'] }}</td>
                                    </tr>
                                @endforeach
                            </table>
                        </td>
                    @endforeach
                    @for ($i = count($sections); $i < 3; $i++)
                        <td class="section"></td>
                    @endfor
                </tr>
            @endforeach
            @foreach ($long as $section)
                <tr>
                    @foreach (array_chunk($section->items, (int) ceil(count($section->items) / 3)) as $items)
                        <td class="section">
                            <div class="section-title">{{ $loop->first ? $section->title : "\u{00A0}" }}</div>
                            <table class="items">
                                @foreach ($items as $item)
                                    <tr>
                                        <td>{{ $item['label'] }}</td>
                                        <td class="value">{{ $item['value'] }}</td>
                                    </tr>
                                @endforeach
                            </table>
                        </td>
                    @endforeach
                </tr>
            @endforeach
        </table>
    @endif

    @if ($data->figures !== [] && $data->columns !== [])
        <div class="table-title">{{ ['mda-dashboard' => 'How your programmes are doing', 'state-dashboard' => 'How programmes are doing', 'executive-report' => 'Every programme', 'monthly_project' => 'Every project'][$data->reportKey] ?? 'Details' }}</div>
    @endif

    {{-- A report with no COLUMNS has no table — it is figures only, like "People in the
         register". Without this guard such a report ends on a lone "No data for this
         scope.", which reads as a failure on a page that is in fact complete. A report
         that HAS columns and no rows still says so: that genuinely is an empty result. --}}
    @php($rows ??= $data->rows)
    @if ($data->columns !== [])
        @if (count($rows) < $data->rowCount())
            <div class="cut">This PDF shows the first {{ number_format(count($rows)) }} of {{ number_format($data->rowCount()) }} rows. Choose CSV or Excel for the full list.</div>
        @endif
        <table class="data">
            <thead>
                <tr>
                    @foreach ($data->columns as $column)
                        <th class="{{ $column->numeric ? 'num' : '' }}">{{ $column->label }}</th>
                    @endforeach
                </tr>
            </thead>
            <tbody>
                @forelse ($rows as $row)
                    <tr>
                        @foreach ($data->columns as $column)
                            @php($cell = $data->cell($row, $column))
                            @php($text = \App\Domain\Reporting\Export\PdfExporter::readable($cell))
                            <td class="{{ $column->numeric ? 'num' : ($text !== $cell ? 'date' : '') }}">{{ $text }}</td>
                        @endforeach
                    </tr>
                @empty
                    <tr><td class="empty" colspan="{{ max(1, count($data->columns)) }}">No data for this scope.</td></tr>
                @endforelse
            </tbody>
        </table>
        @if ($data->tableNote)
            <div class="figure-note">{{ $data->tableNote }}</div>
        @endif
    @endif
    @if ($keepTogether)
        </div>
    @endif

    {{-- Some of these reports do list people, so the footer claims nothing about the contents. --}}
    <div class="foot">JIG-SPOTS · Confidential, not for redistribution</div>
</body>
</html>
