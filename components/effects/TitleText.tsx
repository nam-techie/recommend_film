'use client'

import dynamic from 'next/dynamic'
import { useAppearance } from '@/hooks/useAppearance'

const StyledTitle = dynamic(() => import('@/components/effects/StyledTitle'), { ssr: false })

/** A film title in the style picked in "Giao diện". Everyone else never downloads the drawn styles. */
export function TitleText(props: { text: string; otherText?: string; image: string }) {
  const { titleStyle, theme } = useAppearance()
  return titleStyle === 'default' ? <>{props.text}</> : <StyledTitle {...props} titleStyle={titleStyle} theme={theme} />
}
