import { assert } from "chai";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync("addon/manifest.json", "utf8"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

describe("installable independent plugin manifest", function () {
  it("includes the application fields required by Zotero's installer", function () {
    const app = manifest.applications.zotero;
    for (const key of ["id", "update_url", "strict_max_version"]) {
      assert.isString(app[key]);
      assert.isNotEmpty(app[key]);
    }
    assert.equal(manifest.manifest_version, 2);
  });

  it("provides updates securely under Zotero's HTTPS requirement", function () {
    const updateURL = manifest.applications.zotero.update_url;
    assert.isTrue(updateURL.startsWith("https:"));
    const url = new URL(updateURL);
    assert.equal(url.protocol, "https:");
    assert.equal(url.hostname, "github.com");
    assert.equal(
      url.pathname,
      "/niukai10/zotero-bibliolens/releases/download/release/update.json",
    );
  });

  it("keeps the independent plugin ID and requested name", function () {
    assert.equal(pkg.config.addonName, "Zotero BiblioLens");
    assert.equal(pkg.config.addonID, "zotero-author-focus@cncl.local");
    assert.notEqual(pkg.config.addonID, "zotero-bibliometero@jose.local");
  });
});
