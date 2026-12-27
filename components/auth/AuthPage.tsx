import Image from 'next/image'
import type { ReactNode } from 'react'

/** Sign-in and sign-up: the form, with our own 3D cinema beside it on wide screens. */
export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <div className="page-shell grid grid-cols-1 items-center gap-10 py-8 lg:min-h-[calc(100dvh-10rem)] lg:grid-cols-[minmax(0,1fr)_26rem] lg:py-12">
      <div className="relative hidden aspect-[16/11] overflow-hidden rounded-xl bg-surface-1 lg:block">
        <Image src="/cinema/from-seat.webp" alt="" fill priority sizes="900px" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        <div className="absolute inset-x-8 bottom-8 max-w-lg"><p className="text-title-1 text-white">Giữ cho bạn một ghế</p><p className="mt-2 text-base leading-7 text-white/85">Xem tiếp đúng chỗ đang dở, lưu phim muốn xem và mở phòng xem cùng bạn bè.</p></div>
      </div>
      <div className="mx-auto w-full max-w-md">{children}</div>
    </div>
  )
}
