# Code Visualizers

**Watch Claude Code work.** Every file it reads, every edit, every test run and every subagent it spawns becomes something you can see: a robot at work in a rooftop office, a detective working a case in 1931, a cook in a pixel-art kitchen, or a whole space station of agents.

![Claude Ironworks: a rooftop office at dusk where each folder in your project is a filing cabinet in the archive](docs/screenshots/ironworks-orbit.jpg)

A small Node server tails your Claude Code session transcripts as they are written and streams each event to a scene in your browser (three.js for Ironworks and Grimm, a pixel-art canvas for the Kitchen and the Station). It has no dependencies and makes no model calls. It runs next to your terminal and shows what the agent is doing, so you don't have to scroll the log.

## Four worlds

Ironworks, Grimm and the Kitchen follow one session. Vesper Station shows all of them together, Codex included.

### Claude Ironworks: a robot office above the city

Your repo becomes the building: each folder is a filing cabinet in the archive and each file a drawer. Reads open the drawer and scan it, edits are worked on by hand, shell commands go to the terminal desk, searches to the research desk, web requests to the video phone, and subagents arrive by lift as colleagues with their own jobs. The follow camera stays on Claude between tasks, including the walk to the couch when it's waiting for you.

![Follow camera: Claude's robot working at the front desk, with the team desks and the archive behind it](docs/screenshots/ironworks-follow.jpg)

### Claude Grimm: a 1931 detective agency

The same events in film noir. Your prompt becomes the case title, reads are files pulled from the records room, edits are marked up in red pencil, searches go on the evidence wall, and failed commands are dead ends. Subagents are operatives sent out to the bullpen. The expense sheet keeps a running estimate of what the session costs.

![Claude Grimm: a black-and-white detective office with an evidence wall, case notes and an expense sheet](docs/screenshots/grimm.jpg)

### Claude's Kitchen: a pixel-art kitchen

The cosy version, drawn as a side-on pixel-art cutaway. Your prompt prints as an order ticket at the pass. Cooks fetch files from the pantry, chop them at the prep islands, toss shell commands in a pan on the stove, and take web results in at the delivery hatch. A failed run goes up in dark smoke and is marked "Burnt". Your plan limits show as gas gauges, and the clock on the wall keeps real time.

![Claude's Kitchen: a pixel-art kitchen cutaway with a pantry, stove line, prep islands and the pass, cooks at work, and the order ticket and gas-gauge cards](docs/screenshots/kitchen.png)

### Vesper Station: every agent on one map

The other worlds follow one Claude Code session. The Station shows all your active Claude Code and Codex sessions at once, across projects, as robots in a pixel-art space station: coral for Claude, cyan for Codex. They read in the Archive, edit in the Forge, browse in Comms and wait for you in the Lounge, while every running command is a machine in the Engine room. Each kind of work has its own animation, each room its own look, and every session has a number and colour that match its robots and its rows in the list.

![Vesper Station: a retro pixel-art space station seen from above, with robots at work in seven rooms and side panels for agents, processes, code and limits](docs/screenshots/station.jpg)

- **See who needs you.** Agents that need you or have failed move to the top, and failures stay red until you clear them. Desktop alerts and a chime are optional, and Settings lets you choose what triggers them and when they stay quiet. The tab icon shows the state too.
- **Follow an agent.** Click a robot for its model, chat size, cost, helpers and last steps, or step through its latest 20 edits. The arrow keys walk from robot to robot.
- **Go to that chat.** The robot's card opens its chat in VS Code, or the project when the chat can't be opened directly.
- **See unsaved work.** Each project shows its Git branch, uncommitted files and commits to push.
- **Know when a limit runs out.** The Limits panel says whether you will last until the reset at your current pace.
- **Catch up.** After 10 minutes away, a card sums up what you missed.
- **Read the lights.** Busy rooms light up. The reactor is a fuel gauge for your most-used limit, and the shuttle launches when a commit succeeds.
- **Catch trouble early.** Commands that run unusually long are marked, and you get a warning when two agents edit the same file.
- **Open the file.** Click a file name in the Code panel to open it in VS Code.
- **Rewind** up to an hour. Recording starts when you first open the page and is kept in memory only.
- **Put it on a big screen.** Press B, or open `/station?big=1`. The view visits the busy rooms by itself and goes straight to whoever needs you.
- **Hide names for screenshots.** One switch in Settings, or `?private=1`, replaces project names, titles, commands and code with made-up ones.

![Following one agent: its card shows the model, chat size, recent steps and helpers](docs/screenshots/station-agent.jpg)

## What's on screen

- **A live feed** of every tool call, colour-coded by kind (read, edit, shell, search, web, subagent, MCP).
- **Session stats:** output tokens, tool calls, files touched, edits and an estimated cost from list prices.
- **Plan limits:** your 5-hour and weekly usage, with the time each one resets.
- **Chat size** on the Tools tab and in Station’s Limits panel suggests when to run `/clear` or start a new Codex chat.
  Save open work to your notes first. The old chat stays available with `/resume`.
- **"Waiting for you":** a cue when Claude needs your approval (see [Permission prompts](#permission-prompts)). In the Station it also shows when a finished turn ends with a question. Any other finished turn shows as finished.
- **Cameras** (Ironworks and Grimm): `1` orbit, `2` follow, `3` CCTV, `4` free.
- **The Casebook** (`/casebook`): your recent sessions across all projects, with time, cost, tools, edits and failures per prompt. Open it with **Past sessions and replays** on the Tools tab, or in Settings in The Station.
- **Session picker and replay:** follow any session, not only the newest, or replay one from the start.
- **Tools tab** (right edge): pick a session, turn on desktop alerts or a chime, set a budget per session, see how long your 5-hour limit will last, and hide every panel with `H`.

## Run it

You need [Node.js](https://nodejs.org) 18 or later and Claude Code. There is nothing to install.

```sh
git clone https://github.com/Blazar70/CodeVisualizers.git
cd CodeVisualizers
node server.js
```

It opens `http://localhost:4747` and follows your most recent Claude Code session. Start a session in another terminal and watch it move.

| Page | URL |
| --- | --- |
| Ironworks | `http://localhost:4747/` |
| Grimm | `http://localhost:4747/grimm` |
| Kitchen | `http://localhost:4747/kitchen` |
| Casebook | `http://localhost:4747/casebook` |
| The Station | `http://localhost:4747/station` |

**No session running?** Add `?demo` to any scene URL (for example `http://localhost:4747/kitchen?demo`) to see it driven by a made-up session.

### Choose where visualizers open

The first time you run `node server.js` in a terminal, choose **Browser** (Enter) or **VS Code tab** (2). The choice is saved in `~/.claude-orbit.json` for every world. Change it under **Tools → Open in** or **Settings → Open in** in The Station. It takes effect on the next start.

To use a VS Code tab, make sure the `code` command is on your PATH and run this command once to install the included extension.

```sh
node server.js --install-vscode
```

This command packages the local extension with Windows' built-in `tar.exe` or `zip` on macOS and Linux, installs it, and exits. Normal starts never install anything. If VS Code or the extension is missing, the server opens your browser and keeps your preference. With the server running on the default port, **CodeVisualizers: Open** in the VS Code Command Palette also lets you pick a world.

For one start, use `--open=vscode`, `--open=browser` or `--open=none`. These override the saved choice without changing it. `--no-open` always wins. With no flag or saved choice, redirecting input or output skips the question and opens the browser without saving.

### Options

```sh
node server.js my-project      # only follow sessions whose project name contains "my-project"
node server.js --grimm         # or --kitchen, --station
node server.js --no-open       # don't open a tab or browser
node server.js --no-live-usage # don't fetch plan usage (see Privacy)
PORT=5000 node server.js       # use another port
```

On Windows, `start.cmd` runs the server from its own folder, so you can point a desktop shortcut at it.

### Permission prompts

Transcripts don't record when Claude Code stops to ask for permission. To show that in the scene, add a Notification hook to `~/.claude/settings.json`:

```json
{
  "hooks": {
    "Notification": [
      { "hooks": [{ "type": "command", "command": "curl -s -X POST -H \"Content-Type: application/json\" --data-binary @- http://localhost:4747/api/hook" }] }
    ]
  }
}
```

## Privacy

- The server reads `~/.claude/projects/**/*.jsonl` on your machine and listens only on `127.0.0.1`. The API, event and Casebook routes refuse requests from other hosts.
- The Station also reads `~/.codex/sessions` if you use Codex. It hides common secret formats and `.env` content, and it sends the page an ID for each edited file, never its full path. Only files inside that session's project folder can be opened. It also runs `git status` in the project folders, which changes nothing there.
- It makes one outbound call: once a minute it asks `api.anthropic.com` for your plan usage, with the login Claude Code already stores. Turn this off with `--no-live-usage`; the limits then come from Claude Code's own cached values.
- Costs are estimates from token counts at API list prices, not your bill.

## How it works

```
~/.claude/projects/*.jsonl  ──tail──▶  server.js  ──SSE /events──▶  public/*.html (three.js r160 / 2D canvas)
```

`server.js` parses each new transcript line into small events (`prompt`, `tool`, `result`, `say`, `think`, `cost` and so on) and pushes them over server-sent events. Each page maps those events onto its own world. The Station has its own feed (`station-feed.js`), which follows up to 24 sessions. Grimm and the Kitchen are each a single HTML file. Ironworks also loads `crew.js` (robot poses), `nav.js` (walking routes), `office.js` (furniture), `city.js` (the city) and `render.js` (lighting) from `public`; `tools/ironworks` has the scripts that make its models.

## Credits

The Ironworks robots and office are modelled with [Sculta](https://www.npmjs.com/package/sculta-3d), and their idle, walk and run come from [Mixamo](https://www.mixamo.com) clips. The other character models and animations in `public/models` are by [Quaternius](https://quaternius.com) (CC0). 3D rendering by [three.js](https://threejs.org).

This is an unofficial fan project and is not affiliated with Anthropic.
