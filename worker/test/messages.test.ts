import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as msg from "../src/messages";
import { privacyPage } from "../src/pages";

const stopUrl = "https://example.test/k/abc?a=stop";

test("every email to a keeper carries a way to stop", () => {
  const emails = [
    msg.keeperAsk({
      personName: "Alex", keeperName: "Maya", quietMs: 20 * 3600e3, ctx: "untouched-online", lastSeenText: "Mon 9:00 AM",
      respondUrl: "https://example.test/r/abc", urgent: false, otherKeepers: [], faith: true, stopUrl,
    }),
    msg.allClear({ personName: "Alex", keeperName: "Maya", by: "Alex checked in", faith: false, stopUrl }),
    msg.hardDay({ personName: "Alex", keeperName: "Maya", faith: true, stopUrl }),
  ];
  for (const e of emails) {
    assert.ok(e.html.includes(stopUrl), `${e.subject}: html has the stop link`);
    assert.ok(e.html.includes("Stop being Alex's keeper"), `${e.subject}: html names the person`);
    assert.ok(e.text.includes(`Stop being Alex's keeper: ${stopUrl}`), `${e.subject}: text has the stop link`);
  }
});

test("deletion email is plain and has the confirm link", () => {
  const e = msg.deleteRequest({ personName: "Alex", confirmUrl: "https://example.test/x/tok" });
  assert.ok(e.text.includes("https://example.test/x/tok"));
  assert.ok(!e.html.includes("Galatians"), "no verse in account emails");
});

test("privacy policy escapes the contact address", () => {
  const html = privacyPage("help@<x>.test", "18 December 2026");
  assert.ok(html.includes("help@&lt;x&gt;.test"));
  assert.ok(!html.includes("<x>"));
});
