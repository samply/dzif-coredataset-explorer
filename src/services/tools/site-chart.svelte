<script lang="ts">
  import { onDestroy } from "svelte";
  import { Chart } from "chart.js/auto";
  import { TreemapController, TreemapElement } from "chartjs-chart-treemap";
  import { getHeaders } from "../../config/chart-labels";
  import { language, t } from "../../config/i18n";
  import { backgroundColor } from "./chart-style";

  Chart.register(TreemapController, TreemapElement);

  type Study = { study: string; count: number };
  type Ttu = { ttu: string; count: number; studies: Study[] };
  type Site = { site: string; count: number; ttus: Ttu[] };

  /** What the treemap plugin hangs off each rectangle. */
  type TreemapRaw = { _data?: Row };

  /** Hierarchy built from the `orgout` stratifier: site -> TTU/TI -> study. */
  export let sites: Site[] = [];

  /** Drill path: nothing selected = all sites, then one site, then one TTU. */
  let selectedSite: string | null = null;
  let selectedTtu: string | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let chart: Chart | null = null;

  /* Plain functions rather than reactive assignments: they read $language
     when called, and every caller already re-runs on a language change. */
  const siteName = (code: string) =>
    getHeaders($language).orgUnit.get(code) ?? code;
  const ttuName = (code: string) =>
    getHeaders($language).affiliationTtu.get(code) ?? code;
  const studyName = (code: string) =>
    getHeaders($language).affiliationStudy.get(code) ?? code;

  const paletteColor = (index: number): string =>
    backgroundColor[index % backgroundColor.length];

  $: activeSite = selectedSite
    ? (sites.find((s) => s.site === selectedSite) ?? null)
    : null;
  $: activeTtu =
    activeSite && selectedTtu
      ? (activeSite.ttus.find((t) => t.ttu === selectedTtu) ?? null)
      : null;

  /* Breadcrumb entries; clicking one returns to that level. */
  $: trail = [
    { label: $t("sites_chart_all"), level: 0 },
    ...(activeSite ? [{ label: siteName(activeSite.site), level: 1 }] : []),
    ...(activeTtu ? [{ label: ttuName(activeTtu.ttu), level: 2 }] : []),
  ];

  const goToLevel = (level: number) => {
    if (level === 0) {
      selectedSite = null;
      selectedTtu = null;
    } else if (level === 1) {
      selectedTtu = null;
    }
  };

  type Row = { code: string; label: string; value: number; colorIndex: number };

  /** Rows for the current drill level, plus the colour index they inherit. */
  $: rows = activeTtu
    ? activeTtu.studies.map((s, i) => ({
        code: s.study,
        label: studyName(s.study),
        value: s.count,
        colorIndex: i,
      }))
    : activeSite
      ? activeSite.ttus.map((ttu, i) => ({
          code: ttu.ttu,
          label: ttuName(ttu.ttu),
          value: ttu.count,
          colorIndex: i,
        }))
      : sites.map((site, i) => ({
          code: site.site,
          label: siteName(site.site),
          value: site.count,
          colorIndex: i,
        }));

  $: total = rows.reduce((sum, r) => sum + r.value, 0);

  const drillInto = (code: string) => {
    if (activeTtu) return; // studies are the deepest level
    if (activeSite) selectedTtu = code;
    else selectedSite = code;
  };

  const describe = (label: string, value: number) => {
    const share = total > 0 ? Math.round((value / total) * 100) : 0;
    return `${label}: ${value} ${$t("axis_patients")} (${share}%)`;
  };

  const render = () => {
    if (!canvas) return;
    chart?.destroy();
    chart = null;
    if (rows.length === 0) return;

    const canDrill = !activeTtu;

    chart = new Chart(canvas, {
      type: "treemap",
      data: {
        datasets: [
          {
            type: "treemap" as const,
            data: rows.map((r) => ({ ...r })),
            key: "value",
            labels: {
              display: true,
              color: "#ffffff",
              font: { size: 11 },
              /* Long TTU/TI and study names: break them onto several lines
                 and end with "…" when the box is still too small. The
                 tooltip shows the full name. */
              wrap: true,
              overflow: "ellipsis",
              formatter: (ctx: { raw?: unknown }) => {
                const item = (ctx.raw as TreemapRaw | undefined)?._data;
                return item ? [item.label, String(item.value)] : [];
              },
            },
            backgroundColor: (ctx: { raw?: unknown }) =>
              paletteColor(
                (ctx.raw as TreemapRaw | undefined)?._data?.colorIndex ?? 0,
              ),
            borderWidth: 1,
            borderColor: "#ffffff",
            spacing: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_event, elements) => {
          if (!canDrill || elements.length === 0) return;
          const row = rows[elements[0].index];
          if (row) drillInto(row.code);
        },
        plugins: {
          legend: { display: false },
          title: { display: false },
          tooltip: {
            callbacks: {
              title: () => "",
              label: (item: { raw?: unknown }) => {
                const data = (item.raw as TreemapRaw | undefined)?._data;
                return data ? describe(data.label, data.value) : "";
              },
            },
          },
        },
      },
    });
  };

  /* Re-render whenever the data, the drill level or the language changes.
     `$t` is referenced so a language switch retranslates the chart. */
  $: if (canvas && ($t, rows, sites)) render();

  onDestroy(() => chart?.destroy());
</script>

<div class="site-chart">
  <div class="site-chart__bar">
    <nav class="site-chart__trail" aria-label={$t("sites_chart_trail")}>
      {#each trail as step, i (step.level)}
        {#if i > 0}<span class="site-chart__sep" aria-hidden="true">
            ›
          </span>{/if}
        {#if i === trail.length - 1}
          <span class="site-chart__crumb is-current">{step.label}</span>
        {:else}
          <button
            class="site-chart__crumb"
            onclick={() => goToLevel(step.level)}
          >
            {step.label}
          </button>
        {/if}
      {/each}
    </nav>
  </div>

  <p class="site-chart__hint">
    {activeTtu ? $t("sites_chart_deepest") : $t("sites_chart_drill_hint")}
    {$t("sites_chart_treemap_explainer")}
  </p>

  <div class="site-chart__canvas">
    <canvas bind:this={canvas} id="siteTreemap"></canvas>
  </div>
</div>
