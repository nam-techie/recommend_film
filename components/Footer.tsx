import Image from 'next/image'
import Link from '@/components/AppLink'
import { Film, Github, Instagram, Linkedin, Mail, MessageCircle, Music2 } from 'lucide-react'
import { GithubStarButton } from '@/components/GithubStarButton'

const socialLinks = [
  { href: 'https://github.com/nam-techie', label: 'GitHub', icon: Github },
  { href: 'https://www.linkedin.com/in/nam-ph%C6%B0%C6%A1ng-4a3503309', label: 'LinkedIn', icon: Linkedin },
  { href: 'https://www.instagram.com/pwanm.ie?igsh=MXVzdTltMjlhN3dxeA==', label: 'Instagram', icon: Instagram },
  { href: 'https://www.threads.com/@pwanm.ie', label: 'Threads', icon: MessageCircle },
  { href: 'https://open.spotify.com/user/317shpyjqyc7fn3nxgonfaaa7hqe', label: 'Spotify', icon: Music2 },
  { href: 'mailto:nam.dpwork04@gmail.com', label: 'Email', icon: Mail },
]

const linkGroups = [
  { title: 'Tìm phim', links: [['/search', 'Mới cập nhật'], ['/top-rated', 'Điểm cao'], ['/genres', 'Thể loại'], ['/countries', 'Quốc gia'], ['/ai-recommender', 'Tìm theo mô tả']] },
  { title: 'Cùng bạn bè', links: [['/watch-party', 'Xem chung'], ['/karaoke', 'Karaoke'], ['/movie-nights', 'Nhóm phim'], ['/community', 'Cộng đồng']] },
  { title: 'CineMind', links: [['/pricing', 'Gói tài khoản'], ['/privacy', 'Chính sách riêng tư'], ['/terms', 'Điều khoản sử dụng']] },
] as const

const linkClass = 'inline-flex min-h-9 items-center gap-2 text-sm text-fg-secondary transition-colors hover:text-fg'

export default function Footer() {
  return (
    <footer className="mt-12 border-t border-white/[0.06] text-fg sm:mt-16">
      <div className="page-shell py-10 sm:py-14">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
          <div className="col-span-2 md:col-span-3 lg:col-span-1">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-accent-strong"><Film className="h-5 w-5 text-accent-fg" aria-hidden /></span>
              <p className="text-xl font-black tracking-tight">CineMind</p>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-6 text-fg-muted">Tìm phim hợp tâm trạng, lưu lại phim thích và xem cùng bạn bè. Phim được tổng hợp từ nguồn công khai, CineMind không lưu video.</p>
            <ul className="mt-5 flex flex-wrap gap-1">
              {socialLinks.map(({ href, label, icon: Icon }) => (
                <li key={label}><a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel={href.startsWith('http') ? 'noopener noreferrer' : undefined} aria-label={label} title={label} className="touch-target flex items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-white/[0.06] hover:text-fg"><Icon className="h-5 w-5" aria-hidden /></a></li>
              ))}
            </ul>
          </div>
          {linkGroups.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="text-sm font-semibold text-fg">{group.title}</h2>
              <ul className="mt-3">
                {group.links.map(([href, label]) => <li key={href}><Link href={href} className={linkClass}>{label}</Link></li>)}
                {group.title === 'CineMind' && <li><GithubStarButton className={linkClass} /></li>}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/[0.06] pt-5 text-xs leading-5 text-fg-muted">
          <p>© {new Date().getFullYear()} CineMind. Dữ liệu phim: KKPhim.</p>
          {/* TMDB lets the site use its pictures for free as long as this logo and this sentence are shown. */}
          <p className="flex items-center gap-3"><a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer" aria-label="TMDB" className="shrink-0"><Image src="/tmdb.svg" alt="" width={56} height={24} unoptimized className="h-3 w-auto" /></a>Ảnh nền và ảnh diễn viên từ TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </div>
      </div>
    </footer>
  )
}
