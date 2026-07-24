import type { RoleDef, RoleId } from './types'

// تعريفات الأدوار وقدراتها الليلية وترتيب استدعائها
// Role definitions: team, night ability, wake-up order.
export const ROLES: Record<RoleId, RoleDef> = {
  mo_menna: { id: 'mo_menna', team: 'mo_menna', night: 'kill', order: 20 },
  misleader: { id: 'misleader', team: 'mo_menna', night: 'none', order: 25 },
  protector: { id: 'protector', team: 'menna', night: 'protect', order: 10, unique: true },
  detective: { id: 'detective', team: 'menna', night: 'investigate', order: 30, unique: true },
  watcher: { id: 'watcher', team: 'menna', night: 'none', order: 40, unique: true },
  neutral: { id: 'neutral', team: 'neutral', night: 'none', order: 50, unique: true },
  citizen: { id: 'citizen', team: 'menna', night: 'none', order: 99 },
}

/** الأدوار الخاصة التي يمكن للمضيف إضافتها (بخلاف مو مننا و مننا العادي) */
export const SELECTABLE_SPECIAL_ROLES: RoleId[] = [
  'detective',
  'protector',
  'watcher',
  'misleader',
  'neutral',
]

export function roleTeam(role: RoleId): RoleDef['team'] {
  return ROLES[role].team
}

/** ترتيب الأدوار التي تمتلك قدرة ليلية فعلية */
export function nightOrder(roles: RoleId[]): RoleId[] {
  const withNight = roles.filter((r) => ROLES[r].night !== 'none')
  const unique = Array.from(new Set(withNight))
  return unique.sort((a, b) => ROLES[a].order - ROLES[b].order)
}
