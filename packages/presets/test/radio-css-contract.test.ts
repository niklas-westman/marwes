/**
 * CSS contract: verifies the firstEdition radio stylesheets.
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const pkgDir = resolve(fileURLToPath(new URL("..", import.meta.url)))
const radioCssPath = resolve(pkgDir, "src/firstEdition/radio.css")
const radioGroupFieldCssPath = resolve(pkgDir, "src/firstEdition/molecules/radio-group-field.css")

describe("firstEdition radio css contract", () => {
  it("draws a 1.5px inside ring from the radio border token, checked or not", () => {
    const css = readFileSync(radioCssPath, "utf8")
    const rootBlock = css.match(/\.mw-radio\s*\{[^}]+\}/)?.[0]

    expect(rootBlock).toContain("--mw-radio-border: var(--mw-color-border-medium);")
    expect(rootBlock).toContain("box-shadow: inset 0 0 0 1.5px var(--mw-radio-border);")
    // Selecting a radio only reveals the dot; it never restyles the ring.
    expect(css).not.toMatch(/\.mw-radio:checked\s*\{/)
  })

  it("keeps the pressed radio ring mapped to the brand border token", () => {
    const css = readFileSync(radioCssPath, "utf8")
    const activeBlock = css.match(/\.mw-radio:active:not\(:disabled\)\s*\{[^}]+\}/)?.[0]

    expect(activeBlock).toContain("--mw-radio-border: var(--mw-color-border-brand);")
  })

  it("keeps a real ring in forced colors, where shadows are removed", () => {
    const css = readFileSync(radioCssPath, "utf8")
    const forcedColors = css.slice(css.indexOf("@media (forced-colors: active)"))

    expect(forcedColors).toMatch(/\.mw-radio\s*\{\s*border: 1px solid CanvasText;/)
    expect(forcedColors).toContain("border-color: GrayText;")
  })

  it("keeps the selected dot visible in forced colors, where backgrounds are replaced", () => {
    const css = readFileSync(radioCssPath, "utf8")
    const forcedColors = css.slice(css.indexOf("@media (forced-colors: active)"))

    expect(forcedColors).toMatch(/\.mw-radio::before\s*\{\s*background: CanvasText;/)
    expect(forcedColors).toMatch(/\.mw-radio--disabled::before\s*\{\s*background: GrayText;/)
    // Other rules recolor the dot through the variable, so they cannot outrank the system colors.
    expect(css.slice(0, css.indexOf("@media (forced-colors: active)"))).not.toMatch(
      /:checked[^{]*::before\s*\{[^}]*background/,
    )
  })

  it("colors disabled option text instead of fading the whole option", () => {
    const css = readFileSync(radioGroupFieldCssPath, "utf8")

    expect(css).toMatch(
      /\.mw-radio:disabled[^{]+__option-label,[^{]+__option-description\s*\{\s*color: var\(--mw-color-text-disabled\);/,
    )
    expect(css).toContain(".mw-radio-group-field__option > .mw-radio:disabled ~ *,")
    expect(css).not.toContain("opacity:")
  })

  it("targets text typography classes for radio group field labels", () => {
    const css = readFileSync(radioGroupFieldCssPath, "utf8")

    expect(css).toContain(".mw-radio-group-field__option-content")
    expect(css).toContain(".mw-radio-group-field__option-label")
    expect(css).toContain(".mw-radio-group-field__option-description")
    expect(css).toContain(".mw-radio-group-field__description .mw-text")
    expect(css).toContain(".mw-radio-group-field--invalid .mw-radio-group-field__label .mw-text")
    expect(css).not.toContain(".mw-radio-group-field__option .mw-p")
  })
})
