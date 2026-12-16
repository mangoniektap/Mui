import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../../", import.meta.url))
const tool = "tools/tokens.mjs"
const folder = "web/src/styles/tokens/"
const run = (cwd, ...args) => execFileSync(process.execPath, [tool, ...args], { cwd })
test("committed outputs match the source tokens", () => run(root, "--check"))

test("local changes update only the component presets on both platforms", t => {
  const cwd = mkdtempSync(join(tmpdir(), "mui-tokens-"))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const presets = "web/src/styles/presets/"
  const presetFiles = ["bar","button","segment","input","switch","slider","toast","collapse","chat"].map(k => presets+k+".css")
  for (const file of [tool, ...presetFiles, ...["colors","glass","radius","shadow","system","typography"].map(k => folder+k+".css")]) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    copyFileSync(join(root, file), join(cwd, file))
  }
  const read = file => readFileSync(join(cwd, file), "utf8")
  const write = (file, value) => writeFileSync(join(cwd, file), value)
  run(cwd)
  const css = presets+"segment.css"
  const webPreset = presets+"values.ts"
  const android = "kotlin/mui-ui/src/main/java/com/mui/"
  const kotlinPreset = android+"presets/ComponentPresets.kt"
  const shared = [folder+"system.ts", folder+"catalog.ts", android+"token/MuiTokens.kt"]
  const baseline = shared.map(read)
  for (const output of baseline) assert.doesNotMatch(output, /segmentExpand|segment-expand/)
  const previousKotlin = read(kotlinPreset)
  const value = Number(read(css).match(/--segment-expand: (\d+)ms/)[1])+25
  write(css, read(css).replace(/--segment-expand: \d+ms/, "--segment-expand: "+value+"ms"))
  const before = read(webPreset)
  const check = () => spawnSync(process.execPath, [tool, "--check"], {cwd, encoding:"utf8"})
  assert.match(check().stderr, /Out of date: .*ComponentPresets.kt/)
  assert.equal(read(webPreset), before)
  run(cwd)
  assert.deepEqual(shared.map(read), baseline)
  assert.equal(read(webPreset), before.replace(/"segmentExpand": \d+/, '"segmentExpand": '+value))
  assert.equal(read(kotlinPreset), previousKotlin.replace(/val segmentExpand = \d+/, "val segmentExpand = "+value))
  run(cwd, "--check")
  write(webPreset, before)
  assert.equal(check().status, 1)
  run(cwd)
  const common = folder+"system.css"
  const source = read(common)
  write(common, source.replace(":root {", ":root {\n  --segment-expand: 180ms;"))
  assert.match(check().stderr, /Move to a component preset/)
  write(common, source.replace(/--inertia-fast: \d+ms/, "--inertia-fast: 0ms"))
  assert.match(check().stderr, /Error: inertia-fast/)
  write(common, source)
  write(css, read(css).replace(/^[^{]+/, ":root "))
  assert.match(check().stderr, /Expected one scoped preset/)
})
