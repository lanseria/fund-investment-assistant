import { HTTPError } from 'nitro/h3'
import { z } from 'zod'
import { users } from '~~/server/database/schemas'
import { getUserFromEvent, hashPassword } from '~~/server/utils/auth'

const createUserSchema = z.object({
  username: z.string().min(3, '用户名至少3位'),
  password: z.string().min(6, '密码至少6位'),
  role: z.enum(['admin', 'user']),
})

export default defineHandler(async (event) => {
  const admin = getUserFromEvent(event)
  if (admin.role !== 'admin') {
    throw new HTTPError({ status: 403, statusText: 'Forbidden: Admins only' })
  }

  const body = await event.req.json().catch(() => ({}))
  const { username, password, role } = await createUserSchema.parseAsync(body)

  const db = useDb()
  await db.insert(users).values({
    username,
    password: await hashPassword(password),
    role,
  })

  event.res.status = 201 // Created
  return { message: 'User created successfully.' }
})
