import { Overlay } from '../components/Overlay'
import { getTheme } from '../game/themes'
import { ROLE_ART } from '../assets/roleArt'
import type { RoleId } from '../game/types'

const ROLE_ORDER: RoleId[] = ['citizen', 'mo_menna', 'detective', 'protector', 'watcher', 'misleader', 'neutral']

const PHASES = [
  { icon: '🌙', title: 'الليل', text: 'يُغمض الجميع أعينهم، ويتحرك أصحاب القدرات سرًّا من أجهزتهم: مو مننا يختارون هدفهم، المحقق يحقّق، الحامي يحمي.' },
  { icon: '☀️', title: 'النهار', text: 'يعلن التطبيق نتائج الليل دون كشف الأدوار، ثم يبدأ النقاش بمؤقّت: اتّهامات، دفاع، وتحليل للتصرفات.' },
  { icon: '🗳️', title: 'التصويت', text: 'يصوّت كل لاعب سرًّا من جهازه. صاحب أعلى الأصوات يخرج من الجولة، وقد يُكشف دوره حسب الإعدادات.' },
]

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const theme = getTheme('classic')
  return (
    <Overlay title="كيف تلعب؟" onClose={onClose}>
      <div className="panel">
        <div className="section-title">الفكرة</div>
        <p style={{ margin: 0 }}>
          «مو مننا» لعبة استنتاج اجتماعية تُلعب حول الطاولة. يقسّمكم التطبيق سرًّا إلى فريقين، والتطبيق يتولّى دور
          الراوي بالكامل. هدفكم: كشف من يعمل ضدّ المجموعة قبل فوات الأوان.
        </p>
      </div>

      <div className="panel">
        <div className="section-title">الفريقان</div>
        <div className="player-row" style={{ borderColor: 'rgba(69,214,164,0.4)' }}>
          <div className="avatar img"><img src={ROLE_ART.citizen} alt="" /></div>
          <div style={{ flex: 1 }}>
            <div className="pname" style={{ color: '#86f0c9' }}>فريق مننا</div>
            <div className="muted" style={{ fontSize: 13.5 }}>الأغلبية — يتعاونون لكشف «مو مننا» وإخراجهم بالتصويت.</div>
          </div>
        </div>
        <div className="player-row" style={{ borderColor: 'rgba(255,93,120,0.4)', marginTop: 8 }}>
          <div className="avatar img"><img src={ROLE_ART.mo_menna} alt="" /></div>
          <div style={{ flex: 1 }}>
            <div className="pname" style={{ color: '#ffb2bf' }}>فريق مو مننا</div>
            <div className="muted" style={{ fontSize: 13.5 }}>قلّة يعرفون بعضهم — يتخلّصون من مننا تدريجيًا مع إخفاء هويتهم.</div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="section-title">مراحل الجولة</div>
        {PHASES.map((p) => (
          <div className="player-row" key={p.title} style={{ marginBottom: 8, alignItems: 'flex-start' }}>
            <div className="avatar" style={{ background: 'var(--surface-3)', fontSize: 20 }}>{p.icon}</div>
            <div style={{ flex: 1 }}>
              <div className="pname">{p.title}</div>
              <div className="muted" style={{ fontSize: 13.5, whiteSpace: 'normal' }}>{p.text}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="panel">
        <div className="section-title">الأدوار</div>
        {ROLE_ORDER.map((r) => (
          <div className="player-row" key={r} style={{ marginBottom: 8, alignItems: 'flex-start' }}>
            <div className="avatar img"><img src={ROLE_ART[r]} alt="" /></div>
            <div style={{ flex: 1 }}>
              <div className="pname">{theme.roleNames[r]}</div>
              <div className="muted" style={{ fontSize: 13.5, whiteSpace: 'normal' }}>{theme.roleDescriptions[r]}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="panel">
        <div className="section-title">شروط الفوز</div>
        <p style={{ margin: '0 0 8px' }}>
          🏆 <strong>يفوز فريق مننا</strong> عند إخراج جميع أعضاء «مو مننا».
        </p>
        <p style={{ margin: 0 }}>
          🗡️ <strong>يفوز فريق مو مننا</strong> عندما يصبح عددهم مساويًا لعدد بقية اللاعبين.
        </p>
      </div>

      <button className="btn" onClick={onClose}>فهمت، لنبدأ 🎭</button>
    </Overlay>
  )
}
