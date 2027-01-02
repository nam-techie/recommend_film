import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthPanel } from '@/components/auth/AuthPanel'

const auth = vi.hoisted(() => ({
  registerWithEmail: vi.fn(),
  resetPassword: vi.fn(),
  signInWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
}))

vi.mock('next/link', () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a> }))
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    configured: true,
    loading: false,
    ...auth,
  }),
}))

const resolver = vi.hoisted(() => ({ hints: [{ factorId: 'totp', uid: 'h1' }], resolveSignIn: vi.fn(async () => undefined) }))
vi.mock('@/lib/firebase', () => ({ auth: {} }))
vi.mock('firebase/auth', () => ({ getMultiFactorResolver: () => resolver, TotpMultiFactorGenerator: { FACTOR_ID: 'totp', assertionForSignIn: (uid: string, code: string) => `${uid}:${code}` } }))

it('asks an account with Google Authenticator for its code before letting it in', async () => {
  auth.signInWithEmail.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/multi-factor-auth-required' }))
  const onAuthenticated = vi.fn()
  render(<AuthPanel onAuthenticated={onAuthenticated} />)
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'chu@example.com' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'matkhau123' } })
  fireEvent.submit(screen.getByLabelText('Email').closest('form')!)
  fireEvent.change(await screen.findByLabelText('Mã xác thực'), { target: { value: '123456' } })
  expect(onAuthenticated).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Xác minh' }))
  await waitFor(() => expect(onAuthenticated).toHaveBeenCalled())
  expect(resolver.resolveSignIn).toHaveBeenCalledWith('h1:123456')
})

describe('AuthPanel partial-success flows', () => {
  beforeEach(() => {
    Object.values(auth).forEach((mock) => mock.mockReset())
    window.sessionStorage.clear()
  })

  it('does not invoke the authenticated callback after requesting a password reset', async () => {
    auth.resetPassword.mockResolvedValue(undefined)
    const onAuthenticated = vi.fn()
    render(<AuthPanel onAuthenticated={onAuthenticated} />)

    fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'friend@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hướng dẫn' }))

    await waitFor(() => expect(auth.resetPassword).toHaveBeenCalledWith('friend@example.com'))
    expect(onAuthenticated).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('hướng dẫn đặt lại mật khẩu đã được gửi')
  })

  it('keeps registration successful when only the verification email fails', async () => {
    auth.registerWithEmail.mockResolvedValue({ user: {}, verificationEmailSent: false })
    const onAuthenticated = vi.fn()
    render(<AuthPanel initialMode="register" onAuthenticated={onAuthenticated} />)

    fireEvent.change(screen.getByLabelText('Tên hiển thị'), { target: { value: 'Nam' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nam@example.com' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'password1' } })
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1))
    expect(window.sessionStorage.getItem('cinemind:auth-notice')).toContain('Tài khoản đã được tạo')
  })
})
