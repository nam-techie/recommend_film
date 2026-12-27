import { Star } from 'lucide-react'

/** Opens GitHub's own permission page in a new tab; the visitor decides there. */
export function GithubStarButton({ className }: { className?: string }) {
  return (
    <form action="/api/github/star/start" method="POST" target="_blank" rel="noopener noreferrer">
      <button type="submit" className={className}><Star className="h-4 w-4" aria-hidden />Gắn sao trên GitHub</button>
    </form>
  )
}
