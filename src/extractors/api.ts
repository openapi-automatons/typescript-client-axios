import {AffectPath, Api, HeaderParameter, Path, QueryParameter} from "@automatons/parser";

const isAffectPath = (path: Path): path is AffectPath => 'forms' in path;

/**
 * The specification says to ignore header parameters named `Content-Type`.
 */
export const extractHeaders = (path: Path): HeaderParameter[] =>
  (path.headers ?? []).filter(({name}) => name.toLowerCase() !== 'content-type');

/**
 * The default for the `form` style, which is the default style, is true.
 */
export const isExploded = (query: QueryParameter): boolean => query.explode ?? (query.style ?? 'form') === 'form';

/**
 * Whether the query can be an array that repeats its key, like `ids=1&ids=2`. References could be of any type.
 */
export const isArrayQuery = (query: QueryParameter): boolean =>
  (query.style ?? 'form') === 'form' && isExploded(query)
  && ['array', 'model', 'allOf', 'oneOf', 'anyOf'].includes(query.schema.type);

export const extractApiMeta = (api: Api) => {
  const hasTemplate = api.servers.some(server => server.values?.length)
    || api.paths.some(path => path.parameters?.length)
    || api.paths.some(path => extractHeaders(path).length);
  const hasQuery = api.paths.some(path => path.queries?.length)
    || api.paths.some(path => path.cookies?.length);
  const hasArrayQuery = api.paths.some(path => path.queries?.some(isArrayQuery));
  const hasFormData = api.paths.some(path => isAffectPath(path) ? path.forms?.length : false);
  return {hasQuery, hasArrayQuery, hasTemplate, hasFormData};
};
