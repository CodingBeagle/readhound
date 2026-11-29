import { Check, Crop, ScanText } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { LOW_CONFIDENCE, OCR_LANGUAGES, cleanOcrText, type OcrLanguage } from '@/domain/ocr'
import { t } from '@/i18n'
import { Button } from '@/ui/components/ui/button'
import { Field, Input, Select, Textarea } from '@/ui/components/ui/input'
import { loadImageFile } from '@/ui/covers/image'

import { createTextReader, type OcrProgress, type TextReader } from './ocr'
import { PageCropper, type PageCrop } from './PageCropper'
import { renderForOcr } from './pageImage'

const q = t.pageQuotes

type Step = 'crop' | 'reading' | 'review'

export interface PageQuoteInput {
  text: string
  page?: number
}

/**
 * Quote from a page photo (design doc, Quotes from page photos): crop the
 * passage, read it on the device, then check and edit the text before it is
 * saved as a quote. The photo itself is not kept.
 */
export function PageQuoteDialog({
  file,
  language: initialLanguage,
  page: initialPage,
  pageCount,
  onCancel,
  onSave,
}: {
  file: Blob
  language: OcrLanguage
  page?: number
  pageCount?: number
  onCancel: () => void
  onSave: (quote: PageQuoteInput) => Promise<void> | void
}) {
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [failed, setFailed] = useState(false)
  const [crop, setCrop] = useState<PageCrop | null>(null)
  const [step, setStep] = useState<Step>('crop')
  const [language, setLanguage] = useState(initialLanguage)
  const [progress, setProgress] = useState<OcrProgress>({ stage: 'loading', progress: 0 })
  const [error, setError] = useState(false)
  const [text, setText] = useState('')
  const [confidence, setConfidence] = useState(100)
  const [page, setPage] = useState(initialPage?.toString() ?? '')
  const [saving, setSaving] = useState(false)
  const [passage, setPassage] = useState<string>()
  const reader = useRef<{ language: OcrLanguage; reader: Promise<TextReader> } | null>(null)

  useEffect(() => {
    let cancelled = false
    loadImageFile(file).then(
      (img) => !cancelled && setImage(img),
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [file])

  // Stop the worker when the dialog closes.
  useEffect(
    () => () => {
      void reader.current?.reader.then((r) => r.close()).catch(() => undefined)
    },
    [],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel, saving])

  const onCropChange = useCallback((next: PageCrop) => setCrop(next), [])

  async function read(lang = language) {
    if (!crop) return
    setStep('reading')
    setError(false)
    setProgress({ stage: 'loading', progress: 0 })
    try {
      if (reader.current && reader.current.language !== lang) {
        const old = reader.current.reader
        reader.current = null
        void old.then((r) => r.close()).catch(() => undefined)
      }
      if (!reader.current) reader.current = { language: lang, reader: createTextReader(lang, setProgress) }
      const ready = await reader.current.reader
      const canvas = renderForOcr(crop.source, crop.selection)
      setPassage(canvas.toDataURL('image/jpeg', 0.7))
      const result = await ready.read(canvas, setProgress)
      setText(cleanOcrText(result.text))
      setConfidence(result.confidence)
      setStep('review')
    } catch (e) {
      console.error('Text recognition failed', e)
      reader.current = null
      setError(true)
      setStep('crop')
    }
  }

  async function save() {
    if (!text.trim()) return
    setSaving(true)
    try {
      await onSave({ text, page: page ? Number(page) : undefined })
    } finally {
      setSaving(false)
    }
  }

  const title = step === 'review' ? q.reviewTitle : q.cropTitle
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="page-quote-title" className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm">
      <div className="surface flex max-h-full w-full max-w-md flex-col items-stretch gap-3 overflow-y-auto bg-background p-4 shadow-xl">
        <h2 id="page-quote-title" className="title text-center text-lg">
          {title}
        </h2>
        {failed ? (
          <p role="alert" className="text-sm text-destructive">
            {t.covers.unreadable}
          </p>
        ) : step === 'review' ? (
          <>
            {!text.trim() ? (
              <p role="status" className="text-sm text-muted-foreground">
                {q.nothingFound}
              </p>
            ) : (
              confidence < LOW_CONFIDENCE && (
                <p role="status" className="text-sm text-muted-foreground">
                  {q.lowConfidence}
                </p>
              )
            )}
            {passage && <img src={passage} alt={q.passage} className="max-h-32 w-full rounded-md border object-contain" />}
            <Field label={q.text}>
              <Textarea value={text} rows={8} onChange={(e) => setText(e.target.value)} className="italic" />
            </Field>
            <div className="grid grid-cols-2 items-end gap-2">
              <Field label={t.screens.book.notePage}>
                <Input inputMode="numeric" value={page} max={pageCount} onChange={(e) => setPage(e.target.value.replace(/\D/g, ''))} />
              </Field>
              <Field label={q.language}>
                <Select
                  value={language}
                  onChange={(e) => {
                    const next = e.target.value as OcrLanguage
                    setLanguage(next)
                    void read(next)
                  }}
                >
                  {OCR_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {q.languages[l]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button variant="ghost" className="self-start" onClick={() => setStep('crop')} disabled={saving}>
              <Crop />
              {q.adjustCrop}
            </Button>
          </>
        ) : (
          <>
            <p className="text-center text-xs text-muted-foreground">{q.cropHint}</p>
            {image && <PageCropper image={image} value={crop} onChange={onCropChange} />}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {q.failed}
              </p>
            )}
            {step === 'reading' && (
              <div role="status" className="flex flex-col gap-1.5">
                <p className="text-sm font-medium">{progress.stage === 'loading' ? q.loading : q.reading}</p>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-[var(--chart-1)] transition-[width]" style={{ width: `${Math.round(progress.progress * 100)}%` }} />
                </div>
                {progress.stage === 'loading' && <p className="text-xs text-muted-foreground">{q.firstTime}</p>}
              </div>
            )}
          </>
        )}
        <div className="flex w-full gap-2">
          <Button variant="ghost" className="flex-1" onClick={onCancel} disabled={saving}>
            {t.common.cancel}
          </Button>
          {!failed &&
            (step === 'review' ? (
              <Button className="flex-1" onClick={save} disabled={!text.trim() || saving}>
                <Check />
                {saving ? t.covers.saving : q.save}
              </Button>
            ) : (
              <Button className="flex-1" onClick={() => void read()} disabled={!crop || step === 'reading'}>
                <ScanText />
                {q.read}
              </Button>
            ))}
        </div>
      </div>
    </div>
  )
}
