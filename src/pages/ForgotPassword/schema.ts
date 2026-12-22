import { z } from 'zod';

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'E-mail obrigatório')
    .pipe(z.email('Digite um e-mail válido')),
});

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;
