/**
 * ============================================================
 * jobSearchNaukri.js — Naukri Job Scraper (Debugged & Stable)
 * ============================================================
 *
 * WHAT THIS FILE DOES:
 *  1. Opens Naukri.com
 *  2. Fills the search form (title, experience, location)
 *  3. Applies the "freshness" filter (e.g. posted in last 7 days)
 *  4. Loops through ALL result pages, collecting job info
 *  5. Opens each job link and extracts the Job Description (JD)
 *  6. Saves everything to naukri_jobs.json
 *
 * KEY FIXES OVER THE ORIGINAL:
 *  ✅ retryClick()   — retries flaky clicks up to 3 times
 *  ✅ waitAndFill()  — waits for a field before typing into it
 *  ✅ Replaced "networkidle" waits with waitForSelector()
 *     (networkidle never resolves reliably on Naukri)
 *  ✅ Scroll-before-click so hidden buttons become clickable
 *  ✅ JD extraction uses multiple fallback selectors (from constants)
 *  ✅ Every risky step is wrapped in try/catch with a clear message
 *  ✅ new tab is ALWAYS closed in a finally block (no tab leaks)
 */

// ── Imports ───────────────────────────────────────────────────
import {
    ALL_JOB_CARDS,
    FIND_JOBS_BUTTON_LOCATOR,
    FRESHNESS_DROP_DOWN_LOCATOR,
    JD_SELECTORS,
    JOB_COMPANY_NAME,
    JOB_EXPERIENCE,
    JOB_LOCATION,
    JOB_TITLE,
    JOB_SEARCH_FIELD_LOCATOR,
    LOCATION_LOCATOR,
    NEXT_PAGE_LOCATOR,
    SELECT_EXPERIENCE_LOCATOR,
    selectExperienceFunction,
    selectFreshnessFunction
} from "../constants/naukriConstants.js";

import testData from "../testData.json" assert { type: "json" };

import path from "path";
import fs   from "fs";


// ── Main Class ────────────────────────────────────────────────
export class jobSearchNaukri {

    /**
     * Constructor — runs when you do: new jobSearchNaukri(page)
     * Stores the Playwright page and sets configurable constants.
     */
    constructor(page) {
        this.page = page;

        // How many times to retry a flaky click before giving up
        this.MAX_RETRIES    = 3;

        // Milliseconds to wait between retry attempts (500ms = 0.5s)
        this.RETRY_DELAY_MS = 500;

        // JD selectors imported from constants — tried in order,
        // first one that finds content wins
        this.JD_SELECTORS = JD_SELECTORS;
    }


    // ════════════════════════════════════════════════════════
    // HELPER — sleep(ms)
    // Pauses execution for a given number of milliseconds.
    // Usage: await this.sleep(1000)  →  waits 1 second
    // ════════════════════════════════════════════════════════
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }


    // ════════════════════════════════════════════════════════
    // HELPER — retryClick(locator, label)
    //
    // Problem it solves:
    //   Naukri sometimes doesn't respond to the first click
    //   (element exists but JS hasn't attached a listener yet).
    //   This retries up to MAX_RETRIES times.
    //
    // Parameters:
    //   locator — Playwright locator, e.g. this.page.locator(".btn")
    //   label   — human-readable name, only used in console logs
    // ════════════════════════════════════════════════════════
    async retryClick(locator, label = "element") {
        for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
            try {
                // Wait until the element is visible in the viewport
                await locator.waitFor({ state: "visible", timeout: 5000 });

                // Scroll into view — Naukri lazy-loads, so buttons
                // below the fold can't be clicked until scrolled to
                await locator.scrollIntoViewIfNeeded();

                // Perform the click
                await locator.click({ timeout: 5000 });

                console.log(`✅ Clicked "${label}" on attempt ${attempt}`);
                return; // Done — exit the function

            } catch (err) {
                console.warn(
                    `⚠️  Click attempt ${attempt}/${this.MAX_RETRIES} failed for "${label}": ${err.message}`
                );
                if (attempt < this.MAX_RETRIES) {
                    await this.sleep(this.RETRY_DELAY_MS);
                }
            }
        }
        throw new Error(`❌ Could not click "${label}" after ${this.MAX_RETRIES} attempts`);
    }


    // ════════════════════════════════════════════════════════
    // HELPER — waitAndFill(selector, text, label)
    //
    // Problem it solves:
    //   Filling a text field before it finishes loading silently
    //   discards the typed text. This waits for the field first.
    //
    // Parameters:
    //   selector — CSS or XPath string, e.g. "//input[@placeholder='...']"
    //   text     — what to type into the field
    //   label    — human-readable name for the console log
    // ════════════════════════════════════════════════════════
    async waitAndFill(selector, text, label = "field") {
        const field = this.page.locator(selector);

        // Block until the field is visible
        await field.waitFor({ state: "visible", timeout: 8000 });

        // Clear any existing content, then type the new value
        await field.clear();
        await field.fill(text);

        console.log(`✏️  Filled "${label}" with: "${text}"`);
    }


    // ════════════════════════════════════════════════════════
    // HELPER — safeGetTexts(selector)
    //
    // Returns all text values for matching elements, or an
    // empty array [] if nothing matches (no crash).
    // ════════════════════════════════════════════════════════
    async safeGetTexts(selector) {
        try {
            return await this.page.locator(selector).allTextContents();
        } catch {
            return [];
        }
    }


    // ════════════════════════════════════════════════════════
    // MAIN FUNCTION — jobSearchFunctionForNaukri()
    // Call this to run the entire scrape.
    // ════════════════════════════════════════════════════════
    async jobSearchFunctionForNaukri() {

        const jobResults = []; // All collected jobs go here


        // ── STEP 1: Open Naukri ──────────────────────────────
        console.log("🌐 Opening Naukri...");

        await this.page.goto(testData.configNaukri.domainUrl, {
            waitUntil: "domcontentloaded", // Don't wait for every asset — just the HTML
            timeout:   30000               // Give up if page doesn't load in 30 seconds
        });

        // Extra safety: wait for the search box to appear before doing anything
        await this.page.waitForSelector(JOB_SEARCH_FIELD_LOCATOR, { timeout: 15000 });


        // ── STEP 2: Fill Job Title ───────────────────────────
        await this.waitAndFill(
            JOB_SEARCH_FIELD_LOCATOR,
            testData.configNaukri.jobTitle,
            "Job Title"
        );


        // ── STEP 3: Select Experience ────────────────────────
        // Click to open the experience dropdown
        await this.retryClick(
            this.page.locator(SELECT_EXPERIENCE_LOCATOR),
            "Experience Dropdown"
        );

        // Build the XPath for the specific experience option, e.g. "3"
        const EXPERIENCE_LOCATOR = selectExperienceFunction(testData.configNaukri.experience);

        // Wait for dropdown options to appear, then click the right one
        await this.retryClick(
            this.page.locator(EXPERIENCE_LOCATOR).first(),
            `Experience: ${testData.configNaukri.experience}`
        );


        // ── STEP 4: Fill Location ────────────────────────────
        await this.waitAndFill(
            LOCATION_LOCATOR,
            testData.configNaukri.location,
            "Location"
        );


        // ── STEP 5: Submit the Search ────────────────────────
        await this.retryClick(
            this.page.locator(FIND_JOBS_BUTTON_LOCATOR),
            "Search Button"
        );

        // Wait for the results page to load job cards
        // (waitForSelector is more reliable than waitForLoadState("networkidle")
        //  because Naukri keeps making background requests indefinitely)
        await this.page.waitForSelector(ALL_JOB_CARDS, { timeout: 15000 });


        // ── STEP 6: Apply Freshness Filter ───────────────────
        console.log("📅 Applying freshness filter...");

        await this.retryClick(
            this.page.locator(FRESHNESS_DROP_DOWN_LOCATOR),
            "Freshness Dropdown"
        );

        // Build the XPath for the chosen freshness option, e.g. "Last 7 Days"
        // FIX: "Days" has a capital D — the original "days" never matched
        const FRESHNESS_LOCATOR = selectFreshnessFunction(testData.configNaukri.freshnessDays);

        await this.retryClick(
            this.page.locator(FRESHNESS_LOCATOR),
            `Freshness: Last ${testData.configNaukri.freshnessDays} Days`
        );

        // Wait for results to reload with the freshness filter applied
        await this.page.waitForSelector(ALL_JOB_CARDS, { timeout: 15000 });


        // ── STEP 7: Pagination Loop ───────────────────────────
        // Keep loading pages until there's no "Next" button or
        // the page content is identical to the previous one.

        let previousFirstTitle = null; // Used to detect if we're stuck
        let pageNumber = 1;

        while (true) {
            console.log(`\n📄 Scraping page ${pageNumber}...`);

            await this.page.waitForSelector(ALL_JOB_CARDS, { timeout: 10000 });

            // Collect job titles on this page
            const titles = await this.safeGetTexts(JOB_TITLE);
            console.log(`   Jobs on this page: ${titles.length}`);

            // Stop if no jobs found at all
            if (titles.length === 0) {
                console.log("🔚 No jobs found — stopping.");
                break;
            }

            // Stop if we're seeing the same first job again (didn't navigate)
            if (titles[0] === previousFirstTitle) {
                console.log("🔚 Same page detected — stopping to avoid infinite loop.");
                break;
            }

            previousFirstTitle = titles[0];

            // Collect all fields for jobs on this page
            const companies   = await this.safeGetTexts(JOB_COMPANY_NAME);
            const locations   = await this.safeGetTexts(JOB_LOCATION);
            const experiences = await this.safeGetTexts(JOB_EXPERIENCE);

            // Extract href links — evaluateAll runs native JS in the browser
            // and is more reliable than Playwright's attribute() method for hrefs
            const links = await this.page.locator(JOB_TITLE)
                .evaluateAll(els => els.map(el => el.getAttribute("href") || null))
                .catch(() => []);

            // Merge all fields into one object per job
            for (let i = 0; i < titles.length; i++) {
                jobResults.push({
                    title:      titles[i]?.trim()      || "N/A",
                    company:    companies[i]?.trim()   || "N/A",
                    location:   locations[i]?.trim()   || "N/A",
                    experience: experiences[i]?.trim() || "N/A",
                    link:       links[i]               || null
                });
            }

            // Scroll to the bottom so the Next button becomes visible
            await this.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
            await this.sleep(500); // Brief pause for any lazy-loaded elements

            // Re-fetch the Next locator each iteration — using a stale reference crashes
            const nextButton = this.page.locator(NEXT_PAGE_LOCATOR).first();
            const isNextVisible = await nextButton.isVisible().catch(() => false);

            if (!isNextVisible) {
                console.log("🔚 No 'Next' button — reached the last page.");
                break;
            }

            try {
                await this.retryClick(nextButton, "Next Page");
                // Wait for new job cards to confirm the page changed
                await this.page.waitForSelector(ALL_JOB_CARDS, { timeout: 15000 });
            } catch (err) {
                console.log(`🔚 Could not go to next page: ${err.message} — stopping.`);
                break;
            }

            pageNumber++;
        }

        console.log(`\n📊 Total jobs collected: ${jobResults.length}`);


        // ── STEP 8: Extract Job Descriptions ─────────────────
        // For each job, open its URL in a new tab and scrape the JD text.

        console.log("\n📝 Extracting job descriptions...");

        for (let i = 0; i < jobResults.length; i++) {
            const job = jobResults[i];

            console.log(`   [${i + 1}/${jobResults.length}] ${job.title} @ ${job.company}`);

            if (!job.link) {
                job.jd = "No link available";
                continue;
            }

            // Open the job in a NEW tab so the results page stays intact
            const newPage = await this.page.context().newPage();

            try {
                await newPage.goto(job.link, {
                    waitUntil: "domcontentloaded",
                    timeout:   20000
                });

                // Try each JD selector in order — use the first one that returns text
                let jdText = null;

                for (const selector of this.JD_SELECTORS) {
                    try {
                        const el = newPage.locator(selector).first();
                        await el.waitFor({ state: "visible", timeout: 3000 });
                        const text = await el.innerText();

                        if (text && text.trim().length > 0) {
                            jdText = text.trim();
                            break; // Found a valid JD — no need to try more selectors
                        }
                    } catch {
                        // This selector didn't work — try the next one silently
                    }
                }

                job.jd = jdText || "JD not found on this page";

            } catch (error) {
                console.warn(`   ⚠️  Failed to load JD for "${job.title}": ${error.message}`);
                job.jd = "Error loading JD";

            } finally {
                // ALWAYS close the tab — even if an error occurred above.
                // Without this, you'd accumulate hundreds of open tabs!
                await newPage.close();
            }
        }


        // ── STEP 9: Save to JSON ──────────────────────────────
        const filePath = path.resolve("naukri_jobs.json");

        fs.writeFileSync(
            filePath,
            JSON.stringify(jobResults, null, 2) // null, 2 = pretty-print with 2-space indent
        );

        console.log(`\n✅ Done! ${jobResults.length} jobs saved to: ${filePath}`);

        // Return the results in case the caller wants to use them directly
        return jobResults;
    }
}