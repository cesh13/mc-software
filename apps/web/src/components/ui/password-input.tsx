'use client'

import { forwardRef, useState, type InputHTMLAttributes } from 'react'
import { Button } from './button'
import { Input } from './form'

export const PASSWORD_MIN = 8

// Password box with a show / hide button.
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>>(
  function PasswordInput(props, ref) {
    const [show, setShow] = useState(false)
    return (
      <div className="flex gap-2">
        <Input ref={ref} type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={128} {...props} />
        <Button onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'ocultar' : 'mostrar'}</Button>
      </div>
    )
  },
)
