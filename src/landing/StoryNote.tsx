import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type MouseEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'

import { landing as l } from './copy'

const ISSUES_URL = 'https://github.com/CodingBeagle/readhound/issues'

/**
 * The thought bubble above Zico in the hero. Tapping it opens a personal note
 * from the maker, on a sheet of paper laid over the page.
 *
 * The note is a native modal `<dialog>` rendered through a portal on
 * `document.body`, so the page behind is inert and focus stays on the note,
 * and no themed ancestor (backdrop blur, transforms) can trap its fixed
 * position. It closes on Escape, on the close button and on a tap anywhere
 * around the paper. Nothing of it renders on the server: the note only exists
 * while it is open, so the prerendered page (scripts/landingSeo.ts) is unchanged
 * apart from the bubble button.
 */
export function StoryBubble() {
  const [open, setOpen] = useState(false)
  const bubble = useRef<HTMLButtonElement>(null)
  // Focus goes back to the bubble once the note has folded away (the page is inert until then).
  const refocus = () => bubble.current?.focus({ preventScroll: true })
  return (
    <>
      <button
        ref={bubble}
        type="button"
        className="landing-thought"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={l.story.bubbleLabel}
        data-testid="landing-story-bubble"
      >
        <span className="landing-thought-cloud">
          <PaperIcon />
          <span className="landing-thought-text">{l.story.bubble}</span>
        </span>
        <span className="landing-thought-dot landing-thought-dot-1" aria-hidden />
        <span className="landing-thought-dot landing-thought-dot-2" aria-hidden />
      </button>
      {typeof document !== 'undefined' && createPortal(<AnimatePresence onExitComplete={refocus}>{open && <Note onClose={() => setOpen(false)} />}</AnimatePresence>, document.body)}
    </>
  )
}

/** A small folded sheet, drawn in the bubble's ink colour. */
function PaperIcon() {
  return (
    <svg viewBox="0 0 24 24" className="landing-thought-icon" aria-hidden focusable="false">
      <path d="M6 3h8l4 4v14H6z" fill="currentColor" opacity="0.18" />
      <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 15.5h6M9 19h3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Note({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (!el.open) el.showModal()
    closeButton.current?.focus({ preventScroll: true })
    // The page behind stays put while the note is open.
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = overflow
    }
  }, [])

  // Escape: let the note fold away with its animation instead of vanishing.
  const onCancel = (event: SyntheticEvent) => {
    event.preventDefault()
    onClose()
  }
  // Some browsers close a modal dialog on a repeated Escape whatever cancel says; then just catch up.
  // A tap anywhere around the paper (the dialog itself or the dimmed backdrop) closes it.
  const onClick = (event: MouseEvent) => {
    if (!(event.target as Element).closest('.landing-note')) onClose()
  }

  return (
    <dialog ref={dialog} className="landing-note-dialog" aria-labelledby="landing-note-title" onCancel={onCancel} onClose={onClose} onClick={onClick} data-testid="landing-story">
      <motion.div className="landing-note-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
      <motion.article
        className="landing-note"
        initial={{ opacity: 0, y: 40, rotate: -6, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, rotate: -1.2, scale: 1 }}
        exit={{ opacity: 0, y: 24, rotate: 3, scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      >
        <span className="landing-note-tape" aria-hidden />
        <button ref={closeButton} type="button" className="landing-note-close" onClick={onClose} aria-label={l.story.close} data-testid="landing-story-close">
          <X className="size-5" aria-hidden />
        </button>
        <h2 id="landing-note-title" className="landing-note-title">
          {l.story.title}
        </h2>
        {l.story.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <p>
          {l.story.feedbackLead}
          <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">
            {l.story.feedbackLink}
          </a>
        </p>
        <p className="landing-note-signature">{l.story.signature}</p>
      </motion.article>
    </dialog>
  )
}
