import { z } from 'zod';

export const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Nome obrigatório')
    .max(100, 'No máximo 100 caracteres'),
  email: z
    .string()
    .trim()
    .min(1, 'E-mail obrigatório')
    .pipe(z.email('Digite um e-mail válido')),
  password: z.string().min(6, 'No mínimo 6 dígitos'),
});

export type SignUpFormData = z.infer<typeof signUpSchema>;
