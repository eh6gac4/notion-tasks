import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { act, render, screen, fireEvent, within } from "@testing-library/react"
import { updateTaskAction } from "@/app/actions"
import { fetchCalendarDataAction } from "@/app/calendar/actions"
import { CalendarView } from "@/components/CalendarView"
import { SettingsProvider, useSettings } from "@/components/SettingsContext"
import { buildDue } from "@/lib/due-date"
import type { Task } from "@/types/task"

vi.mock("@/app/actions", () => ({
  updateTaskAction: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@/app/calendar/actions", () => ({
  fetchCalendarDataAction: vi.fn(),
}))

vi.mock("@/components/TaskDetail", () => ({
  TaskDetail: ({ task }: { task: Task }) => <div data-testid="task-detail">{task.title}</div>,
}))

vi.mock("@/components/TaskFormSheet", () => ({
  TaskFormSheet: ({ open, initialDueDate }: { open: boolean; initialDueDate?: string }) => (
    open ? <div data-testid="task-form-sheet">{initialDueDate}</div> : null
  ),
}))

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: "t1",
    title: "タスク",
    icon: null,
    status: "未着手",
    priority: null,
    due: null,
    tags: [],
    assignees: [],
    source: null,
    location: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: [],
    nextTaskIds: [],
    attachments: [],
    createdTime: "2026-04-01T00:00:00.000Z",
    lastEditedTime: "2026-04-01T00:00:00.000Z",
    ...overrides,
  }
}

const TODAY = "2026-04-15"
const NEXT_DAY = "2026-04-16"
const TIME = "14:30"
const timedTask = makeTask({
  title: "カレンダーの選択日一覧で折り返して全文を表示するタスク",
  due: buildDue(TODAY, TIME),
})
const nextTask = makeTask({ id: "t2", title: "翌日のタスク", due: NEXT_DAY })
const initialData: Awaited<ReturnType<typeof fetchCalendarDataAction>> = {
  tasks: [timedTask, nextTask],
  tagOptions: [],
  locationOptions: [],
}

const elementFromPoint = vi.fn()
const pointerCaptureMethods = {
  setPointerCapture: vi.fn(),
  releasePointerCapture: vi.fn(),
  hasPointerCapture: vi.fn(() => true),
}
const primaryPointer = { pointerId: 1, isPrimary: true, button: 0 }

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-04-15T09:00:00.000Z"))
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: elementFromPoint })
  for (const [name, method] of Object.entries(pointerCaptureMethods)) {
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, value: method })
  }
})

afterEach(() => {
  localStorage.clear()
  vi.useRealTimers()
  Reflect.deleteProperty(document, "elementFromPoint")
  for (const name of Object.keys(pointerCaptureMethods)) {
    Reflect.deleteProperty(HTMLElement.prototype, name)
  }
})

function getDayCell(date: string) {
  return document.querySelector<HTMLElement>(`[data-date="${date}"]`)!
}

function renderMonth(data = initialData) {
  render(<CalendarView initialData={data} initialToday={TODAY} />)
  fireEvent.click(screen.getByRole("button", { name: "月" }))
}

describe("CalendarView", () => {
  it("初期の週表示は今日から連続する7日とその範囲を表示する", () => {
    const { container } = render(<CalendarView initialData={initialData} initialToday={TODAY} />)

    expect(screen.getByRole("button", { name: "週" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "月" })).toHaveAttribute("aria-pressed", "false")
    expect(screen.queryByTestId("selected-day-list")).not.toBeInTheDocument()
    const cells = Array.from(container.querySelectorAll<HTMLElement>("[data-date]"))
    expect(cells.map((cell) => cell.dataset.date)).toEqual([
      TODAY, NEXT_DAY, "2026-04-17", "2026-04-18", "2026-04-19", "2026-04-20", "2026-04-21",
    ])
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("2026/04/15 – 04/21")

    const weekdays = ["水", "木", "金", "土", "日", "月", "火"]
    const header = cells[0].parentElement?.previousElementSibling
    expect(header).toHaveClass("grid-cols-7", "md:grid")
    expect(Array.from(header!.children, (day) => day.textContent)).toEqual(weekdays)
    cells.forEach((cell, index) => {
      expect(within(cell).getByText(weekdays[index], { exact: true })).toBeInTheDocument()
    })
  })

  it("週表示は7日ずつ移動し、今日を押すと今日を起点に戻る", () => {
    render(<CalendarView initialData={initialData} initialToday={TODAY} />)
    const heading = screen.getByRole("heading", { level: 2 })

    fireEvent.click(screen.getByRole("button", { name: "次へ" }))
    expect(heading).toHaveTextContent("2026/04/22 – 04/28")
    fireEvent.click(screen.getByRole("button", { name: "前へ" }))
    fireEvent.click(screen.getByRole("button", { name: "前へ" }))
    expect(heading).toHaveTextContent("2026/04/08 – 04/14")
    fireEvent.click(screen.getByRole("button", { name: "今日" }))
    expect(heading).toHaveTextContent("2026/04/15 – 04/21")
  })

  it.each([
    { value: "month", label: "月", otherLabel: "週", days: 42 },
    { value: "week", label: "週", otherLabel: "月", days: 7 },
  ])("保存済みの設定が $value の場合は $label 表示で開く", ({ value, label, otherLabel, days }) => {
    localStorage.setItem("app-settings", JSON.stringify({ calendarDefaultView: value }))
    const { container } = render(
      <SettingsProvider>
        <CalendarView initialData={initialData} initialToday={TODAY} />
      </SettingsProvider>,
    )

    expect(screen.getByRole("button", { name: label })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: otherLabel })).toHaveAttribute("aria-pressed", "false")
    expect(container.querySelectorAll("[data-date]")).toHaveLength(days)
  })

  it("手動で月表示に切り替えた後は初期表示の設定が変わっても月表示を保つ", () => {
    function ChangeDefaultView() {
      const { update } = useSettings()
      return (
        <>
          <button onClick={() => update({ calendarDefaultView: "month" })}>初期表示を月に設定</button>
          <button onClick={() => update({ calendarDefaultView: "week" })}>初期表示を週に設定</button>
        </>
      )
    }

    render(
      <SettingsProvider>
        <CalendarView initialData={initialData} initialToday={TODAY} />
        <ChangeDefaultView />
      </SettingsProvider>,
    )

    const monthButton = screen.getByRole("button", { name: "月" })
    fireEvent.click(monthButton)
    fireEvent.click(screen.getByRole("button", { name: "初期表示を月に設定" }))
    fireEvent.click(screen.getByRole("button", { name: "初期表示を週に設定" }))

    expect(monthButton).toHaveAttribute("aria-pressed", "true")
  })

  it("月表示ではタスクのあるセルに最大3個のドットと全件数を表示する", () => {
    const overdueDate = "2026-04-13"
    const overdueTasks = Array.from({ length: 4 }, (_, index) => (
      makeTask({ id: `overdue-${index}`, due: overdueDate })
    ))
    renderMonth({ ...initialData, tasks: [...initialData.tasks, ...overdueTasks] })

    const dots = within(getDayCell(overdueDate)).getByTestId("month-day-dots")
    const overdueDots = dots.querySelectorAll('[aria-hidden="true"] > span')
    expect(overdueDots).toHaveLength(3)
    expect(overdueDots[0]).toHaveClass("bg-[var(--status-cancel)]")
    expect(dots).toHaveClass("md:hidden", "text-[var(--status-cancel)]")
    expect(within(dots).getByText("4件")).toBeInTheDocument()

    const nextDayDots = within(getDayCell(NEXT_DAY)).getByTestId("month-day-dots")
    expect(nextDayDots.querySelector('[aria-hidden="true"] > span')).toHaveClass("bg-[var(--accent)]")
    expect(within(nextDayDots).getByText("1件")).toBeInTheDocument()
    expect(within(getDayCell("2026-04-17")).queryByTestId("month-day-dots")).not.toBeInTheDocument()
  })

  it("選択日の一覧にタイトル全文と時刻を表示し、セルを押すと一覧を切り替える", () => {
    renderMonth()

    const list = within(screen.getByTestId("selected-day-list"))
    expect(list.getByText("04/15（水）")).toBeInTheDocument()
    expect(list.getByText(timedTask.title)).toBeInTheDocument()
    expect(list.getByText(TIME)).toBeInTheDocument()

    const nextDayButton = screen.getByRole("button", { name: `${NEXT_DAY} を選択` })
    fireEvent.click(nextDayButton)
    expect(nextDayButton).toHaveAttribute("aria-pressed", "true")
    expect(list.getByText("04/16（木）")).toBeInTheDocument()
    expect(list.getByText(nextTask.title)).toBeInTheDocument()
    expect(list.queryByText(timedTask.title)).not.toBeInTheDocument()
    expect(screen.queryByTestId("task-form-sheet")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "2026-04-17 を選択" }))
    expect(list.getByText("この日のタスクはありません")).toBeInTheDocument()
    fireEvent.click(list.getByRole("button", { name: "＋この日に追加" }))
    expect(screen.getByTestId("task-form-sheet")).toHaveTextContent("2026-04-17")
  })

  it("月移動では移動先の1日か今日を選び、今日ボタンでも今日を選ぶ", () => {
    renderMonth()

    const list = within(screen.getByTestId("selected-day-list"))
    fireEvent.click(screen.getByRole("button", { name: "次へ" }))
    expect(list.getByText("05/01（金）")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "前へ" }))
    expect(list.getByText("04/15（水）")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: `${NEXT_DAY} を選択` }))
    fireEvent.click(screen.getByRole("button", { name: "今日" }))
    expect(list.getByText("04/15（水）")).toBeInTheDocument()
  })

  it("選択日のタスク行をタップすると詳細を開く", () => {
    renderMonth()

    const row = within(screen.getByTestId("selected-day-list")).getByRole("button", { name: new RegExp(timedTask.title) })
    const pointer = { ...primaryPointer, clientX: 20, clientY: 300 }
    fireEvent.pointerDown(row, pointer)
    fireEvent.pointerUp(row, pointer)
    expect(screen.getByTestId("task-detail")).toHaveTextContent(timedTask.title)
    expect(updateTaskAction).not.toHaveBeenCalled()
  })

  it("選択日のタスク行を別日のセルへドラッグすると時刻を保持して期限を変更する", async () => {
    renderMonth()

    const row = within(screen.getByTestId("selected-day-list")).getByRole("button", { name: new RegExp(timedTask.title) })
    const targetCell = getDayCell(NEXT_DAY)
    const movedDue = buildDue(NEXT_DAY, TIME)
    elementFromPoint.mockReturnValue(targetCell)
    vi.mocked(fetchCalendarDataAction).mockResolvedValue({
      ...initialData,
      tasks: [{ ...timedTask, due: movedDue }, nextTask],
    })
    const dropPointer = { ...primaryPointer, clientX: 60, clientY: 80 }
    fireEvent.pointerDown(row, { ...primaryPointer, clientX: 20, clientY: 300 })
    fireEvent.pointerMove(row, dropPointer)
    expect(targetCell).toHaveClass("ring-2")
    await act(async () => {
      fireEvent.pointerUp(row, dropPointer)
    })

    expect(row).not.toHaveAttribute("data-date")
    expect(updateTaskAction).toHaveBeenCalledExactlyOnceWith(timedTask.id, { due: movedDue })
    expect(screen.queryByTestId("task-detail")).not.toBeInTheDocument()
    expect(within(getDayCell(NEXT_DAY)).getByTestId("month-day-dots")).toHaveTextContent("2件")
  })
})
