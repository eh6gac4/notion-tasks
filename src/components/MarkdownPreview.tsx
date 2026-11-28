import React from "react"
import { renderWithLinks } from "@/lib/linkify"

function renderInline(text: string): React.ReactNode {
  const parts: React.ReactNode[] = []
  let offset = 0
  for (const match of text.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^\s)]+)\)/g)) {
    const [source, code, bold, label, url] = match
    parts.push(<React.Fragment key={`text-${offset}`}>{renderWithLinks(text.slice(offset, match.index))}</React.Fragment>)
    if (code !== undefined) {
      parts.push(<code key={match.index} className="bg-[var(--surface-2)] px-1 font-mono">{code}</code>)
    } else if (bold !== undefined) {
      parts.push(<strong key={match.index}>{renderInline(bold)}</strong>)
    } else if (/^(?:https?:\/\/|mailto:|\/(?![\/\\]))/i.test(url)) {
      parts.push(<a key={match.index} href={url} className="text-[var(--accent)] underline break-words">{label}</a>)
    } else {
      parts.push(source)
    }
    offset = match.index + source.length
  }
  if (offset === 0) return renderWithLinks(text)
  parts.push(<React.Fragment key={`text-${offset}`}>{renderWithLinks(text.slice(offset))}</React.Fragment>)
  return parts
}

function tableCells(line: string) {
  return line.trim().replace(/^\||(?<!\\)\|$/g, "").split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll("\\|", "|"))
}

export function MarkdownPreview({
  content,
  onToggleCheckbox,
  documentFormatting = false,
}: {
  content: string
  onToggleCheckbox?: (lineIndex: number) => void
  documentFormatting?: boolean
}) {
  const renderText = documentFormatting ? renderInline : renderWithLinks
  const lines = content.split("\n")
  let inCode = false
  const codeLines: string[] = []
  const elements: React.ReactNode[] = []

  const flushCode = (key: number) => {
    elements.push(
      <pre
        key={key}
        className="rounded-none px-3 py-2 text-xs text-[var(--text)] font-mono overflow-x-auto my-1"
        style={{ backgroundColor: "var(--bg)", border: "1px solid var(--border)" }}
      >
        {codeLines.join("\n")}
      </pre>
    )
    codeLines.length = 0
  }

  let tableEnd = 0
  lines.forEach((line, i) => {
    if (i < tableEnd) return
    if (line.startsWith("```")) {
      if (inCode) {
        flushCode(i)
        inCode = false
      } else {
        inCode = true
      }
      return
    }
    if (inCode) {
      codeLines.push(line)
      return
    }

    if (documentFormatting && line.includes("|") && lines[i + 1]?.includes("|")) {
      const headers = tableCells(line)
      const divider = tableCells(lines[i + 1])
      if (headers.length === divider.length && divider.every((cell) => /^:?-{3,}:?$/.test(cell))) {
        const rows: string[][] = []
        tableEnd = i + 2
        while (lines[tableEnd]?.includes("|") && tableCells(lines[tableEnd]).length === headers.length) {
          rows.push(tableCells(lines[tableEnd++]))
        }
        const cellStyle = "border border-[var(--border)] px-3 py-2 text-left"
        elements.push(
          <div key={i} className="my-2 overflow-x-auto">
            <table className="border-collapse text-sm text-[var(--text)]">
              <thead><tr>{headers.map((cell, j) => <th key={j} scope="col" className={cellStyle}>{renderText(cell)}</th>)}</tr></thead>
              <tbody>{rows.map((row, j) => (
                <tr key={j}>{row.map((cell, k) => <td key={k} className={cellStyle}>{renderText(cell)}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>,
        )
        return
      }
    }

    const imgMatch = line.match(/^!\[([^\]]*)\]\((.+)\)$/)
    if (imgMatch) {
      const [, alt, src] = imgMatch
      elements.push(
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          src={src}
          alt={alt}
          className="my-2 max-w-full rounded-none"
          style={{ border: "1px solid var(--border)" }}
        />
      )
      return
    }

    if (line === "---") {
      elements.push(<hr key={i} className="my-2 border-[var(--border)]" />)
    } else if (line.startsWith("# ")) {
      elements.push(<p key={i} className="text-[var(--text)] text-base font-bold mt-2 mb-1">{renderText(line.slice(2))}</p>)
    } else if (line.startsWith("## ")) {
      elements.push(<p key={i} className="text-[var(--text)] text-sm font-semibold mt-2 mb-1">{renderText(line.slice(3))}</p>)
    } else if (line.startsWith("### ")) {
      elements.push(<p key={i} className="text-[var(--text-dim)] text-sm font-medium mt-1 mb-1">{renderText(line.slice(4))}</p>)
    } else if (/^- \[x\] /i.test(line)) {
      elements.push(
        <p key={i} className="text-[var(--text-dim)] text-sm line-through flex items-baseline gap-2">
          {documentFormatting && !onToggleCheckbox ? <span role="img" aria-label="チェック済み">☑</span> : (
            <button
              type="button"
              onClick={() => onToggleCheckbox?.(i)}
              className="not-italic flex-shrink-0 hover:opacity-70 transition-opacity active:scale-90"
              aria-label="チェックを外す"
            >☑</button>
          )}
          <span>{renderText(line.slice(6))}</span>
        </p>
      )
    } else if (/^- \[ \] /.test(line)) {
      elements.push(
        <p key={i} className="text-[var(--text)] text-sm flex items-baseline gap-2">
          {documentFormatting && !onToggleCheckbox ? <span role="img" aria-label="未チェック">☐</span> : (
            <button
              type="button"
              onClick={() => onToggleCheckbox?.(i)}
              className="flex-shrink-0 hover:opacity-70 transition-opacity active:scale-90"
              aria-label="チェックする"
            >☐</button>
          )}
          <span>{renderText(line.slice(6))}</span>
        </p>
      )
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      elements.push(<p key={i} className="text-[var(--text)] text-sm"><span className="mr-2 text-[var(--accent)]">・</span>{renderText(line.slice(2))}</p>)
    } else if (/^\d+\. /.test(line)) {
      const match = line.match(/^(\d+)\. (.*)/)
      elements.push(<p key={i} className="text-[var(--text)] text-sm"><span className="mr-2 text-[var(--accent)]">{match?.[1]}.</span>{renderText(match?.[2] ?? "")}</p>)
    } else if (line.startsWith("> ")) {
      elements.push(
        <p key={i} className="text-[var(--text-dim)] text-sm pl-3 italic" style={{ borderLeft: "2px solid var(--border-accent)" }}>
          {renderText(line.slice(2))}
        </p>
      )
    } else if (line === "") {
      elements.push(<div key={i} className="h-2" />)
    } else {
      elements.push(<p key={i} className="text-[var(--text)] text-sm">{renderText(line)}</p>)
    }
  })

  if (inCode && codeLines.length > 0) flushCode(lines.length)

  return <div className="space-y-1">{elements}</div>
}
