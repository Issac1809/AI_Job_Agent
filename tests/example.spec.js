import { test, expect } from '@playwright/test';
import { jobSearchIndeed } from '../pages/jobSearchIndeed';
import { jobSearchNaukri } from '../pages/jobSearchNaukri';
import { jobSearchLinkedIn } from '../pages/jobSearchLinkedIn';


test.setTimeout(0);

test('Job Search from Naukri', async ({ page }) => {
  const jobSearchNaukriObject = new jobSearchNaukri(page);
  await jobSearchNaukriObject.jobSearchFunctionForNaukri();
});

// test('Job Search from Indeed', async ({ page }) => {
//   const jobSearchIndeedObject = new jobSearchIndeed(page);
//   await jobSearchIndeedObject.jobSearchFunctionForIndeed();
// });

// test('Job Search from LinkedIn', async ({ page }) => {
//   const jobSearchLinkedInObject = new jobSearchLinkedIn(page);
//   await jobSearchLinkedInObject.jobSearchFunctionForLinkedIn();
// });