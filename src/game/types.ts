// أنواع البيانات الأساسية للعبة «مو مننا»
// Core game data types

export type Team = 'menna' | 'mo_menna' | 'neutral'

export type RoleId =
  | 'citizen' // مننا العادي
  | 'mo_menna' // مو مننا
  | 'detective' // المحقق
  | 'protector' // الحامي
  | 'watcher' // المراقب
  | 'misleader' // المضلل
  | 'neutral' // المحايد

export type Phase =
  | 'lobby'
  | 'role_reveal'
  | 'night'
  | 'day'
  | 'vote'
  | 'reveal' // كشف نتيجة التصويت
  | 'gameover'

export type NightActionType = 'kill' | 'protect' | 'investigate' | 'none'

export interface RoleDef {
  id: RoleId
  team: Team
  /** هل يمتلك قدرة ليلية */
  night: NightActionType
  /** ترتيب الاستدعاء في الليل (الأصغر أولاً) */
  order: number
  /** يمكن اختياره أكثر من مرة في نفس الجلسة */
  unique?: boolean
}

export interface PlayerLike {
  id: string
  name: string
  role: RoleId
  alive: boolean
}

export interface NightAction {
  actorPlayerId: string
  type: NightActionType
  targetPlayerId: string | null
}

export interface Vote {
  voterPlayerId: string
  targetPlayerId: string | null // null = تخطي / امتناع
}

export interface RoleCounts {
  // roleId -> عدد
  [roleId: string]: number
}

export interface GameSettings {
  /** عدد أعضاء فريق مو مننا */
  moMennaCount: number
  /** تركيبة الأدوار الخاصة المختارة (بخلاف مو مننا و مننا العادي) */
  specialRoles: RoleId[]
  /** مدة النقاش بالثواني */
  discussionSeconds: number
  /** مدة التصويت بالثواني */
  voteSeconds: number
  /** كشف دور اللاعب الخارج فور خروجه */
  revealRoleOnElimination: boolean
  /** ماذا يحدث عند تعادل الأصوات */
  tieRule: 'no_elimination' | 'random'
  /** معرّف الثيم */
  theme: string
}

export interface NightResult {
  /** اللاعبون الذين ماتوا هذه الليلة */
  killedPlayerIds: string[]
  /** نتائج خاصة لكل لاعب (مثل نتيجة تحقيق المحقق) */
  privateResults: { playerId: string; message: string }[]
  /** إعلانات عامة تُقرأ في النهار */
  publicAnnouncements: string[]
}

export interface VoteResult {
  eliminatedPlayerId: string | null
  tally: { targetPlayerId: string; count: number }[]
  tie: boolean
}

export interface WinResult {
  over: boolean
  winner: Team | null
}
