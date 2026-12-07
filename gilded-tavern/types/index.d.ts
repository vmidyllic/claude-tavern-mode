// Goes up each time the character changes, so the sheet redraws.
export type SheetTick = number

// A portrait's id (wizard, rogue, owl, ...) or "none".
export type PortraitId = string

// A class's id: wizard, rogue, fighter, cleric, ranger, bard, warlock, druid.
export type ClassName = string

declare module 'claude-code' {
  interface PluginState {
    'gilded-tavern': {
      sheetTick: SheetTick
      // How many choices the Dungeon Master is still judging.
      sheetJudging: number
      // The class this chat plays; each class keeps its own character.
      sheetClass: ClassName
      // This chat's portraits: the person's and Claude's.
      avatarMine: PortraitId
      avatarClaude: PortraitId
      // A chat title the app would not let the mod mark with the class icon.
      titleDeclined: string
      // The questions the dice answered in auto mode, by tool call id.
      diceAnswered: string[]
    }
  }
}
