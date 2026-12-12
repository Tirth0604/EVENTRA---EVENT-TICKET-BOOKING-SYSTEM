import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { created } from '../../utils/http.js';
import type { AuthService } from './service.js';
import { registerSchema } from './schemas.js';

export function authRoutes(auth: AuthService) {
  const router = Router();

  router.post('/register', validate('body', registerSchema), async (_req, res) => {
    const user = await auth.register(res.locals.body);
    created(res, { user }, 'Account created successfully');
  });

  return router;
}
