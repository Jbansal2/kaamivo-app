import type { ReactNode } from "react";
import { Cards, Note, Shot, Steps, Ui } from "./DocsParts";

export type DocBlock = { id: string; title: string; body: ReactNode };
export type DocPage = {
  /** "" for the docs home, otherwise e.g. "getting-started/installation" */
  slug: string;
  title: string;
  description: string;
  intro?: ReactNode;
  blocks: DocBlock[];
};
export type DocGroup = {
  id: string;
  title: string;
  icon: string;
  pages: DocPage[];
};

export const docPath = (page: DocPage) =>
  page.slug ? `/docs/${page.slug}/` : "/docs/";

const home: DocPage = {
  slug: "",
  title: "Kaamivo documentation",
  description:
    "Build a team of AI agents that chat with you, use your apps, write and run code, and keep working on a schedule.",
  intro: (
    <>
      <p className="dc-kicker-line">A desktop workspace for AI teammates</p>
      <p>
        Kaamivo is a Windows app where every agent has its own name, job, model,
        memory and folder. You talk to them like teammates: one-on-one, or
        together in a team chat where they hand work to each other.
      </p>
      <Cards
        items={[
          {
            title: "Real work",
            text: "Agents write and run scripts, make files and use the web",
            href: "/docs/features/task-workspace/",
          },
          {
            title: "Your apps",
            text: "Gmail, Calendar, Docs, GitHub and many more",
            href: "/docs/connected-apps/",
          },
          {
            title: "You stay in charge",
            text: "Anything risky waits for your Allow",
            href: "/docs/safety/approvals/",
          },
        ]}
      />
      <Shot
        src="chat.jpg"
        alt="Kaamivo with the agent Ava, who has just added an event to Google Calendar"
        caption="Ava, an agent in Kaamivo, adding an event to Google Calendar."
      />
    </>
  ),
  blocks: [
    {
      id: "how-it-fits",
      title: "How the pieces fit",
      body: (
        <ul>
          <li>
            <b>Agents</b> are your teammates. Each has a role, a colour, its own
            model and its own memory.
          </li>
          <li>
            <b>Chats</b> are where you give them work: one agent at a time, or a
            whole team in <Ui>Everyone</Ui> and group chats.
          </li>
          <li>
            <b>Task folders</b> are where agents keep scripts and the files they
            make, so a big job ends as a real CSV, document or deck.
          </li>
          <li>
            <b>Connected apps</b> let agents read and act in Gmail, Google
            Calendar, Google Docs, GitHub and more.
          </li>
          <li>
            <b>Schedules</b> run an agent on its own: every morning, every
            Monday, or once at a set time.
          </li>
        </ul>
      ),
    },
    {
      id: "start-here",
      title: "Start here",
      body: (
        <Cards
          items={[
            {
              title: "Install Kaamivo",
              text: "Get the app and connect an AI",
              href: "/docs/getting-started/installation/",
            },
            {
              title: "Quick tour",
              text: "Find your way around the window",
              href: "/docs/getting-started/quick-tour/",
            },
            {
              title: "Create your first agent",
              text: "Give it a name, a job and a first task",
              href: "/docs/getting-started/first-agent/",
            },
            {
              title: "Choose a model",
              text: "Pick a brain per agent and how hard it thinks",
              href: "/docs/getting-started/models/",
            },
          ]}
        />
      ),
    },
  ],
};

const gettingStarted: DocPage[] = [
  {
    slug: "getting-started/installation",
    title: "Installation",
    description: "Install Kaamivo on Windows and connect an AI to think with.",
    blocks: [
      {
        id: "requirements",
        title: "What you need",
        body: (
          <ul>
            <li>Windows 10 or Windows 11 (64-bit).</li>
            <li>
              An AI to think with: your Claude account, or an API key from
              Anthropic, OpenAI, Google Gemini, OpenRouter or another provider.
            </li>
            <li>An internet connection for the AI and your connected apps.</li>
          </ul>
        ),
      },
      {
        id: "install",
        title: "Install the app",
        body: (
          <Steps>
            <li>
              Download <b>Kaamivo for Windows</b> from the website.
            </li>
            <li>Run the installer and open Kaamivo from the Start menu.</li>
            <li>
              Sign in or continue on this computer. Your chats, agents and files
              stay on your PC.
            </li>
          </Steps>
        ),
      },
      {
        id: "connect-ai",
        title: "Connect an AI",
        body: (
          <>
            <p>
              Agents need a model to think with. The quickest way is{" "}
              <b>Claude (your account)</b>: if Claude Code is signed in on this
              PC, Kaamivo uses it without an API key, and agents can also use
              your computer, write code and search the web.
            </p>
            <p>
              You can also add API keys under <Ui>Settings → AI accounts</Ui>,
              or from the model menu at the top of any chat with{" "}
              <Ui>Connect more AI accounts</Ui>.
            </p>
            <Note>
              Each agent can use a different model. See{" "}
              <a href="/docs/getting-started/models/">Choose a model</a>.
            </Note>
          </>
        ),
      },
    ],
  },
  {
    slug: "getting-started/quick-tour",
    title: "Quick tour",
    description: "The parts of the Kaamivo window and what each one does.",
    blocks: [
      {
        id: "window",
        title: "The window",
        body: (
          <>
            <Shot
              src="chat.jpg"
              alt="The Kaamivo window: sidebar on the left, chat in the middle, model menu at the top right"
            />
            <ul>
              <li>
                <b>Sidebar (left).</b> <Ui>Inbox</Ui>, the <Ui>Everyone</Ui>{" "}
                team chat, your group chats and every agent. Drag its edge to
                make it wider or narrower.
              </li>
              <li>
                <b>Chat (middle).</b> Your messages show in the agent's colour.
                Each reply shows how many steps it took and how long, and any
                files it made appear as cards with <Ui>Open</Ui> and{" "}
                <Ui>Show in folder</Ui>.
              </li>
              <li>
                <b>Model menu (top right).</b> The agent's model, your Claude
                usage, a model search and how hard the agent thinks.
              </li>
              <li>
                <b>Input box (bottom).</b> Type, use the microphone, or open the{" "}
                <Ui>+</Ui> menu to attach files, turn on{" "}
                <Ui>Work until done</Ui> or teach a task.
              </li>
              <li>
                <b>Connect apps (bottom left).</b> Apps, ready-made agents and
                skills.
              </li>
            </ul>
          </>
        ),
      },
      {
        id: "agent-panel",
        title: "The agent panel",
        body: (
          <>
            <p>
              Click the agent's name at the top of a chat to open its panel:{" "}
              <Ui>Details</Ui> (model and instructions), <Ui>Library</Ui>{" "}
              (skills), <Ui>Memory</Ui> and <Ui>Computer</Ui>.
            </p>
            <Shot
              src="profile.jpg"
              alt="The agent panel with Details, Library, Memory and Computer tabs"
            />
          </>
        ),
      },
      {
        id: "language",
        title: "Your language",
        body: (
          <p>
            Agents reply in the language of your latest message: English if you
            write English, Hinglish if you write Hinglish, Hindi if you write
            Hindi. Switch any time and they switch with you.
          </p>
        ),
      },
    ],
  },
  {
    slug: "getting-started/first-agent",
    title: "Create your first agent",
    description: "Give an agent a name, a look and a job, then hand it a task.",
    blocks: [
      {
        id: "create",
        title: "Create the agent",
        body: (
          <>
            <Steps>
              <li>
                Click <Ui>+</Ui> at the top of the sidebar and choose{" "}
                <Ui>New agent</Ui>.
              </li>
              <li>Pick a colour and a face.</li>
              <li>
                Give it a <b>name</b>, a <b>job title</b> and a short{" "}
                <b>role description</b>: what it should do and how.
              </li>
              <li>
                Click <Ui>Create agent</Ui>. It says hello in the chat right
                away.
              </li>
            </Steps>
            <Shot
              src="new-agent.jpg"
              alt="The new agent screen with colour, face, name, job title and role description"
            />
            <Note>
              Not sure where to start? Pick one of the suggestions under the
              form, such as Inbox Helper or Research Buddy.
            </Note>
          </>
        ),
      },
      {
        id: "first-task",
        title: "Give it a useful first task",
        body: (
          <>
            <p>Good first tasks are specific and have a clear result:</p>
            <ul>
              <li>
                “Find 50 YC startups that are hiring and put their public emails
                in a CSV.”
              </li>
              <li>
                “Read my last 20 emails and tell me which ones need a reply.”
              </li>
              <li>“Make a 6-slide deck about our launch plan.”</li>
            </ul>
            <p>
              For a big job, turn on <Ui>Work until done</Ui> from the{" "}
              <Ui>+</Ui> menu so the agent finishes every step before replying.
            </p>
          </>
        ),
      },
      {
        id: "from-catalog",
        title: "Or add a ready-made agent",
        body: (
          <p>
            Open <Ui>Connect apps → Agents</Ui> to add a named agent or a whole
            team (startup, lead generation, business) in one click. See{" "}
            <a href="/docs/connected-apps/agents-and-skills/">
              Agents and skills
            </a>
            .
          </p>
        ),
      },
    ],
  },
  {
    slug: "getting-started/models",
    title: "Choose a model",
    description:
      "Pick a model per agent, search models and set how hard it thinks.",
    blocks: [
      {
        id: "pick",
        title: "Pick a model",
        body: (
          <>
            <p>
              Click the model at the top right of a chat. The agent's current
              model is at the top with a tick; pick any other to switch. The
              choice stays with that agent for all its chats.
            </p>
            <Shot
              src="model-menu.jpg"
              alt="The model menu with Claude usage, a search box and the list of models"
            />
            <ul>
              <li>
                <b>Search models</b> at the top filters the list as you type.
              </li>
              <li>
                <b>Claude usage</b> shows how much of your 5-hour and weekly
                Claude limits is left, and when they reset.
              </li>
            </ul>
          </>
        ),
      },
      {
        id: "thinking",
        title: "Thinking levels",
        body: (
          <>
            <p>
              <Ui>Thinking</Ui> sets how hard the agent thinks before it
              answers: <b>Auto</b>, Low, Medium, High, X-High or Max. The bars
              on the model button show the level.
            </p>
            <Shot
              src="thinking.jpg"
              alt="The Thinking row open with Auto, Low, Medium, High, X-High and Max"
            />
            <Note>
              Higher levels give better answers to hard problems but are slower
              and use more of your plan. Auto is right for most work. Thinking
              levels work with Claude (your account).
            </Note>
          </>
        ),
      },
    ],
  },
];

const features: DocPage[] = [
  {
    slug: "features/messages",
    title: "Files, Work until done and Teach a task",
    description: "Everything in the + menu of the input box.",
    blocks: [
      {
        id: "plus-menu",
        title: "The + menu",
        body: (
          <>
            <p>
              Click <Ui>+</Ui> at the left of the input box. It closes when you
              click outside it or press Escape.
            </p>
            <Shot
              src="plus-menu.jpg"
              alt="The + menu with Attach files, Work until done and Teach a task, and the blue Work until done chip in the input box"
            />
          </>
        ),
      },
      {
        id: "attach",
        title: "Attach files",
        body: (
          <p>
            Pick one or more files in the Windows file picker. They show as
            chips above the input box; remove one with ×. When you send, Kaamivo
            copies them into the agent's task folder so it can open them, and
            they appear as file cards under your message.
          </p>
        ),
      },
      {
        id: "until-done",
        title: "Work until done",
        body: (
          <>
            <p>
              Adds a blue <Ui>Work until done</Ui> chip. While it is on, the
              agent breaks the task into steps, does every one, checks its
              result and fixes problems before it replies. It only stops to ask
              when it is truly blocked, for example by a sign-in.
            </p>
            <p>
              The chip stays on for your next messages too. Click its × to turn
              it off.
            </p>
          </>
        ),
      },
      {
        id: "teach",
        title: "Teach a task",
        body: (
          <>
            <p>
              Starts your message with <code>/learn</code>. Describe a task you
              repeat, for example:
            </p>
            <pre>
              <code>
                /learn when I say "daily update", look at today's files in your
                folder and write a 3-line update
              </code>
            </pre>
            <p>
              The agent turns it into named steps, saves it to its memory and
              tells you how to ask for it next time.
            </p>
          </>
        ),
      },
      {
        id: "message-tools",
        title: "Message tools",
        body: (
          <ul>
            <li>Paste a long text and it becomes a tidy “Pasted” chip.</li>
            <li>
              Hover a message to react, reply, copy, pin or show it as raw
              Markdown.
            </li>
            <li>
              Click <b>N steps</b> above a reply to see what the agent did.
            </li>
          </ul>
        ),
      },
    ],
  },
  {
    slug: "features/task-workspace",
    title: "Real work and task folders",
    description:
      "How agents write and run code, make files and finish big jobs.",
    blocks: [
      {
        id: "folder",
        title: "Every agent has a task folder",
        body: (
          <>
            <p>
              Agents that use Claude (your account) get their own folder in{" "}
              <code>%USERPROFILE%\.kaamivo\task-workspaces\</code>. There they
              can write and run Python, Node or PowerShell scripts and save what
              they make.
            </p>
            <p>
              So a request like “get me the emails of YC startups” doesn't end
              with one search: the agent downloads public data, writes a script
              that visits each company's site, runs it, checks the output and
              hands you a CSV.
            </p>
          </>
        ),
      },
      {
        id: "files",
        title: "Files it makes",
        body: (
          <p>
            Any file an agent mentions shows as a card under its reply: a CSV, a
            Word document, a PowerPoint deck or a spreadsheet. Click{" "}
            <Ui>Open</Ui> to open it, or <Ui>Show in folder</Ui> to find it.
          </p>
        ),
      },
      {
        id: "what-asks",
        title: "What runs on its own, and what asks",
        body: (
          <>
            <p>Inside its own folder an agent may, without asking:</p>
            <ul>
              <li>read, write and edit files;</li>
              <li>run scripts that stay in the folder;</li>
              <li>search the web and read pages.</li>
            </ul>
            <p>You get an Allow / Deny card before it:</p>
            <ul>
              <li>reads or changes anything outside its folder;</li>
              <li>deletes files, installs programs or starts other apps;</li>
              <li>sends email or messages.</li>
            </ul>
            <Note>
              Agents only collect information that is publicly listed and never
              guess email addresses.
            </Note>
          </>
        ),
      },
      {
        id: "web",
        title: "Web search",
        body: (
          <p>
            Claude-based agents can search the web and read pages to answer with
            up-to-date facts, and they include the links they used.
          </p>
        ),
      },
    ],
  },
  {
    slug: "features/teams",
    title: "Teams and group chats",
    description: "Put agents in one chat and let them hand work to each other.",
    blocks: [
      {
        id: "everyone",
        title: "The Everyone channel",
        body: (
          <>
            <p>
              <Ui>Everyone</Ui> at the top of the sidebar is a channel with all
              your agents. Each message starts a thread; replies stay in the
              thread so the channel stays readable.
            </p>
            <Shot
              src="everyone.jpg"
              alt="The Everyone channel with two threads and their reply counts"
            />
          </>
        ),
      },
      {
        id: "groups",
        title: "Group chats",
        body: (
          <Steps>
            <li>
              Click <Ui>+</Ui> in the sidebar and choose <Ui>New group chat</Ui>
              .
            </li>
            <li>Pick the agents for the team.</li>
            <li>
              Write the goal. The agent best suited to start goes first, often
              the one you name.
            </li>
          </Steps>
        ),
      },
      {
        id: "handoffs",
        title: "Handoffs",
        body: (
          <>
            <p>
              In a team, an agent finishes its part and hands the next step to
              the teammate whose job fits it, with a one-line note. You see each
              handoff in the chat, and you can stop the team at any time.
            </p>
            <p>
              In a one-on-one chat an agent can suggest a teammate instead; you
              approve the handoff with one click.
            </p>
          </>
        ),
      },
    ],
  },
  {
    slug: "features/schedule",
    title: "Schedules and routines",
    description:
      "Let agents work on their own: daily, weekly or at a set time.",
    blocks: [
      {
        id: "calendar",
        title: "The schedule",
        body: (
          <>
            <p>
              Open the account menu at the bottom left and choose{" "}
              <Ui>Schedule</Ui>. It shows a month of everything your agents will
              run.
            </p>
            <Shot
              src="schedule.jpg"
              alt="The Schedule calendar for December with a Create schedule button"
            />
          </>
        ),
      },
      {
        id: "create",
        title: "Create a routine",
        body: (
          <>
            <Steps>
              <li>
                Click <Ui>Create schedule</Ui> and pick the agent.
              </li>
              <li>Give the routine a name, like “Morning brief”.</li>
              <li>
                Choose when it runs: daily, on certain days, or once, and the
                time with AM or PM.
              </li>
              <li>
                Write the instruction: what the agent should do each time.
              </li>
              <li>
                Click <Ui>Test run</Ui> to try it now.
              </li>
            </Steps>
            <Shot
              src="routine.jpg"
              alt="The Routine panel with name, when to run, instruction and history"
            />
          </>
        ),
      },
      {
        id: "options",
        title: "When things get in the way",
        body: (
          <ul>
            <li>
              <b>If your Claude limit is hit</b>, the routine can wait and run
              right after the limit resets.
            </li>
            <li>
              <b>If Kaamivo was closed</b> at the scheduled time, it can skip
              that run or run it as soon as you open the app.
            </li>
            <li>
              Every run leaves a note in the routine's <b>History</b>.
            </li>
          </ul>
        ),
      },
    ],
  },
  {
    slug: "features/memory-and-voice",
    title: "Memory and voice",
    description:
      "Agents remember what matters, and you can talk instead of type.",
    blocks: [
      {
        id: "memory",
        title: "Long-term memory",
        body: (
          <>
            <p>
              Each agent keeps its own memory across chats; other agents can't
              see it. Say “remember that…” in a chat, or add a line yourself in
              the agent panel's <Ui>Memory</Ui> tab. Agents also save useful
              facts on their own, and tasks you teach with <code>/learn</code>{" "}
              are kept here.
            </p>
            <Shot
              src="memory.jpg"
              alt="The Memory tab in the agent panel with a box to add a memory"
            />
          </>
        ),
      },
      {
        id: "voice",
        title: "Voice input",
        body: (
          <p>
            Click the microphone in the input box and speak; a live wave shows
            it is listening. Speech is turned into text on your PC (Hindi and
            English), and the text lands in the input box for you to check and
            send. The speech model downloads once, the first time you use it.
          </p>
        ),
      },
    ],
  },
];

const apps: DocPage[] = [
  {
    slug: "connected-apps",
    title: "Connected apps",
    description: "Connect an app once and every agent can use it.",
    blocks: [
      {
        id: "connect",
        title: "Connect an app",
        body: (
          <>
            <Steps>
              <li>
                Click <Ui>Connect apps</Ui> at the bottom left.
              </li>
              <li>Find the app in a category or with the search box.</li>
              <li>
                Click <Ui>Connect</Ui> and sign in to the app in your browser.
              </li>
            </Steps>
            <Shot
              src="apps.jpg"
              alt="The Apps tab with categories such as Developer tools, Analytics and Marketing automation"
            />
          </>
        ),
      },
      {
        id: "what-agents-do",
        title: "What agents can do with apps",
        body: (
          <ul>
            <li>
              <b>Gmail:</b> read, search and draft email. Sending always asks
              first.
            </li>
            <li>
              <b>Google Calendar:</b> check when you are free and add events.
            </li>
            <li>
              <b>Google Docs:</b> write and edit documents.
            </li>
            <li>
              <b>GitHub, Notion, Slack, HubSpot</b> and many more, each with its
              own actions.
            </li>
          </ul>
        ),
      },
      {
        id: "mcp",
        title: "Your own MCP servers",
        body: (
          <p>
            Already run an MCP server? Add it with <Ui>MCP servers</Ui> in the
            Apps tab and agents on Claude (your account) can use its tools.
          </p>
        ),
      },
    ],
  },
  {
    slug: "connected-apps/agents-and-skills",
    title: "Agents and skills",
    description: "Add ready-made agents and whole teams, and teach skills.",
    blocks: [
      {
        id: "agents",
        title: "Ready-made agents and teams",
        body: (
          <>
            <p>
              <Ui>Connect apps → Agents</Ui> lists named agents for everyday
              work, plus whole teams: a 10-person startup team, a lead
              generation team and a business team. Click <Ui>Add</Ui> for one
              agent, or <Ui>Add whole team</Ui> to get the team and its group
              chat together.
            </p>
            <Shot
              src="agents.jpg"
              alt="The Agents tab with Everyday agents and the Startup team"
            />
          </>
        ),
      },
      {
        id: "skills",
        title: "Skills",
        body: (
          <>
            <p>
              Skills are instructions that teach an agent a way of working, such
              as <b>Evidence Brief</b>, <b>Cold Outreach</b> or{" "}
              <b>Hindi &amp; Hinglish</b>. Click <Ui>Install</Ui> and choose the
              agents that should have it.
            </p>
            <Shot
              src="skills.jpg"
              alt="The Skills tab with Planning, Research, Writing and Sales skills"
            />
          </>
        ),
      },
    ],
  },
];

const safety: DocPage[] = [
  {
    slug: "safety/approvals",
    title: "Approvals and safety",
    description: "What agents do on their own, and what waits for your OK.",
    blocks: [
      {
        id: "cards",
        title: "Allow / Deny cards",
        body: (
          <>
            <p>
              When an agent wants to do something that leaves its workspace,
              such as sending an email, changing a file outside its folder or
              controlling your computer, a short card shows what it wants to do.
              Click <Ui>Allow</Ui> or <Ui>Deny</Ui>.
            </p>
            <Note kind="warn">
              A card you don't answer within 5 minutes counts as Deny.
            </Note>
          </>
        ),
      },
      {
        id: "data",
        title: "Your data",
        body: (
          <ul>
            <li>Chats, agents, memory and files stay on your PC.</li>
            <li>API keys are stored encrypted with Windows' own protection.</li>
            <li>
              Messages go only to the AI provider you picked for that agent.
            </li>
          </ul>
        ),
      },
    ],
  },
  {
    slug: "safety/computer",
    title: "Let an agent use this computer",
    description: "Agents that open apps and websites and click for you.",
    blocks: [
      {
        id: "turn-on",
        title: "Turn it on",
        body: (
          <>
            <p>
              Open the agent panel, go to <Ui>Computer</Ui> and switch on{" "}
              <Ui>Use this computer</Ui>. Then choose how it works:
            </p>
            <ul>
              <li>
                <b>Like a person:</b> opens apps, clicks and types on screen,
                step by step, so you see every move.
              </li>
              <li>
                <b>Fastest:</b> uses shortcuts like commands and direct links
                when it can.
              </li>
            </ul>
            <Shot
              src="computer.jpg"
              alt="The Computer tab with the Use this computer switch and the Like a person and Fastest options"
            />
            <Note>
              You approve every action first on an Allow / Deny card. This works
              with Claude (your account).
            </Note>
          </>
        ),
      },
    ],
  },
];

const help: DocPage[] = [
  {
    slug: "troubleshooting",
    title: "Troubleshooting",
    description: "Fixes for the most common problems.",
    blocks: [
      {
        id: "api-key",
        title: "“Add your API key in Settings”",
        body: (
          <p>
            The agent uses a model whose provider isn't connected. Pick a model
            you have connected in the model menu, or add the key under{" "}
            <Ui>Settings → AI accounts</Ui>.
          </p>
        ),
      },
      {
        id: "limit",
        title: "The agent stopped because of a limit",
        body: (
          <p>
            Your Claude plan has a 5-hour and a weekly limit. The model menu
            shows what's left and when it resets. Wait for the reset, or switch
            the agent to another model.
          </p>
        ),
      },
      {
        id: "routine",
        title: "A routine didn't run",
        body: (
          <p>
            Routines run while Kaamivo is open. Keep the app open (it can keep
            your PC awake), or set the routine to run when you next open the
            app. Check the routine's History for what happened.
          </p>
        ),
      },
      {
        id: "file",
        title: "The agent can't open my file",
        body: (
          <p>
            Attach it with <Ui>+ → Attach files</Ui> so it's copied into the
            agent's folder, or allow the card when the agent asks to read it.
          </p>
        ),
      },
      {
        id: "voice",
        title: "The microphone does nothing",
        body: (
          <p>
            The first time, Kaamivo downloads its speech model; wait for that to
            finish. Also check that Windows lets apps use your microphone
            (Settings → Privacy &amp; security → Microphone).
          </p>
        ),
      },
    ],
  },
];

export const docGroups: DocGroup[] = [
  {
    id: "overview",
    title: "Kaamivo documentation",
    icon: "book",
    pages: [home],
  },
  {
    id: "getting-started",
    title: "Getting started",
    icon: "rocket",
    pages: gettingStarted,
  },
  { id: "features", title: "Features", icon: "sparkles", pages: features },
  { id: "apps", title: "Connected apps", icon: "plug", pages: apps },
  { id: "safety", title: "Safety and computer", icon: "shield", pages: safety },
  { id: "help", title: "Troubleshooting", icon: "wrench", pages: help },
];

/** Every docs page, in reading order. */
export const docPages = docGroups.flatMap((g) => g.pages);
export const docPaths = docPages.map(docPath);
export const docByPath = (path: string) =>
  docPages.find((p) => docPath(p) === path);
export const groupOf = (page: DocPage) =>
  docGroups.find((g) => g.pages.includes(page))!;
