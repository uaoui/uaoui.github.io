import workspace from '@/assets/hero-workspace.jpg'
import hallway from '@/assets/hero-hallway.webp'
import desk from '@/assets/hero-desk.webp'

export interface HeroImage {
  src: string
  alt: string
  quote: string
}

export const heroImages: HeroImage[] = [
  { src: workspace, alt: '自然光下安静、整洁的工作空间', quote: '知其不可奈何而安之若命。' },
  { src: '/images/bggroup/02.jpg', alt: '旧主页背景照片 02', quote: '满朝公卿，夜哭到明，明哭到夜，还能哭死董卓否？' },
  { src: hallway, alt: '玻璃隔断之间明亮通透的办公走廊', quote: '我们登上并非我们所选择的舞台，演出并非我们所选择的剧本。' },
  { src: '/images/bggroup/05.jpg', alt: '旧主页背景照片 05', quote: '再见少年拉满弓，不惧光阴不惧风。' },
  { src: desk, alt: '木质桌面上的电脑与简约工作台', quote: '一别两三年，忽然又夏天。' },
  { src: '/images/bggroup/10.jpg', alt: '旧主页背景照片 10', quote: '未成定局的事就不要弄的人尽皆知。' },
  { src: '/images/bggroup/11.jpg', alt: '旧主页背景照片 11', quote: '也许明天的我会痛恨自己，但今夜的我仍在前行。' },
]
