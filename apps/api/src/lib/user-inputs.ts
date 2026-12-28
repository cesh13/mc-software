import { z } from 'zod'
import { LOGIN_REQUIRED, hasLogin, loginFields, usernameInput } from './identity.js'
import { newPassword } from './passwords.js'

// What the user administration routes accept.
// `admin` and `member` are legacy aliases and are not accepted as input.
const ASSIGNABLE_ROLES = ['owner', 'supervisor', 'digitador_consulta', 'digitador', 'consulta'] as const
const roleInput = z.enum(ASSIGNABLE_ROLES, { message: 'Rol no válido.' })
const empresaIds = z.array(z.string().min(1)).transform((ids) => [...new Set(ids)])

export const createInput = z.object({
  name: z.string().trim().min(1).max(120),
  ...loginFields,
  password: newPassword,
  mustChangePassword: z.boolean().default(false),
  role: roleInput,
  empresaIds: empresaIds.default([]),
}).refine(hasLogin, LOGIN_REQUIRED)
// The first account, created on an empty installation.
export const setupInput = z.object({
  name: z.string().trim().min(1).max(120),
  ...loginFields,
  password: newPassword,
}).refine(hasLogin, LOGIN_REQUIRED)
export const patchInput = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  username: usernameInput.nullable().optional(), // null removes it
  role: roleInput.optional(),
  banned: z.boolean().optional(),
})
export const passwordInput = z.object({ password: newPassword, mustChangePassword: z.boolean().default(true) })
export const grantsInput = z.object({ empresaIds })
