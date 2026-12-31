import { Fragment, jsx, jsxs } from './jsx-runtime.js';
export { Fragment };
export const jsxDEV = (type, p, key, many) => (many ? jsxs : jsx)(type, p, key);
