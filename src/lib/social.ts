import { createServerFn } from '@tanstack/react-start';
export const PROVIDERS = ['google', 'facebook', 'apple'] as const;
export type Provider = (typeof PROVIDERS)[number];
export const PROVIDER_NAME: Record<Provider, string> = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
export type SignInOptions = { providers: Provider[]; mail: boolean; ai: boolean; robot: string };
/** Which buttons can be shown: only those whose keys exist on the server. */
export const signInOptions = createServerFn({ method: 'GET' }).handler(async (): Promise<SignInOptions> => {
  const { ready } = await import('./social.server');
  const { mailReady } = await import('./mail.server');
  return { providers: PROVIDERS.filter(ready), mail: mailReady(), ai: !!process.env['ANTHROPIC_API_KEY'], robot: (await import('./robot.server')).robotKey() };
});
