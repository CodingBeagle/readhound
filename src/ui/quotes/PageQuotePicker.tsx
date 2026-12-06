import { Camera, ImageUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { OcrLanguage } from '@/domain/ocr'
import { t } from '@/i18n'
import { Button } from '@/ui/components/ui/button'

import { PageQuoteDialog, type PageQuoteInput } from './PageQuoteDialog'

const q = t.pageQuotes

/**
 * "Quote from a photo": take a photo of the page or pick one, then crop,
 * read and check the text in the dialog. Phones open the back camera for
 * "Photo of page"; elsewhere both buttons open a file picker.
 */
export function PageQuotePicker({
  language,
  page,
  pageCount,
  compact = false,
  buttonSize,
  children,
  onSave,
}: {
  language: OcrLanguage
  /** Just the buttons, without the card, title and hint. */
  compact?: boolean
  buttonSize?: 'sm'
  /** More buttons for the same row. */
  children?: React.ReactNode
  page?: number
  pageCount?: number
  onSave: (quote: PageQuoteInput) => Promise<void> | void
}) {
  const [file, setFile] = useState<File | null>(null)
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)

  function picked(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0]
    e.target.value = ''
    if (chosen) setFile(chosen)
  }

  return (
    <div className={compact ? 'contents' : 'flex flex-col gap-2 surface p-3'}>
      {!compact && (
        <>
          <p className="text-sm font-medium">{q.title}</p>
          <p className="text-xs text-muted-foreground">{q.hint}</p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <input ref={camera} type="file" accept="image/*" capture="environment" aria-label={q.takePhotoLabel} className="hidden" onChange={picked} />
        <input ref={library} type="file" accept="image/*" aria-label={q.chooseImageLabel} className="hidden" onChange={picked} />
        <Button type="button" size={buttonSize} variant="outline" onClick={() => camera.current?.click()}>
          <Camera />
          {q.takePhoto}
        </Button>
        <Button type="button" size={buttonSize} variant="outline" onClick={() => library.current?.click()}>
          <ImageUp />
          {t.covers.chooseImage}
        </Button>
        {children}
      </div>
      {/* A portal, because themed surfaces (backdrop blur) would otherwise trap the fixed dialog inside this card. */}
      {file &&
        createPortal(
          <PageQuoteDialog
            file={file}
            language={language}
            page={page}
            pageCount={pageCount}
            onCancel={() => setFile(null)}
            onSave={async (quote) => {
              await onSave(quote)
              setFile(null)
            }}
          />,
          document.body,
        )}
    </div>
  )
}
