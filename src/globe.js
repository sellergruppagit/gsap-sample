import * as THREE from 'three'

const R = 2

function toVec3(lat, lng, r = R + 0.025) {
  const phi = (90 - lat) * (Math.PI / 180)
  const theta = (lng + 180) * (Math.PI / 180)
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  )
}

function gcPoints(lat1, lng1, lat2, lng2, n = 120, r = R + 0.03) {
  const a = toVec3(lat1, lng1, 1).normalize()
  const b = toVec3(lat2, lng2, 1).normalize()
  const pts = []
  for (let i = 0; i <= n; i++) {
    pts.push(new THREE.Vector3().copy(a).lerp(b, i / n).normalize().multiplyScalar(r))
  }
  return pts
}

export class Globe {
  constructor(canvas) {
    this.canvas = canvas
    this.stagesData = []
    this.allPts = []
    this.markers = []
    this._targetCam = new THREE.Vector3(0, 0, 6)
    this._camPos = new THREE.Vector3(0, 0, 6)
    this.init()
  }

  init() {
    const w = window.innerWidth, h = window.innerHeight

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 500)
    this.camera.position.set(0, 0, 6)

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true })
    this.renderer.setSize(w, h)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.75

    this.scene.add(new THREE.AmbientLight(0x445566, 3.5))

    // Свет следует за камерой — видимая сторона всегда освещена
    this.camLight = new THREE.DirectionalLight(0xfff6e8, 2.2)
    this.scene.add(this.camLight)

    // Мягкий контровой свет
    const rim = new THREE.DirectionalLight(0x3366cc, 0.5)
    rim.position.set(-6, -2, -4)
    this.scene.add(rim)

    // earthGroup — все объекты на поверхности вращаются вместе с ним
    this.earthGroup = new THREE.Group()
    this.scene.add(this.earthGroup)

    this._addStars()
    this._addEarth()
    this._animate()
    window.addEventListener('resize', () => this._resize())
  }

  _addStars() {
    const n = 7000
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const r = 60 + Math.random() * 180
      const t = Math.random() * Math.PI * 2
      const p = Math.acos(2 * Math.random() - 1)
      pos[i * 3]     = r * Math.sin(p) * Math.cos(t)
      pos[i * 3 + 1] = r * Math.sin(p) * Math.sin(t)
      pos[i * 3 + 2] = r * Math.cos(p)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    this.stars = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.18, transparent: true, opacity: 0.65, sizeAttenuation: true,
    }))
    this.scene.add(this.stars)
  }

  _addEarth() {
    const loader = new THREE.TextureLoader()
    const base = 'https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/textures/planets/'

    const earthTex  = loader.load(base + 'earth_atmos_2048.jpg')
    const normalTex = loader.load(base + 'earth_normal_2048.jpg')
    const specTex   = loader.load(base + 'earth_specular_2048.jpg')
    const cloudTex  = loader.load(base + 'earth_clouds_1024.png')

    // Earth mesh — в earthGroup
    this.earth = new THREE.Mesh(
      new THREE.SphereGeometry(R, 72, 72),
      new THREE.MeshPhongMaterial({
        map: earthTex,
        normalMap: normalTex,
        normalScale: new THREE.Vector2(0.25, 0.25),
        specularMap: specTex,
        specular: new THREE.Color(0x2244aa),
        shininess: 18,
      })
    )
    this.earthGroup.add(this.earth)

    // Clouds — дочерний элемент earthGroup (чуть быстрее крутится относительно земли)
    this.clouds = new THREE.Mesh(
      new THREE.SphereGeometry(R + 0.022, 72, 72),
      new THREE.MeshPhongMaterial({ map: cloudTex, transparent: true, opacity: 0.32, depthWrite: false })
    )
    this.earthGroup.add(this.clouds)

    // Атмосфера — в сцене (сферически симметрична, не нужно вращать)
    this.scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(R + 0.07, 64, 64),
      new THREE.MeshPhongMaterial({ color: 0x3399ff, transparent: true, opacity: 0.055, depthWrite: false })
    ))
    this.scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(R + 0.25, 64, 64),
      new THREE.MeshPhongMaterial({ color: 0x1133bb, transparent: true, opacity: 0.03, depthWrite: false })
    ))
  }

  buildRoute(stages) {
    this.stagesData = stages

    const allPts = []
    for (let i = 0; i < stages.length - 1; i++) {
      const pts = gcPoints(stages[i].lat, stages[i].lng, stages[i + 1].lat, stages[i + 1].lng, 120)
      if (i > 0) pts.shift()
      allPts.push(...pts)
    }
    this.allPts = allPts
    this.totalPts = allPts.length

    // Фоновый маршрут (тусклый) — в earthGroup
    const bgGeo = new THREE.BufferGeometry().setFromPoints(allPts)
    this.earthGroup.add(new THREE.Line(bgGeo, new THREE.LineBasicMaterial({
      color: 0x112233, transparent: true, opacity: 0.7,
    })))

    // Анимированный маршрут — в earthGroup
    this.routeGeo = new THREE.BufferGeometry().setFromPoints(allPts)
    this.routeGeo.setDrawRange(0, 0)
    this.routeLine = new THREE.Line(this.routeGeo, new THREE.LineBasicMaterial({
      color: 0x00d4ff, transparent: true, opacity: 0.9,
    }))
    this.routeLine.frustumCulled = false
    this.earthGroup.add(this.routeLine)

    // Движущаяся точка — в earthGroup (координаты в локальном пространстве)
    this.movingMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    )
    this.movingMarker.visible = false
    this.earthGroup.add(this.movingMarker)

    this.movingHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: 0.25 })
    )
    this.movingHalo.visible = false
    this.earthGroup.add(this.movingHalo)

    // Маркеры этапов — в earthGroup
    stages.forEach((s) => {
      const pos = toVec3(s.lat, s.lng, R + 0.065)
      const clr = new THREE.Color(s.color || '#00d4ff')

      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.038, 16, 16),
        new THREE.MeshBasicMaterial({ color: clr, transparent: true, opacity: 0 })
      )
      dot.position.copy(pos)
      this.earthGroup.add(dot)

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.055, 0.085, 32),
        new THREE.MeshBasicMaterial({ color: clr, transparent: true, opacity: 0, side: THREE.DoubleSide })
      )
      ring.position.copy(pos)
      ring.lookAt(new THREE.Vector3(0, 0, 0))
      this.earthGroup.add(ring)

      this.markers.push({ dot, ring, dotMat: dot.material, ringMat: ring.material })
    })

    // Стартовая позиция камеры
    const initLocal = toVec3(45, 118, 1).normalize().multiplyScalar(6)
    const initWorld = initLocal.clone().applyQuaternion(this.earthGroup.quaternion)
    this._camPos.copy(initWorld)
    this._targetCam.copy(initWorld)
    this.camera.position.copy(initWorld)
    this.camera.lookAt(0, 0, 0)
  }

  setProgress(overall) {
    const n = this.stagesData.length
    const ptsPerSeg = Math.floor(this.totalPts / (n - 1))
    const draw = Math.max(2, Math.min(Math.round(overall * ptsPerSeg), this.totalPts))

    this.routeGeo.setDrawRange(0, draw)

    // Движущийся маркер — координаты локальные (earthGroup пространство)
    const ptIdx = Math.min(draw - 1, this.totalPts - 1)
    if (ptIdx >= 0) {
      const p = this.allPts[ptIdx]
      this.movingMarker.position.copy(p)
      this.movingHalo.position.copy(p)
      this.movingMarker.visible = overall > 0.01
      this.movingHalo.visible = overall > 0.01
    }

    // Прозрачность маркеров этапов
    this.markers.forEach((m, i) => {
      const fade = Math.min(1, Math.max(0, (overall - i) * 4))
      m.dotMat.opacity = fade
      m.ringMat.opacity = fade * 0.35
    })

    // Цель камеры: вычисляем локальное направление, применяем поворот группы → мировые координаты
    const si = Math.min(Math.floor(overall), n - 1)
    const sp = overall - Math.floor(overall)
    const sn = Math.min(si + 1, n - 1)
    const dist = this.stagesData[si].camDist || 5

    const vCurr = toVec3(this.stagesData[si].lat, this.stagesData[si].lng, 1).normalize()
    const vNext = toVec3(this.stagesData[sn].lat, this.stagesData[sn].lng, 1).normalize()
    const localDir = vCurr.lerp(vNext, sp).normalize()

    // Переводим локальные координаты в мировые с учётом поворота earthGroup
    this._targetCam
      .copy(localDir)
      .applyQuaternion(this.earthGroup.quaternion)
      .multiplyScalar(dist)
  }

  _animate() {
    requestAnimationFrame(() => this._animate())

    // Вращаем всю группу — земля, облака, маршрут, маркеры крутятся вместе
    this.earthGroup.rotation.y += 0.00025
    // Облака чуть быстрее (относительно earthGroup)
    if (this.clouds) this.clouds.rotation.y += 0.0001

    if (this.stars) this.stars.rotation.y += 0.00004

    // Плавное следование камеры
    this._camPos.lerp(this._targetCam, 0.06)
    this.camera.position.copy(this._camPos)
    this.camera.lookAt(0, 0, 0)

    // Свет всегда у камеры — планета освещена со стороны зрителя
    this.camLight.position.copy(this._camPos)

    // Пульс движущегося ореола
    if (this.movingHalo?.visible) {
      const s = 1 + 0.3 * Math.sin(Date.now() * 0.004)
      this.movingHalo.scale.setScalar(s)
    }

    this.renderer.render(this.scene, this.camera)
  }

  _resize() {
    const w = window.innerWidth, h = window.innerHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }
}
