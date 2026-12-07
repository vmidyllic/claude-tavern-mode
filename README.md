# Gilded Tavern

A candle-lit dark-fantasy look for Claude Code, made as a mod. It is an unofficial fan theme: every picture is original vector art, every sound is synthesized from numbers by [`tools/make-sounds.py`](gilded-tavern/tools/make-sounds.py), and no game's art, names or music are used.

![The portraits](gilded-tavern/docs/portraits.png)

## What it does

- **The look**: ink-and-leather colors, gold-trimmed message panels, serif type, embers rising from a hearth behind the chat, and a soft hearth ambience.
- **A d20 for Claude's questions**: when Claude asks you to choose, a d20 rolls above the question, with a sound, and suggests an answer. In auto mode the dice answer for you, and the question's row shows what they rolled.
- **A character sheet** (`/sheet`) in a side panel: one hero per class (Wizard, Rogue, Fighter, Cleric, Ranger, Bard, Warlock, Druid), each with its own level, ability scores and deeds, kept between chats. Your answers to Claude's questions are judged by a small model into ability points and XP.
- **Quests**: each pull request Claude opens with `gh pr create` earns XP, and more once it is merged.
- **Health and mana**: your plan's weekly and 5-hour usage limits, shown as bars on the sheet.
- **Portraits** beside the messages (`/avatar`), the hero's icon in front of the chat's name in the desktop app, and tool calls labelled as spells.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install gilded-tavern --marketplace vmidyllic/claude-tavern-mode
```

Answer `y` to add the marketplace, then press Enter for the user scope. The look appears right away.

From a shell:

```bash
claude plugin install gilded-tavern --marketplace vmidyllic/claude-tavern-mode
```

In the Claude desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `vmidyllic/claude-tavern-mode`, then **Add plugin**. A plugin installed from a terminal at the user scope also loads in the desktop app's Code tab.

## First steps

1. Start a new chat: the tavern look is on, and your hero is the Wizard.
2. Type `/sheet` to open your character sheet beside the chat.
3. Pick another hero with `/sheet class rogue` (or any class below); each class keeps its own progress.
4. When Claude asks you to choose, a d20 rolls and suggests an answer. Type `/tavern dice auto` to let the dice answer for you, and `/tavern dice manual` to choose yourself again.
5. `/tavern off` switches the whole look off; `/tavern on` brings it back.

## Earning XP

| Deed | XP |
| --- | --- |
| Answering one of Claude's choice questions | 25 (and points toward the ability the choice shows) |
| Claude opens a pull request with `gh pr create` | 100 |
| That pull request is merged | 200 more |

Levels come at 100, 300, 600, 1000 XP and so on, up to level 20. Three points raise an ability score by one.

| Class | Main ability | Chat icon |
| --- | --- | --- |
| Wizard | Intelligence | 🧙 |
| Rogue | Dexterity | 🗡️ |
| Fighter | Strength | ⚔️ |
| Cleric | Wisdom | ✨ |
| Ranger | Dexterity | 🏹 |
| Bard | Charisma | 🎻 |
| Warlock | Charisma | 🔮 |
| Druid | Wisdom | 🌿 |

## Commands

| Command | What it does |
| --- | --- |
| `/tavern`, `/tavern on`, `/tavern off` | Switches the whole look |
| `/tavern dice auto`, `/tavern dice manual` | Lets the dice answer Claude's questions, or only suggest (the default) |
| `/tavern dice off`, `/tavern dice on` | Silences the dice, or brings the sound back |
| `/sheet` | Opens the character sheet |
| `/sheet class <class>` | Picks this chat's hero (and the one new chats start with); `/sheet class` lists them |
| `/sheet name <name>` | Renames this chat's hero |
| `/avatar <class\|none>` | Sets your portrait; `/avatar claude <owl\|raven\|oracle\|none>` sets Claude's |

## Good to know

- Built for the Claude desktop app. The chat-name icon uses the app's own session tools, and the dice sounds play through `afplay`, so they are heard on macOS.
- Quests look pull requests up with `gh pr view`, so they need the GitHub CLI signed in. Pull requests opened outside Claude's `gh` don't count.
- The sheet's judging calls a small model (Haiku) once per answered question.
- Progress is kept in Claude Code's plugin store on your machine; nothing is sent anywhere else.

## Developing

`claude plugin test gilded-tavern` runs the tests; `claude plugin validate gilded-tavern` checks the mod.

## License

MIT, see [LICENSE](LICENSE).
