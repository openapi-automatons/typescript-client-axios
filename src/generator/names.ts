const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u;

const RESERVED = [
  // Can't be used as a parameter name.
  ..."arguments await break case catch class const continue debugger default delete do else enum eval export extends".split(" "),
  ..."false finally for function if implements import in instanceof interface let new null package private".split(" "),
  ..."protected public return static super switch this throw true try typeof var void while with yield".split(" "),
  // Used by the generated methods.
  ..."form queries querystring cookies headers server config path requestConfig _form".split(" "),
  ..."encodeURIComponent formData template".split(" "),
];

/**
 * Name of a property in an object type or literal, quoted if it isn't an identifier.
 */
export const propertyKey = (name: string): string => (IDENTIFIER.test(name) ? name : JSON.stringify(name));

/**
 * Access to a property, like `headers.token` or `headers["X-Trace-Id"]`.
 */
export const propertyAccess = (object: string, name: string): string =>
  IDENTIFIER.test(name) ? `${object}.${name}` : `${object}[${JSON.stringify(name)}]`;

const toIdentifier = (name: string): string => {
  const camelCase = name
    .replace(/^[^\p{ID_Continue}$]+/u, "")
    .replace(/[^\p{ID_Continue}$]+(.?)/gu, (_, next: string) => next.toUpperCase());
  return IDENTIFIER.test(camelCase) ? camelCase : `_${camelCase}`;
};

/**
 * Unique names for the path parameters of a generated method, like `itemId` for `item-id`.
 */
export const parameterNames = (names: string[]): string[] => {
  const used = new Set(RESERVED);
  return names.map((name) => {
    let identifier = IDENTIFIER.test(name) ? name : toIdentifier(name);
    while (used.has(identifier)) identifier += "_";
    used.add(identifier);
    return identifier;
  });
};
