import { execFileSync } from "node:child_process"
import { appendFileSync, existsSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { writeBundle } from "reflection-projection/node"
import { describe, expect, it } from "vitest"
import { checkBundle, defaultRelease, nextBuild, prepRelease, zipBundle } from "./prep.ts"

/** The smallest bundle the real writer accepts. */
async function tinyBundle(): Promise<string> {
  const directory = join(mkdtempSync(join(tmpdir(), "marwes-prep-")), "bundle")
  const release = {
    release: "button-2026-10-21",
    build: 1,
    bundleId: "marwes-button-2026-10-21-build-1",
    state: "candidate" as const,
    builtAt: "2026-10-21T00:00:00.000Z",
    previousRelease: null,
    snapshotIds: ["design"],
  }
  await writeBundle({
    directory,
    release,
    generator: { name: "test", version: "1.0.0" },
    files: [],
    projection: {
      schemaVersion: 1,
      project: { id: "marwes", name: "Marwes" },
      provider: {
        name: "test",
        readinessConcepts: { needsDesign: true, notEnrolled: true },
        capabilities: [],
      },
      generatedAt: release.builtAt,
      inventory: "full",
      scope: "button",
      subjects: [{ id: "button", kind: "component", label: "Button" }],
      snapshots: [
        { id: "design", kind: "design-sync", role: "full-sync", capturedAt: release.builtAt },
      ],
      requirements: [
        {
          id: "button.primary",
          label: "Primary",
          subject: { id: "button", kind: "component" },
          requiredProofs: ["visual"],
          enrolled: true,
        },
      ],
      comparisons: [
        {
          id: "button.primary/react",
          requirementId: "button.primary",
          subject: { id: "button", kind: "component", adapter: "react" },
          snapshotId: "design",
          proof: { visual: "passed" },
          verdict: { status: "pass", severity: "info" },
        },
      ],
      runs: [],
      decisions: [],
      release,
    } as never,
  })
  return directory
}

describe("release prep", () => {
  it("numbers builds after the ones already prepared for the same release", () => {
    const names = [
      "marwes-button-2026-10-21-build-1",
      "marwes-button-2026-10-21-build-1.zip",
      "marwes-button-2026-10-21-build-3.zip",
      "marwes-button-2026-10-20-build-9.zip",
      "notes.txt",
    ]
    expect(nextBuild(names, "button-2026-10-21")).toBe(4)
    expect(nextBuild(names, "button-2026-10-22")).toBe(1)
    expect(nextBuild(names, "button-2026-10-2")).toBe(1)
  })

  it("names a release after the family and the day", () => {
    expect(defaultRelease("button", new Date("2026-10-21T15:00:00Z"))).toBe("button-2026-10-21")
  })

  it("zips a bundle with the manifest at the root and checks the zip itself", async () => {
    const directory = await tinyBundle()
    const zipPath = `${directory}.zip`
    const checked = await zipBundle(directory, zipPath)

    expect(checked.bundleId).toBe("marwes-button-2026-10-21-build-1")
    expect(checked.summary).toMatchObject({ required: 1, proven: 1, failing: 0 })
    expect(execFileSync("unzip", ["-Z1", zipPath]).toString().split("\n")).toContain(
      "manifest.json",
    )
  })

  it("never replaces a zip that was already prepared", async () => {
    const directory = await tinyBundle()
    writeFileSync(`${directory}.zip`, "")
    await expect(zipBundle(directory, `${directory}.zip`)).rejects.toThrow(/never replaced/)
  })

  it("refuses a bundle whose files no longer match its manifest", async () => {
    const directory = await tinyBundle()
    appendFileSync(join(directory, "projection.json"), " ")
    await expect(checkBundle(directory)).rejects.toThrow(/does not open cleanly/)
    expect(existsSync(`${directory}.zip`)).toBe(false)
  })

  it("refuses to prepare from a working tree with uncommitted changes", async () => {
    const repo = mkdtempSync(join(tmpdir(), "marwes-dirty-"))
    execFileSync("git", ["init", "-q"], { cwd: repo })
    writeFileSync(join(repo, "changed.txt"), "not committed")
    let verified = false
    await expect(
      prepRelease(
        repo,
        { family: "button" },
        {
          log: () => {},
          verify: () => {
            verified = true
            return 0
          },
          now: () => new Date(),
        },
      ),
    ).rejects.toThrow(/uncommitted change/)
    expect(verified).toBe(false)
  })
})
