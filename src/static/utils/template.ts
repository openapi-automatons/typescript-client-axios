type Encode = (value: string | number) => string;

const templateSimple = (explode: boolean, value: string | number | Array<string | number> | { [p: string]: string | number }, encode: Encode): string => {
  if (!explode) {
    return value instanceof Object
      ? Array.isArray(value)
        ? value.map(encode).join(',') : Object.entries(value).map(prop => prop.map(encode).join(',')).flat().join(',')
      : encode(value);
  }
  return value instanceof Object
    ? Array.isArray(value)
      ? value.map(encode).join(',') : Object.entries(value).map(([key, value]) => `${encode(key)}=${encode(value)}`).flat().join(',')
    : encode(value);
}

const templateLabel = (explode: boolean, value: string | number | Array<string | number> | { [p: string]: string | number }, encode: Encode): string => {
  if (!explode) {
    return `.${value instanceof Object
      ? Array.isArray(value)
        ? value.map(encode).join(',') : Object.entries(value).map(prop => prop.map(encode).join(',')).flat().join(',')
      : encode(value)}`;
  }
  return value instanceof Object
    ? Array.isArray(value)
      ? value.map(encode).join(',') : Object.entries(value).map(([key, value]) => `${encode(key)}=${encode(value)}`).flat().join(',')
    : encode(value);
}

const templateMatrix = (explode: boolean, name: string, value: string | number | Array<string | number> | { [p: string]: string | number }, encode: Encode): string => {
  if (!explode) {
    return `;${encode(name)}=${value instanceof Object
      ? Array.isArray(value)
        ? value.map(encode).join(',') : Object.entries(value).map(prop => prop.map(encode).join(',')).flat().join(',')
      : encode(value)}`;
  }
  return `;${value instanceof Object
    ? Array.isArray(value)
      ? value.map(item => `${encode(name)}=${encode(item)}`).join(';')
      : Object.entries(value).map(([key, value]) => `${encode(key)}=${encode(value)}`).flat().join(';')
    : `${encode(name)}=${encode(value)}`}`;
}

export const template =
  (
    name: string,
    value: string | number | Array<string | number> | { [key: string]: string | number },
    style: 'simple' | 'label' | 'matrix',
    explode: boolean,
    encode: Encode = String): string => {
    if (style === 'simple') {
      return templateSimple(explode, value, encode);
    } else if (style === 'label') {
      return templateLabel(explode, value, encode);
    } else if (style === 'matrix') {
      return templateMatrix(explode, name, value, encode);
    }
    throw new Error(`Unsupported style: ${style}`)
  }
