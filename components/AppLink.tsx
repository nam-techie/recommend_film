import NextLink from 'next/link'
import { forwardRef, type ComponentProps } from 'react'

/**
 * next/link that loads a page on hover instead of as soon as it scrolls into view.
 * Use it everywhere: with the default, one visit that scrolls the home page called the server over 70 times
 * for pages nobody opened, which is what used up the monthly Vercel CPU allowance.
 */
const Link = forwardRef<HTMLAnchorElement, ComponentProps<typeof NextLink>>(function Link(props, ref) {
  return <NextLink prefetch={false} {...props} ref={ref} />
})
export default Link
