import { z } from 'zod';

const REQUIRED = 'Campo obrigatório';

export const profileSchema = z
  .object({
    name: z.string().trim().min(1, 'Nome obrigatório'),
    email: z
      .string()
      .trim()
      .min(1, 'E-mail obrigatório')
      .pipe(z.email('Digite um e-mail válido')),
    oldPassword: z.string(),
    password: z.string(),
    passwordConfirmation: z.string(),
  })
  .superRefine((data, ctx) => {
    const hasAny =
      data.oldPassword.length > 0 ||
      data.password.length > 0 ||
      data.passwordConfirmation.length > 0;

    if (!hasAny) {
      return;
    }

    if (!data.oldPassword.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Senha atual obrigatória',
        path: ['oldPassword'],
      });
    }

    if (!data.password.length) {
      ctx.addIssue({ code: 'custom', message: REQUIRED, path: ['password'] });
    } else if (data.password.length < 6) {
      ctx.addIssue({
        code: 'custom',
        message: 'No mínimo 6 dígitos',
        path: ['password'],
      });
    }

    if (!data.passwordConfirmation.length) {
      ctx.addIssue({
        code: 'custom',
        message: REQUIRED,
        path: ['passwordConfirmation'],
      });
    } else if (data.passwordConfirmation !== data.password) {
      ctx.addIssue({
        code: 'custom',
        message: 'A senha informada é diferente',
        path: ['passwordConfirmation'],
      });
    }
  });

export type ProfileFormData = z.infer<typeof profileSchema>;
