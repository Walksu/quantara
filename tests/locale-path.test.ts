import assert from "node:assert/strict";
import { test } from "node:test";
import { localize, localeFromPathname, stripLocale } from "../apps/web/app/i18n/locale.ts";

test("English paths keep the reader language and leave admin alone", () => {
  assert.equal(localeFromPathname("/en/library"), "en");
  assert.equal(localeFromPathname("/library"), "zh");
  assert.equal(stripLocale("/en/library"), "/library");
  assert.equal(stripLocale("/en"), "/");
  assert.equal(localize("/library?page=2#cover", "en"), "/en/library?page=2#cover");
  assert.equal(localize("/en/library", "zh"), "/library");
  assert.equal(localize("/en/library", "en"), "/en/library");
  assert.equal(localize("/en", "en"), "/en");
  assert.equal(localize("/", "en"), "/en");
  assert.equal(localize("/admin/library", "en"), "/admin/library");
  assert.equal(localize("/feed.xml", "en"), "/feed.xml");
  assert.equal(localize("/library/202610041940/media/1.jpg", "en"), "/library/202610041940/media/1.jpg");
});
