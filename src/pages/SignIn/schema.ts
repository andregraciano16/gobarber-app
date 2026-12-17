import { z } from 'zod';

export const signInSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'E-mail obrigatório')
    .pipe(z.email('Digite um e-mail válido')),
  password: z.string().min(1, 'Senha obrigatória'),
});

export type SignInFormData = z.infer<typeof signInSchema>;
