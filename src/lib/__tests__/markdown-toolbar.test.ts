import { describe, expect, it } from "vitest"
import { applyMarkdownFormat } from "@/lib/markdown-toolbar"

describe("applyMarkdownFormat", () => {
  it.each([
    ["heading", "## "],
    ["list", "- "],
    ["checklist", "- [ ] "],
    ["quote", "> "],
  ] as const)("inserts %s at the current line and keeps the cursor", (format, prefix) => {
    expect(applyMarkdownFormat(format, "old\nline", 6, 6)).toEqual({
      value: "old\n" + prefix + "line",
      selectionStart: 6 + prefix.length,
      selectionEnd: 6 + prefix.length,
    })
  })

  it("prefixes each selected line, including a partial line", () => {
    const result = applyMarkdownFormat("list", "one\ntwo\nthree", 1, 8)
    expect(result.value).toBe("- one\n- two\nthree")
    expect(result.value.slice(result.selectionStart, result.selectionEnd)).toBe("ne\n- two\n")
    expect(applyMarkdownFormat("heading", "\nnext", 0, 0).value).toBe("## \nnext")
  })

  it.each([
    ["bold", "**"],
    ["code", "`"],
  ] as const)("wraps selected text in %s and inserts paired markers at a cursor", (format, marker) => {
    expect(applyMarkdownFormat(format, "a word here", 2, 6)).toEqual({
      value: "a " + marker + "word" + marker + " here",
      selectionStart: 2 + marker.length,
      selectionEnd: 6 + marker.length,
    })
    expect(applyMarkdownFormat(format, "", 0, 0)).toEqual({
      value: marker + marker,
      selectionStart: marker.length,
      selectionEnd: marker.length,
    })
  })

  it("uses selected text as the link label and selects the URL placeholder", () => {
    expect(applyMarkdownFormat("link", "read this", 0, 4)).toEqual({
      value: "[read](url) this", selectionStart: 7, selectionEnd: 10,
    })
    expect(applyMarkdownFormat("link", "", 0, 0)).toEqual({
      value: "[text](url)", selectionStart: 1, selectionEnd: 5,
    })
  })

  it("inserts a fenced code block and keeps code selected", () => {
    expect(applyMarkdownFormat("codeBlock", "", 0, 0)).toEqual({
      value: "```\n\n```", selectionStart: 4, selectionEnd: 4,
    })
    const result = applyMarkdownFormat("codeBlock", "a CODE b", 2, 6)
    expect(result.value).toBe("a \n```\nCODE\n```\n b")
    expect(result.value.slice(result.selectionStart, result.selectionEnd)).toBe("CODE")
  })

  it("inserts a two-column table and escapes pipes in a selected cell", () => {
    const result = applyMarkdownFormat("table", "x|y", 0, 3)
    expect(result.value).toBe("| 項目 | 説明 |\n| --- | --- |\n| x\\|y |  |")
    expect(result.value.slice(result.selectionStart, result.selectionEnd)).toBe("x\\|y")
    expect(applyMarkdownFormat("table", "ab", 1, 1).value).toBe("a\n\n| 項目 | 説明 |\n| --- | --- |\n| 内容 |  |\n\nb")
  })
})
