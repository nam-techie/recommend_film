import { RedeemPage } from '@/components/pages/RedeemPage'

export const metadata = {
  title: 'Nhận vé CineMind',
  description: 'Bạn được tặng một vé CineMind. Đăng nhập và nhận vé trong vài giây.',
  robots: { index: false, follow: false },
  openGraph: { title: 'Bạn được tặng một vé CineMind', description: 'Mở link, đăng nhập, bấm nhận vé.', images: ['/cinema/from-seat.webp'] },
}

export default function Page() { return <RedeemPage /> }
