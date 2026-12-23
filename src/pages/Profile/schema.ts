import { z } from 'zod';

const REQUIRED = 'Campo obrigatório';

export const createProfileSchema = (currentEmail: string) =>
  z
    .object({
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
      oldPassword: z.string(),
      password: z.string(),
      passwordConfirmation: z.string(),
    })
    .superRefine((data, ctx) => {
      const emailChanged = data.email !== currentEmail;
      const hasNewPassword =
        data.password.length > 0 || data.passwordConfirmation.length > 0;
      const hasAny = hasNewPassword || data.oldPassword.length > 0;

      if (!data.oldPassword.length && (emailChanged || hasNewPassword)) {
        ctx.addIssue({
          code: 'custom',
          message: emailChanged
            ? 'Informe a senha atual para trocar o e-mail'
            : 'Senha atual obrigatória',
          path: ['oldPassword'],
        });
      }

      // Só a senha atual preenchida é válida apenas na troca de e-mail.
      if (!hasAny || (!hasNewPassword && emailChanged)) {
        return;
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

export type ProfileFormData = z.infer<ReturnType<typeof createProfileSchema>>;
