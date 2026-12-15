<script lang="ts">
  import { onMount } from "svelte";

  import { getHeaders, getTooltips } from "./config/environment";
  import { language, t } from "./config/i18n";
  import ScrollToTop from "./services/tools/top-anker.svelte";
  import SiteFooter from "./services/tools/site-footer.svelte";
  import LanguageSwitch from "./services/tools/language-switch.svelte";
  import SiteChart from "./services/tools/site-chart.svelte";
  import { writable } from "svelte/store";
  import QRCode from "qrcode";
  // Import Lens CSS and JS bundles
  import "@samply/lens/style.css";

  import "@samply/lens";

  import "./app.css";

  /** Site -> TTU/TI -> study hierarchy handed to <SiteChart>. */
  let siteHierarchy: Site[] = [];

  import {
    setOptions,
    setCatalogue,
    type LensOptions,
    type Catalogue,
    markSiteClaimed,
    removeFailedSite,
    selectSite,
    unselectSite,
  } from "@samply/lens";
  import optionsDe from "./config/options-de.json";
  import optionsEn from "./config/options-en.json";
  import catalogueDe from "./config/catalogue-de.json";
  import catalogueEn from "./config/catalogue-en.json";
  import { lensTexts } from "./config/translations";

  // Negotiate overlay state
  let showNegotiateOverlay = false;
  let currentQueryUrl = "";

  const catalogues = { de: catalogueDe, en: catalogueEn };
  const lensOptions = { de: optionsDe, en: optionsEn };

  /** The options file's chartOptions, with each chart's tooltip titles added
      from the catalogue. Tooltips already in the options file win. */
  const withTooltips = (language: "de" | "en") => {
    const chartOptions: Record<string, Record<string, unknown>> = {
      ...lensOptions[language].chartOptions,
    };
    for (const [dataKey, labels] of Object.entries(getTooltips(language))) {
      const existing = chartOptions[dataKey] ?? {};
      chartOptions[dataKey] = {
        ...existing,
        tooltips: { ...labels, ...(existing.tooltips as object | undefined) },
      };
    }
    return chartOptions;
  };

  /* Re-applied whenever the language changes so that Lens' own texts, the
     options (chart legends, result summary) and the catalogue all follow the
     switch without a reload. */
  $: {
    setOptions({
      ...(lensOptions[$language] as LensOptions),
      chartOptions: withTooltips($language),
      language: $language,
      texts: lensTexts,
    } as LensOptions);
    setCatalogue(catalogues[$language] as Catalogue);
  }

  $: headers = getHeaders($language);

  onMount(() => {
    // Handle header shrinking on scroll
    const header = document.querySelector("header");

    const handleScroll = () => {
      const scrollTop =
        window.pageYOffset || document.documentElement.scrollTop;

      if (scrollTop > 50) {
        header?.classList.add("scrolled");
        document.body.classList.add("header-scrolled");
      } else {
        header?.classList.remove("scrolled");
        document.body.classList.remove("header-scrolled");
      }
    };

    window.addEventListener("scroll", handleScroll);

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  });

  window.addEventListener("lens-negotiate-triggered", () => {
    // Get current URL with query parameters
    currentQueryUrl = window.location.href;
    showNegotiateOverlay = true;
    document.body.style.overflow = "hidden"; // Prevent background scrolling

    // Generate QR code after DOM updates
    setTimeout(() => {
      const qrContainer = document.getElementById("qrcode");
      if (qrContainer) {
        qrContainer.innerHTML = ""; // Clear previous QR code
        const canvas = document.createElement("canvas");
        qrContainer.appendChild(canvas);
        QRCode.toCanvas(canvas, currentQueryUrl, {
          width: 200,
          margin: 0,
          color: { dark: "#001e50", light: "#ffffff" },
        });
      }
    }, 100);
  });

  // Studies data
  const studies = [
    {
      key: "TX",
      name: "Transplantations-Kohorte",
      link: "https://www.dzif.de/de/arbeitsgruppe/transplantationskohorte",
      contact: "daniela.schindler@tum.de",
    },
    {
      key: "HIV",
      name: "HIV-Kohorte",
      link: "dzif.de",
      contact: "hiv-kohorte@dzif.de",
    },
    {
      key: "FWS",
      name: "Fever Without Source",
      link: "dzif.de",
      contact: "fws@dzif.de",
    },
    {
      key: "FWSC",
      name: "Fever Without Source - Children",
      link: "dzif.de",
      contact: "fwsc@dzif.de",
    },
    {
      key: "TIARA",
      name: "MDRO colonization in complex surgical patients",
      link: "dzif.de",
      contact: "tiara@dzif.de",
    },
    {
      key: "TBC",
      name: "Tuberkulose",
      link: "dzif.de",
      contact: "tbc@dzif.de",
    },
    {
      key: "KS",
      name: "Eppstein Barr Virus",
      link: "dzif.de",
      contact: "ks@dzif.de",
    },
    {
      key: "LACHMI",
      name: "Controlled Human Malaria Infection",
      link: "dzif.de",
      contact: "lachmi@dzif.de",
    },
    {
      key: "HBV",
      name: "Hepatitis-Kohorte",
      link: "dzif.de",
      contact: "hbv@dzif.de",
    },
    {
      key: "COVT",
      name: "COVID Autopsieregister",
      link: "dzif.de",
      contact: "covt@dzif.de",
    },
    {
      key: "CRYO",
      name: "DZIF Gewebebank",
      link: "dzif.de",
      contact: "cryo@dzif.de",
    },
    {
      key: "OTHER",
      name: "Andere Kohorte/Studie",
      link: "dzif.de",
      contact: "info@dzif.de",
    },
  ];

  // External databases
  const externalDatabases = [
    {
      name: "BacDive",
      url: "https://bacdive.dsmz.de/",
      description: "Bacterial Diversity Metadatabase",
    },
    {
      name: "EnteroBase",
      url: "https://enterobase.dsmz.de/",
      description: "Genomic Database for Enteric Pathogens",
    },
    {
      name: "ZBR DZIF",
      url: "https://zbr.dzif.de/",
      description: "DZIF Zentrales Biorepository",
    },
  ];

  const updateChart = () => {
    if (result === null) {
      return;
    }

    let sites: Site[] = [];

    /* `orgout` buckets are "site#ttu#study" -> patient count. Add the count,
       not 1: adding 1 per bucket counts distinct combinations, so a site with
       one bucket of 40 patients looked the same as a site with one patient. */
    for (const [bucket, patients] of Object.entries(
      result.stratifiers.orgout,
    )) {
      const values = bucket.split("#");

      if (values.length === 3) {
        let site = sites.find((s) => s.site === values[0]);
        if (!site) {
          site = {
            site: values[0],
            count: 0,
            ttus: [],
          };
          sites.push(site);
        }
        site.count += patients;

        let ttu = site.ttus.find((t) => t.ttu === values[1]);
        if (!ttu) {
          ttu = {
            ttu: values[1],
            count: 0,
            studies: [],
          };
          site.ttus.push(ttu);
        }
        ttu.count += patients;

        let study = ttu.studies.find((s) => s.study === values[2]);
        if (!study) {
          study = {
            study: values[2],
            count: 0,
          };
          ttu.studies.push(study);
        }
        study.count += patients;
      }
    }
    siteHierarchy = sites;
  };

  function closeNegotiateOverlay() {
    showNegotiateOverlay = false;
    document.body.style.overflow = ""; // Restore scrolling
  }

  function copyUrlToClipboard() {
    navigator.clipboard.writeText(currentQueryUrl).then(() => {
      alert($t("negotiate_copied"));
    });
  }

  //import { buildLibrary, buildMeasure } from './cql-measure';
  import { PUBLIC_BACKEND_URL } from "$app/env/public";
  import {
    clearSiteResults,
    getAst,
    setSiteResult,
    showToast,
    type LensResult,
  } from "@samply/lens";

  type Site = {
    site: string;
    count: number;
    ttus: Ttu[];
  };

  type Ttu = {
    ttu: string;
    count: number;
    studies: Study[];
  };

  type Study = {
    study: string;
    count: number;
  };

  let result: LensResult | null;

  // Chart filtering functionality
  let showChartFilter = false;

  // Define all available charts with their IDs and titles
  /* Titles come from the dictionary so the chart filter matches the chart
     headings in both languages. */
  const availableCharts = [
    { id: "study-ttu", titleKey: "chart_study_ttu" },
    { id: "study-kohorte", titleKey: "chart_study_cohort" },
    { id: "gender", titleKey: "chart_gender" },
    { id: "diseases", titleKey: "chart_diseases" },
    { id: "smoker", titleKey: "chart_smoker" },
    { id: "virus", titleKey: "chart_virus" },
    { id: "cardiovascular", titleKey: "chart_cardiovascular" },
    { id: "diabetes", titleKey: "chart_diabetes" },
    { id: "rheumatology", titleKey: "chart_rheumatology" },
    { id: "liver", titleKey: "chart_liver" },
    { id: "lung", titleKey: "chart_lung" },
    { id: "neuro", titleKey: "chart_neuro" },
    { id: "age", titleKey: "chart_age" },
    { id: "samples-liquid", titleKey: "chart_samples_liquid" },
    { id: "samples-tissue", titleKey: "chart_samples_tissue" },
    { id: "infection", titleKey: "chart_infection" },
    { id: "transplant", titleKey: "chart_transplants" },
    { id: "sites-multi", titleKey: "chart_sites_title" },
  ] as const;

  let chartVisibility = availableCharts.reduce(
    (acc, chart) => {
      acc[chart.id] = true;
      return acc;
    },
    {} as Record<string, boolean>,
  );

  function toggleChartFilter() {
    showChartFilter = !showChartFilter;
  }

  function toggleChart(chartId: string) {
    chartVisibility[chartId] = !chartVisibility[chartId];
  }

  function showAllCharts() {
    Object.keys(chartVisibility).forEach((key) => {
      chartVisibility[key] = true;
    });
  }

  function hideAllCharts() {
    Object.keys(chartVisibility).forEach((key) => {
      chartVisibility[key] = false;
    });
  }

  $: visibleChartsCount = Object.values(chartVisibility).filter(
    (v) => v,
  ).length;
  $: totalChartsCount = Object.keys(chartVisibility).length;

  /**
   * Helper function to check if a stratifier exists in the result
   * @param lens - The LensResult to check
   * @param stratifierName - The name of the stratifier to look for
   * @returns true if the stratifier exists, false otherwise
   */
  export function hasStratifier(
    lens: LensResult,
    stratifierName: string,
  ): boolean {
    return lens?.stratifiers?.[stratifierName] !== undefined;
  }

  /**
   * Helper function to check if multiple stratifiers exist
   * @param lens - The LensResult to check
   * @param stratifierNames - Array of stratifier names to check
   * @returns true if ALL stratifiers exist, false if any are missing
   */
  export function hasAllStratifiers(
    lens: LensResult,
    stratifierNames: string[],
  ): boolean {
    return stratifierNames.every((name) => hasStratifier(lens, name));
  }

  export function combineStratifiers(
    lens: LensResult,
    sourceNames: string[],
    outName: string,
  ): LensResult {
    const combined: Record<string, number> = {};

    // Combine source stratifiers
    for (const name of sourceNames) {
      const strat = lens.stratifiers[name];
      if (!strat) {
        console.warn(
          `Stratifier "${name}" does not exist in result. Skipping.`,
        );
        continue; // Skip this stratifier and continue with others
      }

      for (const [bucket, value] of Object.entries(strat)) {
        combined[bucket] = (combined[bucket] ?? 0) + value;
      }
    }

    // Build new stratifiers object
    const newStratifiers: LensResult["stratifiers"] = {};

    for (const [name, strat] of Object.entries(lens.stratifiers)) {
      if (!sourceNames.includes(name)) {
        newStratifiers[name] = strat;
      }
    }

    // Insert combined stratifier
    newStratifiers[outName] = combined;

    return {
      stratifiers: newStratifiers,
      totals: { ...lens.totals },
    };
  }

  const requestBackend = async () => {
    unselectSite("dzif");
    clearSiteResults();
    markSiteClaimed("dzif");

    let backendUrl: string | undefined;

    backendUrl = PUBLIC_BACKEND_URL;
    if (backendUrl === undefined) {
      backendUrl = "http://localhost:3001";
    }

    try {
      const response = await fetch(`${backendUrl}/query/lens/exec`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(getAst()),
        redirect: "manual", // Used to detect redirects
      });

      result = await response.json();

      if (result != null && isLensResultEmpty(result)) {
        setSiteResult("dzif", result);
        showToast($t("results_empty"), "info");
        return;
      }

      if (result != null) {
        /* Drop "N" (no) before cardvasc() merges this stratifier away - the
           chart shows who has a cardiovascular finding, not who lacks one. */
        result = filterStratifierBuckets(
          result,
          "cardvasc",
          ["YHA", "YCA", "YHF", "YPAVK", "YRV", "YCS", "YOTHER"],
          "cardvasc",
        );

        cardvasc();
        anamneseOut();
        virusout();

        result = filterStratifierBuckets(
          result,
          "diabetes",
          ["1", "2A", "2B", "3", "4"],
          "diabetes",
        );

        result = filterStratifierBuckets(
          result,
          "neuro",
          ["YMP", "YDM", "YMS", "YNE", "YOTH"],
          "neuro",
        );

        result = filterStratifierBuckets(
          result,
          "chr_liverdis",
          ["YAL", "YCIH", "YFL", "YLZ", "YOTHER"],
          "chr_liverdis",
        );

        result = filterStratifierBuckets(
          result,
          "chr_lung",
          ["YA", "YCOP", "YPF", "YPH", "YOHS", "YSA", "YOSAS", "YCF", "YOTHER"],
          "chr_lung",
        );

        result = filterStratifierBuckets(
          result,
          "rheu_immu",
          ["YCIBD", "YRA", "YCG", "YVT", "YCGID", "YOTHER"],
          "rheu_immu",
        );

        /* Das Diagramm zeigt die aufgetretenen Infektionen, nicht ihr
           Ausbleiben - "N" (keine Infektion) gehoert nicht hinein. */
        result = filterStratifierBuckets(
          result,
          "infection",
          ["BSI", "PNE", "HWI", "ZNS", "IAI", "WUI", "OTHER"],
          "infection",
        );

        setSiteResult("dzif", result);
        updateChart();
        selectSite("dzif");
      }
    } catch (error) {
      console.error(error);
      showToast($t("results_backend_error"), "error");
      removeFailedSite("dzif");
      result = null;
    }
  };

  export function isLensResultEmpty(result: LensResult): boolean {
    // Check each stratifier bucket is empty
    for (const stratifier of Object.values(result.stratifiers)) {
      if (Object.keys(stratifier).length > 0) {
        return false;
      }
    }

    // Check totals are all zero
    for (const value of Object.values(result.totals)) {
      if (value !== 0) {
        return false;
      }
    }

    return true;
  }

  export function filterStratifierBuckets(
    lens: LensResult,
    stratifierName: string,
    keepBuckets: string[],
    outName: string,
  ): LensResult {
    const strat = lens.stratifiers[stratifierName];

    // If stratifier doesn't exist, return original result unchanged
    if (!strat) {
      console.warn(
        `Stratifier "${stratifierName}" does not exist in result. Skipping filter.`,
      );
      return lens;
    }

    const filtered: Record<string, number> = {};

    for (const bucket of keepBuckets) {
      if (bucket in strat) {
        filtered[bucket] = strat[bucket];
      }
    }

    const newStratifiers: LensResult["stratifiers"] = {};

    // Remove original stratifier
    for (const [name, value] of Object.entries(lens.stratifiers)) {
      if (name !== stratifierName) {
        newStratifiers[name] = value;
      }
    }

    // Insert filtered stratifier
    newStratifiers[outName] = filtered;

    return {
      stratifiers: newStratifiers,
      totals: { ...lens.totals },
    };
  }

  let showHinweis = writable(true);

  function closeHinweis() {
    showHinweis.set(false);
  }
  // Around line 559
  const ChartBackgroundColors: string[] = [
    "#001e50", // 1. DZIF Dark Navy (brand color)
    "#0066a1", // 2. Medium Blue
    "#00a0c6", // 3. Teal/Cyan
    "#00b4a0", // 4. Turquoise
    "#26a69a", // 5. Teal-Green ⭐ NEW - smooth transition
    "#66bb6a", // 6. Medium Green
    "#9ccc65", // 7. Yellow-Green
    "#ffb74d", // 8. Warm Orange ⭐ Softer than before
    "#ff8a65", // 9. Soft Coral ⭐ Softer than before
    "#90a4ae", // 10. Blue Grey - ties back to blues
  ];

  let catalogueopen = false;

  window.addEventListener("popstate", function () {
    window.location.reload();
  });

  window.addEventListener("lens-search-triggered", () => {
    requestBackend();
  });

  const cardvasc = () => {
    if (result != null) {
      if (!hasStratifier(result, "cardvasc")) {
        return;
      }

      let resulta = ["cardvasc"];

      let tmp = filterStratifierBuckets(
        result,
        "cardvaschd",
        ["Y"],
        "cardvaschd",
      );

      if (tmp.stratifiers.cardvaschd.Y !== undefined) {
        result = {
          ...tmp,
          stratifiers: {
            ...tmp.stratifiers,
            cardvaschd: {
              cardvaschd: tmp.stratifiers.cardvaschd.Y,
            },
          },
        };

        resulta.push("cardvaschd");
      }

      tmp = filterStratifierBuckets(result, "cardvasht", ["Y"], "cardvasht");

      if (tmp.stratifiers.cardvasht.Y !== undefined) {
        result = {
          ...tmp,
          stratifiers: {
            ...tmp.stratifiers,
            cardvasht: {
              cardvasht: tmp.stratifiers.cardvasht.Y,
            },
          },
        };

        resulta.push("cardvasht");
      }

      result = combineStratifiers(result, resulta, "card");
    }
  };

  const virusout = () => {
    if (result != null) {
      if (!hasStratifier(result, "chr_virus_hiv")) {
        return;
      }
      let resulta = [];
      let tmp = filterStratifierBuckets(
        result,
        "chr_virus_hiv",
        ["Y"],
        "chr_virus_hiv",
      );

      if (tmp.stratifiers.chr_virus_hiv.Y !== undefined) {
        tmp = {
          ...tmp,
          stratifiers: {
            ...tmp.stratifiers,
            chr_virus_hiv: {
              chr_virus_hiv: tmp.stratifiers.chr_virus_hiv.Y,
            },
          },
        };

        resulta.push("chr_virus_hiv");
      }

      tmp = filterStratifierBuckets(
        tmp,
        "chr_virus_hbv",
        ["Y"],
        "chr_virus_hbv",
      );

      if (tmp.stratifiers.chr_virus_hbv.Y !== undefined) {
        tmp = {
          ...tmp,
          stratifiers: {
            ...tmp.stratifiers,
            chr_virus_hbv: {
              chr_virus_hbv: tmp.stratifiers.chr_virus_hbv.Y,
            },
          },
        };
        resulta.push("chr_virus_hbv");
      }

      tmp = filterStratifierBuckets(
        tmp,
        "chr_virus_hcv",
        ["Y"],
        "chr_virus_hcv",
      );

      if (tmp.stratifiers.chr_virus_hcv.Y !== undefined) {
        tmp = {
          ...tmp,
          stratifiers: {
            ...tmp.stratifiers,
            chr_virus_hcv: {
              chr_virus_hcv: tmp.stratifiers.chr_virus_hcv.Y,
            },
          },
        };
        resulta.push("chr_virus_hcv");
      }

      tmp = filterStratifierBuckets(
        tmp,
        "chr_virus_other",
        ["Y"],
        "chr_virus_other",
      );

      if (tmp.stratifiers.chr_virus_other.Y !== undefined) {
        tmp = {
          ...tmp,
          stratifiers: {
            ...tmp.stratifiers,
            chr_virus_other: {
              chr_virus_other: tmp.stratifiers.chr_virus_other.Y,
            },
          },
        };

        resulta.push("chr_virus_other");
      }

      result = combineStratifiers(tmp, resulta, "virus");
    }
  };

  const anamneseOut = () => {
    if (result != null) {
      if (!hasStratifier(result, "mh_kidchr")) {
        return;
      }
      let resulta = ["mh_kidchr", "chr_myobakt", "tumor_active"];

      let tmp = filterStratifierBuckets(
        result,
        "chr_myobakt",
        ["YT", "YOTHER"],
        "chr_myobakt",
      );

      tmp = filterStratifierBuckets(
        tmp,
        "mh_kidchr",
        ["YH", "YWOH"],
        "mh_kidchr",
      );

      tmp = filterStratifierBuckets(
        tmp,
        "tumor_active",
        ["A", "IR"],
        "tumor_active",
      );

      /* Yes/no diseases contribute a single bar each, named after the
         stratifier. `?.` because a backend running an older yaasb config does
         not send mh_dyslip/mh_psy yet. */
      for (const name of ["malaria", "mh_dyslip", "mh_psy"]) {
        tmp = filterStratifierBuckets(tmp, name, ["Y"], name);

        const yes = tmp.stratifiers[name]?.Y;
        if (yes !== undefined) {
          tmp = {
            ...tmp,
            stratifiers: { ...tmp.stratifiers, [name]: { [name]: yes } },
          };
          resulta.push(name);
        }
      }
      result = tmp;

      result = combineStratifiers(result, resulta, "diseases");
    }
  };
</script>

{#if $showHinweis}
  <div class="hinweisBox">
    <button
      class="closeBtn"
      on:click={closeHinweis}
      aria-label={$t("notice_close")}
    >
      &times;
    </button>
    <p><strong>{$t("notice_title")}</strong></p>
    <p>{$t("notice_body")}</p>
    <p>
      {$t("notice_feedback")}
      <a href="mailto:patrick.skowronek@medma.uni-heidelberg.de">
        patrick.skowronek@medma.uni-heidelberg.de
      </a>
    </p>
  </div>
{/if}

<div class="page">
  <header>
    <img src="../assets/dzif-Logo.svg" alt={$t("logo_alt")} />
    <h1>{$t("app_title")}</h1>
    <LanguageSwitch />
  </header>
  <main>
    <div class="search">
      <div class="search-wrapper">
        <lens-search-bar-multiple
          noMatchesFoundMessage={$t("search_no_matches")}
          placeholderText={$t("search_placeholder")}
        ></lens-search-bar-multiple>
        <lens-query-explain-button noQueryMessage={$t("search_empty_query")}
        ></lens-query-explain-button>
        <lens-search-button title={$t("search_button")}></lens-search-button>
      </div>
    </div>

    <div class="grid">
      <div class="catalogue-wrapper">
        <div class="catalogue">
          <h2>{$t("catalogue_heading")}</h2>
          <lens-catalogue toggle={{ collapsable: false, open: catalogueopen }}
          ></lens-catalogue>
          <br />
          <p>
            {$t("catalogue_more_info_before")}
            <a
              href="https://mdr.dzif.de/#/details?concept=http:%2F%2Fdata.custom.de%2Font%2Fdwh%23Core_Dataset"
            >
              Data&Tools Hub
            </a>
            {$t("catalogue_more_info_between")}
            <a href="https://mdm.mi.uni-heidelberg.de/46192">MDM</a>
          </p>
        </div>
      </div>

      <div class="charts">
        <div class="chart-wrapper result-summary">
          <div class="result-summary__figures">
            <lens-result-summary></lens-result-summary>
            <lens-negotiate-button title={$t("results_request_data")}
            ></lens-negotiate-button>
          </div>
          <div class="right">
            <div class="chart-filter">
              <button class="chart-filter-button" on:click={toggleChartFilter}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                >
                  <path
                    d="M1.5 1.5A.5.5 0 0 1 2 1h12a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-.128.334L10 8.692V13.5a.5.5 0 0 1-.342.474l-3 1A.5.5 0 0 1 6 14.5V8.692L1.628 3.834A.5.5 0 0 1 1.5 3.5v-2z"
                  />
                </svg>
                {$t("chart_filter_button")} ({visibleChartsCount}/{totalChartsCount})
              </button>

              {#if showChartFilter}
                <div class="chart-filter-dropdown">
                  <div class="chart-filter-header">
                    <h3>{$t("chart_filter_heading")}</h3>
                    <div class="chart-filter-actions">
                      <button on:click={showAllCharts}>
                        {$t("chart_filter_all")}
                      </button>
                      <button on:click={hideAllCharts}>
                        {$t("chart_filter_none")}
                      </button>
                    </div>
                  </div>

                  {#each availableCharts as chart (chart.id)}
                    <label>
                      <input
                        type="checkbox"
                        checked={chartVisibility[chart.id]}
                        on:change={() => toggleChart(chart.id)}
                      />
                      {$t(chart.titleKey)}
                    </label>
                  {/each}

                  <div class="chart-filter-count">
                    {visibleChartsCount}
                    {$t("chart_filter_count", { total: totalChartsCount })}
                  </div>
                </div>
              {/if}
            </div>
          </div>
          <!-- Own row: the warning only appears after the query changed, and
               should not push the totals onto a second line when it does. -->
          <lens-search-modified-display class="result-summary__modified">
            {$t("results_search_modified")}
          </lens-search-modified-display>
        </div>

        {#if chartVisibility["sites-multi"]}
          <div class="chart-wrapper chart-sites-multi">
            <SiteChart sites={siteHierarchy} />
          </div>
        {/if}

        {#if chartVisibility["study-ttu"]}
          <div class="chart-wrapper chart-study">
            <lens-chart
              title={$t("chart_study_ttu")}
              dataKey="study"
              chartType="bar"
              xAxisTitle={$t("axis_affiliation")}
              yAxisTitle={$t("axis_patients")}
              backgroundColor={ChartBackgroundColors}
              displayLegends={false}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["study-kohorte"]}
          <div class="chart-wrapper chart-study">
            <lens-chart
              title={$t("chart_study_cohort")}
              dataKey="studykohorte"
              chartType="bar"
              xAxisTitle={$t("axis_affiliation")}
              yAxisTitle={$t("axis_patients")}
              backgroundColor={ChartBackgroundColors}
              displayLegends={false}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["gender"]}
          <div class="chart-wrapper chart-gender">
            <lens-chart
              title={$t("chart_gender")}
              dataKey="gender"
              chartType="pie"
              displayLegends={true}
              headers={headers.gender}
              backgroundColor={ChartBackgroundColors}
            ></lens-chart>
          </div>
        {/if}

        {#if chartVisibility["diseases"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_diseases")}
              dataKey="diseases"
              chartType="bar"
              yAxisTitle={$t("axis_disease_count")}
              backgroundColor={ChartBackgroundColors}
              headers={headers.diseases}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["smoker"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_smoker")}
              dataKey="smoker"
              chartType="pie"
              displayLegends={true}
              backgroundColor={ChartBackgroundColors}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["virus"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_virus")}
              dataKey="virus"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              yAxisTitle={$t("axis_disease_count")}
              headers={headers.virus}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["cardiovascular"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_cardiovascular")}
              dataKey="card"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              yAxisTitle={$t("axis_disease_count")}
              headers={headers.cardvasc}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["diabetes"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_diabetes")}
              dataKey="diabetes"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              yAxisTitle={$t("axis_disease_count")}
              headers={headers.diabetes}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["rheumatology"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_rheumatology")}
              dataKey="rheu_immu"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              yAxisTitle={$t("axis_disease_count")}
              headers={headers.immu}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["liver"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_liver")}
              dataKey="chr_liverdis"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              yAxisTitle={$t("axis_disease_count")}
              headers={headers.liver}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["lung"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_lung")}
              dataKey="chr_lung"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              yAxisTitle={$t("axis_disease_count")}
              headers={headers.lung}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["neuro"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_neuro")}
              dataKey="neuro"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              yAxisTitle={$t("axis_disease_count")}
              headers={headers.neuro}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["age"]}
          <div class="chart-wrapper chart-alter">
            <lens-chart
              title={$t("chart_age")}
              dataKey="inclusionage"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              groupRange={10}
              filterRegex="^(1*[12]*[0-9])"
              xAxisTitle={$t("axis_age")}
              yAxisTitle={$t("axis_patient_count")}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["samples-liquid"]}
          <div class="chart-wrapper chart-samples-liquid">
            <lens-chart
              title={$t("chart_samples_liquid")}
              dataKey="type"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              headers={headers.sampleType}
              filterRegex="^(LIQUID|X)"
              displayLegends={false}
              xAxisTitle={$t("axis_sample_type")}
              yAxisTitle={$t("axis_sample_count")}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["samples-tissue"]}
          <div class="chart-wrapper chart-samples-tissue">
            <lens-chart
              title={$t("chart_samples_tissue")}
              dataKey="type"
              chartType="bar"
              backgroundColor={ChartBackgroundColors}
              headers={headers.sampleType}
              filterRegex="^TISSUE"
              displayLegends={false}
              xAxisTitle={$t("axis_sample_type")}
              yAxisTitle={$t("axis_sample_count")}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["infection"]}
          <div class="chart-wrapper chart-study">
            <lens-chart
              title={$t("chart_infection")}
              dataKey="infection"
              chartType="bar"
              headers={headers.infection}
              backgroundColor={ChartBackgroundColors}
              displayLegends={false}
              xAxisTitle={$t("axis_infection")}
              yAxisTitle={$t("axis_patients")}
              enableSorting={true}
            >
            </lens-chart>
          </div>
        {/if}

        {#if chartVisibility["transplant"]}
          <div class="chart-wrapper chart-smoker">
            <lens-chart
              title={$t("chart_transplants")}
              dataKey="transplantorgan"
              chartType="bar"
              headers={headers.transplantOrgan}
              backgroundColor={ChartBackgroundColors}
              displayLegends={false}
              xAxisTitle={$t("axis_organ")}
              yAxisTitle={$t("axis_patients")}
              enableSorting={true}
            >
            </lens-chart>
            {$t("transplat_number")}: {result?.totals.transplat}
          </div>
        {/if}
      </div>
    </div>
  </main>
  <SiteFooter />
</div>
<ScrollToTop />

<lens-toast></lens-toast>

<!-- Negotiate Overlay -->
{#if showNegotiateOverlay}
  <div class="negotiate-overlay" on:click={closeNegotiateOverlay}>
    <div class="negotiate-modal" on:click|stopPropagation>
      <button class="negotiate-close" on:click={closeNegotiateOverlay}>
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>

      <h2>{$t("negotiate_title")}</h2>
      <p class="negotiate-subtitle">
        Ihre Suchanfrage wurde erfasst. Verwenden Sie die unten stehenden
        Informationen, um Ihre Datenanfrage bei den entsprechenden Studien zu
        stellen.
      </p>

      <!-- Query URL Section -->
      <div class="negotiate-section">
        <h3>{$t("negotiate_query_url")}</h3>
        <div class="url-container">
          <input
            type="text"
            readonly
            value={currentQueryUrl}
            class="url-input"
          />
          <button class="copy-button" on:click={copyUrlToClipboard}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path
                d="M4 1.5H3a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3.5a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1h1v-1z"
              />
              <path
                d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3zm-3-1A1.5 1.5 0 0 0 5 1.5v1A1.5 1.5 0 0 0 6.5 4h3A1.5 1.5 0 0 0 11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3z"
              />
            </svg>
            {$t("negotiate_copy")}
          </button>
        </div>
        <div class="qr-code-container">
          <div id="qrcode" class="qr-code"></div>
          <p class="qr-hint">{$t("negotiate_qr_hint")}</p>
        </div>
      </div>

      <!-- Studies Table -->
      <div class="negotiate-section">
        <h3>{$t("negotiate_studies_heading")}</h3>
        <p class="section-description">
          {$t("negotiate_studies_description")}
        </p>
        <div class="studies-table-container">
          <table class="studies-table">
            <thead>
              <tr>
                <th>{$t("negotiate_col_key")}</th>
                <th>{$t("negotiate_col_name")}</th>
                <th>{$t("negotiate_col_link")}</th>
                <th>{$t("negotiate_col_contact")}</th>
                <th>{$t("negotiate_col_action")}</th>
              </tr>
            </thead>
            <tbody>
              {#each studies as study (study.key)}
                <tr>
                  <td><span class="study-badge">{study.key}</span></td>
                  <td>{study.name}</td>
                  <td>
                    <a href={study.link} rel="external">
                      {$t("negotiate_col_link")}
                    </a>
                  </td>
                  <td><a href="mailto:{study.contact}">{study.contact}</a></td>
                  <td>
                    <button
                      class="action-button"
                      on:click={() =>
                        (window.location.href = `mailto:${study.contact}?subject=${$t("negotiate_mail_subject")}&body=${$t("negotiate_mail_body_prefix")}: ${currentQueryUrl}`)}
                    >
                      {$t("negotiate_send_request")}
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>

      <!-- External Databases -->
      <div class="negotiate-section">
        <h3>{$t("negotiate_databases_heading")}</h3>
        <p class="section-description">
          {$t("negotiate_databases_description")}
        </p>
        <div class="external-databases">
          {#each externalDatabases as db (db.url)}
            <a
              href={db.url}
              target="_blank"
              rel="external noopener noreferrer"
              class="database-card"
            >
              <div class="database-icon">🌐</div>
              <div class="database-info">
                <h4>{db.name}</h4>
                <p>{db.description}</p>
              </div>
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="currentColor"
                class="external-icon"
              >
                <path
                  d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z"
                />
                <path
                  d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z"
                />
              </svg>
            </a>
          {/each}
        </div>
      </div>

      <div class="negotiate-footer">
        <p>
          <strong>{$t("negotiate_hint_label")}</strong>
          {$t("negotiate_hint_body")}
        </p>
      </div>
    </div>
  </div>
{/if}
