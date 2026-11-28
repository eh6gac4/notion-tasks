export const markdownFormats = [
  { id: "heading", label: "見出し" },
  { id: "bold", label: "太字" },
  { id: "list", label: "リスト" },
  { id: "checklist", label: "チェックリスト" },
  { id: "link", label: "リンク" },
  { id: "quote", label: "引用" },
  { id: "code", label: "コード" },
  { id: "codeBlock", label: "コードブロック" },
  { id: "table", label: "表" },
] as const

type MarkdownFormat = (typeof markdownFormats)[number]["id"]
const linePrefixes = { heading: "## ", list: "- ", checklist: "- [ ] ", quote: "> " }

export function applyMarkdownFormat(format: MarkdownFormat, value: string, selectionStart: number, selectionEnd: number) {
  const selected = value.slice(selectionStart, selectionEnd)

  function replace(start: number, end: number, text: string, from: number, to = from) {
    return {
      value: value.slice(0, start) + text + value.slice(end),
      selectionStart: start + from,
      selectionEnd: start + to,
    }
  }

  if (format === "heading" || format === "list" || format === "checklist" || format === "quote") {
    const prefix = linePrefixes[format]
    const start = selectionStart === 0 ? 0 : value.lastIndexOf("\n", selectionStart - 1) + 1
    const text = value.slice(start, selectionEnd)
    const prefixed = prefix + text.replace(/\n(?=[\s\S])/g, "\n" + prefix)
    return replace(start, selectionEnd, prefixed, selectionStart - start + prefix.length, prefixed.length)
  }

  if (format === "bold" || format === "code") {
    const marker = format === "bold" ? "**" : "`"
    return replace(selectionStart, selectionEnd, marker + selected + marker, marker.length, marker.length + selected.length)
  }

  if (format === "link") {
    const label = selected || "text"
    const url = "url"
    const text = `[${label}](${url})`
    const urlStart = label.length + 3
    return selected
      ? replace(selectionStart, selectionEnd, text, urlStart, urlStart + url.length)
      : replace(selectionStart, selectionEnd, text, 1, 1 + label.length)
  }

  const before = selectionStart > 0 && value[selectionStart - 1] !== "\n" ? "\n" : ""
  const after = selectionEnd < value.length && value[selectionEnd] !== "\n" ? "\n" : ""
  if (format === "codeBlock") {
    const open = before + "```\n"
    const close = (selected.endsWith("\n") ? "" : "\n") + "```" + after
    return replace(selectionStart, selectionEnd, open + selected + close, open.length, open.length + selected.length)
  }

  const tableBefore = selectionStart > 0 && !value.slice(0, selectionStart).endsWith("\n\n")
    ? before + "\n" : ""
  const tableAfter = selectionEnd < value.length && !value.slice(selectionEnd).startsWith("\n\n")
    ? after + "\n" : ""
  const cell = selected.trim().replace(/\s+/g, " ").replaceAll("|", "\\|") || "内容"
  const header = tableBefore + "| 項目 | 説明 |\n| --- | --- |\n| "
  return replace(selectionStart, selectionEnd, header + cell + " |  |" + tableAfter, header.length, header.length + cell.length)
}
