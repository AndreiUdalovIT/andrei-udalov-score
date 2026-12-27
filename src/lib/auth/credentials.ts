import { z } from 'zod';

export const minUsernameLength = 3;
export const maxUsernameLength = 20;
export const usernameCharacters = /^[A-Za-z0-9_]+$/;
export const minPasswordLength = 8;
export const maxPasswordLength = 128;
export const profileAccountHeader = 'X-Profile-Account';

export const usernameSchema = z
  .string()
  .min(minUsernameLength)
  .max(maxUsernameLength)
  .regex(usernameCharacters);

export const passwordSchema = z
  .string()
  .min(minPasswordLength)
  .max(maxPasswordLength);

export const passwordChangeSchema = z.strictObject({
  currentPassword: passwordSchema,
  newPassword: passwordSchema,
});

export const accountDeletionSchema = z.strictObject({ password: passwordSchema });

export const usernameUpdateSchema = z.strictObject({ username: usernameSchema });

export const registrationSchema = z.strictObject({
  username: usernameSchema,
  password: passwordSchema,
});
