import type { ThreadItem } from "@edamame/shared/thread"

import { signInPicture } from "./mock-desktop"
import { TROUSER_FINDS } from "./seed-finds"
import { LIBRARY_FIELDS } from "./seed-logins"
import { DAY, HOUR, MINUTE } from "./seed-peas"
import { createThreadWriter } from "./thread-builder"

const SMALL_TALK: [string, string[]][] = [
  ["morning", ["morning!", "did you sleep or did you “rest your eyes”"]],
  ["it’s raining again", ["good. the basil was being dramatic"]],
  [
    "what was that word for the smell of rain",
    ["petrichor", "one of the few words that sounds like what it is"],
  ],
  ["busy day, talk later", ["go be busy", "I’ll be here, photosynthesising"]],
  [
    "finished the shelf btw",
    ["the crooked one??", "send a picture or it didn’t happen"],
  ],
  ["remind me to call the dentist", ["noted. I will be insufferable about it"]],
]
const OLD_DAYS = 24

const BASIL_QUESTION =
  "Sam’s basil has to come inside tonight, it’s going down to 3°C. Is there a dinner this week that uses up a lot of it?"
const BASIL_ANSWER =
  "Pesto on Thursday. It takes two big handfuls. Leave the small leaves, they grow back."

const SUNSET = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 340"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#274060"/><stop offset=".6" stop-color="#e58f65"/><stop offset="1" stop-color="#f7d08a"/></linearGradient></defs><path fill="url(#s)" d="M0 0h480v340H0z"/><circle cx="330" cy="205" r="34" fill="#fff1c9"/><path d="M0 250q120-60 240-10t240-20v120H0z" fill="#3c5a3a"/><path d="M0 285q140-45 260 0t220-15v70H0z" fill="#223a26"/><g fill="#7cb950"><ellipse cx="120" cy="278" rx="10" ry="26" transform="rotate(-18 120 278)"/><ellipse cx="146" cy="272" rx="10" ry="28" transform="rotate(12 146 272)"/></g></svg>',
)}`

function mabel(now: number) {
  const thread = createThreadWriter("pea-mabel")
  for (let day = OLD_DAYS; day >= 3; day--) {
    const chat = SMALL_TALK[day % SMALL_TALK.length]
    if (chat) {
      thread.at(now - day * DAY - (day % 5) * HOUR)
      thread.you(chat[0]).pea(...chat[1])
    }
  }
  thread
    .at(now - DAY - 5 * HOUR)
    .you("ok the tomatoes finally went in")
    .pea("finally!!", "how many survived the windowsill era?")
    .you("four out of six", {
      reactions: [{ emoji: "❤️", by: "pea", createdAt: now - DAY }],
    })
    .did(
      "memory",
      "remember",
      "remembered that four tomato plants made it outside",
      { text: "Four tomato plants went into the garden bed", kind: "fact" },
      "Saved.",
    )
    .pea("a respectable outcome. RIP to the brave two")
  thread
    .at(now - 24 * MINUTE)
    .message({
      role: "user",
      text: "look what I walked home to",
      attachments: [
        {
          id: "att-sunset",
          kind: "image",
          name: "walk-home.png",
          mime: "image/svg+xml",
          size: 182_400,
          url: SUNSET,
        },
      ],
    })
    .pea("oh that’s *unfair*", "is that the hill behind the library?")
    .you("yep! are the plants ok tonight?")
    .did(
      "web_search",
      "WebSearch",
      "searched the web for overnight low tonight",
      { query: "overnight low tonight" },
      "Clear, low of 3°C (37°F) around 5 AM.",
    )
    .did(
      "memory",
      "recall",
      "looked back for the tomato plan",
      { query: "tomato frost" },
      "11 days ago: “cover them if it drops under 5”",
    )
    .did(
      "pea",
      "pea_message",
      "communicated with Tomasz",
      { pea: "Tomasz", message: BASIL_QUESTION },
      BASIL_ANSWER,
    )
    .pea(
      "it drops to **3°C** around 5 tonight",
      "and you told me to nag you if it went under 5. so:\n\n- cover the four tomatoes\n- basil comes inside, and most of it into Thursday’s pesto\n- you go to bed at a normal hour",
    )
  return thread.items
}

function otis(now: number) {
  return createThreadWriter("pea-otis")
    .at(now - 18 * DAY)
    .note("Mabel sprouted Otis", "pea_sprouted")
    .pea("Evening. Mabel says you want a camera and lack patience.")
    .at(now - 7 * HOUR)
    .note("Routine · Camera watch", "routine_fired")
    .did(
      "web_search",
      "WebSearch",
      "searched the web for used Olympus OM-1n",
      { query: "used Olympus OM-1n body" },
      "10 listings",
    )
    .did(
      "browser",
      "browser_read",
      "read usedphotopro.example",
      { url: "https://usedphotopro.example/olympus" },
      "Olympus OM-1n, body only, $140, light meter tested",
    )
    .pea(
      "One worth your time: an **OM-1n**, body only, $140. Meter tested.",
      "The other nine were lying about their condition.",
    )
    .you("you’re the best")
    .pea("I’m adequate and awake. It’s a good combination.")
    .at(now - 6 * HOUR)
    .you("then find me trousers too. no jeans, wide, on sale if you can")
    .did(
      "browser",
      "screen_open",
      "opened turnip-outfitters.example/sale",
      { url: "https://turnip-outfitters.example/sale" },
      "A page of trousers.",
    )
    .message({ role: "pea", text: "", finds: TROUSER_FINDS })
    .pea("Get 1. It’s the softest and the only one in every size.").items
}

function ines(now: number) {
  return createThreadWriter("pea-ines")
    .at(now - 3 * HOUR)
    .you("can you make something that renames my scans by date?")
    .did(
      "computer",
      "computer_write_file",
      "wrote `rename.py`",
      { path: "/peas/ines/rename.py" },
      "Wrote 38 lines.",
    )
    .did(
      "computer",
      "computer_exec",
      "ran `python3 rename.py --dry-run`",
      { command: "python3 rename.py --dry-run" },
      "scan_001.pdf -> 2026-11-02.pdf\nscan_002.pdf -> 2026-11-09.pdf\n2 files would change",
    )
    .pea(
      "done! it reads the date off the first page, falls back to the file date",
      "```sh\npython3 rename.py ~/scans\n```",
      "do a `--dry-run` first, I’m good but I’m not *that* good",
    )
    .you("so good. put it on Codeshed so I don’t lose it?")
    .did(
      "browser",
      "screen_open",
      "opened codeshed.example",
      { url: "https://codeshed.example/login" },
      "A sign-in page.",
      signInPicture(),
    )
    .note(
      "I need you to sign in to Codeshed. just that bit, I’ll do the rest",
      "needs_help",
    ).items
}

function kofi(now: number) {
  return createThreadWriter("pea-kofi")
    .at(now - 26 * HOUR)
    .note("Routine · Morning briefing", "routine_fired")
    .pea("Good morning! Cold, bright, nothing before 11. A gift of a day.")
    .you("love it", {
      reactions: [{ emoji: "👍", by: "pea", createdAt: now - 25 * HOUR }],
    })
    .at(now - 2 * HOUR)
    .you("can you renew my library books? they’re due tomorrow")
    .note(
      "The library wants a human to pick out the bicycles. That’s you",
      "needs_help",
      { helpDoneAt: now - 2 * HOUR + MINUTE },
    )
    .pea("Fine bicycle work. Nearly there!")
    .note("Now I just need your library card to get in", "needs_login", {
      login: {
        site: "library.example",
        fields: LIBRARY_FIELDS,
        status: "waiting",
        saved: false,
        answeredAt: null,
      },
    }).items
}

function wren(now: number) {
  return createThreadWriter("pea-wren")
    .at(now - 3 * DAY)
    .you("is it worth finishing if I’m bored at page 200")
    .pea(
      "it is, but only because the boredom is load-bearing",
      "give it until the letter arrives",
    )
    .at(now - 3 * HOUR)
    .you("ok finished it. get me the sequel?")
    .note(
      "The sequel, paperback, delivered Thursday. Shall I?",
      "needs_approval",
      {
        approval: {
          kind: "purchase",
          status: "waiting",
          answeredAt: null,
          site: "trellis-books.example",
          amount: "£9.99",
          card: null,
          always: false,
        },
      },
    ).items
}

function tomasz(now: number) {
  return createThreadWriter("pea-tomasz")
    .at(now - 8 * DAY)
    .you("half a cabbage, two sausages. go")
    .pea("brown the sausages. cabbage in the same pan. vinegar at the end.")
    .you("that’s it?")
    .pea("that’s it. it’s a forgiving dish")
    .at(now - 23 * MINUTE)
    .did(
      "pea",
      "pea_message",
      "communicated with Mabel",
      { from: "Mabel", message: BASIL_QUESTION },
      BASIL_ANSWER,
    ).items
}

export function seedThreads(now: number): Record<string, ThreadItem[]> {
  return {
    "pea-mabel": mabel(now),
    "pea-otis": otis(now),
    "pea-ines": ines(now),
    "pea-kofi": kofi(now),
    "pea-wren": wren(now),
    "pea-tomasz": tomasz(now),
  }
}
