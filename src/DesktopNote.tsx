import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { Check, GripHorizontal, LockKeyhole, PencilLine } from 'lucide-react'
import { native, noteEditor, readNote } from './model'

const desktopPreview = native && !noteEditor

const Markdown = lazy(() => import('react-markdown'))

export function NoteText({ text }: { text: string }) {
  return (
    <Suspense fallback={text}>
      <Markdown skipHtml components={{ a: ({ children }) => <span>{children}</span>, img: () => null }}>
        {text}
      </Markdown>
    </Suspense>
  )
}

async function write(file: string, content: string, base: string | null) {
  if (native) return invoke<void>('write_note', { file, content, base })
  const key = 'md:' + file
  const disk = localStorage.getItem(key)
  if (base === null ? disk !== null : (disk ?? '') !== base) throw new Error('Файл изменён извне.')
  localStorage.setItem(key, content)
}

export function DesktopNote({ file, locked }: { file: string; locked: boolean }) {
  const [text, setText] = useState('')
  const [ready, setReady] = useState(false)
  const [editing, setEditing] = useState(noteEditor)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [copying, setCopying] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const key = 'desktop-draft:' + file
  // One session per file. Never let a late read or save replace newer typing.
  const session = useRef({
    base: '',
    draft: '',
    loaded: false,
    active: false,
    revision: 0,
    alive: true,
    pending: null as Promise<boolean> | null,
    timer: 0,
    copying: false,
  }).current

  function remember() {
    try {
      if (session.base === session.draft) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify({ base: session.base, draft: session.draft }))
    } catch {
      setStatus('Нет места для черновика')
    }
  }
  async function refresh() {
    if (session.active || session.pending || session.copying || session.draft !== session.base) return
    const rev = session.revision
    try {
      const data = await readNote(file)
      if (!session.alive || session.active || rev !== session.revision) return
      let cache: { base: string; draft: string } | undefined
      if (!session.loaded && !desktopPreview) {
        const raw = localStorage.getItem(key)
        if (raw) cache = JSON.parse(raw)
        if (cache?.draft === data) {
          cache = undefined
          localStorage.removeItem(key)
        }
      }
      session.base = cache?.base ?? data
      session.draft = cache?.draft ?? data
      session.loaded = true
      setText(session.draft)
      setReady(true)
      setError('')
      if (noteEditor || cache) {
        session.active = true
        setEditing(true)
      }
      if (cache) {
        setError(
          cache.base === data
            ? 'Черновик восстановлен. Нажмите Ctrl+S.'
            : 'Файл изменён извне. Черновик восстановлен.',
        )
      }
    } catch (e) {
      if (session.alive && rev === session.revision) setError(String(e))
    }
  }
  async function flush(): Promise<boolean> {
    clearTimeout(session.timer)
    if (session.pending) return session.pending
    if (!session.loaded || session.copying) return false
    if (session.base === session.draft) {
      setError('')
      setStatus('')
      return true
    }
    session.pending = (async () => {
      try {
        while (session.base !== session.draft) {
          const value = session.draft
          setStatus('Сохранение…')
          await write(file, value, session.base)
          session.base = value
          remember()
        }
        setStatus('Сохранено')
        setError('')
        return true
      } catch (e) {
        setStatus('')
        setError(
          String(e).includes('изменён извне') ? 'Файл изменён извне. Правки остались здесь.' : String(e),
        )
        return false
      } finally {
        session.pending = null
      }
    })()
    return session.pending
  }
  async function closeEditor() {
    session.active = false
    if (noteEditor) {
      try {
        await invoke('close_note_editor')
      } catch (e) {
        session.active = true
        setError(String(e))
      }
      return
    }
    setEditing(false)
    if (!session.copying) void refresh()
  }
  async function finish() {
    if (!session.active || session.copying) return
    const rev = session.revision
    if ((await flush()) && session.active && rev === session.revision) {
      setStatus('')
      await closeEditor()
    }
  }
  function focusInput() {
    if (!session.active || !session.alive) return
    const input = field.current
    input?.focus({ preventScroll: true })
    input?.setSelectionRange(input.value.length, input.value.length)
    if (input) input.scrollTop = input.scrollHeight
  }
  function begin() {
    if (!session.loaded) return
    if (desktopPreview) {
      setStatus('Открываю…')
      void invoke('open_note_editor')
        .catch((e) => setError(String(e)))
        .finally(() => setStatus(''))
      return
    }
    session.active = true
    session.revision++
    setEditing(true)
    requestAnimationFrame(focusInput)
  }
  async function copy() {
    if (session.copying || session.pending) return
    clearTimeout(session.timer)
    session.copying = true
    setCopying(true)
    try {
      const target = 'Копия ' + new Date().toISOString().replace(/[:.]/g, '-') + '.md'
      await write(target, session.draft, null)
      session.draft = session.base
      remember()
      setStatus('Копия сохранена')
      setError('')
      await closeEditor()
    } catch (e) {
      setError(String(e))
    } finally {
      session.copying = false
      setCopying(false)
      if (!noteEditor) void refresh()
    }
  }
  useEffect(() => {
    if (!noteEditor) return
    void invoke('note_editor_ready')
      .then(focusInput)
      .catch((e) => setError(String(e)))
  }, [])
  useEffect(() => {
    if (noteEditor && ready) focusInput()
  }, [ready])
  useEffect(() => {
    session.alive = true
    void refresh()
    const unlisten = desktopPreview ? listen('note-closed', () => void refresh()) : undefined
    const poll = window.setInterval(refresh, 3000)
    const leave = () => {
      if (session.active) void finish()
    }
    window.addEventListener('blur', leave)
    window.addEventListener('pagehide', leave)
    return () => {
      session.alive = false
      void unlisten?.then((off) => off())
      clearInterval(poll)
      clearTimeout(session.timer)
      window.removeEventListener('blur', leave)
      window.removeEventListener('pagehide', leave)
      if (session.draft !== session.base) void flush()
    }
  }, [])
  return (
    <section
      className="desk-note"
      onClick={(event) => {
        if (!editing && event.target === event.currentTarget) begin()
      }}
    >
      <div className="note-top">
        <div
          className="note-grip"
          title={noteEditor ? file : locked ? 'Расположение заблокировано' : 'Перетащите заметку'}
        >
          {noteEditor ? <PencilLine /> : locked ? <LockKeyhole /> : <GripHorizontal />}
          <strong>{file.slice(0, -3)}</strong>
        </div>
        <span role="status">{status || (editing && !error ? 'Ввод' : '')}</span>
        <button
          type="button"
          disabled={(!ready && !noteEditor) || copying}
          aria-label={editing ? 'Сохранить и завершить' : 'Редактировать заметку'}
          title={editing ? 'Сохранить и завершить' : 'Редактировать заметку'}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => (!ready ? void closeEditor() : editing ? void finish() : begin())}
        >
          {editing ? <Check /> : <PencilLine />}
        </button>
      </div>
      {editing ? (
        <textarea
          ref={field}
          aria-label="Текст заметки"
          spellCheck={false}
          readOnly={copying || !ready}
          value={text}
          placeholder="Напишите заметку…"
          onChange={(e) => {
            session.draft = e.target.value
            session.revision++
            setText(session.draft)
            setStatus('Правки')
            remember()
            clearTimeout(session.timer)
            session.timer = window.setTimeout(flush, 450)
          }}
          onBlur={(e) => {
            if (!e.currentTarget.closest('.desk-note')?.contains(e.relatedTarget)) void finish()
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.ctrlKey && e.code === 'KeyS') {
              e.preventDefault()
              void flush()
            }
            if (e.key === 'Escape' || (e.key === 'Enter' && e.ctrlKey)) {
              e.preventDefault()
              void finish()
            }
          }}
        />
      ) : (
        <article
          role="button"
          aria-label="Написать в заметке"
          tabIndex={0}
          className="md"
          onClick={begin}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              begin()
            }
          }}
        >
          {text ? (
            <NoteText text={text} />
          ) : (
            <span className="note-hint">{ready ? 'Напишите заметку…' : 'Открываю…'}</span>
          )}
        </article>
      )}
      {error && (
        <div role="alert" className="note-error">
          <span>{error}</span>
          {editing && (
            <button disabled={copying} onPointerDown={(e) => e.preventDefault()} onClick={copy}>
              Сохранить копию
            </button>
          )}
        </div>
      )}
    </section>
  )
}
