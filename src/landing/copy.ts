/**
 * Words on the landing page (`welcome/index.html`). Kept apart from the app's
 * string table so the page stays small; Zico tells the story in his own voice.
 */
export const landing = {
  skip: 'Skip to the app',
  openApp: 'Open the app',
  tryDemo: 'Try the demo',
  /** The GitHub mark in the top bar: the code is public. */
  source: 'View source on GitHub',
  /** Under the demo buttons: what the demo is, and that it can't touch anything. */
  demoNote: 'Play with two years of sample books. No sign-up, and nothing you do there touches your own library.',
  /** On a chapter: opens that part of the app in the demo. */
  seeInDemo: 'See it in the demo',
  hero: {
    woof: 'Woof!',
    lines: ['Hi, I’m Zico!', 'I’m the beagle behind Readhound, and I know a few clever tricks for keeping track of your reading.'],
    pitch: 'Scan a book in from its barcode, snap a page to save a quote, log your page as you read and watch your goals, streaks and stats grow.',
    features: [
      { id: 'find', title: 'Scan a barcode', body: 'Point your camera at the back of a book and it’s in.' },
      { id: 'quotes', title: 'Photo a page, keep the quote', body: 'I read the words off the page for you.' },
      { id: 'goal', title: 'Weekly goals and streaks', body: 'Hit your pages, week after week.' },
      { id: 'stats', title: 'Dozens of stats', body: 'Pages, genres, authors, pace and a Year in review.' },
      { id: 'find', title: 'Import from Goodreads', body: 'Bring your whole library over in one go.' },
      { id: 'shelf', title: 'A real bookshelf', body: 'Your books as spines, series kept in order.' },
    ],
    simple: ['Free', 'No account', 'Works offline', 'Stays on your device'],
    tour: 'Let me show you around',
    tapMe: 'Tap Zico to say hello',
  },
  /** The thought bubble above Zico in the hero, and the personal note it opens. */
  story: {
    bubble: 'A note from my human',
    bubbleLabel: 'Read a note from the person who made Readhound',
    title: 'A note from me',
    paragraphs: [
      'Hi, I’m Kasper. I built Readhound for myself (well, a stretch maybe! I made a clanker do it for me) because I wanted a reading app that fit my needs whilst having a cozy and playful atmosphere because that is obviously mandatory.',
      'Zico the beagle, the app’s mascot and your most loyal reading companion, is based on our old family beagle, who is no longer with us. Giving him a little presence in my book universe felt like a nice way to keep him around.',
    ],
    /** The last paragraph: plain text, then a link to the GitHub issues. */
    feedbackLead: 'I’ve shared Readhound simply in case someone else finds it useful too. ',
    feedbackLink: 'If you have thoughts, ideas or find a bug, feedback is always welcome as a GitHub issue.',
    signature: 'Kasper',
    close: 'Close the note',
  },
  how: {
    title: 'How it works',
    steps: [
      { title: 'Add your books', body: 'Scan, search or import them from Goodreads.' },
      { title: 'Log as you read', body: 'Tell me which page you’re on. That’s it.' },
      { title: 'Watch it add up', body: 'Goals, streaks, stats and achievements fill in by themselves.' },
    ],
  },
  chapter: (n: number) => `Chapter ${n}`,
  newBadge: 'New',
  chapters: [
    {
      id: 'find',
      title: 'First, I sniff out your books',
      body: 'Point your phone at the barcode on the back of a book and I’ll fetch it from Open Library, cover and all. You can search by title, author or ISBN too, and if a book is nowhere to be found, just type it in. Coming from Goodreads? Bring your whole library over in one go, shelves and all.',
      points: ['Scan barcodes with your camera', 'Search millions of books on Open Library', 'Import your Goodreads library', 'Add or fix anything by hand'],
    },
    {
      id: 'quotes',
      title: 'Snap a page, keep the quote',
      body: 'Found a line you love? Take a photo of the page, draw a box around the passage and I’ll turn it into text for you. Fix a word if you need to, and the quote is saved with the book. It all happens on your phone, so your photos never go anywhere.',
      points: ['Photo to text in seconds', 'English and Danish', 'Read right on your device, even offline', 'All your quotes and notes with the book'],
    },
    {
      id: 'goal',
      title: 'Hit your goal, week after week',
      body: 'Pick how many pages you want to read this week. Each time you tell me which page you’re on, the bar fills up and I get more excited. Reach it week after week and you climb a streak ladder, from bronze all the way to platinum.',
      points: ['Weekly pages goal with one-tap logging', 'Streak achievements for weeks in a row', 'Yearly book goal too'],
    },
    {
      id: 'stats',
      title: 'Your reading tells a story',
      body: 'Every page you log becomes a number to enjoy: pages per month, reading streaks, favourite genres and authors, how fast you finish, and a Year in review to look back on when December comes.',
      points: ['Dozens of charts and stats', 'Daily reading streaks', 'Year in review', 'Rereads counted as their own reads'],
    },
    {
      id: 'sort',
      title: 'Every book gets its place',
      body: 'To read, reading, finished, or that one you gave up on: every book lands on the right pile. Make your own lists, tag genres (I’ll suggest them), mark the books you own and snap a photo of your own cover.',
      points: ['To read, Reading, Finished and DNF piles', 'Your own lists and genres', 'Owned books and your own cover photos', 'The exact edition you own, page by page'],
    },
    {
      id: 'shelf',
      title: 'It all lines up on your shelf',
      body: 'Flip your library into a real bookshelf. Spines take their colour from the covers and their width from the page count. Tap one and I’ll pull it out for you. Series are spotted for you and kept in order, so you always know which one comes next.',
      points: ['List, grid and shelf views', 'Spines coloured by their covers', 'Series found automatically, next one on Home'],
    },
    {
      id: 'cheer',
      title: 'And I cheer you on',
      body: 'I bark when you add a book, throw confetti when you hit a milestone, and share a line from a classic now and then. There are achievements to collect, and when you’re stuck for what to read next, I’ll dig up some picks.',
      points: ['Achievements to unlock', 'Hundreds of book quotes, checked word for word', 'Picks for what to read next'],
    },
    {
      id: 'simple',
      title: 'Simple, and yours alone',
      body: 'There is nothing to sign up for and nothing to install unless you want to. Your library lives on your own device, never on a server, and it works offline, even on a plane. I’ll remind you to make a backup now and then, and you can export everything whenever you like.',
      points: ['No account, no sign-up, no cookies', 'Works offline', 'Backup and export in one tap', 'Add it to your home screen like an app'],
    },
    {
      id: 'wardrobe',
      title: 'Make it yours, and dress me up!',
      body: 'Pick a colour theme for the app, then open my wardrobe: a wizard hat for fantasy nights, a beret for poetry, sunglasses for beach reads, a cosy jumper or a smart bow tie. I dress for the occasion too. From six in the evening I’m in my pyjamas, and all of December I wear my Santa hat while it snows on your screen.',
      points: ['Six colour themes', 'Hats, glasses and outfits to mix and match', 'Pyjamas at night, a Santa hat in December'],
    },
  ],
  wardrobe: {
    tryIt: 'Try it: tap a hat, glasses or an outfit',
    slots: { hat: 'Hat', glasses: 'Glasses', outfit: 'Outfit' },
    none: 'None',
    items: { wizard: 'Wizard hat', beret: 'Beret', reading: 'Reading glasses', shades: 'Sunglasses', jumper: 'Cosy jumper', bowtie: 'Bow tie' },
  },
  outfits: { themes: 'Themes', night: 'Evenings', december: 'December' },
  goal: { label: 'This week', pages: '164 of 200 pages', log: 'I’m on page', page: '212', streak: 'Weeks in a row', metals: ['Bronze', 'Silver', 'Gold', 'Platinum'] },
  photoQuote: {
    text: 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
    source: 'Jane Austen, Pride and Prejudice',
    reading: 'Reading the page…',
    saved: 'Quote saved',
  },
  quotes: [
    { text: 'One half of the world cannot understand the pleasures of the other.', source: 'Jane Austen, Emma' },
    { text: 'Till this moment I never knew myself.', source: 'Jane Austen, Pride and Prejudice' },
    { text: 'There is no charm equal to tenderness of heart.', source: 'Jane Austen, Emma' },
  ],
  achievements: ['First book', 'Weekly win', 'Series starter'],
  statuses: ['To read', 'Reading', 'Finished', 'DNF'],
  search: 'Assassin’s Apprentice',
  next: 'Next',
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  /** Plain questions and answers; also sent to search engines as FAQPage structured data. */
  faq: {
    title: 'Questions people ask me',
    items: [
      {
        q: 'Is Readhound free?',
        a: 'Yes. Readhound is free to use, with no account, no sign-up and no ads.',
      },
      {
        q: 'Where are my books stored?',
        a: 'Only on your own device, in your browser’s storage. Nothing is sent to a server. You can export a backup file whenever you like, and Readhound reminds you to make one now and then.',
      },
      {
        q: 'Do I need to install an app?',
        a: 'No. Readhound runs in the browser on your phone or computer. If you like, add it to your home screen and it opens like an app and works offline.',
      },
      {
        q: 'How do I add my books?',
        a: 'Scan the barcode on the back of a book, search Open Library by title or author, or type the details in yourself. You can edit anything that was found.',
      },
      {
        q: 'Can I bring my Goodreads library?',
        a: 'Yes. Export your library from Goodreads as a CSV file and import it in your Readhound profile. Your shelves, ratings and read dates come along.',
      },
      {
        q: 'Can I move my library to a new phone?',
        a: 'Yes. Export a backup on the old device and import it on the new one. Your books, reads, notes and lists all come with it.',
      },
    ],
  },
  end: {
    title: 'Ready to go sniff out your next book?',
    body: 'Readhound is free and runs right in your browser, on your phone or your computer.',
  },
  footer: 'Book data from Open Library. Made with a wagging tail.',
  /** Only in December (src/landing/festive.ts), when Zico wears his Santa hat and it snows. */
  december: {
    greeting: 'It’s December, so my Santa hat is on. Happy holiday reading!',
    footer: 'Happy holidays from Zico and his human.',
  },
  feedback: 'Send feedback on GitHub',
} as const
