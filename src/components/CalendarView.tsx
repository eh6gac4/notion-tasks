"use client"

import { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from "react"
import { updateTaskAction } from "@/app/actions"
import { fetchCalendarDataAction } from "@/app/calendar/actions"
import {
  formatMonthLabel,
  getMonthDates,
  getWeekDates,
  groupTasksByDate,
  mondayFirstWeekdayIndex,
  rotateDatesStartingAt,
  shiftDueDate,
  shiftMonth,
  shiftWeek,
} from "@/lib/calendar"
import type { CalendarViewMode } from "@/lib/calendar-view"
import { formatDueShort, isOverdue, parseDue } from "@/lib/due-date"
import { todayInTokyo } from "@/lib/recurrence"
import type { Task } from "@/types/task"
import { useSettings } from "./SettingsContext"
import { TaskDetail } from "./TaskDetail"
import { TaskFormSheet } from "./TaskFormSheet"
import { TasksRefreshProvider } from "./TasksRefreshContext"

type CalendarData = Awaited<ReturnType<typeof fetchCalendarDataAction>>
type Gesture = { pointerId: number; startX: number; startY: number; dragging: boolean }
type DragPreview = { title: string; x: number; y: number; targetDate: string | null }
type DueChange = { taskId: string; due: string }

const WEEKDAYS = ["月", "火", "水", "木", "金", "土", "日"]
const HIDDEN_STATUSES = new Set<Task["status"]>(["完了", "中止", "対応不要", "アーカイブ済み"])
const MONTH_TASK_LIMIT = 3
const DRAG_THRESHOLD = 8
const TOOLBAR_BUTTON = "min-h-11 px-3 border border-[var(--border-strong)] hover:border-[var(--accent)]"
const CELL_BUTTON = "absolute inset-0 w-full hover:bg-[var(--accent-soft)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]"

function weekdayColor(index: number) {
  if (index === 5) return "text-[var(--rel-next)]"
  if (index === 6) return "text-[var(--status-cancel)]"
  return "text-[var(--text-dim)]"
}

function formatWeekLabel(dates: string[]) {
  const first = dates[0]
  const last = dates[6]
  const end = first.slice(0, 4) === last.slice(0, 4)
    ? formatDueShort(last)
    : `${last.slice(0, 4)}/${formatDueShort(last)}`
  return `${first.slice(0, 4)}/${formatDueShort(first)} – ${end}`
}

function defaultSelectedDate(date: string, today: string) {
  const month = date.slice(0, 7)
  return today.slice(0, 7) === month ? today : `${month}-01`
}

function dropDateAt(x: number, y: number) {
  return document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-date]")?.dataset.date ?? null
}

function passedDragThreshold(event: PointerEvent<HTMLButtonElement>, gesture: Gesture) {
  return Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >= DRAG_THRESHOLD
}

// 時刻付き期限の分類と期限切れ判定はブラウザーのタイムゾーンで行う。
const subscribeToHydration = () => () => {}
const clientSnapshot = () => true
const serverSnapshot = () => false

export function CalendarView({ initialData, initialToday }: { initialData: CalendarData; initialToday: string }) {
  const { settings: { calendarDefaultView }, loaded } = useSettings()
  const [data, setData] = useState(initialData)
  const [view, setView] = useState<CalendarViewMode>("week")
  const [today, setToday] = useState(initialToday)
  const [date, setDate] = useState(initialToday)
  const [selectedDate, setSelectedDate] = useState(initialToday)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [createDate, setCreateDate] = useState<string | null>(null)
  const [drag, setDrag] = useState<DragPreview | null>(null)
  const [pendingDue, setPendingDue] = useState<DueChange | null>(null)
  const [error, setError] = useState<string | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const refreshRequest = useRef(0)
  const initialViewHandled = useRef(false)
  const hydrated = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot)

  useEffect(() => {
    if (!loaded || initialViewHandled.current) return
    initialViewHandled.current = true
    setView(calendarDefaultView)
  }, [loaded, calendarDefaultView])

  const { tasks, tagOptions, locationOptions } = data
  const activeTask = tasks.find((task) => task.id === selectedTask?.id) ?? selectedTask
  const isMonth = view === "month"
  const weekDates = isMonth ? [] : getWeekDates(date)
  const dates = isMonth ? getMonthDates(date) : rotateDatesStartingAt(weekDates, today)
  const headerWeekdays = isMonth ? WEEKDAYS.map((_, index) => index) : dates.map(mondayFirstWeekdayIndex)
  const tasksByDate = useMemo(() => {
    if (!hydrated) return new Map<string, Task[]>()
    return groupTasksByDate(tasks
      .filter((task) => !HIDDEN_STATUSES.has(task.status))
      .map((task) => pendingDue?.taskId === task.id ? { ...task, due: pendingDue.due } : task))
  }, [hydrated, tasks, pendingDue])
  const selectedDayTasks = tasksByDate.get(selectedDate) ?? []

  const refresh = useCallback(() => {
    const request = ++refreshRequest.current
    startTransition(async () => {
      try {
        const refreshed = await fetchCalendarDataAction()
        if (request === refreshRequest.current) setData(refreshed)
      } catch {
        if (request === refreshRequest.current) setError("カレンダーの再取得に失敗しました")
      }
    })
  }, [])

  function navigate(direction: number) {
    if (isMonth) {
      const nextDate = shiftMonth(date, direction)
      setDate(nextDate)
      setSelectedDate(defaultSelectedDate(nextDate, today))
    } else {
      setDate((current) => shiftWeek(current, direction))
    }
  }

  function showMonth() {
    if (!isMonth && date.slice(0, 7) !== selectedDate.slice(0, 7)) {
      setSelectedDate(defaultSelectedDate(date, today))
    }
    changeView("month")
  }

  function changeView(nextView: CalendarViewMode) {
    initialViewHandled.current = true
    setView(nextView)
  }

  function goToToday() {
    const current = todayInTokyo()
    setToday(current)
    setDate(current)
    setSelectedDate(current)
  }

  function moveTask(task: Task, sourceDate: string, targetDate: string | null) {
    if (!task.due || !targetDate || targetDate === sourceDate || pendingDue) return
    const due = shiftDueDate(task.due, targetDate)
    if (!due) return

    setError(null)
    setPendingDue({ taskId: task.id, due })
    startTransition(async () => {
      try {
        await updateTaskAction(task.id, { due })
        setData((current) => ({
          ...current,
          tasks: current.tasks.map((item) => item.id === task.id ? { ...item, due } : item),
        }))
        refresh()
      } catch {
        setError("期限の変更に失敗しました。元の日付に戻しました")
      } finally {
        setPendingDue(null)
      }
    })
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || gesture.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, dragging: false }
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>, task: Task, sourceDate: string) {
    const current = gesture.current
    if (current?.pointerId !== event.pointerId || pendingDue) return
    if (!current.dragging && !passedDragThreshold(event, current)) return

    current.dragging = true
    const { clientX: x, clientY: y } = event
    const targetDate = dropDateAt(x, y)
    setDrag({ title: task.title, x, y, targetDate: targetDate === sourceDate ? null : targetDate })
  }

  function clearGesture(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current
    if (current?.pointerId !== event.pointerId) return
    gesture.current = null
    setDrag(null)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    return current
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>, task: Task, sourceDate: string) {
    const current = clearGesture(event)
    if (!current) return
    if (current.dragging || passedDragThreshold(event, current)) {
      moveTask(task, sourceDate, dropDateAt(event.clientX, event.clientY))
    } else {
      setSelectedTask(task)
    }
  }

  function renderTaskButton(task: Task, sourceDate: string, compact: boolean) {
    const time = compact ? "" : parseDue(task.due).time
    const overdue = isOverdue(task.due)
    return (
      <button
        key={task.id}
        type="button"
        className={`pointer-events-auto min-w-0 touch-none select-none border border-[var(--border)] bg-[var(--surface-2)] p-1 text-left font-pixel text-xs hover:border-[var(--accent)] ${pendingDue ? "" : "cursor-grab active:cursor-grabbing"} ${compact ? "block truncate" : "flex min-h-11 flex-wrap items-start gap-x-2 break-words p-2"} ${overdue ? "font-semibold text-[var(--status-cancel)]" : "text-[var(--text)]"}`}
        title={task.title}
        onPointerDown={handlePointerDown}
        onPointerMove={(event) => handlePointerMove(event, task, sourceDate)}
        onPointerUp={(event) => handlePointerUp(event, task, sourceDate)}
        onPointerCancel={clearGesture}
        onLostPointerCapture={clearGesture}
        onClick={(event) => {
          if (event.detail === 0) setSelectedTask(task)
        }}
      >
        {time && <span className={`font-mono ${overdue ? "" : "text-[var(--text-dim)]"}`}>{time}</span>}
        {compact ? task.title : <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{task.title}</span>}
      </button>
    )
  }

  return (
    <TasksRefreshProvider value={refresh}>
      <main className={`flex min-h-0 flex-1 flex-col ${drag ? "touch-none select-none" : ""}`}>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--border)] px-2 py-2 font-pixel text-xs sm:px-4">
          <div className="flex items-center gap-2">
            <button type="button" className={TOOLBAR_BUTTON} aria-label="前へ" onClick={() => navigate(-1)}>‹</button>
            <button type="button" className={TOOLBAR_BUTTON} aria-label="次へ" onClick={() => navigate(1)}>›</button>
            <button type="button" className={TOOLBAR_BUTTON} onClick={goToToday}>今日</button>
          </div>
          <div className="flex items-center" role="group" aria-label="表示形式">
            <button type="button" className={`${TOOLBAR_BUTTON} aria-pressed:bg-[var(--accent-soft)]`} aria-pressed={isMonth} onClick={showMonth}>月</button>
            <button type="button" className={`${TOOLBAR_BUTTON} border-l-0 aria-pressed:bg-[var(--accent-soft)]`} aria-pressed={!isMonth} onClick={() => changeView("week")}>週</button>
          </div>
          <h2 className="w-full text-sm text-[var(--text)] sm:order-first sm:w-auto" aria-live="polite">
            {isMonth ? formatMonthLabel(date) : formatWeekLabel(weekDates)}
          </h2>
        </div>

        {error && (
          <div role="alert" className="shrink-0 border-b border-[var(--border-strong)] bg-[var(--accent-soft)] px-4 py-2 text-sm text-[var(--status-cancel)]">
            {error}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto pb-[var(--safe-bottom)]">
          <div className={`grid grid-cols-7 border-b border-[var(--border)] bg-[var(--bg)] ${isMonth ? "" : "hidden md:grid"}`}>
            {headerWeekdays.map((weekday) => (
              <div key={WEEKDAYS[weekday]} className={`py-2 text-center font-pixel text-xs ${weekdayColor(weekday)}`}>{WEEKDAYS[weekday]}</div>
            ))}
          </div>

          <div className={`grid border-l border-[var(--border)] ${isMonth ? "grid-cols-7" : "grid-cols-1 md:grid-cols-7"}`}>
            {dates.map((cellDate) => {
              const dayTasks = tasksByDate.get(cellDate) ?? []
              const visibleTasks = isMonth ? dayTasks.slice(0, MONTH_TASK_LIMIT) : dayTasks
              const remaining = dayTasks.length - visibleTasks.length
              const isToday = cellDate === today
              const otherMonth = isMonth && cellDate.slice(0, 7) !== date.slice(0, 7)
              const weekday = mondayFirstWeekdayIndex(cellDate)
              const isDropTarget = drag?.targetDate === cellDate
              const isSelected = isMonth && cellDate === selectedDate
              const hasOverdue = isMonth && dayTasks.some((task) => isOverdue(task.due))
              const dayLabel = isMonth ? Number(cellDate.slice(8)) : formatDueShort(cellDate)

              return (
                <div
                  key={cellDate}
                  data-date={cellDate}
                  className={`relative isolate min-w-0 border-r border-b border-[var(--border)] ${isMonth ? "min-h-16 p-1 sm:p-2 md:min-h-28" : "min-h-20 p-2 md:min-h-48"} ${isToday || isDropTarget ? "bg-[var(--accent-soft)]" : "bg-[var(--surface)]"} ${isDropTarget ? "ring-2 ring-inset ring-[var(--accent)]" : ""}`}
                >
                  {isMonth && (
                    <button
                      type="button"
                      aria-label={`${cellDate} を選択`}
                      aria-current={isToday ? "date" : undefined}
                      aria-pressed={isSelected}
                      className={`${CELL_BUTTON} md:hidden`}
                      onClick={() => setSelectedDate(cellDate)}
                    />
                  )}
                  <button
                    type="button"
                    aria-label={`${cellDate} にタスクを作成`}
                    aria-current={isToday ? "date" : undefined}
                    className={`${CELL_BUTTON} ${isMonth ? "hidden md:block" : ""}`}
                    onClick={() => setCreateDate(cellDate)}
                  />
                  <div className={`pointer-events-none relative mb-1 font-mono text-xs ${weekdayColor(weekday)} ${otherMonth ? "opacity-60" : ""}`}>
                    <span className={`inline-flex min-h-5 min-w-5 items-center justify-center ${isToday ? "bg-[var(--accent)] px-1 font-bold text-[var(--text)]" : ""} ${isSelected ? "outline-2 outline-[var(--accent)] md:outline-none" : ""}`}>
                      {dayLabel}
                    </span>
                    {!isMonth && <span className="ml-2 font-pixel md:hidden">{WEEKDAYS[weekday]}</span>}
                  </div>
                  {isMonth && dayTasks.length > 0 && (
                    <div
                      data-testid="month-day-dots"
                      className={`pointer-events-none relative flex flex-wrap items-center gap-x-1 text-xs md:hidden ${otherMonth ? "opacity-60" : ""} ${hasOverdue ? "text-[var(--status-cancel)]" : "text-[var(--text-dim)]"}`}
                    >
                      <span aria-hidden="true" className="flex gap-1">
                        {visibleTasks.map((task) => (
                          <span key={task.id} className={`size-1 rounded-full ${hasOverdue ? "bg-[var(--status-cancel)]" : "bg-[var(--accent)]"}`} />
                        ))}
                      </span>
                      <span>{dayTasks.length}件</span>
                    </div>
                  )}
                  <div className={`pointer-events-none relative gap-1 ${isMonth ? "hidden md:grid" : "grid"} ${otherMonth ? "opacity-60" : ""}`}>
                    {visibleTasks.map((task) => renderTaskButton(task, cellDate, isMonth))}
                    {remaining > 0 && (
                      <button
                        type="button"
                        className="pointer-events-auto justify-self-start px-1 font-pixel text-xs text-[var(--text-dim)] hover:text-[var(--text)]"
                        aria-label={`${cellDate} の残り ${remaining} 件を週表示で見る`}
                        onClick={() => {
                          setDate(cellDate)
                          changeView("week")
                        }}
                      >
                        +{remaining}件
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          {isMonth && (
            <section data-testid="selected-day-list" className="grid gap-2 p-2 md:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-pixel text-sm text-[var(--text)]">
                  {formatDueShort(selectedDate)}（{WEEKDAYS[mondayFirstWeekdayIndex(selectedDate)]}）
                </h3>
                <button
                  type="button"
                  className={`${TOOLBAR_BUTTON} font-pixel text-xs`}
                  onClick={() => setCreateDate(selectedDate)}
                >
                  ＋この日に追加
                </button>
              </div>
              {selectedDayTasks.length > 0 ? (
                selectedDayTasks.map((task) => renderTaskButton(task, selectedDate, false))
              ) : (
                <p className="text-sm text-[var(--text-dim)]">この日のタスクはありません</p>
              )}
            </section>
          )}
        </div>

        {drag && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-40 max-w-56 -translate-y-full truncate border border-[var(--accent)] bg-[var(--surface-2)] px-2 py-1 font-pixel text-xs"
            style={{ left: drag.x + 8, top: drag.y - 8 }}
          >
            {drag.title}
          </div>
        )}
      </main>

      {activeTask && (
        <TaskDetail
          key={activeTask.id}
          task={activeTask}
          tagOptions={tagOptions}
          locationOptions={locationOptions}
          allTasks={tasks}
          onSelectTask={setSelectedTask}
          onClose={() => setSelectedTask(null)}
        />
      )}
      <TaskFormSheet
        open={createDate !== null}
        initialDueDate={createDate ?? undefined}
        tagOptions={tagOptions}
        locationOptions={locationOptions}
        onClose={() => setCreateDate(null)}
      />
    </TasksRefreshProvider>
  )
}
