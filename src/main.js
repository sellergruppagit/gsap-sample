import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import { Globe } from './globe.js'
import { STAGES } from './stages.js'

gsap.registerPlugin(ScrollTrigger)

// ─── Globe ───────────────────────────────────────────────
const globe = new Globe(document.getElementById('globe-canvas'))

// ─── Build stage cards ───────────────────────────────────
const stagesEl = document.getElementById('stages')

STAGES.forEach((s) => {
  const sec = document.createElement('section')
  sec.className = 'stage-section'
  sec.id = `stage-${s.id}`
  sec.innerHTML = `
    <div class="stage-sticky">
      <div class="stage-card" id="card-${s.id}" style="--clr:${s.color}">
        <img class="card-img" src="${s.img}" alt="${s.title}" loading="lazy" />
        <div class="card-img-grad"></div>
        <div class="card-num">Этап ${s.num}</div>
        <div class="card-body">
          <h2 class="card-title">${s.title}</h2>
          <div class="card-loc">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
            </svg>
            ${s.location}
          </div>
          <p class="card-desc">${s.desc}</p>
          <div class="card-meta">
            <div class="meta-box">
              <div class="lbl">Срок</div>
              <div class="val">${s.duration}</div>
            </div>
            <div class="meta-box">
              <div class="lbl">Стоимость</div>
              <div class="val">${s.cost}</div>
            </div>
          </div>
          <div class="card-docs-label">Документы</div>
          <div class="card-tags">${s.docs.map(d => `<span class="tag">${d}</span>`).join('')}</div>
        </div>
      </div>
    </div>
  `
  stagesEl.appendChild(sec)
})

// ─── Globe route ─────────────────────────────────────────
globe.buildRoute(STAGES)

// ─── Truck video scene ────────────────────────────────────
const truckScene = document.getElementById('truck-scene')
const truckVideo = document.getElementById('truck-video')
const globeWrap  = document.getElementById('globe-wrap')

function showTruckScene() {
  truckScene.classList.add('on')
  globeWrap.style.transition = 'opacity 0.9s ease'
  globeWrap.style.opacity = '0'
  truckVideo.play().catch(() => {})
}

function hideTruckScene() {
  truckScene.classList.remove('on')
  globeWrap.style.opacity = '1'
  truckVideo.pause()
}

ScrollTrigger.create({
  trigger: '#stage-truck',
  start: 'top 55%',
  end: 'bottom 45%',
  onEnter:      showTruckScene,
  onLeave:      hideTruckScene,
  onEnterBack:  showTruckScene,
  onLeaveBack:  hideTruckScene,
})

// ─── HUD ─────────────────────────────────────────────────
const hud      = document.getElementById('hud')
const hudFill  = document.getElementById('hud-fill')
const hudDot   = document.getElementById('hud-dot')
const hudLabel = document.getElementById('hud-label')

ScrollTrigger.create({
  trigger: '#hero',
  start: 'bottom 85%',
  onEnter:     () => hud.classList.add('on'),
  onLeaveBack: () => hud.classList.remove('on'),
})

// ─── Main scroll driver ───────────────────────────────────
const total = STAGES.length

ScrollTrigger.create({
  trigger: '#stages',
  start: 'top top',
  end: 'bottom bottom',
  scrub: 1.2,
  onUpdate(self) {
    const progress = self.progress * (total - 1)
    globe.setProgress(progress)

    const pct = (progress / (total - 1)) * 100
    hudFill.style.width = `${pct}%`
    hudDot.style.left   = `${pct}%`

    const idx = Math.min(Math.floor(progress), total - 1)
    hudLabel.textContent = STAGES[idx].title
  },
})

// ─── Card reveal ─────────────────────────────────────────
STAGES.forEach((s) => {
  const card = document.getElementById(`card-${s.id}`)
  ScrollTrigger.create({
    trigger: `#stage-${s.id}`,
    start: 'top 65%',
    end: 'bottom 35%',
    onEnter:      () => card.classList.add('on'),
    onLeave:      () => card.classList.remove('on'),
    onEnterBack:  () => card.classList.add('on'),
    onLeaveBack:  () => card.classList.remove('on'),
  })
})

// ─── Finale ──────────────────────────────────────────────
ScrollTrigger.create({
  trigger: '#finale',
  start: 'top 70%',
  onEnter() {
    globe.setProgress(total - 1)
    hudFill.style.width = '100%'
    hudDot.style.left   = '100%'
    hudLabel.textContent = '🎉 Доставлено'
  },
})
