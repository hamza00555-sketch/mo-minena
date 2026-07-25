import type { RoleId } from '../game/types'
import citizen from './role-citizen.webp'
import mo_menna from './role-mo_menna.webp'
import detective from './role-detective.webp'
import protector from './role-protector.webp'
import watcher from './role-watcher.webp'
import misleader from './role-misleader.webp'
import neutral from './role-neutral.webp'
import logo from './logo.webp'
import masthead from './masthead.webp'
import sceneNight from './scene-night.webp'
import sceneDay from './scene-day.webp'

// صور الأدوار المولّدة (Higgsfield GPT Image 2)
export const ROLE_ART: Record<RoleId, string> = {
  citizen,
  mo_menna,
  detective,
  protector,
  watcher,
  misleader,
  neutral,
}

export const logoArt = logo
export const mastheadArt = masthead
export const sceneArt = { night: sceneNight, day: sceneDay }
