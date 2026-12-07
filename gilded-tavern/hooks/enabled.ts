import type { EngineInterface } from 'claude-code'

// Whether the look is on, kept in the store so every chat shares it.
export const ENABLED_KEY = 'enabled'

export async function isEnabled($: EngineInterface): Promise<boolean> {
  return (await $.store.get(ENABLED_KEY)) !== false
}
