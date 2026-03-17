/**
 * ============================================================
 * naukriConstants.js — All Selectors & Helper Functions
 * ============================================================
 *
 * WHAT IS A LOCATOR / SELECTOR?
 *   A selector is a string that tells Playwright "find THIS element
 *   on the webpage". Two formats are used here:
 *
 *   1. XPath  → starts with "//"
 *              e.g. "//input[@placeholder='Search']"
 *              Reads: "find an <input> whose placeholder = 'Search'"
 *
 *   2. CSS    → no special prefix
 *              e.g. "#filter-freshness" or ".title"
 *              "#" = element ID,  "." = CSS class name
 *
 *   Playwright accepts both formats — you can mix them freely.
 *
 * FIXES APPLIED vs THE ORIGINAL:
 *   ✅ selectFreshnessFunction: "days" → "Days" (Naukri uses capital D)
 *   ✅ FRESHNESS_DROP_DOWN_LOCATOR: switched to XPath text match — more
 *      stable than "#filter-freshness" which Naukri sometimes changes
 *   ✅ NEXT_PAGE_LOCATOR: added normalize-space() to handle extra
 *      whitespace that Naukri sometimes injects inside the <span>
 *   ✅ Removed GET_JOB_TITLE_LOCATOR — duplicate of JOB_TITLE, never used
 *   ✅ Added JD_SELECTORS array — multiple fallback selectors for JD
 *      extraction since Naukri's class names change between layouts
 * ============================================================
 */


// ── SEARCH FORM ───────────────────────────────────────────────

/**
 * Main keyword search input.
 * Targets: <input placeholder="Enter skills / designations / companies">
 */
export const JOB_SEARCH_FIELD_LOCATOR =
    "//input[@placeholder='Enter skills / designations / companies']";

/**
 * Experience dropdown — the clickable box that OPENS the list.
 * Targets: <div class="dropdownMainContainer">
 */
export const SELECT_EXPERIENCE_LOCATOR =
    "//div[@class='dropdownMainContainer']";

/**
 * Location text input.
 * Targets: <input placeholder="Enter location">
 */
export const LOCATION_LOCATOR =
    "//input[@placeholder='Enter location']";

/**
 * The "Search" submit button.
 * contains(text()) handles extra whitespace inside the div.
 * Targets: any <div> whose text contains the word "Search"
 */
export const FIND_JOBS_BUTTON_LOCATOR =
    "//div[contains(text(), 'Search')]";


// ── RESULTS PAGE FILTERS ──────────────────────────────────────

/**
 * The "Freshness" filter toggle on the search results page.
 *
 * FIX: Original was "#filter-freshness" (CSS ID selector).
 * Naukri periodically changes element IDs during A/B tests.
 * XPath text match is more stable — it finds the element by what
 * it SAYS rather than what its internal ID happens to be right now.
 *
 * Targets: any non-script element containing the text "Freshness"
 */
export const FRESHNESS_DROP_DOWN_LOCATOR =
    "//*[contains(text(), 'Freshness') and not(self::script)]";


// ── JOB CARD FIELDS (search results list) ────────────────────

/**
 * The wrapper div around each job card.
 * Used to confirm results have loaded (we waitForSelector on this).
 * CSS class selector — targets: <div class="srp-jobtuple-wrapper">
 */
export const ALL_JOB_CARDS = ".srp-jobtuple-wrapper";

/**
 * Clickable job title anchor inside each card.
 * CSS selector — targets: <a class="title"> inside any <h2>
 *
 * This is used for BOTH extracting title text AND extracting
 * the href link (via .evaluateAll in the main class).
 */
export const JOB_TITLE = "h2 a.title";

/**
 * Company name in each job card.
 * CSS class selector — targets elements with class "comp-name"
 */
export const JOB_COMPANY_NAME = ".comp-name";

/**
 * Location text in each job card.
 * CSS class selector — targets elements with class "locWdth"
 */
export const JOB_LOCATION = ".locWdth";

/**
 * Experience range in each job card.
 * CSS class selector — targets elements with class "expwdth"
 */
export const JOB_EXPERIENCE = ".expwdth";

/**
 * Pagination "Next" button.
 *
 * FIX: Added normalize-space() around the text match.
 * Without it, if Naukri renders " Next " (with spaces), the selector
 * fails silently and pagination stops after page 1.
 *
 * Targets: <span> whose trimmed text equals exactly "Next"
 */
export const NEXT_PAGE_LOCATOR =
    "//span[normalize-space(text())='Next']";


// ── JOB DESCRIPTION PAGE ─────────────────────────────────────

/**
 * FIX: Replaced the single hardcoded JD selector with an array.
 *
 * WHY: Naukri uses different CSS class names for the JD section
 * across different page templates. A single selector will randomly
 * fail depending on which template loads for a given job.
 *
 * HOW it's used in jobSearchNaukri.js:
 *   for (const selector of JD_SELECTORS) {
 *       try {
 *           const text = await newPage.locator(selector).innerText();
 *           if (text.trim()) { job.jd = text; break; }
 *       } catch { continue; }
 *   }
 */
export const JD_SELECTORS = [
    "div.styles_JDC__dang-inner-html__wyisk",    // Newer Naukri layout (2024+)
    "div.styles_JDC__dang-inner-html",            // Previous layout (original)
    "section.styles_job-desc-container__txpYf",  // Alternative container
    "div.job-desc",                               // Generic fallback
    "[data-section='job-description']",           // Data-attribute fallback
];


// ── HELPER FUNCTIONS ─────────────────────────────────────────

/**
 * selectExperienceFunction(value)
 *
 * Builds an XPath selector for a specific experience option in the dropdown.
 *
 * Example:
 *   selectExperienceFunction("3")
 *   → "//li/div/span[contains(text(),'3')]"
 *   → Finds the <span> saying "3" inside the dropdown list
 *
 * ⚠️  Your testData.json "experience" value must match EXACTLY
 *     what Naukri shows (e.g. "3" not "3 years")
 *
 * @param {string} value — experience number as a string, e.g. "3"
 * @returns {string} XPath selector
 */
export const selectExperienceFunction = (value) => {
    return `//li/div/span[contains(text(),'${value}')]`;
};


/**
 * selectFreshnessFunction(value)
 *
 * Builds an XPath selector for a specific freshness filter option.
 *
 * FIX: "days" → "Days" (capital D).
 * Naukri renders "Last 7 Days" with a capital D.
 * The original lowercase "days" NEVER matched — the filter was
 * silently skipped on every run.
 *
 * Example:
 *   selectFreshnessFunction("7")
 *   → "//span[contains(text(), 'Last 7 Days')]"
 *
 * @param {string|number} value — number of days, e.g. "7", "15", or "30"
 * @returns {string} XPath selector
 */
export const selectFreshnessFunction = (value) => {
    return `//span[contains(text(), 'Last ${value} Days')]`;
};