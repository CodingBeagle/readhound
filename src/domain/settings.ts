/**
 * Every key the app stores in the `settings` table, in one place. Settings
 * are part of the backup like every other table, so a key must never be
 * renamed: old backups and existing databases still use it.
 *
 * Read and write them with `getSetting` / `putSetting` (db/settings.ts)
 * or the `useSetting` hook.
 */

// ---------- Reading goals ----------

/** The weekly target as a whole number of pages. */
export const SETTING_WEEKLY_PAGES_GOAL = 'weeklyPagesGoal'
/**
 * When the weekly target changed, so every past week is judged by the goal
 * that applied to it (raising the goal never takes back a streak). Each entry
 * starts on a Monday; `null` means the goal was removed.
 */
export const SETTING_WEEKLY_GOAL_HISTORY = 'weeklyPagesGoalHistory'

// ---------- Books and sources ----------

/** Preferred edition languages (ISO 639-2 codes), best first. */
export const SETTING_PREFERRED_LANGUAGES = 'preferredLanguages'
/** What the reader taught the app by correcting genres (see `GenreLearning`). */
export const SETTING_GENRE_LEARNING = 'genreLearning'
/** Works whose series suggestions the reader dismissed. */
export const SETTING_SERIES_DISMISSED = 'seriesSuggestionsDismissed'
/** Work ids of "For you" picks the reader said "not for me" to. */
export const SETTING_DISMISSED_PICKS = 'recommendationsDismissed'

// ---------- Backup ----------

/** When the last backup was exported (ISO instant). */
export const SETTING_LAST_BACKUP = 'lastBackupAt'
/** The backup reminder stays quiet until this instant (ISO). */
export const SETTING_BACKUP_SNOOZE = 'backupReminderSnoozedUntil'

// ---------- Celebrations, so each is shown once ----------

/** Achievement ids and level already announced. */
export const SETTING_ACHIEVEMENTS_SEEN = 'achievementsSeen'
/** Challenges whose completion has been celebrated. */
export const SETTING_CHALLENGES_CELEBRATED = 'challengesCelebrated'
/** Milestones Zico has cheered for. */
export const SETTING_BUDDY_CELEBRATED = 'buddyCelebrated'
/** Read ids of the postcards the reader has opened, so a new one is announced until then. */
export const SETTING_POSTCARDS_OPENED = 'postcardsOpened'
/** Set once Zico has introduced himself, so his greeting shows only the first time. */
export const SETTING_BUDDY_INTRODUCED = 'buddyIntroduced'

// ---------- Zico ----------

/** Zico's quotes: on or off, the favourite themes, and whether saved quotes join in. */
export const SETTING_BUDDY_QUOTES = 'buddyQuotes'
/** Ids of the quotes shown most recently, oldest first, kept across visits. */
export const SETTING_QUOTE_HISTORY = 'buddyQuoteHistory'
/** The outfit the reader picked for Zico. */
export const SETTING_WARDROBE = 'zicoWardrobe'
/** The morning (`YYYY-MM-DD`) whose dream card the reader closed on Home. */
export const SETTING_DREAM_CLOSED = 'dreamClosed'

// ---------- Demo database only ----------

/** Forces December mode on, for trying it out. */
export const SETTING_DEMO_DECEMBER = 'demoDecember'
/**
 * Forces a bedtime phase, for trying it out: `'evening'` or `'night'` (older
 * demo databases may hold `true`, meaning evening).
 */
export const SETTING_DEMO_PYJAMAS = 'demoPyjamas'
/** Shows Zico's morning dream card on Home at any time of day, for trying it out. */
export const SETTING_DEMO_DREAM = 'demoDream'
