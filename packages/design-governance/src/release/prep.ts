import { execFileSync, spawnSync } from "node:child_process"
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { writeFamilyBundle } from "../evidence/reflection-bundle.js"
import { getCatalog, readReport } from "../evidence/store.js"

/** Where prepared releases go: one folder and one zip per bundle. Git-ignored with the rest of `.reflection/`. */
export const releasesRoot = (repoRoot: string): string => join(repoRoot, ".reflection/releases")

export const bundleIdOf = (release: string, build: number): string =>
  `marwes-${release}-build-${build}`

export const defaultRelease = (family: string, now: Date): string =>
  `${family}-${now.toISOString().slice(0, 10)}`

/** The next build number for a release, from the folders and zips already prepared for it. */
export function nextBuild(names: string[], release: string): number {
  const prefix = `${bundleIdOf(release, 0).replace(/0$/, "")}`
  const builds = names
    .map((name) => name.replace(/\.zip$/, ""))
    .filter((name) => name.startsWith(prefix))
    .map((name) => Number(name.slice(prefix.length)))
    .filter((build) => Number.isInteger(build) && build > 0)
  return Math.max(0, ...builds) + 1
}

/** Files with uncommitted changes. A bundle names its commit, so it must be built from exactly that commit. */
export function dirtyFiles(repoRoot: string): string[] {
  return execFileSync("git", ["status", "--porcelain"], { cwd: repoRoot })
    .toString()
    .split("\n")
    .filter(Boolean)
}

export interface CheckedBundle {
  bundleId: string
  bundleHash: string
  summary: {
    required: number
    proven: number
    failing: number
    /** Null when the provider has no such concept. */
    needsDesign: number | null
    notEnrolled: number | null
    unknown: number
  }
}

/** Opens a bundle with the real reader and checks every file against its manifest, as the host will. */
export async function checkBundle(directory: string): Promise<CheckedBundle> {
  const { openBundle, summarizeProjection } = await import("reflection-projection")
  const { createDirectorySource } = await import("reflection-projection/node")
  const opened = await openBundle(createDirectorySource(directory), { verifyFiles: "all" })
  if (opened.status !== "opened" || opened.problems.length > 0 || !opened.bundle)
    throw Error(
      `The bundle in ${directory} does not open cleanly (${opened.status}, ${opened.problems.length} problems): ${JSON.stringify(opened.problems.slice(0, 3))}`,
    )
  return {
    bundleId: opened.bundle.manifest.release.bundleId,
    bundleHash: opened.bundle.manifest.bundleHash,
    summary: summarizeProjection(opened.bundle.projection),
  }
}

/**
 * Zips a bundle with `manifest.json` at the root of the zip, then unpacks the zip into a temporary folder and
 * checks it again, so the file that is uploaded is the one that was checked.
 */
export async function zipBundle(directory: string, zipPath: string): Promise<CheckedBundle> {
  const before = await checkBundle(directory)
  if (existsSync(zipPath))
    throw Error(`${zipPath} already exists; a prepared bundle is never replaced`)
  const zip = spawnSync("zip", ["-r", "-X", "-q", zipPath, "."], { cwd: directory })
  if (zip.status !== 0) throw Error(`zip failed (${zip.status}): ${zip.stderr?.toString() ?? ""}`)
  const unpacked = mkdtempSync(join(tmpdir(), "marwes-release-"))
  try {
    const unzip = spawnSync("unzip", ["-q", zipPath, "-d", unpacked])
    if (unzip.status !== 0) throw Error(`unzip failed (${unzip.status})`)
    const after = await checkBundle(unpacked)
    if (after.bundleHash !== before.bundleHash)
      throw Error("The zipped bundle differs from the folder")
    return after
  } finally {
    rmSync(unpacked, { recursive: true, force: true })
  }
}

export interface PrepOptions {
  family: string
  release?: string
  build?: number
  previousRelease?: string
  runId?: string
  fresh?: boolean
  allowDirty?: boolean
  figmaSyncManifest?: string
}

export interface PrepIO {
  log(line: string): void
  /** Runs governance verify for every adapter from the repository root, its report into `logPath`; returns the exit status. */
  verify(repoRoot: string, family: string, logPath: string): number
  now(): Date
}

const defaultIO: PrepIO = {
  log: (line) => console.error(line),
  // The root script only exists at the repository root, not in the package folder pnpm runs this from.
  // Verify prints its whole report (hundreds of thousands of lines); it goes to a log, progress stays visible.
  verify: (repoRoot, family, logPath) => {
    const log = openSync(logPath, "w")
    try {
      return (
        spawnSync("pnpm", ["governance:verify", "--", "--family", family, "--adapter", "all"], {
          cwd: repoRoot,
          stdio: ["ignore", log, "inherit"],
        }).status ?? 1
      )
    } finally {
      closeSync(log)
    }
  },
  now: () => new Date(),
}

/** The run to package: the given one, or the latest one, as long as nothing it read has changed since. */
function currentRun(repoRoot: string, family: string, runId?: string): string | undefined {
  if (runId) {
    const report = readReport(repoRoot, runId)
    if (report.family !== family) throw Error(`Run ${runId} is for ${report.family}, not ${family}`)
    if (report.freshness.state !== "current")
      throw Error(
        `Run ${runId} is ${report.freshness.state}: ${report.freshness.reasons.join("; ")}. Rerun verify.`,
      )
    return runId
  }
  const entry = getCatalog(repoRoot).families.find((item) => item.family === family)
  if (!entry) throw Error(`Unknown family ${family}`)
  return entry.runId && entry.freshness.state === "current" ? entry.runId : undefined
}

export interface PreparedRelease extends CheckedBundle {
  zipPath: string
  zipBytes: number
  runId: string
  reusedRun: boolean
}

export async function prepRelease(
  repoRoot: string,
  options: PrepOptions,
  io: PrepIO = defaultIO,
): Promise<PreparedRelease> {
  const dirty = dirtyFiles(repoRoot)
  if (dirty.length && !options.allowDirty)
    throw Error(
      `The working tree has ${dirty.length} uncommitted change(s), for example "${dirty[0]}". Commit them first: the bundle names its commit. (--allow-dirty overrides this for a rehearsal.)`,
    )

  let runId = options.fresh ? undefined : currentRun(repoRoot, options.family, options.runId)
  const reusedRun = Boolean(runId)
  if (runId) {
    io.log(`Reusing run ${runId}: nothing it read has changed since it ran.`)
  } else {
    mkdirSync(releasesRoot(repoRoot), { recursive: true })
    const logPath = join(
      releasesRoot(repoRoot),
      `verify-${options.family}-${io.now().toISOString().replace(/[:.]/g, "-")}.log`,
    )
    io.log(
      `Running governance verify for ${options.family} (all adapters, about 20 minutes for Button). Report: ${logPath}`,
    )
    const status = io.verify(repoRoot, options.family, logPath)
    if (status !== 0)
      io.log(
        `Verify exited with ${status}: its own outcome folds coverage gaps into "blocked". The bundle reads proof and gaps separately; packaging the run it recorded.`,
      )
    runId = currentRun(repoRoot, options.family)
    if (!runId)
      throw Error(`Verify produced no current run for ${options.family}; nothing to package.`)
  }

  const root = releasesRoot(repoRoot)
  const release = options.release ?? defaultRelease(options.family, io.now())
  const build = options.build ?? nextBuild(existsSync(root) ? readdirSync(root) : [], release)
  const bundleId = bundleIdOf(release, build)
  const directory = join(root, bundleId)
  if (existsSync(directory) || existsSync(`${directory}.zip`))
    throw Error(`${bundleId} is already prepared; pass another --build`)

  await writeFamilyBundle(repoRoot, {
    family: options.family,
    label: options.family.charAt(0).toUpperCase() + options.family.slice(1),
    runId,
    release,
    build,
    output: directory,
    ...(options.previousRelease ? { previousRelease: options.previousRelease } : {}),
    ...(options.figmaSyncManifest ? { figmaSyncManifest: options.figmaSyncManifest } : {}),
  })
  const zipPath = `${directory}.zip`
  const checked = await zipBundle(directory, zipPath)
  return { ...checked, zipPath, zipBytes: statSync(zipPath).size, runId, reusedRun }
}
