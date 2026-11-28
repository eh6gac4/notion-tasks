import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { DocEditor } from "../DocEditor"
import type { Doc } from "@/types/doc"

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock("@/app/docs/actions", () => ({
  updateDocAction: vi.fn(),
  archiveDocAction: vi.fn(),
  listDocTaskOptionsAction: vi.fn(),
}))

const doc: Doc = {
  id: "doc", title: "Working notes", body: "Some text", tags: [], taskIds: [],
  parentId: null, archived: false, createdTime: "", lastEditedTime: "",
}

describe("DocEditor", () => {
  it("formats selected text, restores selection and previews the edited body", () => {
    render(<DocEditor initialDoc={doc} initialEditing initialTasks={[]} tagOptions={[]} />)
    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Markdown 本文" })
    textarea.setSelectionRange(5, 9)
    fireEvent.click(screen.getByRole("button", { name: "太字" }))
    expect(textarea).toHaveValue("Some **text**")
    expect(textarea).toHaveFocus()
    expect(textarea.selectionStart).toBe(7)
    expect(textarea.selectionEnd).toBe(11)

    fireEvent.click(screen.getByRole("button", { name: "プレビュー" }))
    expect(screen.getByText("text").tagName).toBe("STRONG")
    fireEvent.click(screen.getByRole("button", { name: "編集" }))
    expect(screen.getByRole("textbox", { name: "Markdown 本文" })).toHaveValue("Some **text**")
  })

  it("renders the supported links, inline code, checklist and table in view mode", () => {
    const body = "[参照](https://example.com)\n`value`\n- [ ] 作業\n\n| 項目 | 説明 |\n| --- | --- |\n| a | b |"
    render(<DocEditor initialDoc={{ ...doc, body }} initialTasks={[]} tagOptions={[]} />)
    expect(screen.getByRole("link", { name: "参照" })).toHaveAttribute("href", "https://example.com")
    expect(screen.getByText("value").tagName).toBe("CODE")
    expect(screen.getByRole("img", { name: "未チェック" })).toBeInTheDocument()
    expect(screen.getByRole("columnheader", { name: "説明" })).toBeInTheDocument()
  })
})
