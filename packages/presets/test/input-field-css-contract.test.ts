/**
 * CSS contract: verifies the firstEdition input field molecule stylesheet.
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const pkgDir = resolve(fileURLToPath(new URL("..", import.meta.url)))
const inputFieldCssPath = resolve(pkgDir, "src/firstEdition/molecules/input-field.css")
const inputCssPath = resolve(pkgDir, "src/firstEdition/input.css")

// Ignores line breaks and spaces, so reformatting a rule does not fail the test.
const compact = (text: string) => text.replace(/\s+/g, "")

describe("firstEdition input field css contract", () => {
  it("targets text typography classes for field labels, helper text, and errors", () => {
    const css = readFileSync(inputFieldCssPath, "utf8")

    expect(css).toContain(".mw-input-field__label .mw-text")
    expect(css).toContain(".mw-input-field__helper .mw-text")
    expect(css).toContain(".mw-input-field__error .mw-text")
    expect(css).toContain(".mw-input-field--invalid .mw-input-field__label .mw-text")
    expect(css).toContain(".mw-input-field--invalid .mw-input-field__error .mw-text")
    expect(css).not.toContain(".mw-input-field--invalid .mw-input-field__label .mw-p")
    expect(css).not.toContain(".mw-input-field--invalid .mw-input-field__error .mw-p")
  })

  it("keeps the invalid, danger and success border while a field with a symbol is hovered", () => {
    const css = compact(readFileSync(inputFieldCssPath, "utf8"))

    const rule = `.mw-input-field__input-wrapper:has(.mw-input-field__leading-symbol):hover
      :not(:has(:disabled)):not(:has(:focus)):not(:where(
        .mw-input-field--invalid .mw-input-field__input-wrapper,
        :has(.mw-input--danger, .mw-input--success)
      )) {`
    expect(css).toContain(compact(rule))
  })

  it("keeps the invalid, danger and success border while the input is hovered", () => {
    const css = compact(readFileSync(inputCssPath, "utf8"))

    const rule =
      ".mw-input:hover:not(:disabled):not(:focus):not(:where(.is-invalid, .mw-input--danger, .mw-input--success)) {"
    expect(css).toContain(compact(rule))
  })
})
