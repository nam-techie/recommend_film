import KaraokePilotPage from '@/components/karaoke/KaraokePilotPage'

export const metadata = { title: 'Phòng karaoke - CineMind', robots: { index: false, follow: false } }

export default function Page({ params }: { params: { roomId: string } }) { return <KaraokePilotPage roomId={params.roomId} /> }
