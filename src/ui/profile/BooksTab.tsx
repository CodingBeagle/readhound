import { ArrowDown, ArrowUp, ExternalLink, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { entriesWithoutGenre } from '@/db/genres'
import { DEFAULT_PREFERRED_LANGUAGES } from '@/domain/editions'
import { SETTING_PREFERRED_LANGUAGES } from '@/domain/settings'
import type { Category } from '@/domain/types'
import { t } from '@/i18n'
import { googleBooksKey, saveGoogleBooksKey, subscribeGoogleBooksKey } from '@/lib/googleBooksKey'
import { GoogleBooksSource } from '@/sources'
import { Button } from '@/ui/components/ui/button'
import { Field, Input, Select } from '@/ui/components/ui/input'
import { useCollections } from '@/ui/hooks/useCollections'
import { usePreferredLanguages } from '@/ui/hooks/useSetting'
import { Section } from '@/ui/layout/Section'
import { Status } from '@/ui/profile/Status'

const p = t.screens.profile

/** Profile > Books: lists, categories, book sources and preferred edition languages. */
export function BooksTab() {
  return (
    <>
      <ListsSection />
      <CategoriesSection />
      <BookSourcesSection />
      <LanguagesSection />
    </>
  )
}

// ---------- Lists ----------

function ListsSection() {
  const { collections } = useServices()
  const data = useCollections()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string>()
  const [deleting, setDeleting] = useState<string>()

  if (!data) return null
  const counts = new Map<string, number>()
  for (const item of data.listItems) counts.set(item.listId, (counts.get(item.listId) ?? 0) + 1)

  return (
    <Section title={p.lists.title}>
      <p className="mb-3 text-sm text-muted-foreground">{p.lists.intro}</p>
      {data.lists.length === 0 && <p className="mb-3 text-sm">{p.lists.empty}</p>}
      <ul className="mb-3 flex flex-col divide-y surface">
        {data.lists.map((list, i) => (
          <li key={list.id} className="flex flex-col gap-2 px-3 py-1">
            {editing === list.id ? (
              <RenameForm
                label={p.lists.name}
                initial={list.name}
                onCancel={() => setEditing(undefined)}
                onSave={async (value) => {
                  await collections.updateList(list.id, { name: value })
                  setEditing(undefined)
                }}
              />
            ) : (
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{list.name}</p>
                  <p className="text-xs text-muted-foreground">{p.lists.count(counts.get(list.id) ?? 0)}</p>
                </div>
                <Button variant="ghost" size="icon" aria-label={p.lists.moveUp(list.name)} disabled={i === 0} onClick={() => void collections.moveList(list.id, -1)}>
                  <ArrowUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={p.lists.moveDown(list.name)}
                  disabled={i === data.lists.length - 1}
                  onClick={() => void collections.moveList(list.id, 1)}
                >
                  <ArrowDown />
                </Button>
                <Button variant="ghost" size="icon" aria-label={p.lists.rename(list.name)} onClick={() => setEditing(list.id)}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon" aria-label={p.lists.remove(list.name)} onClick={() => setDeleting(list.id)}>
                  <Trash2 />
                </Button>
              </div>
            )}
            {deleting === list.id && (
              <ConfirmDelete text={p.lists.confirmDelete} onCancel={() => setDeleting(undefined)} onConfirm={() => collections.deleteList(list.id)} />
            )}
          </li>
        ))}
      </ul>
      <form
        className="flex items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          await collections.createList(name)
          setName('')
        }}
      >
        <Field label={p.lists.name} className="flex-1">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Button type="submit" disabled={!name.trim()}>
          {p.lists.add}
        </Button>
      </form>
    </Section>
  )
}

function RenameForm({ label, initial, onSave, onCancel }: { label: string; initial: string; onSave: (value: string) => Promise<void>; onCancel: () => void }) {
  const [value, setValue] = useState(initial)
  return (
    <form
      className="flex items-end gap-2 py-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (value.trim()) void onSave(value)
      }}
    >
      <Field label={label} className="flex-1">
        <Input value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
      </Field>
      <Button type="submit" disabled={!value.trim()}>
        {t.common.save}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        {t.common.cancel}
      </Button>
    </form>
  )
}

function ConfirmDelete({ text, onConfirm, onCancel }: { text: string; onConfirm: () => Promise<void>; onCancel: () => void }) {
  return (
    <div className="mb-2 flex flex-col gap-2 rounded-md bg-muted p-3 text-sm">
      <p>{text}</p>
      <div className="flex gap-2">
        <Button variant="destructive" size="sm" onClick={() => void onConfirm()}>
          {t.common.delete}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t.common.cancel}
        </Button>
      </div>
    </div>
  )
}

// ---------- Categories ----------

type CategoryDraft = Omit<Category, 'id'>

type FictionChoice = keyof typeof p.categories.fictionOptions

const fictionChoice = (c: CategoryDraft): FictionChoice => (c.isFiction === undefined ? 'unset' : c.isFiction ? 'fiction' : 'nonfiction')

const fromChoice = (choice: FictionChoice) => (choice === 'unset' ? undefined : choice === 'fiction')

/** "Suggest genres for my library", with how many books still have no genre. */
function GenreBackfillLink() {
  const { db } = useServices()
  const missing = useLiveQuery(async () => (await entriesWithoutGenre(db)).length, [db])
  if (missing === undefined) return null
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <Button asChild variant="outline" size="sm">
        <Link to="/genres/suggest">
          <Sparkles aria-hidden />
          {t.genres.backfill.open}
        </Link>
      </Button>
      <span className="text-xs text-muted-foreground">{t.genres.backfill.openHint(missing)}</span>
    </div>
  )
}

function CategoriesSection() {
  const { collections } = useServices()
  const data = useCollections()
  const [editing, setEditing] = useState<string>()
  const [deleting, setDeleting] = useState<string>()
  const [formKey, setFormKey] = useState(0)

  if (!data) return null
  return (
    <Section title={p.categories.title}>
      <p className="mb-3 text-sm text-muted-foreground">{p.categories.intro}</p>
      <GenreBackfillLink />
      {data.categories.length === 0 && <p className="mb-3 text-sm">{p.categories.empty}</p>}
      <ul className="mb-3 flex flex-col divide-y surface">
        {data.categories.map((c) => (
          <li key={c.id} className="flex flex-col gap-2 px-3 py-1">
            {editing === c.id ? (
              <CategoryForm
                initial={c}
                submitLabel={t.common.save}
                onCancel={() => setEditing(undefined)}
                onSubmit={async (draft) => {
                  await collections.updateCategory(c.id, draft)
                  setEditing(undefined)
                }}
              />
            ) : (
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[p.categories.kinds[c.kind], c.kind === 'genre' && c.isFiction !== undefined && p.categories.fictionOptions[fictionChoice(c)]]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <Button variant="ghost" size="icon" aria-label={p.categories.edit(c.name)} onClick={() => setEditing(c.id)}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon" aria-label={p.categories.remove(c.name)} onClick={() => setDeleting(c.id)}>
                  <Trash2 />
                </Button>
              </div>
            )}
            {deleting === c.id && (
              <ConfirmDelete text={p.categories.confirmDelete} onCancel={() => setDeleting(undefined)} onConfirm={() => collections.deleteCategory(c.id)} />
            )}
          </li>
        ))}
      </ul>
      <CategoryForm
        key={formKey}
        initial={{ name: '', kind: 'genre' }}
        submitLabel={p.categories.add}
        onSubmit={async (draft) => {
          await collections.createCategory(draft)
          setFormKey((k) => k + 1)
        }}
      />
    </Section>
  )
}

function CategoryForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: CategoryDraft
  submitLabel: string
  onSubmit: (draft: CategoryDraft) => Promise<void>
  onCancel?: () => void
}) {
  const [draft, setDraft] = useState<CategoryDraft>({ name: initial.name, kind: initial.kind, isFiction: initial.isFiction })
  return (
    <form
      className="flex flex-col gap-2 py-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (draft.name.trim()) void onSubmit(draft)
      }}
    >
      <Field label={p.categories.name}>
        <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={p.categories.kind}>
          <Select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Category['kind'] })}>
            {(['genre', 'shelf'] as const).map((k) => (
              <option key={k} value={k}>
                {p.categories.kinds[k]}
              </option>
            ))}
          </Select>
        </Field>
        {draft.kind === 'genre' && (
          <Field label={p.categories.fiction}>
            <Select value={fictionChoice(draft)} onChange={(e) => setDraft({ ...draft, isFiction: fromChoice(e.target.value as FictionChoice) })}>
              {(Object.keys(p.categories.fictionOptions) as FictionChoice[]).map((k) => (
                <option key={k} value={k}>
                  {p.categories.fictionOptions[k]}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={!draft.name.trim()}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t.common.cancel}
          </Button>
        )}
      </div>
    </form>
  )
}

// ---------- Preferred languages ----------

function LanguagesSection() {
  const languages = usePreferredLanguages()
  const [message, setMessage] = useState<string>()
  if (!languages) return null
  return <LanguagesForm key={languages.join()} initial={languages} message={message} setMessage={setMessage} />
}

function LanguagesForm({ initial, message, setMessage }: { initial: string[]; message?: string; setMessage: (m: string) => void }) {
  const { collections } = useServices()
  const [value, setValue] = useState(initial.join(', '))
  return (
    <Section title={p.languages.title}>
      <form
        className="flex flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          const codes = [...new Set(value.toLowerCase().split(/[\s,]+/).filter((c) => /^[a-z]{2,3}$/.test(c)))]
          await collections.setSetting(SETTING_PREFERRED_LANGUAGES, codes.length ? codes : DEFAULT_PREFERRED_LANGUAGES)
          setMessage(p.languages.saved)
        }}
      >
        <div className="flex items-end gap-2">
          <Field label={p.languages.title} className="flex-1">
            <Input value={value} onChange={(e) => setValue(e.target.value)} autoCapitalize="none" autoCorrect="off" />
          </Field>
          <Button type="submit">{t.common.save}</Button>
        </div>
        <Status>{message ?? p.languages.hint}</Status>
      </form>
    </Section>
  )
}

// ---------- Book sources ----------

const GOOGLE_BOOKS_CONSOLE = 'https://console.cloud.google.com/apis/library/books.googleapis.com'

function BookSourcesSection() {
  const { sources } = useServices()
  const key = useSyncExternalStore(subscribeGoogleBooksKey, googleBooksKey, googleBooksKey)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  const s = p.bookSources
  const google = sources.get('googlebooks')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!draft.trim() || !(google instanceof GoogleBooksSource)) return
    setBusy(true)
    setMessage(s.checking)
    const check = await google.checkKey(draft)
    setBusy(false)
    if (check === 'invalid') return setMessage(s.invalid)
    saveGoogleBooksKey(draft)
    setDraft('')
    setMessage(check === 'ok' ? s.saved : check === 'quota' ? s.savedQuota : s.savedNoAnswer)
  }

  return (
    <Section title={s.title}>
      <p className="mb-3 text-sm text-muted-foreground">{s.intro}</p>
      <p className="mb-3 text-sm font-medium">{key ? s.on : s.off}</p>
      {key ? (
        <Button
          variant="outline"
          className="mb-1 self-start"
          onClick={() => {
            saveGoogleBooksKey('')
            setMessage(s.removed)
          }}
        >
          {s.remove}
        </Button>
      ) : (
        <form className="flex items-end gap-2" onSubmit={save}>
          <Field label={s.keyLabel} className="flex-1">
            <Input value={draft} onChange={(e) => setDraft(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
          </Field>
          <Button type="submit" disabled={busy || !draft.trim()}>
            {s.save}
          </Button>
        </form>
      )}
      <Status>{message ?? s.privacy}</Status>
      {!key && (
        <details className="mt-2 text-sm">
          <summary className="min-h-11 cursor-pointer py-2 font-medium">{s.howTitle}</summary>
          <ol className="mb-2 list-decimal pl-5 text-muted-foreground">
            {s.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mb-2 text-muted-foreground">{s.quota}</p>
          <Button asChild variant="outline" size="sm">
            <a href={GOOGLE_BOOKS_CONSOLE} target="_blank" rel="noreferrer">
              {s.console}
              <ExternalLink />
            </a>
          </Button>
        </details>
      )}
    </Section>
  )
}
