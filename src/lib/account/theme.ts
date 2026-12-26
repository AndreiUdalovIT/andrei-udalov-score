import { z } from 'zod';

export const accountThemeSchema = z.enum(['system', 'dark', 'light']);

export type AccountTheme = z.infer<typeof accountThemeSchema>;

export const themeAccountHeader = 'X-Theme-Account';

export const accountThemeMutationSchema = z.strictObject({
  theme: accountThemeSchema,
  initialize: z.boolean().optional(),
});

export type AccountThemeMutation = z.infer<typeof accountThemeMutationSchema>;
