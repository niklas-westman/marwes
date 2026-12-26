/**
 * CSS contract: verifies the firstEdition switch field stylesheet.
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const pkgDir = resolve(fileURLToPath(new URL("..", import.meta.url)))
const switchCssPath = resolve(pkgDir, "src/firstEdition/switch.css")
const switchFieldCssPath = resolve(pkgDir, "src/firstEdition/molecules/switch-field.css")

describe("firstEdition switch field css contract", () => {
  it("targets text typography classes for field labels, descriptions, and errors", () => {
    const css = readFileSync(switchFieldCssPath, "utf8")

    expect(css).toContain(".mw-switch-field__label .mw-text")
    expect(css).toContain(".mw-switch-field__description .mw-text")
    expect(css).toContain(".mw-switch-field__error .mw-text")
    expect(css).toContain(".mw-switch-field--invalid .mw-switch-field__label .mw-text")
    expect(css).toContain(".mw-switch-field--invalid .mw-switch-field__error .mw-text")
    expect(css).not.toContain(".mw-switch-field--invalid .mw-switch-field__label .mw-p")
    expect(css).not.toContain(".mw-switch-field--invalid .mw-switch-field__error .mw-p")
  })
})

describe("firstEdition switch css contract", () => {
  it("keeps the track, thumb and checked state visible in forced colors", () => {
    const css = readFileSync(switchCssPath, "utf8")
    const [base, forcedColors] = css.split("@media (forced-colors: active)")

    expect(forcedColors).toMatch(/\.mw-switch__track\s*\{[^}]*border: 1px solid CanvasText;/)
    // Dark mode redefines the same variables with a stronger selector.
    expect(forcedColors).toContain(".mw-theme--dark .mw-switch {")

    const surfaceVariables = new Set(
      base?.match(/--mw-switch-(?:track-o|thumb-o(?!ffset))[\w-]+(?=:)/g),
    )
    expect(surfaceVariables.size).toBe(12)
    for (const variable of surfaceVariables) {
      expect(forcedColors).toMatch(
        new RegExp(`${variable}: (Canvas|CanvasText|Highlight|HighlightText|GrayText);`),
      )
    }
  })
})
