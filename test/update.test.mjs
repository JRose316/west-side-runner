import test from "node:test";
import assert from "node:assert/strict";
import { filesIn, isNewer } from "../src/update.js";

const page = (js, css) => `<script type="module" crossorigin src="/assets/index-${js}.js"></script><link rel="stylesheet" href="/assets/index-${css}.css">`;

test("the same page is not a new version", () => assert.equal(isNewer(filesIn(page("BY5PScl9", "Ds8pM-fG")), filesIn(page("BY5PScl9", "Ds8pM-fG"))), false));
test("new code or new styling is a new version", () => {
  assert.equal(isNewer(filesIn(page("a1", "b1")), filesIn(page("a2", "b1"))), true);
  assert.equal(isNewer(filesIn(page("a1", "b1")), filesIn(page("a1", "b2"))), true);
});
test("full addresses match short ones", () => assert.deepEqual(filesIn("https://temprunture.com/assets/index-a_1.js"), ["/assets/index-a_1.js"]));
test("an error page or a Wi-Fi sign-in page is never a new version", () => assert.equal(isNewer(filesIn(page("a1", "b1")), filesIn("<h1>Sign in</h1>")), false));
