import { Router as ExpressRouter, type RequestHandler } from 'express';

function wrap(fn: Function): RequestHandler | Function {
  // Error-handling middleware (4 args) is left untouched
  if (fn.length >= 4) return fn;
  return (req: any, res: any, next: any) => {
    try {
      const result = fn(req, res, next);
      if (result && typeof result.catch === 'function') result.catch(next);
    } catch (err) {
      next(err);
    }
  };
}

/** Express 4 router whose async handlers forward rejected promises to the error handler. */
export function createRouter() {
  const router = ExpressRouter();
  for (const method of ['get', 'post', 'put', 'delete', 'patch', 'use'] as const) {
    const original = (router as any)[method].bind(router);
    (router as any)[method] = (...args: unknown[]) =>
      original(...args.map((a) => (typeof a === 'function' ? wrap(a) : a)));
  }
  return router;
}
