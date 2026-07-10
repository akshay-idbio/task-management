import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { fmtDate } from '../components'
import './Updates.css'

const ACTIVE_STATUSES = ['in_progress', 'on_hold', 'blocked']

const STATUS_LABELS = {
  pending_acceptance: 'Pending acceptance',
  in_progress: 'In progress',
  on_hold: 'On hold',
  done: 'Completed',
  overdue: 'Overdue',
  blocked: 'Blocked',
  rejected: 'Rejected',
}


function localDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function hasUsefulUpdate(update) {
  return Boolean(
    String(update.completed_today || '').trim() ||
    String(update.currently_working_on || '').trim() ||
    String(update.next_action || '').trim() ||
    String(update.blockers || '').trim()
  )
}

function updateDateKey(update) {
  const rawDate =
    update.date ||
    update.update_date ||
    update.created_at ||
    ''

  return localDateKey(rawDate)
}

function taskCompletionDateKey(task) {
  const rawDate =
    task.completed_at ||
    task.completion_date ||
    task.done_at ||
    task.updated_at ||
    ''

  return localDateKey(rawDate)
}

function isCompletedToday(task) {
  return (
    task.status === 'done' &&
    taskCompletionDateKey(task) === localDateKey()
  )
}

function canSubmitUpdateForTask(task) {
  return (
    ACTIVE_STATUSES.includes(task.status) ||
    isCompletedToday(task)
  )
}

function normalizedTaskId(task) {
  return String(task.id || task._id || '')
}

function normalizedUpdateTaskId(update) {
  return String(
    update.task_id ||
    update.task?.id ||
    update.task?._id ||
    ''
  )
}

function mergeSameTaskUpdates(items) {
  const grouped = new Map()

  function combineText(oldValue, newValue) {
    const oldText = String(oldValue || '').trim()
    const newText = String(newValue || '').trim()

    if (!newText) return oldText
    if (!oldText) return newText
    if (oldText.includes(newText)) return oldText

    return `${oldText}\n• ${newText}`
  }

  items.forEach((update) => {
    const taskId = normalizedUpdateTaskId(update)
    const date = updateDateKey(update)
    const key = `${taskId}-${date}`

    if (!grouped.has(key)) {
      grouped.set(key, {
        ...update,
        hours_spent: Number(update.hours_spent || 0),
      })
      return
    }

    const existing = grouped.get(key)

    existing.completed_today = combineText(
      existing.completed_today,
      update.completed_today
    )

    existing.currently_working_on = combineText(
      existing.currently_working_on,
      update.currently_working_on
    )

    existing.next_action = combineText(
      existing.next_action,
      update.next_action
    )

    existing.blockers = combineText(
      existing.blockers,
      update.blockers
    )

    existing.hours_spent =
      Number(existing.hours_spent || 0) +
      Number(update.hours_spent || 0)

    existing.progress_percent = Math.max(
      Number(existing.progress_percent || 0),
      Number(update.progress_percent || 0)
    )

    if (update.task_status === 'done') {
      existing.task_status = 'done'
      existing.progress_percent = 100
    }
  })

  return Array.from(grouped.values())
}

export default function Updates() {
  const [updates, setUpdates] = useState([])
  const [tasks, setTasks] = useState([])
  const [selectedTaskId, setSelectedTaskId] = useState('')

  const [completedToday, setCompletedToday] = useState('')
  const [currentlyWorkingOn, setCurrentlyWorkingOn] = useState('')
  const [nextAction, setNextAction] = useState('')
  const [blockers, setBlockers] = useState('')
  const [hoursSpent, setHoursSpent] = useState('')
  const [progressPercent, setProgressPercent] = useState('')

  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [historyModal, setHistoryModal] = useState(null)

  const requestedTaskId = useMemo(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('taskId') || ''
  }, [])

  async function load() {
    setLoading(true)

    try {
      const [myUpdatesResponse, myTasksResponse] =
        await Promise.all([
          api.myUpdates(),
          api.myTasks(),
        ])

      const myUpdates = Array.isArray(myUpdatesResponse)
        ? myUpdatesResponse
        : []

      const myTasks = Array.isArray(myTasksResponse)
        ? myTasksResponse
        : []

      const availableTasks = myTasks.filter(
        canSubmitUpdateForTask
      )

      setUpdates(myUpdates)
      setTasks(availableTasks)

      setSelectedTaskId((current) => {
        if (
          requestedTaskId &&
          availableTasks.some(
            (task) =>
              normalizedTaskId(task) ===
              String(requestedTaskId)
          )
        ) {
          return String(requestedTaskId)
        }

        if (
          current &&
          availableTasks.some(
            (task) =>
              normalizedTaskId(task) === String(current)
          )
        ) {
          return String(current)
        }

        return normalizedTaskId(availableTasks[0])
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [])

  const selectedTask = useMemo(() => {
    return (
      tasks.find(
        (task) =>
          normalizedTaskId(task) ===
          String(selectedTaskId)
      ) || null
    )
  }, [tasks, selectedTaskId])

  useEffect(() => {
    if (!selectedTask) {
      setProgressPercent('')
      return
    }

    const currentProgress =
      selectedTask.status === 'done'
        ? 100
        : Number(selectedTask.progress_percent || 0)

    setProgressPercent(String(currentProgress))
  }, [selectedTask])

  const validUpdates = useMemo(() => {
    const usefulUpdates = updates.filter(hasUsefulUpdate)
    return mergeSameTaskUpdates(usefulUpdates)
  }, [updates])

  const todayKey = localDateKey()

  const validTodayUpdates = useMemo(() => {
    return validUpdates.filter(
      (update) => updateDateKey(update) === todayKey
    )
  }, [validUpdates, todayKey])

  const selectedTaskHasTodayUpdate = useMemo(() => {
    if (!selectedTaskId) return false

    return validTodayUpdates.some(
      (update) =>
        normalizedUpdateTaskId(update) ===
        String(selectedTaskId)
    )
  }, [validTodayUpdates, selectedTaskId])

  const managerPreview = useMemo(
    () => ({
      completed_today: completedToday.trim(),
      currently_working_on:
        currentlyWorkingOn.trim(),
      next_action: nextAction.trim(),
      blockers: blockers.trim(),
      hours_spent: hoursSpent,
      progress_percent: progressPercent,
    }),
    [
      completedToday,
      currentlyWorkingOn,
      nextAction,
      blockers,
      hoursSpent,
      progressPercent,
    ]
  )

  function resetForm() {
    setCompletedToday('')
    setCurrentlyWorkingOn('')
    setNextAction('')
    setBlockers('')
    setHoursSpent('')

    const currentTask = tasks.find(
      (task) =>
        normalizedTaskId(task) ===
        String(selectedTaskId)
    )

    const progress =
      currentTask?.status === 'done'
        ? 100
        : Number(currentTask?.progress_percent || 0)

    setProgressPercent(String(progress))
  }

  async function submit() {
    setError('')

    if (!selectedTaskId) {
      setError('Select a task first.')
      return
    }

    if (
      !completedToday.trim() &&
      !currentlyWorkingOn.trim()
    ) {
      setError(
        'Enter what you completed today or what you are currently working on.'
      )
      return
    }

    const hours =
      hoursSpent === '' ? 0 : Number(hoursSpent)

    const progress =
      progressPercent === ''
        ? selectedTask?.status === 'done'
          ? 100
          : 0
        : Number(progressPercent)

    if (
      !Number.isFinite(hours) ||
      hours < 0 ||
      hours > 24
    ) {
      setError(
        'Hours spent must be between 0 and 24.'
      )
      return
    }

    if (
      !Number.isFinite(progress) ||
      progress < 0 ||
      progress > 100
    ) {
      setError(
        'Progress must be between 0 and 100.'
      )
      return
    }

    setSaving(true)

    try {
      await api.createUpdate({
        task_id: selectedTaskId,
        completed_today: completedToday.trim(),
        currently_working_on:
          currentlyWorkingOn.trim(),
        next_action: nextAction.trim(),
        blockers: blockers.trim(),
        hours_spent: hours,
        progress_percent:
          selectedTask?.status === 'done'
            ? 100
            : progress,
      })

      resetForm()
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="daily-update-page">
      <div className="du-page-header">
        <div>
          <div className="page-title">
            Daily updates
          </div>

          <div className="page-sub">
            Log progress against an active or
            completed-today task. Your manager sees
            the same structured update.
          </div>
        </div>

        <div className="du-header-actions">
          <button
            type="button"
            className="du-history-open"
            onClick={() =>
              setHistoryModal('today')
            }
          >
            Todays updates
            <span>{validTodayUpdates.length}</span>
          </button>

          <button
            type="button"
            className="du-history-open secondary"
            onClick={() => setHistoryModal('all')}
          >
            Full history
            <span>{validUpdates.length}</span>
          </button>
        </div>
      </div>

      <div className="du-layout">
        <div className="du-main-column">
          <section className="du-panel">
            <div className="du-section-heading">
              <span>1</span>

              <div>
                <h2>
                  Select the task you worked on
                </h2>

                <p>
                  In-progress, on-hold, blocked and
                  tasks completed today are available.
                </p>
              </div>
            </div>

            {loading && (
              <div className="du-empty">
                Loading available tasks...
              </div>
            )}

            {!loading && tasks.length === 0 && (
              <div className="du-empty">
                <strong>
                  No tasks available for an update
                </strong>

                <span>
                  Start a task or complete a task today
                  before submitting an update.
                </span>
              </div>
            )}

            <div className="du-task-picker">
              {tasks.map((task) => {
                const taskId =
                  normalizedTaskId(task)

                const completedNow =
                  isCompletedToday(task)

                const alreadyUpdatedToday =
                  validTodayUpdates.some(
                    (update) =>
                      normalizedUpdateTaskId(update) ===
                      taskId
                  )

                return (
                  <button
                    type="button"
                    key={taskId}
                    className={`du-task-option du-task-${task.status} ${String(selectedTaskId) === taskId
                      ? 'selected'
                      : ''
                      }`}
                    onClick={() =>
                      setSelectedTaskId(taskId)
                    }
                  >
                    <span className="du-task-dot" />

                    <span className="du-task-option-copy">
                      <strong>{task.title}</strong>

                      <small>
                        {completedNow
                          ? 'Completed today'
                          : STATUS_LABELS[
                          task.status
                          ] || task.status}

                        {'  '}

                        {alreadyUpdatedToday
                          ? 'Todays update submitted'
                          : 'Update pending'}

                        {task.deadline && (
                          <>
                            {'  Due '}
                            {fmtDate(task.deadline)}
                          </>
                        )}
                      </small>
                    </span>

                    <b>
                      {task.status === 'done'
                        ? 100
                        : Number(
                          task.progress_percent || 0
                        )}
                      %
                    </b>
                  </button>
                )
              })}
            </div>

            {selectedTask && (
              <div
                className={`du-selected-task du-selected-${selectedTask.status}`}
              >
                <div>
                  <small>
                    {selectedTask.status === 'done'
                      ? 'COMPLETED-TODAY TASK'
                      : 'SELECTED TASK'}
                  </small>

                  <strong>
                    {selectedTask.title}
                  </strong>

                  {selectedTask.description && (
                    <p>
                      {selectedTask.description}
                    </p>
                  )}

                  {selectedTaskHasTodayUpdate && (
                    <p>
                      Todays update has already been
                      submitted. You may submit another
                      update if more work was completed.
                    </p>
                  )}
                </div>

                <div className="du-selected-meta">
                  <span>
                    {STATUS_LABELS[
                      selectedTask.status
                    ] || selectedTask.status}
                  </span>

                  <span>
                    {selectedTask.priority || 'medium'}{' '}
                    priority
                  </span>

                  <span>
                    {selectedTask.status === 'done'
                      ? 'Completed today'
                      : selectedTask.deadline
                        ? fmtDate(
                          selectedTask.deadline
                        )
                        : 'No deadline'}
                  </span>
                </div>
              </div>
            )}
          </section>

          <section className="du-panel">
            <div className="du-section-heading">
              <span>2</span>

              <div>
                <h2>Enter todays work</h2>

                <p>
                  Keep each part separate so your
                  manager can understand it quickly.
                </p>
              </div>
            </div>

            <div className="du-form-grid">
              <div className="du-field du-field-wide">
                <label>
                  What did you complete today?
                </label>

                <textarea
                  value={completedToday}
                  onChange={(event) =>
                    setCompletedToday(
                      event.target.value
                    )
                  }
                  placeholder="Example: Completed the NAD slide tally and cleared 90 GB storage."
                />
              </div>

              <div className="du-field du-field-wide">
                <label>
                  What are you currently working on?
                </label>

                <textarea
                  value={currentlyWorkingOn}
                  onChange={(event) =>
                    setCurrentlyWorkingOn(
                      event.target.value
                    )
                  }
                  placeholder={
                    selectedTask?.status === 'done'
                      ? 'Task is completed. Add any final verification or closing work here.'
                      : 'Example: Verifying the processed slide counts against actual data.'
                  }
                />
              </div>

              <div className="du-field du-field-wide">
                <label>
                  What will you do next?
                </label>

                <textarea
                  value={nextAction}
                  onChange={(event) =>
                    setNextAction(
                      event.target.value
                    )
                  }
                  placeholder={
                    selectedTask?.status === 'done'
                      ? 'Example: Monitor the result or share the final report.'
                      : 'Example: Complete validation and share the report.'
                  }
                />
              </div>

              <div className="du-field du-field-wide">
                <label>
                  Blockers or support needed
                </label>

                <textarea
                  value={blockers}
                  onChange={(event) =>
                    setBlockers(event.target.value)
                  }
                  placeholder="Optional: Waiting for access, clarification, approval or another dependency."
                />
              </div>

              <div className="du-field">
                <label>Hours spent today</label>

                <input
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  value={hoursSpent}
                  onChange={(event) =>
                    setHoursSpent(
                      event.target.value
                    )
                  }
                  placeholder="4"
                />
              </div>

              <div className="du-field">
                <label>
                  Task progress after today
                </label>

                <div className="du-progress-input">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={progressPercent}
                    disabled={
                      selectedTask?.status === 'done'
                    }
                    onChange={(event) =>
                      setProgressPercent(
                        event.target.value
                      )
                    }
                    placeholder="50"
                  />

                  <span>%</span>
                </div>
              </div>
            </div>

            {error && (
              <div className="du-error">
                {error}
              </div>
            )}

            <button
              type="button"
              className="du-submit"
              onClick={submit}
              disabled={
                saving || !selectedTaskId
              }
            >
              {saving
                ? 'Submitting update...'
                : selectedTask?.status === 'done'
                  ? 'Submit final update'
                  : 'Submit daily update'}

              <span></span>
            </button>
          </section>
        </div>

        <aside
          className={`du-preview-panel ${selectedTask
            ? `du-preview-${selectedTask.status}`
            : ''
            }`}
        >
          <div className="du-preview-label">
            MANAGER PREVIEW
          </div>

          <div className="du-preview-heading">
            <h2>
              {selectedTask?.title ||
                'Select a task'}
            </h2>

            {selectedTask && (
              <span
                className={`du-preview-status status-${selectedTask.status}`}
              >
                {STATUS_LABELS[
                  selectedTask.status
                ] || selectedTask.status}
              </span>
            )}
          </div>

          <p className="du-preview-subtitle">
            This is how your structured update will
            be shown to your manager.
          </p>

          <PreviewItem
            label="Completed today"
            value={
              managerPreview.completed_today
            }
            type="completed"
          />

          <PreviewItem
            label="Currently working on"
            value={
              managerPreview.currently_working_on
            }
            type="working"
          />

          <PreviewItem
            label="Next action"
            value={managerPreview.next_action}
            type="next"
          />

          <PreviewItem
            label="Blocker"
            value={managerPreview.blockers}
            type="blocker"
            warning
          />

          <div className="du-preview-metrics">
            <div>
              <small>TIME SPENT</small>

              <strong>
                {managerPreview.hours_spent ||
                  '0'}{' '}
                hrs
              </strong>
            </div>

            <div>
              <small>PROGRESS</small>

              <strong>
                {selectedTask?.status === 'done'
                  ? 100
                  : managerPreview.progress_percent ||
                  '0'}
                %
              </strong>
            </div>
          </div>

          <div className="du-preview-progress">
            <i
              style={{
                width: `${selectedTask?.status === 'done'
                  ? 100
                  : Math.min(
                    100,
                    Math.max(
                      0,
                      Number(progressPercent) ||
                      0
                    )
                  )
                  }%`,
              }}
            />
          </div>
        </aside>
      </div>

      {historyModal && (
        <HistoryModal
          mode={historyModal}
          updates={
            historyModal === 'today'
              ? validTodayUpdates
              : validUpdates
          }
          onClose={() =>
            setHistoryModal(null)
          }
        />
      )}
    </section>
  )
}

function HistoryModal({
  mode,
  updates,
  onClose,
}) {
  return (
    <div
      className="du-modal-backdrop"
      onMouseDown={onClose}
    >
      <div
        className="du-modal"
        onMouseDown={(event) =>
          event.stopPropagation()
        }
      >
        <div className="du-modal-header">
          <div>
            <small>
              {mode === 'today'
                ? 'TODAYS ACTIVITY'
                : 'COMPLETE ACTIVITY'}
            </small>

            <h2>
              {mode === 'today'
                ? 'Todays updates'
                : 'Update history'}
            </h2>

            <p>
              {updates.length} update
              {updates.length === 1 ? '' : 's'}
              {mode === 'today'
                ? ' submitted today'
                : ' submitted so far'}
            </p>
          </div>

          <button
            type="button"
            className="du-modal-close"
            onClick={onClose}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>

        <div className="du-modal-body">
          {updates.length === 0 ? (
            <div className="du-modal-empty">
              No useful updates found.
            </div>
          ) : (
            updates.map((update) => {
              const status =
                update.task_status ||
                update.status ||
                'in_progress'

              return (
                <article
                  key={
                    update.id ||
                    update._id ||
                    `${normalizedUpdateTaskId(
                      update
                    )}-${updateDateKey(update)}`
                  }
                  className={`du-modal-card du-modal-${status}`}
                >
                  <div className="du-modal-card-top">
                    <div>
                      <small>
                        {updateDateKey(update)}
                      </small>

                      <h3>
                        {update.task_title ||
                          update.project_name ||
                          'Task update'}
                      </h3>

                      <span
                        className={`du-modal-status-badge status-${status}`}
                      >
                        {STATUS_LABELS[status] ||
                          status}
                      </span>
                    </div>

                    <div className="du-modal-stats">
                      <span>
                        {Number(
                          update.hours_spent || 0
                        )}{' '}
                        hrs
                      </span>

                      <strong>
                        {status === 'done'
                          ? 100
                          : Number(
                            update.progress_percent ||
                            0
                          )}
                        %
                      </strong>
                    </div>
                  </div>

                  <div className="du-modal-grid">
                    <HistoryItem
                      label="Completed"
                      value={
                        update.completed_today
                      }
                      type="completed"
                    />

                    <HistoryItem
                      label="Working on"
                      value={
                        update.currently_working_on
                      }
                      type="working"
                    />

                    <HistoryItem
                      label="Next action"
                      value={update.next_action}
                      type="next"
                    />

                    <HistoryItem
                      label="Blocker"
                      value={update.blockers}
                      type="blocker"
                    />
                  </div>
                </article>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

function PreviewItem({
  label,
  value,
  type = '',
  warning = false,
}) {
  return (
    <div
      className={`du-preview-item ${warning ? 'warning' : ''
        } ${type ? `type-${type}` : ''}`}
    >
      <small>{label}</small>
      <p>{value || 'Not added yet'}</p>
    </div>
  )
}

function HistoryItem({
  label,
  value,
  type = '',
}) {
  if (!String(value || '').trim()) {
    return null
  }

  return (
    <div
      className={`du-history-item ${type ? `type-${type}` : ''
        }`}
    >
      <small>{label}</small>
      <p>{value}</p>
    </div>
  )
}