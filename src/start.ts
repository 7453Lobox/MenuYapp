import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';
import { renderErrorPage } from './lib/error-page';
import { currentSlug, TENANT_HEADER } from './lib/tenant';

const errors = createMiddleware().server(async ({ next }) => {
  try { return await next(); }
  catch (e) {
    if (e && typeof e === 'object' && 'statusCode' in e) throw e;
    console.error('Error de aplicación');
    return new Response(renderErrorPage(), { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
});
/** Every call says which restaurant is open in this tab. The server still checks who may do what there. */
const restaurant = createMiddleware({ type: 'function' }).client(({ next }) => {
  const slug = currentSlug();
  return next(slug ? { headers: { [TENANT_HEADER]: slug } } : {});
});
export const startInstance = createStart(() => ({
  requestMiddleware: [errors, createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' })],
  functionMiddleware: [restaurant],
}));
