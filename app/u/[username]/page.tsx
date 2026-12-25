import { PublicProfilePage } from '@/components/account/PublicProfilePage'

export function generateMetadata({ params }: { params: { username: string } }) { return { title: `@${params.username} - CineMind` } }

export default function Page({ params }: { params: { username: string } }) { return <PublicProfilePage username={params.username} /> }
