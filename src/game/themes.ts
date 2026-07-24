import type { RoleId } from './types'

// نظام الثيمات: يغيّر أسماء الفريقين والشخصيات والسرد والأجواء
// Theme system: renames teams/roles and swaps narration text.

export interface Theme {
  id: string
  name: string
  emoji: string
  /** لون أساسي للأجواء البصرية */
  accent: string
  teamNames: { menna: string; mo_menna: string; neutral: string }
  roleNames: Record<RoleId, string>
  roleDescriptions: Record<RoleId, string>
  story: string
  narration: {
    nightStart: string
    nightEnd: string
    dayStart: string
    voteStart: string
  }
}

const baseRoleNames: Record<RoleId, string> = {
  citizen: 'مننا',
  mo_menna: 'مو مننا',
  detective: 'المحقق',
  protector: 'الحامي',
  watcher: 'المراقب',
  misleader: 'المضلل',
  neutral: 'المحايد',
}

const baseRoleDescriptions: Record<RoleId, string> = {
  citizen: 'أنت من فريق «مننا». لا تملك قدرة ليلية. راقب، ناقش، وصوّت لإخراج فريق مو مننا.',
  mo_menna:
    'أنت من فريق «مو مننا». تعرف رفاقك، وتتفقون كل ليلة على استبعاد أحد أعضاء مننا مع إخفاء هويتكم.',
  detective: 'كل ليلة تحقّق في هوية لاعب واحد لتعرف إن كان من فريق مو مننا أم لا.',
  protector: 'كل ليلة تحمي لاعبًا واحدًا من الاستبعاد الليلي لمدة جولة واحدة.',
  watcher: 'تحصل على معلومة مرتبطة بأحداث الجولة دون معرفة الهوية الكاملة.',
  misleader: 'من فريق مو مننا، تستطيع إرباك التحقيقات وتغيير نتيجة معلومة.',
  neutral: 'لا تنتمي لأي فريق. لديك هدفك الخاص: البقاء حتى نهاية اللعبة.',
}

function mkTheme(t: Partial<Theme> & Pick<Theme, 'id' | 'name' | 'emoji' | 'accent'>): Theme {
  return {
    teamNames: { menna: 'مننا', mo_menna: 'مو مننا', neutral: 'محايد' },
    roleNames: { ...baseRoleNames },
    roleDescriptions: { ...baseRoleDescriptions },
    story: '',
    narration: {
      nightStart: 'حلّ الليل... أغمضوا أعينكم جميعًا، وليبدأ من يملك قدرة ليلية بدوره.',
      nightEnd: 'أشرق الصباح... افتحوا أعينكم.',
      dayStart: 'إليكم ما حدث خلال الليل.',
      voteStart: 'انتهى النقاش. حان وقت التصويت، ليصوّت كل لاعب سرًا من جهازه.',
    },
    ...t,
  }
}

export const THEMES: Theme[] = [
  mkTheme({
    id: 'classic',
    name: 'الكلاسيكي',
    emoji: '🌙',
    accent: '#7c5cff',
    story: 'جلسة كلاسيكية بين الأصدقاء: من منكم «مو مننا»؟',
  }),
  mkTheme({
    id: 'city',
    name: 'المدينة',
    emoji: '🏙️',
    accent: '#3b82f6',
    teamNames: { menna: 'الأهالي', mo_menna: 'العصابة', neutral: 'الغريب' },
    roleNames: {
      ...baseRoleNames,
      mo_menna: 'فرد العصابة',
      detective: 'المحقق',
      protector: 'الحارس',
      watcher: 'كاميرا المراقبة',
      neutral: 'الغريب',
    },
    story: 'مدينة هادئة تسللت إليها عصابة تحت جنح الظلام. على الأهالي كشفها قبل فوات الأوان.',
    narration: {
      nightStart: 'أظلمت المدينة ونام أهلها... تتحرك العصابة في الشوارع الخالية.',
      nightEnd: 'أشرقت شمس المدينة من جديد.',
      dayStart: 'تجمّع الأهالي في الساحة ليعرفوا أخبار الليلة.',
      voteStart: 'اجتمع الأهالي للحكم. صوّتوا على من تشكّون فيه.',
    },
  }),
  mkTheme({
    id: 'company',
    name: 'الشركة',
    emoji: '🏢',
    accent: '#10b981',
    teamNames: { menna: 'الموظفون', mo_menna: 'المخرّبون', neutral: 'المستقل' },
    roleNames: {
      ...baseRoleNames,
      mo_menna: 'مُخرّب',
      detective: 'مسؤول الأمن',
      protector: 'مسؤول الحماية',
      watcher: 'مدقّق الحسابات',
      neutral: 'المستشار المستقل',
    },
    story: 'شركة ناجحة يتسلل إليها مخرّبون يعملون على إسقاطها من الداخل.',
    narration: {
      nightStart: 'انتهى الدوام وخلت المكاتب... يبدأ المخرّبون عملهم الليلي.',
      nightEnd: 'بدأ يوم عمل جديد.',
      dayStart: 'اجتماع الصباح: إليكم تقرير أحداث الليلة.',
      voteStart: 'جلسة تحقيق. صوّتوا لفصل المشتبه به.',
    },
  }),
  mkTheme({
    id: 'ship',
    name: 'السفينة',
    emoji: '🚢',
    accent: '#06b6d4',
    teamNames: { menna: 'الطاقم', mo_menna: 'المتمردون', neutral: 'المسافر' },
    roleNames: {
      ...baseRoleNames,
      mo_menna: 'متمرّد',
      detective: 'الضابط الأول',
      protector: 'قائد الحرس',
      watcher: 'الرقيب',
      neutral: 'المسافر الغامض',
    },
    story: 'في عرض البحر، يخطّط متمردون للسيطرة على السفينة بين أفراد الطاقم.',
    narration: {
      nightStart: 'هدأت الأمواج ونام الطاقم... يتحرك المتمردون في العتمة.',
      nightEnd: 'لاح ضوء الفجر على سطح السفينة.',
      dayStart: 'تجمّع الطاقم على ظهر السفينة.',
      voteStart: 'محكمة الطاقم انعقدت. صوّتوا على من يُلقى في قارب النجاة.',
    },
  }),
  mkTheme({
    id: 'space',
    name: 'محطة الفضاء',
    emoji: '🛰️',
    accent: '#a855f7',
    teamNames: { menna: 'روّاد المحطة', mo_menna: 'الدخلاء', neutral: 'الكائن' },
    roleNames: {
      ...baseRoleNames,
      mo_menna: 'دخيل',
      detective: 'ضابط الأمن',
      protector: 'مهندس الدروع',
      watcher: 'نظام الاستشعار',
      neutral: 'الكائن المجهول',
    },
    story: 'في محطة معزولة بين النجوم، تسلل دخلاء يتنكرون بزيّ الروّاد.',
    narration: {
      nightStart: 'أُطفئت أنوار المحطة ودخل الطاقم كبسولات النوم... يتحرك الدخلاء.',
      nightEnd: 'أُعيد تشغيل أنظمة المحطة مع بزوغ الشمس الاصطناعية.',
      dayStart: 'اجتمع الروّاد في غرفة التحكم.',
      voteStart: 'بروتوكول الطرد جاهز. صوّتوا على من يُطرد من المحطة.',
    },
  }),
]

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}
